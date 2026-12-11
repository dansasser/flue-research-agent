/**
 * Evidence tools (decisions R2/R3): the research agent's claim/citation/gate/
 * report surface, backed by the evidence ledger held in Flue persistent state.
 *
 * Flow the tools enforce: web_fetch a lead -> cite a verified passage ->
 * declare material claims (verified citation or explicit unsupported flag) ->
 * check_evidence_gate -> write_report (markdown + JSON ledger sidecar).
 */
import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import fs from 'node:fs';
import path from 'node:path';
import { EvidenceLedger, EMPTY_LEDGER, type LedgerDoc } from './evidence-ledger.ts';

type StateSetter<T> = (value: T | ((previous: T) => T)) => void;

export interface EvidenceToolOptions {
	getLedger: () => LedgerDoc;
	setLedger: StateSetter<LedgerDoc>;
	workspace: string;
}

export const REPORT_FILENAME = 'report.md';
export const LEDGER_FILENAME = 'evidence-ledger.json';

export function createCiteTool(options: EvidenceToolOptions) {
	return defineTool({
		name: 'web_cite',
		description:
			'Cite a material claim to a fetched source: url + the exact supporting passage. The passage must appear in content previously fetched for that url (web_fetch); otherwise the citation is refused. Citations are the only path from search leads to report evidence.',
		input: v.object({
			url: v.pipe(v.string(), v.minLength(8)),
			claim: v.pipe(v.string(), v.minLength(3), v.maxLength(1000)),
			passage: v.pipe(v.string(), v.minLength(3), v.maxLength(4000)),
		}),
		run({ data }) {
			const ledger = EvidenceLedger.fromDoc(options.getLedger() ?? EMPTY_LEDGER);
			const citation = ledger.cite(data.url, data.claim, data.passage);
			options.setLedger(ledger.toDoc());
			return {
				output: {
					citationId: citation.id,
					url: citation.url,
					status: citation.status,
					reminder: 'Declare this citation against a material claim with declare_claim.',
				},
			};
		},
	});
}

export function createDeclareClaimTool(options: EvidenceToolOptions) {
	return defineTool({
		name: 'declare_claim',
		description:
			'Declare a material claim of the report. A claim is satisfied by at least one verified citation id, or by unsupported: true (an explicit honesty flag — the report will say the claim is unsupported). Zero-citation unflagged claims are refused.',
		input: v.object({
			text: v.pipe(v.string(), v.minLength(3), v.maxLength(2000)),
			citationIds: v.optional(v.array(v.string())),
			unsupported: v.optional(v.boolean()),
		}),
		run({ data }) {
			const ledger = EvidenceLedger.fromDoc(options.getLedger() ?? EMPTY_LEDGER);
			const claim = ledger.declareClaim(data.text, {
				citationIds: data.citationIds ?? [],
				unsupported: data.unsupported ?? false,
			});
			options.setLedger(ledger.toDoc());
			return {
				output: {
					claimId: claim.id,
					citationIds: claim.citationIds,
					unsupported: claim.unsupported,
				},
			};
		},
	});
}

export function createEvidenceGateTool(options: EvidenceToolOptions) {
	return defineTool({
		name: 'check_evidence_gate',
		description:
			'Check whether every material claim is satisfied (verified citations or explicit unsupported flags) and the ledger is internally consistent. Completion is refused unless this passes.',
		input: v.object({}),
		run() {
			const ledger = EvidenceLedger.fromDoc(options.getLedger() ?? EMPTY_LEDGER);
			const gate = ledger.gate();
			return { output: gate };
		},
	});
}

export interface WriteReportOptions {
	workspace: string;
	getLedger: () => LedgerDoc;
}

/** Write the markdown report + JSON ledger sidecar into the workspace (R3). */
export function writeReportFiles(options: WriteReportOptions, markdown: string): {
	reportPath: string;
	ledgerPath: string;
	counts: { citations: number; claims: number; unsupported: number };
} {
	const ledger = EvidenceLedger.fromDoc(options.getLedger() ?? EMPTY_LEDGER);
	const reportPath = path.join(options.workspace, REPORT_FILENAME);
	const ledgerPath = path.join(options.workspace, LEDGER_FILENAME);
	fs.mkdirSync(options.workspace, { recursive: true });
	fs.writeFileSync(reportPath, markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf8');
	fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger.serialize(), null, 2)}\n`, 'utf8');
	const doc = ledger.serialize() as { counts: { citations: number; claims: number; unsupported: number } };
	return { reportPath, ledgerPath, counts: doc.counts };
}

export function createWriteReportTool(options: EvidenceToolOptions) {
	return defineTool({
		name: 'write_report',
		description:
			'Write the research report (markdown, fixed sections: question, findings, citations, limitations) plus the JSON evidence-ledger sidecar into the workspace. Every material claim in the report must correspond to a declared claim in the ledger.',
		input: v.object({
			markdown: v.pipe(v.string(), v.minLength(20), v.maxLength(200_000)),
		}),
		run({ data }) {
			const written = writeReportFiles(
				{ workspace: options.workspace, getLedger: options.getLedger },
				data.markdown,
			);
			return {
				output: {
					reportPath: written.reportPath,
					ledgerPath: written.ledgerPath,
					counts: written.counts,
					reminder:
						'Completion still requires: every task node verified, the evidence gate passing, and (repo workspaces) git discipline.',
				},
			};
		},
	});
}