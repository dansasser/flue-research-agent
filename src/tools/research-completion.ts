/**
 * Research completion gate (decisions R2/R3 + the sibling's proven git gate).
 *
 * Completion is refused unless:
 *   - the task graph exists and every node is verified,
 *   - the evidence gate passes (every material claim verified or explicitly
 *     unsupported; ledger internally consistent),
 *   - a report file exists in the workspace (the R3 deliverable),
 *   - and, when the workspace is a git repo, git discipline holds: commits on
 *     an agent/* branch beyond the default branch, never uncommitted work on
 *     the default branch (reused from the sibling's goal-state).
 */
import fs from 'node:fs';
import path from 'node:path';
import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import { EvidenceLedger, EMPTY_LEDGER, type LedgerDoc } from './evidence-ledger.ts';
import { readLatest } from './goal-state.ts';
import { gitDisciplineRefusal, settlementChurnWarning } from './goal-state.ts';
import { REPORT_FILENAME } from './evidence-tools.ts';
import { allNodesVerified } from '../shared/types.ts';
import type { GoalState, TaskGraph } from '../shared/types.ts';

type StateSetter<T> = (value: T | ((previous: T) => T)) => void;

export interface ResearchCompletionSetters {
	setGoal: StateSetter<GoalState>;
	setTaskGraph: StateSetter<TaskGraph>;
	setLedger: StateSetter<LedgerDoc>;
}

export function createMarkResearchCompleteTool(setters: ResearchCompletionSetters) {
	return defineTool({
		name: 'mark_task_complete',
		description:
			"Record that the research goal is met and the task is complete. Refused unless: every task-graph node is verified; the evidence gate passes (every material claim backed by a verified citation or explicitly flagged unsupported); a report.md exists in the workspace; and, for git-repo workspaces, git discipline holds (agent/* branch with commits beyond the default branch). Provide evidence: what the report answers, the citation count, and the gate result.",
		input: v.object({
			evidence: v.pipe(
				v.string(),
				v.minLength(10, 'Evidence must be at least 10 characters.'),
				v.maxLength(4000, 'Evidence must be at most 4000 characters.'),
			),
		}),
		harness: true,
		async run({ data, harness, signal }) {
			const goal = readLatest<GoalState>(setters.setGoal);
			const graph = readLatest<TaskGraph>(setters.setTaskGraph);
			const ledgerDoc = readLatest<LedgerDoc>(setters.setLedger) ?? EMPTY_LEDGER;
			if (goal.phase === 'stuck') {
				throw new Error(
					'This task was already escalated as blocked. Do not declare completion; wait for the operator.',
				);
			}
			if (graph.nodes.length === 0) {
				throw new Error(
					'Refused: no task graph exists yet. Call update_plan first — even a trivial task gets one node — and verify it before declaring completion.',
				);
			}
			if (!allNodesVerified(graph)) {
				const unverified = graph.nodes
					.filter((n) => n.status !== 'verified')
					.map((n) => `${n.id} (${n.status})`)
					.join(', ');
				throw new Error(
					`Refused: task-graph nodes are not all verified: ${unverified}. Finish and verify them (with evidence) before declaring completion.`,
				);
			}
			const gate = EvidenceLedger.fromDoc(ledgerDoc).gate();
			if (!gate.pass) {
				throw new Error(
					`Refused: the evidence gate does not pass (${gate.issues.length} issue(s): ` +
						`${gate.issues.map((i) => i.issue).join('; ') || 'no material claims declared'}). ` +
						'Declare every material claim with a verified citation or an explicit unsupported flag, then re-check.',
				);
			}
			const workspace = (harness as { sandbox?: { cwd?: string } }).sandbox?.cwd;
			const reportPath = workspace ? path.join(workspace, REPORT_FILENAME) : '';
			if (!reportPath || !fs.existsSync(reportPath)) {
				throw new Error(
					`Refused: no report.md in the workspace. Write the report with write_report before declaring completion.`,
				);
			}
			let churnNote = '';
			if (workspace && fs.existsSync(path.join(workspace, '.git'))) {
				const refusal = await gitDisciplineRefusal(harness.sandbox, signal);
				if (refusal !== null) throw new Error(refusal);
				churnNote = await settlementChurnWarning(harness.sandbox, signal);
			}
			setters.setGoal((previous) => ({
				...previous,
				phase: 'done',
				evidence: data.evidence,
			}));
			return {
				output: {
					accepted: true,
					message:
						`Completion recorded. Report: ${reportPath}; citations: ${gate.citationCount}; ` +
						`claims: ${gate.claimCount} (${gate.unsupportedCount} explicitly unsupported). ` +
						'Summarize the research for the operator.' + churnNote,
				},
			};
		},
	});
}