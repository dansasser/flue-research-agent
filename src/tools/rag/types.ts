/**
 * RAG workflow types (decision R6).
 *
 * A RAG candidate is a LEAD with metadata — never evidence. Evidence still
 * requires fetch-and-verify through the evidence ledger (R2). What RAG adds
 * is scored attention allocation: which leads deserve the agent's fetches.
 */

export type RagSourceKind = 'context7' | 'github' | 'memory' | 'http';

/** What one retrieval source emits. */
export interface RagCandidate {
	/** Stable id within one rag_search run. */
	id: string;
	/** Configured source name (e.g. "context7-docs"). */
	source: string;
	sourceKind: RagSourceKind;
	title: string;
	/** Canonical URL when the source provides one (the fetch-verify target). */
	url: string;
	/** The passage/snippet text that gets scored. */
	text: string;
	/** ISO date when the source reports freshness; undefined = unknown. */
	updatedAt?: string;
	/**
	 * Quality signals the SOURCE itself supplies, normalized to 0..1.
	 * Context7: trustScore/10; GitHub: stars heuristic; memory: whatever
	 * the orchestrator's endpoint reports. Optional — absence is neutral,
	 * never zero.
	 */
	sourceTrust?: number;
	/** Source-verified flag (e.g. Context7 `verified`). */
	sourceVerified?: boolean;
	metadata?: Record<string, string>;
}

/** Per-component scores; all 0..1, all inspectable. */
export interface CandidateScores {
	queryMatch: number;
	authority: number;
	recency: number;
	/** Weighted fusion of the three. */
	composite: number;
	/** MMR selection score (composite minus diversity penalty); selected items only. */
	mmrScore?: number;
	/** Similarity to the most similar already-selected candidate; selected items only. */
	maxSimilarity?: number;
}

export type DroppedReason = 'below-threshold' | 'duplicate' | 'budget';

export interface ScoredCandidate extends RagCandidate {
	scores: CandidateScores;
	selected: boolean;
	droppedReason?: DroppedReason;
}

/** One retrieval source's outcome in a run (honesty: nothing swallowed). */
export interface SourceReport {
	source: string;
	kind: RagSourceKind;
	candidateCount: number;
	error: string | null;
	/** Why a source was skipped without an error (disabled, unconfigured). */
	skippedReason: string | null;
}

export interface RagQueryResult {
	query: string;
	selected: ScoredCandidate[];
	dropped: ScoredCandidate[];
	sources: SourceReport[];
	/** True when nothing survived scoring — the agent must report this honestly. */
	empty: boolean;
}