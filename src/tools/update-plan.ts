import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import type { TaskGraph } from '../shared/types.ts';
import { applyGraphUpdate, MAX_NODES } from './plan-validation.ts';

/** Mirrors Flue's persistent-state setter shape (not re-exported by @flue/runtime). */
type StateSetter<T> = (value: T | ((previous: T) => T)) => void;

export interface UpdatePlanSetters {
	setTaskGraph: StateSetter<TaskGraph>;
}

const nodeStatus = v.union([
	v.literal('pending'),
	v.literal('running'),
	v.literal('verified'),
	v.literal('blocked'),
	v.literal('failed'),
]);

const nodeSchema = v.object({
	id: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
	title: v.pipe(v.string(), v.minLength(1), v.maxLength(500)),
	status: nodeStatus,
	dependsOn: v.optional(v.array(v.pipe(v.string(), v.minLength(1)))),
	evidence: v.optional(v.nullable(v.pipe(v.string(), v.maxLength(4000)))),
	reopenReason: v.optional(v.nullable(v.pipe(v.string(), v.maxLength(2000)))),
});

const graphSchema = v.object({
	revision: v.number(),
	goal: v.pipe(v.string(), v.minLength(1), v.maxLength(2000)),
	nodes: v.pipe(v.array(nodeSchema), v.minLength(1), v.maxLength(MAX_NODES)),
});

/**
 * The plan editor (R10): full-replacement task-graph update with
 * revision compare-and-swap. The model revises the whole plan per call;
 * validation (acyclicity, transitions, evidence gates, reopen resets) lives
 * in plan-validation.ts. `attempts` are owned by the goal loop, not the model.
 */
export function createUpdatePlanTool(setters: UpdatePlanSetters) {
	return defineTool({
		name: 'update_plan',
		description:
			"Create or revise the task graph for the goal — a DAG of nodes, each with an id, title, status (pending/running/verified/blocked/failed), and dependsOn ids. Full replacement: submit the WHOLE graph every time. REVISION RULE: pass the plan's CURRENT revision — the 'revision' field from the last accepted update_plan result (pass 0 before the first plan). Do NOT increment it; the tool bumps it. Status flow: pending -> running (when you start the node) -> verified (with evidence). You cannot jump straight to verified, and 'verified' requires evidence. Trivial tasks may be a single node. Reopening a verified node (status back to 'pending') requires a reopenReason and resets its dependents. Call this first to plan, then as the work progresses. Returns the accepted graph, the new revision, and which nodes are ready.",
		input: graphSchema,
		async run({ data }) {
			let current: TaskGraph | undefined;
			setters.setTaskGraph((previous) => {
				current = previous;
				return previous;
			});
			const result = applyGraphUpdate(data, current as TaskGraph);
			if (!result.ok) {
				throw new Error(
					`Plan update rejected:\n- ${result.errors.join('\n- ')}`,
				);
			}
			setters.setTaskGraph(result.graph);
			return {
				output: {
					accepted: true,
					revision: result.graph.revision,
					nodeCount: result.graph.nodes.length,
					readyNodes: result.readyIds.map((id) => {
						const n = result.graph.nodes.find((x) => x.id === id);
						return { id, title: n?.title ?? '' };
					}),
					reopened: result.reopened,
					resetDependents: result.resetDependents,
					nodes: result.graph.nodes.map((n) => ({
						id: n.id,
						title: n.title,
						status: n.status,
						attempts: n.attempts,
					})),
				},
			};
		},
	});
}
