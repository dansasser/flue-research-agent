/**
 * RAG workflow (decision R6): retrieve -> score -> select, honestly.
 *
 * runRagQuery walks the configured sources in parallel, collects candidates
 * and per-source outcomes (nothing swallowed), scores everything through the
 * R6 model (query match + authority + recency, fused, MMR-selected under a
 * threshold), and returns ranked leads with an inspectable score breakdown.
 *
 * Leads are still leads: evidence requires fetch-and-verify (R2). What this
 * changes is attention allocation — which leads deserve the agent's fetches.
 */
import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { loadRagConfig, defaultRagConfigPath, type RagConfig } from './config.ts';
import { createRetriever } from './retrievers.ts';
import { scoreAndSelect } from './scoring.ts';
import type { RagCandidate, RagQueryResult, ScoredCandidate, SourceReport } from './types.ts';

export interface RagRunOptions {
	configPath?: string;
	env?: Record<string, string | undefined>;
	fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
	nowMs?: number;
}

/**
 * One RAG query across all enabled sources. Never throws on source failure:
 * failures land in the source report so the agent (and the report's
 * Limitations section) can say exactly what was unavailable.
 */
export async function runRagQuery(
	query: string,
	config: RagConfig,
	options: RagRunOptions = {},
	signal?: AbortSignal,
): Promise<RagQueryResult> {
	const env = options.env ?? process.env;
	const enabled = config.sources.filter((s) => s.enabled);
	const sourceReports: SourceReport[] = [];
	const allCandidates: RagCandidate[] = [];

	await Promise.all(
		enabled.map(async (spec) => {
			const retriever = createRetriever(spec);
			try {
				const candidates = await retriever.retrieve(query, {
					maxCandidates: config.budget.maxCandidatesPerSource,
					fetchImpl: options.fetchImpl,
					env,
					signal,
					libraries: spec.libraries,
					readmeFetches: spec.readme_fetches,
					nowMs: options.nowMs,
				});
				allCandidates.push(...candidates);
				sourceReports.push({
					source: spec.name,
					kind: spec.kind,
					candidateCount: candidates.length,
					error: null,
					skippedReason: null,
				});
			} catch (error) {
				if ((error as Error)?.name === 'AbortError' && signal?.aborted) throw error;
				sourceReports.push({
					source: spec.name,
					kind: spec.kind,
					candidateCount: 0,
					error: (error as Error).message,
					skippedReason: null,
				});
			}
		}),
	);

	// Disabled sources are reported too — honestly, with a reason.
	for (const spec of config.sources) {
		if (!spec.enabled) {
			sourceReports.push({
				source: spec.name,
				kind: spec.kind,
				candidateCount: 0,
				error: null,
				skippedReason: 'source disabled in config',
			});
		}
	}

	const baseTrustByKind: Partial<Record<RagCandidate['sourceKind'], number>> = {};
	for (const spec of config.sources) {
		if (spec.trust !== undefined) baseTrustByKind[spec.kind] = spec.trust;
	}

	const scored: ScoredCandidate[] = scoreAndSelect(allCandidates, query, {
		topK: config.scoring.topK,
		minScore: config.scoring.minScore,
		lambda: config.scoring.lambda,
		nowMs: options.nowMs ?? Date.now(),
		halfLifeDays: config.scoring.recencyHalfLifeDays,
		weights: config.scoring.weights,
		baseTrustByKind,
	});

	const selected = scored.filter((c) => c.selected);
	const dropped = scored.filter((c) => !c.selected);
	return {
		query,
		selected,
		dropped,
		sources: sourceReports,
		empty: selected.length === 0,
	};
}

export interface RagSearchToolOptions {
	setRagQueries: (value: number | ((previous: number) => number)) => void;
	configPath?: string;
	env?: Record<string, string | undefined>;
	fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
}

export function createRagSearchTool(options: RagSearchToolOptions) {
	return defineTool({
		name: 'rag_search',
		description:
			'Scored retrieval across the operator-configured RAG sources (Context7 library docs, GitHub repositories, project memory slot). Returns ranked leads with an inspectable score breakdown (query match, authority, recency, composite) and an honest report of every source that was unavailable or skipped. Leads are NOT evidence: to cite a source you must fetch it (web_fetch) and record a verified passage in the evidence ledger. Use rag_search for library/framework docs and code; web_search for the open web. Never put private content into a query.',
		input: v.object({
			query: v.pipe(
				v.string(),
				v.minLength(3, 'Query must be at least 3 characters.'),
				v.maxLength(300, 'Query must be at most 300 characters.'),
			),
		}),
		timeoutMs: 60_000,
		async run({ data, signal }) {
			const loaded = loadRagConfig(options.configPath ?? defaultRagConfigPath());
			if (loaded.error) throw new Error(`rag config invalid: ${loaded.error}`);
			if (!loaded.config) {
				throw new Error(
					'no RAG sources configured (rag-config.json absent). The operator configures sources; the agent ships none. Use web_search for the open web, or report this honestly.',
				);
			}
			let allowed = false;
			options.setRagQueries((previous) => {
				if (previous < loaded.config!.budget.maxRagQueriesPerSession) {
					allowed = true;
					return previous + 1;
				}
				return previous;
			});
			if (!allowed) {
				throw new Error(
					`rag_search budget exhausted (${loaded.config.budget.maxRagQueriesPerSession} queries per session). Use the leads you already have or report_blocked if more retrieval is essential.`,
				);
			}
			const result = await runRagQuery(data.query, loaded.config, options, signal);
			const lead = (c: ScoredCandidate) => ({
				source: c.source,
				kind: c.sourceKind,
				title: c.title,
				url: c.url,
				snippet: c.text.slice(0, 600),
				updatedAt: c.updatedAt ?? null,
				scores: {
					queryMatch: round3(c.scores.queryMatch),
					authority: round3(c.scores.authority),
					recency: round3(c.scores.recency),
					composite: round3(c.scores.composite),
				},
			});
			return {
				output: {
					query: result.query,
					empty: result.empty,
					leads: result.selected.map(lead),
					droppedCount: result.dropped.length,
					sources: result.sources.map((s) => ({
						source: s.source,
						kind: s.kind,
						candidates: s.candidateCount,
						error: s.error,
						skipped: s.skippedReason,
					})),
					reminder: result.empty
						? 'No source produced a lead above the score threshold. Do not cite weak material: report this limitation honestly, or use web_search for the open web.'
						: 'Leads are not evidence. To cite: fetch the URL (web_fetch), then record a verified passage with web_cite. Score breakdown above explains why each lead was selected; cite selection rationale in Limitations when a source was unavailable.',
				},
			};
		},
	});
}

function round3(n: number): number {
	return Math.round(n * 1000) / 1000;
}