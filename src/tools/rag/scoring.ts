/**
 * RAG scoring (decision R6) — the part that is NOT "look here, look there".
 *
 * Pure, deterministic, dependency-free functions. Every number is inspectable
 * and unit-tested. The model per candidate:
 *
 *   composite = w_q * queryMatch + w_a * authority + w_r * recency
 *
 * then greedy MMR selection under a threshold and a top-k budget:
 *
 *   pick argmax( lambda * composite - (1 - lambda) * maxSim(selected) )
 *
 * Semantic scoring (embeddings) and cross-encoder reranking are deliberately
 * NOT here in v0.1 (they bake in a provider); the interfaces below are where
 * a pluggable scorer slots in later without touching callers.
 */
import type { CandidateScores, RagCandidate, ScoredCandidate } from './types.ts';

/* ---------------- tokenization ---------------- */

const STOPWORDS = new Set([
	'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'for', 'of',
	'to', 'in', 'on', 'at', 'by', 'with', 'from', 'as', 'is', 'are', 'was',
	'were', 'be', 'been', 'being', 'it', 'its', 'this', 'that', 'these',
	'those', 'i', 'you', 'he', 'she', 'they', 'we', 'me', 'him', 'her',
	'them', 'us', 'my', 'your', 'his', 'their', 'our', 'do', 'does', 'did',
	'can', 'could', 'will', 'would', 'should', 'shall', 'may', 'might',
	'how', 'what', 'when', 'where', 'who', 'whom', 'which', 'why', 'not',
	'no', 'yes', 'so', 'if', 'than', 'too', 'very', 'just', 'about', 'into',
]);

/** Lowercase, split on non-alphanumerics, drop stopwords and 1-char tokens. */
export function tokenize(text: string): string[] {
	return text
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/* ---------------- query match ---------------- */

/**
 * Lexical relevance: fraction of query tokens present in the candidate,
 * with title matches weighted double and substring containment earning a
 * partial bonus. Uniform token weights in v0.1 (no hidden corpus); the
 * pluggable-scorer slot replaces this function's internals, not its callers.
 */
export function queryMatchScore(query: string, candidate: RagCandidate): number {
	const qTokens = [...new Set(tokenize(query))];
	if (qTokens.length === 0) return 0;
	const textTokens = new Set(tokenize(candidate.text));
	const titleTokens = new Set(tokenize(candidate.title));
	const textLower = candidate.text.toLowerCase();
	const titleLower = candidate.title.toLowerCase();

	let earned = 0;
	for (const token of qTokens) {
		if (titleTokens.has(token)) {
			earned += 2; // title matches count double
		} else if (textTokens.has(token)) {
			earned += 1;
		} else if (token.length >= 4 && (textLower.includes(token) || titleLower.includes(token))) {
			earned += 0.5; // substring containment: partial credit
		}
	}
	const maxEarn = qTokens.length * 2;
	return clamp01(earned / maxEarn);
}

/* ---------------- authority ---------------- */

/** Per-kind base trust (operator can override per source in config). */
export const KIND_BASE_TRUST: Record<RagCandidate['sourceKind'], number> = {
	context7: 0.85, // curated library documentation
	github: 0.65, // real code, but heterogeneous quality
	memory: 0.7, // project memory: trusted provenance, unknown freshness
	http: 0.5, // generic endpoints: lowest default
};

/** GitHub stars -> 0..1 trust modulation (log scale, saturates ~10k stars). */
export function starsTrust(stars: number | undefined): number | undefined {
	if (stars === undefined || stars < 0) return undefined;
	if (stars === 0) return 0;
	return clamp01(Math.log10(stars + 1) / 4); // 10k stars -> 1.0
}

/**
 * Authority = base trust modulated by source-supplied signals.
 * sourceTrust (0..1) modulates multiplicatively around the base:
 *   authority = base * (0.5 + 0.5 * sourceTrust)  when a signal exists,
 *   authority = base                                when it does not.
 * A source-verified flag adds a small bonus. Clamped 0..1.
 */
export function authorityScore(
	candidate: RagCandidate,
	baseTrust: number,
): number {
	let score = baseTrust;
	if (candidate.sourceTrust !== undefined) {
		score = baseTrust * (0.5 + 0.5 * clamp01(candidate.sourceTrust));
	}
	if (candidate.sourceVerified) score += 0.05;
	return clamp01(score);
}

/* ---------------- recency ---------------- */

/**
 * Exponential decay from the source's reported date; half-life configurable.
 * Unknown date = neutral 0.5 (absence of a date is not staleness).
 */
export function recencyScore(
	candidate: RagCandidate,
	nowMs: number,
	halfLifeDays = 180,
): number {
	if (!candidate.updatedAt) return 0.5;
	const t = Date.parse(candidate.updatedAt);
	if (!Number.isFinite(t)) return 0.5;
	const ageDays = Math.max(0, (nowMs - t) / 86_400_000);
	return clamp01(Math.pow(2, -ageDays / Math.max(1, halfLifeDays)));
}

/* ---------------- fusion ---------------- */

export interface FusionWeights {
	queryMatch: number;
	authority: number;
	recency: number;
}

export const DEFAULT_WEIGHTS: FusionWeights = { queryMatch: 0.5, authority: 0.3, recency: 0.2 };

export function fuseScores(
	queryMatch: number,
	authority: number,
	recency: number,
	weights: FusionWeights = DEFAULT_WEIGHTS,
): number {
	const total = weights.queryMatch + weights.authority + weights.recency;
	if (total <= 0) return 0;
	return clamp01(
		(weights.queryMatch * queryMatch + weights.authority * authority + weights.recency * recency) / total,
	);
}

/* ---------------- diversity ---------------- */

/** Token cosine similarity between two texts (cheap, no embeddings). */
export function tokenCosine(a: string, b: string): number {
	const ta = tokenize(a);
	const tb = tokenize(b);
	if (ta.length === 0 || tb.length === 0) return 0;
	const countsA = new Map<string, number>();
	for (const t of ta) countsA.set(t, (countsA.get(t) ?? 0) + 1);
	const countsB = new Map<string, number>();
	for (const t of tb) countsB.set(t, (countsB.get(t) ?? 0) + 1);
	let dot = 0;
	let na = 0;
	let nb = 0;
	const allTokens = new Set([...countsA.keys(), ...countsB.keys()]);
	for (const tok of allTokens) {
		const ca = countsA.get(tok) ?? 0;
		const cb = countsB.get(tok) ?? 0;
		dot += ca * cb;
		na += ca * ca;
		nb += cb * cb;
	}
	if (na === 0 || nb === 0) return 0;
	return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/* ---------------- selection ---------------- */

export interface SelectionOptions {
	topK: number;
	minScore: number;
	/** MMR lambda: 1 = pure score, 0 = pure diversity. */
	lambda: number;
	nowMs?: number;
	halfLifeDays?: number;
	weights?: FusionWeights;
	/** Per-source base trust overrides by source KIND. */
	baseTrustByKind?: Partial<Record<RagCandidate['sourceKind'], number>>;
}

/**
 * Score every candidate, then greedily select under threshold + MMR diversity
 * + top-k budget. Everything not selected carries an inspectable reason.
 */
export function scoreAndSelect(
	candidates: RagCandidate[],
	query: string,
	options: SelectionOptions,
): ScoredCandidate[] {
	const nowMs = options.nowMs ?? Date.now();
	const scored: ScoredCandidate[] = candidates.map((c) => {
		const baseTrust =
			options.baseTrustByKind?.[c.sourceKind] ?? KIND_BASE_TRUST[c.sourceKind];
		const queryMatch = queryMatchScore(query, c);
		const authority = authorityScore(c, baseTrust);
		const recency = recencyScore(c, nowMs, options.halfLifeDays ?? 180);
		const composite = fuseScores(queryMatch, authority, recency, options.weights);
		return {
			...c,
			scores: { queryMatch, authority, recency, composite },
			selected: false,
		};
	});

	const selected: ScoredCandidate[] = [];
	const rejected = new Set<ScoredCandidate>();
	const lambda = clamp01(options.lambda);

	// Greedy MMR: repeatedly pick the best above threshold, penalizing
	// similarity to already-selected candidates. Rejected candidates (below
	// threshold or duplicate-vetoed) are never reconsidered — no re-pick loops.
	while (selected.length < options.topK) {
		let best: ScoredCandidate | null = null;
		let bestMmr = -Infinity;
		let bestSim = 0;
		for (const c of scored) {
			if (c.selected || rejected.has(c)) continue;
			if (c.scores.composite < options.minScore) {
				if (!c.droppedReason) c.droppedReason = 'below-threshold';
				rejected.add(c);
				continue;
			}
			let maxSim = 0;
			for (const s of selected) {
				maxSim = Math.max(maxSim, tokenCosine(`${c.title} ${c.text}`, `${s.title} ${s.text}`));
			}
			const mmr = lambda * c.scores.composite - (1 - lambda) * maxSim;
			if (mmr > bestMmr) {
				bestMmr = mmr;
				best = c;
				bestSim = maxSim;
			}
		}
		if (!best) break;
		// Diversity veto: near-duplicate of an already-selected candidate.
		if (selected.length > 0 && bestSim > 0.9 && lambda < 1) {
			best.droppedReason = 'duplicate';
			rejected.add(best);
			continue;
		}
		best.selected = true;
		best.scores = { ...best.scores, mmrScore: bestMmr, maxSimilarity: bestSim };
		selected.push(best);
	}

	// Mark the rest honestly.
	for (const c of scored) {
		if (!c.selected && !c.droppedReason) c.droppedReason = 'budget';
	}
	return scored;
}

export function clamp01(n: number): number {
	return Math.max(0, Math.min(1, n));
}