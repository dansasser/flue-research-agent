/** Durable goal-loop state, keyed 'goal' in persistent state. */
export interface GoalState {
	/** working: loop active. done: completion declared. stuck: escalated to operator. */
	phase: 'working' | 'done' | 'stuck';
	/** Recheck cycles consumed (finish points where the loop sent the model back to work). */
	iteration: number;
	/** Consecutive check runs with an identical result signature. */
	noProgressStreak: number;
	/** Signature of the last recorded check run, for no-progress detection. */
	lastSignature: string | null;
	/** Evidence recorded by mark_task_complete. */
	evidence: string | null;
	/** Reason recorded by report_blocked. */
	reason: string | null;
}

/** One recorded run_checks result, keyed 'lastCheck' in persistent state. */
export interface LastCheck {
	/** Hash over check names, exit codes, and output tails. Identical => no progress. */
	signature: string;
	passed: boolean;
	ranAt: string;
	results: CheckResult[];
}

export interface CheckResult {
	name: string;
	exitCode: number;
	output: string;
}

export interface CheckSpec {
	name: string;
	command: string;
}

// ---------------------------------------------------------------------------
// Task graph (amendment 2, R10): a per-instance JSON DAG in persistent state.
// Flue's durable record log is the built-in ledger — every revision is
// atomically recorded with the write that made it.
// ---------------------------------------------------------------------------

/** Stored statuses. `ready` is derived (pending with all deps verified). */
export type NodeStatus = 'pending' | 'running' | 'verified' | 'blocked' | 'failed';

export interface TaskNode {
	id: string;
	title: string;
	status: NodeStatus;
	dependsOn: string[];
	attempts: number;
	evidence: string | null;
	reopenReason: string | null;
}

export interface TaskGraph {
	revision: number;
	goal: string;
	nodes: TaskNode[];
}

/** First-write graph: no plan yet. */
export const EMPTY_GRAPH: TaskGraph = { revision: 0, goal: '', nodes: [] };

/** The shape `update_plan` accepts from the model (no attempts — the loop owns those). */
export interface ProposedNode {
	id: string;
	title: string;
	status: NodeStatus;
	dependsOn?: string[];
	evidence?: string | null;
	reopenReason?: string | null;
}

export interface ProposedGraph {
	revision: number;
	goal: string;
	nodes: ProposedNode[];
}

/** Pending nodes whose dependencies are all verified. */
export function deriveReady(graph: TaskGraph): string[] {
	const verified = new Set(
		graph.nodes.filter((n) => n.status === 'verified').map((n) => n.id),
	);
	return graph.nodes
		.filter((n) => n.status === 'pending' && n.dependsOn.every((d) => verified.has(d)))
		.map((n) => n.id);
}

export function allNodesVerified(graph: TaskGraph): boolean {
	return graph.nodes.length > 0 && graph.nodes.every((n) => n.status === 'verified');
}

// ---------------------------------------------------------------------------
// Stage 3 (amendment 4): check auto-discovery cache + conventions brief.
// Both are persistent-state values; "never ran" is an explicit sentinel
// (state values are JSON and cannot be undefined/unset).
// ---------------------------------------------------------------------------

/** Discovery cache, keyed 'discoveredCheck'. command '' => nothing yet. */
export interface DiscoveredCheckState {
	/** The discovered check command (e.g. "npm test"); '' when none/unknown. */
	command: string;
	/** Human-readable provenance (e.g. "package.json scripts.test → npm test"). */
	source: string;
	/** sha256 prefix of package.json at discovery time ('' when absent). */
	manifestHash: string;
}

export const NO_DISCOVERY: DiscoveredCheckState = { command: '', source: '', manifestHash: '' };

/** Conventions brief, keyed 'conventionsBrief' (R14). */
export interface ConventionsBriefState {
	assembled: boolean;
	/** The bounded brief text recorded at assembly time. */
	text: string;
	at: string;
}

export const NO_BRIEF: ConventionsBriefState = { assembled: false, text: '', at: '' };
