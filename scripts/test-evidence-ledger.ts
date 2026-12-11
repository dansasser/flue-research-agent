// Validation: evidence ledger + citation gate (decision R2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EvidenceLedger } from '../src/tools/evidence-ledger.ts';

const CONTENT = 'The quick brown fox  jumps over the lazy dog.\nSecond line here.';

test('recordFetch stores digest + timestamp + length', () => {
	const ledger = new EvidenceLedger();
	const digest = ledger.recordFetch('https://example.com/a', CONTENT, '2026-12-11T00:00:00Z');
	assert.equal(digest, createHash('sha256').update(CONTENT).digest('hex'));
	const rec = ledger.getFetch('https://example.com/a');
	assert.equal(rec?.retrievedAt, '2026-12-11T00:00:00Z');
	assert.equal(rec?.contentLength, CONTENT.length);
});

test('cite verifies the passage against retrieved content (whitespace-insensitive)', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	const c = ledger.cite('https://example.com/a', 'fox jumps over dog', 'quick brown fox  jumps over the lazy dog');
	assert.equal(c.status, 'verified');
});

test('cite without a prior fetch is refused loudly', () => {
	const ledger = new EvidenceLedger();
	assert.throws(
		() => ledger.cite('https://example.com/never', 'claim', 'passage'),
		/no successful fetch recorded/,
	);
});

test('cite with a passage not in the content is refused (padding is a defect)', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	assert.throws(
		() => ledger.cite('https://example.com/a', 'fox flies', 'the fox flew to the moon'),
		/passage not found in retrieved content/,
	);
});

test('cite with empty passage is refused', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	assert.throws(() => ledger.cite('https://example.com/a', 'claim', '   '), /empty passage/);
});

test('declareClaim requires a citation or an explicit unsupported flag', () => {
	const ledger = new EvidenceLedger();
	assert.throws(() => ledger.declareClaim('unbacked claim'), /needs at least one verified citation/);
	assert.throws(() => ledger.declareClaim('bad id', { citationIds: ['nope'] }), /unknown citation id/);
	const flagged = ledger.declareClaim('we could not confirm this', { unsupported: true });
	assert.equal(flagged.unsupported, true);
});

test('gate passes when every material claim is verified or explicitly unsupported', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	const c = ledger.cite('https://example.com/a', 'fox jumps', 'brown fox  jumps');
	ledger.declareClaim('The fox jumps over the dog', { citationIds: [c.id] });
	ledger.declareClaim('Some unconfirmable thing', { unsupported: true });
	const gate = ledger.gate();
	assert.equal(gate.pass, true);
	assert.equal(gate.citationCount, 1);
	assert.equal(gate.claimCount, 2);
	assert.equal(gate.unsupportedCount, 1);
	assert.equal(gate.issues.length, 0);
});

test('gate fails a citation whose content was refetched after citing (digest mismatch)', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	const c = ledger.cite('https://example.com/a', 'fox jumps', 'brown fox  jumps');
	ledger.declareClaim('The fox jumps', { citationIds: [c.id] });
	// page changes under the citation: content refetched with different bytes
	ledger.recordFetch('https://example.com/a', 'entirely different content now');
	const gate = ledger.gate();
	assert.equal(gate.pass, false);
	assert.match(gate.issues[0]?.issue ?? '', /digest mismatch/);
});

test('gate requires at least one claim (empty ledger is not a pass)', () => {
	const ledger = new EvidenceLedger();
	assert.equal(ledger.gate().pass, false);
});

test('serialize emits the sidecar shape: digests + passages, no raw content', () => {
	const ledger = new EvidenceLedger();
	ledger.recordFetch('https://example.com/a', CONTENT);
	const c = ledger.cite('https://example.com/a', 'fox jumps', 'brown fox  jumps');
	ledger.declareClaim('The fox jumps', { citationIds: [c.id] });
	const doc = ledger.serialize() as {
		fetches: Array<Record<string, unknown>>;
		citations: Array<Record<string, unknown>>;
		counts: Record<string, number>;
	};
	assert.equal(doc.fetches.length, 1);
	assert.equal('content' in doc.fetches[0], false, 'sidecar must not carry raw page content');
	assert.equal(doc.citations.length, 1);
	assert.equal(doc.counts.citations, 1);
	assert.equal(doc.counts.claims, 1);
});