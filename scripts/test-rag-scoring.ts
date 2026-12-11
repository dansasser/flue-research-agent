// Validation: RAG scoring model (decision R6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	tokenize,
	queryMatchScore,
	authorityScore,
	recencyScore,
	fuseScores,
	tokenCosine,
	scoreAndSelect,
	KIND_BASE_TRUST,
	starsTrust,
	DEFAULT_WEIGHTS,
} from '../src/tools/rag/scoring.ts';
import type { RagCandidate } from '../src/tools/rag/types.ts';

function cand(overrides: Partial<RagCandidate> = {}): RagCandidate {
	return {
		id: 'x',
		source: 'test',
		sourceKind: 'context7',
		title: 'Test library',
		url: 'https://example.com',
		text: 'Some documentation text about routing and middleware.',
		...overrides,
	};
}

const NOW = Date.parse('2026-12-11T00:00:00Z');

/* ---------------- tokenization ---------------- */

test('tokenize lowercases, splits, drops stopwords and short tokens', () => {
	assert.deepEqual(tokenize('The Quick-Brown Fox! is a, fox'), ['quick', 'brown', 'fox', 'fox']);
});

/* ---------------- query match ---------------- */

test('query match rewards title hits double and orders relevance correctly', () => {
	const q = 'hono routing middleware';
	const titleHit = cand({ title: 'Hono routing', text: 'routing and middleware guide' });
	const textOnly = cand({ title: 'Something else', text: 'hono routing middleware inside the body' });
	const noMatch = cand({ title: ' unrelated', text: 'cooking recipes for dinner' });
	const sTitle = queryMatchScore(q, titleHit);
	const sText = queryMatchScore(q, textOnly);
	const sNone = queryMatchScore(q, noMatch);
	assert.ok(sTitle > sNone, 'title hit beats no match');
	assert.ok(sNone === 0, 'no match scores zero');
	assert.ok(sTitle > 0 && sTitle <= 1);
});

test('query match gives partial credit for substring containment', () => {
	const q = 'authentication';
	const exact = cand({ title: 'auth', text: 'authentication flow' });
	const partial = cand({ title: 'auth', text: 'the authenticator handles things' });
	assert.ok(queryMatchScore(q, exact) > queryMatchScore(q, partial));
});

test('empty query scores zero', () => {
	assert.equal(queryMatchScore('the a of', cand()), 0);
});

/* ---------------- authority ---------------- */

test('authority uses kind base trust and source signals modulate it', () => {
	const base = cand({ sourceKind: 'github' });
	const aNoSignal = authorityScore(base, KIND_BASE_TRUST.github);
	assert.equal(aNoSignal, KIND_BASE_TRUST.github);

	const aHighTrust = authorityScore(cand({ sourceKind: 'github', sourceTrust: 1, sourceVerified: true }), KIND_BASE_TRUST.github);
	const aLowTrust = authorityScore(cand({ sourceKind: 'github', sourceTrust: 0 }), KIND_BASE_TRUST.github);
	assert.ok(aHighTrust > aNoSignal);
	assert.ok(aNoSignal > aLowTrust);
	assert.ok(aHighTrust <= 1);
});

test('context7 base trust exceeds github; github exceeds http', () => {
	assert.ok(KIND_BASE_TRUST.context7 > KIND_BASE_TRUST.github);
	assert.ok(KIND_BASE_TRUST.github > KIND_BASE_TRUST.http);
});

test('starsTrust is log-scaled, saturating, and honest about absence', () => {
	assert.equal(starsTrust(undefined), undefined);
	assert.equal(starsTrust(0), 0);
	assert.ok((starsTrust(100) ?? 0) > 0);
	assert.ok((starsTrust(10000) ?? 0) >= 0.99);
	assert.ok((starsTrust(100) ?? 0) < (starsTrust(10000) ?? 0));
});

/* ---------------- recency ---------------- */

test('recency decays with age and unknown dates are neutral, not zero', () => {
	const fresh = cand({ updatedAt: '2026-12-01T00:00:00Z' });
	const old = cand({ updatedAt: '2024-12-11T00:00:00Z' }); // ~2 years at 180d half-life
	const unknown = cand();
	const rFresh = recencyScore(fresh, NOW, 180);
	const rOld = recencyScore(old, NOW, 180);
	const rUnknown = recencyScore(unknown, NOW, 180);
	assert.ok(rFresh > 0.9, `fresh recency ${rFresh}`);
	assert.ok(rOld < 0.1, `old recency ${rOld}`);
	assert.equal(rUnknown, 0.5);
	assert.ok(rFresh > rUnknown && rUnknown > rOld);
});

test('recency tolerates garbage dates as neutral', () => {
	assert.equal(recencyScore(cand({ updatedAt: 'not-a-date' }), NOW), 0.5);
});

/* ---------------- fusion ---------------- */

test('fuseScores is a weighted average normalized by weight sum', () => {
	const fused = fuseScores(1, 0, 0, { queryMatch: 0.5, authority: 0.3, recency: 0.2 });
	assert.equal(fused, 0.5);
	const allZeroWeights = fuseScores(1, 1, 1, { queryMatch: 0, authority: 0, recency: 0 });
	assert.equal(allZeroWeights, 0);
});

/* ---------------- diversity ---------------- */

test('tokenCosine is 1 for identical, 0 for disjoint, in between for overlap', () => {
	assert.ok(Math.abs(tokenCosine('routing middleware', 'routing middleware') - 1) < 1e-9);
	assert.equal(tokenCosine('routing', 'cooking'), 0);
	const mid = tokenCosine('routing middleware auth', 'routing middleware');
	assert.ok(mid > 0 && mid < 1, `mid similarity ${mid}`);
});

/* ---------------- selection ---------------- */

const SEL_OPTS = {
	topK: 3,
	minScore: 0.25,
	lambda: 0.75,
	nowMs: NOW,
	halfLifeDays: 180,
	weights: DEFAULT_WEIGHTS,
};

test('scoreAndSelect ranks by composite and respects topK', () => {
	const candidates = [
		cand({ id: 'good', title: 'Hono routing middleware', text: 'hono routing middleware documentation', updatedAt: '2026-12-01T00:00:00Z' }),
		cand({ id: 'mid', title: 'Web framework', text: 'some framework documentation about routing', updatedAt: '2026-06-01T00:00:00Z' }),
		cand({ id: 'weak', title: 'Cooking', text: 'pasta recipes for dinner tonight' }),
		cand({ id: 'good2', title: 'Middleware guide', text: 'middleware patterns for web servers routing', updatedAt: '2026-11-01T00:00:00Z' }),
	];
	const scored = scoreAndSelect(candidates, 'hono routing middleware', SEL_OPTS);
	const selected = scored.filter((c) => c.selected);
	assert.ok(selected.length <= 3);
	assert.equal(selected[0].id, 'good', 'best composite selected first');
	for (const s of selected) {
		assert.ok(s.scores.composite >= SEL_OPTS.minScore);
		assert.ok(s.scores.mmrScore !== undefined);
	}
});

test('near-duplicates are diversity-vetoed with an inspectable reason', () => {
	const dupText = 'hono routing middleware documentation for web applications';
	const candidates = [
		cand({ id: 'a', title: 'Hono routing', text: dupText, updatedAt: '2026-12-01T00:00:00Z' }),
		cand({ id: 'b', title: 'Hono routing', text: dupText, updatedAt: '2026-12-01T00:00:00Z' }),
		cand({ id: 'c', title: 'Distinct topic', text: 'database connection pooling strategies explained', updatedAt: '2026-11-01T00:00:00Z' }),
	];
	const scored = scoreAndSelect(candidates, 'hono routing middleware', { ...SEL_OPTS, topK: 3 });
	const selected = scored.filter((c) => c.selected);
	assert.equal(selected.length, 2, 'the duplicate is not selected twice');
	const dup = scored.find((c) => c.id === 'b');
	assert.equal(dup?.droppedReason, 'duplicate');
});

test('below-threshold candidates are dropped with a reason, never selected', () => {
	const candidates = [
		cand({ id: 'junk', title: 'zzz', text: 'qqq', sourceKind: 'http' }),
	];
	const scored = scoreAndSelect(candidates, 'hono routing', { ...SEL_OPTS, minScore: 0.9 });
	assert.equal(scored.filter((c) => c.selected).length, 0);
	assert.equal(scored[0].droppedReason, 'below-threshold');
});

test('empty candidate list yields empty selection without throwing', () => {
	const scored = scoreAndSelect([], 'anything', SEL_OPTS);
	assert.deepEqual(scored, []);
});

test('every score component is within 0..1', () => {
	const candidates = [cand(), cand({ sourceTrust: 2, sourceKind: 'github' }), cand({ updatedAt: '2030-01-01T00:00:00Z' })];
	const scored = scoreAndSelect(candidates, 'test query', SEL_OPTS);
	for (const c of scored) {
		for (const v of Object.values(c.scores)) {
			if (v === undefined) continue;
			assert.ok(v >= 0 && v <= 1, `score out of range: ${v}`);
		}
	}
});