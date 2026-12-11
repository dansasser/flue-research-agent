import type {
	ProposedGraph,
	ProposedNode,
	TaskGraph,
	TaskNode,
} from '../shared/types.ts';

/**
 * Pure validation + application rules for task-graph updates. No framework
 * imports: unit-testable in isolation (A9 evidence), and the single place
 * where plan legality is decided.
 */

export const MAX_NODES = 64;

export interface RejectedUpdate {
	ok: false;
	errors: string[];
}

export interface AppliedUpdate {
	ok: true;
	graph: TaskGraph;
	readyIds: string[];
	reopened: string[];
	resetDependents: string[];
}

/** Legal status transitions, compared against the node's current status. */
const LEGAL_TRANSITIONS: Record<string, readonly string[]> = {
	pending: ['pending', 'running', 'blocked'],
	running: ['running', 'verified', 'blocked', 'failed'],
	blocked: ['blocked', 'running', 'pending', 'failed'],
	failed: ['failed', 'pending'],
	verified: ['verified', 'pending'], // verified -> pending is a reopen
};

function isAcyclic(nodes: Array<{ id: string; dependsOn: string[] }>): boolean {
	// Kahn's algorithm on the dependency graph.
	const indegree = new Map<string, number>();
	const dependents = new Map<string, string[]>();
	for (const n of nodes) {
		indegree.set(n.id, n.dependsOn.length);
		for (const d of n.dependsOn) {
			dependents.set(d, [...(dependents.get(d) ?? []), n.id]);
		}
	}
	const queue = nodes.filter((n) => (indegree.get(n.id) ?? 0) === 0).map((n) => n.id);
	let seen = 0;
	while (queue.length > 0) {
		const id = queue.shift() as string;
		seen += 1;
		for (const dep of dependents.get(id) ?? []) {
			const next = (indegree.get(dep) ?? 0) - 1;
			indegree.set(dep, next);
			if (next === 0) queue.push(dep);
		}
	}
	return seen === nodes.length;
}

/** Transitive dependents of `id` (nodes that directly or indirectly depend on it). */
export function transitiveDependents(id: string, nodes: TaskNode[]): Set<string> {
	const result = new Set<string>();
	const frontier = [id];
	while (frontier.length > 0) {
		const current = frontier.pop() as string;
		for (const n of nodes) {
			if (n.dependsOn.includes(current) && !result.has(n.id)) {
				result.add(n.id);
				frontier.push(n.id);
			}
		}
	}
	return result;
}

function deriveReadyIds(graph: TaskGraph): string[] {
	const verified = new Set(
		graph.nodes.filter((n) => n.status === 'verified').map((n) => n.id),
	);
	return graph.nodes
		.filter((n) => n.status === 'pending' && n.dependsOn.every((d) => verified.has(d)))
		.map((n) => n.id);
}

/**
 * Validates a proposed graph against the current one and returns the applied
 * result: revision bumped, attempts preserved by node id, reopen resets
 * applied. Never mutates the input.
 */
export function applyGraphUpdate(
	proposed: ProposedGraph,
	current: TaskGraph,
): RejectedUpdate | AppliedUpdate {
	const errors: string[] = [];

	// 1. Compare-and-swap on revision.
	if (proposed.revision !== current.revision) {
		return {
			ok: false,
			errors: [
				`stale revision: proposed ${proposed.revision}, current ${current.revision}. ` +
					'Re-read the plan and resubmit with the current revision.',
			],
		};
	}

	// 2. Goal.
	if (typeof proposed.goal !== 'string' || proposed.goal.trim().length === 0) {
		errors.push('goal must be a non-empty string.');
	}

	// 3. Node list basics.
	const nodes = proposed.nodes ?? [];
	if (nodes.length === 0) {
		errors.push('a plan needs at least one node (trivial tasks: one node).');
	}
	if (nodes.length > MAX_NODES) {
		errors.push(`too many nodes: ${nodes.length} (max ${MAX_NODES}).`);
	}
	const ids = new Set<string>();
	for (const n of nodes) {
		if (typeof n.id !== 'string' || n.id.trim().length === 0) {
			errors.push('every node needs a non-empty id.');
			continue;
		}
		if (ids.has(n.id)) errors.push(`duplicate node id: ${n.id}`);
		ids.add(n.id);
		if (typeof n.title !== 'string' || n.title.trim().length === 0) {
			errors.push(`node ${n.id}: title must be non-empty.`);
		}
		if (!LEGAL_TRANSITIONS[n.status]) {
			errors.push(`node ${n.id}: unknown status '${String(n.status)}'.`);
		}
	}
	if (errors.length > 0) return { ok: false, errors };

	// 4. Removals: only when nothing depends on the removed node. Checked
	// before dependency validation so the error names the real problem.
	for (const prev of current.nodes) {
		if (ids.has(prev.id)) continue;
		const dependedOnBy = nodes.filter((n) => (n.dependsOn ?? []).includes(prev.id));
		if (dependedOnBy.length > 0) {
			errors.push(
				`node ${prev.id} cannot be removed: ` +
					dependedOnBy.map((n) => n.id).join(', ') +
					' still depend(s) on it.',
			);
		}
	}
	if (errors.length > 0) return { ok: false, errors };

	// 5. Dependencies: known ids, no self-dependency, acyclic.
	for (const n of nodes) {
		const deps = n.dependsOn ?? [];
		if (new Set(deps).size !== deps.length) {
			errors.push(`node ${n.id}: duplicate entries in dependsOn.`);
		}
		for (const d of deps) {
			if (!ids.has(d)) errors.push(`node ${n.id}: dependsOn references unknown id '${d}'.`);
			if (d === n.id) errors.push(`node ${n.id}: cannot depend on itself.`);
		}
	}
	if (errors.length > 0) return { ok: false, errors };
	if (!isAcyclic(nodes.map((n) => ({ id: n.id, dependsOn: n.dependsOn ?? [] })))) {
		errors.push('the dependency graph must be acyclic (a cycle was found).');
		return { ok: false, errors };
	}

	// 6. Transitions + evidence + reopen rules.
	const currentById = new Map(current.nodes.map((n) => [n.id, n]));
	const reopened: string[] = [];
	const resultNodes: TaskNode[] = [];
	for (const n of nodes) {
		const prev = currentById.get(n.id);
		const deps = n.dependsOn ?? [];
		const attempts = prev ? prev.attempts : 0;
		if (prev === undefined) {
			// New nodes cannot start verified — work must be evidenced.
			if (n.status === 'verified') {
				errors.push(`node ${n.id}: new nodes cannot start as 'verified'.`);
				continue;
			}
			resultNodes.push({
				id: n.id,
				title: n.title,
				status: n.status,
				dependsOn: deps,
				attempts,
				evidence: null,
				reopenReason: null,
			});
			continue;
		}
		const legal = LEGAL_TRANSITIONS[prev.status] ?? [];
		if (!legal.includes(n.status)) {
			errors.push(
				`node ${n.id}: illegal transition ${prev.status} -> ${n.status} ` +
					`(legal: ${legal.join(', ')}).`,
			);
			continue;
		}
		// dependsOn is editable only while the node is not in flight.
		const depsChanged =
			JSON.stringify([...deps].sort()) !== JSON.stringify([...prev.dependsOn].sort());
		if (depsChanged && (prev.status === 'running' || prev.status === 'verified')) {
			errors.push(`node ${n.id}: dependsOn cannot change while ${prev.status}.`);
			continue;
		}
		// verified requires evidence (kept from previous if not re-supplied).
		let evidence =
			n.evidence !== undefined && n.evidence !== null ? n.evidence : prev.evidence;
		if (n.status === 'verified' && (!evidence || evidence.trim().length === 0)) {
			errors.push(`node ${n.id}: 'verified' requires non-empty evidence.`);
			continue;
		}
		// Reopen: verified -> pending requires a reason.
		let reopenReason = prev.reopenReason;
		if (prev.status === 'verified' && n.status === 'pending') {
			const reason = n.reopenReason;
			if (!reason || reason.trim().length === 0) {
				errors.push(`node ${n.id}: reopening a verified node requires a reopenReason.`);
				continue;
			}
			reopenReason = reason;
			evidence = null;
			reopened.push(n.id);
		}
		if (n.status === 'verified') reopenReason = null;
		resultNodes.push({
			id: n.id,
			title: n.title,
			status: n.status,
			dependsOn: deps,
			attempts,
			evidence,
			reopenReason,
		});
	}

	if (errors.length > 0) return { ok: false, errors };

	// 7. Reopen resets: transitive dependents go back to pending, evidence cleared.
	const resetIds = new Set<string>();
	for (const id of reopened) {
		for (const dep of transitiveDependents(id, resultNodes)) resetIds.add(dep);
	}
	for (const node of resultNodes) {
		if (resetIds.has(node.id) && node.status !== 'pending') {
			node.status = 'pending';
			node.evidence = null;
		}
	}

	const graph: TaskGraph = {
		revision: current.revision + 1,
		goal: proposed.goal.trim(),
		nodes: resultNodes,
	};
	return {
		ok: true,
		graph,
		readyIds: deriveReadyIds(graph),
		reopened,
		resetDependents: [...resetIds],
	};
}
