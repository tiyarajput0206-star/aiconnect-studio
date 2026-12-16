import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanReport, decodeReport, encodeReport } from './share.ts';
import { scoreOf } from './score.ts';
import type { CheckResult, Report } from './types.ts';

const checks: CheckResult[] = [
  { id: 'page.reach', category: 'page', title: 'The page loads', status: 'pass', detail: 'HTTP 200 from https://shop.example/.' },
  { id: 'sec.connect.web', category: 'security', title: 'connect-src allows the web accounts', status: 'warn', detail: 'Blocked: https://plan.tensorpass.app.', fix: 'connect-src ... https://plan.tensorpass.app', fixLang: 'http', docs: 'https://github.com/tensorpass/aiconnect#content-security-policy' },
  { id: 'tools.addresses', category: 'tools', title: 'No address taken from the model', status: 'fail', detail: 'book.receiptWebhook — चाय ☕ unicode too' },
];

const report: Report = {
  id: 'a1b2c3d4e5f6',
  input: { url: 'shop.example' },
  finalUrl: 'https://shop.example/',
  host: 'shop.example',
  createdAt: '2026-12-16T10:00:00.000Z',
  durationMs: 2100,
  checks,
  score: scoreOf(checks),
  summary: { sdk: 'Web Components', mcpUrl: 'https://shop.example/api/mcp', tools: 4, server: 'shop 1.0.0' },
};

test('a report survives the trip through a link, and the link stays short', async () => {
  const code = await encodeReport(report);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeReport(code), report);
  const big = { ...report, checks: Array.from({ length: 30 }, (_, i) => ({ ...checks[i % 3], id: `c${i}` })) };
  assert.ok((await encodeReport(big)).length < 4000);
});

test('a broken or oversized link gives no report', async () => {
  assert.equal(await decodeReport('not a link'), null);
  assert.equal(await decodeReport(''), null);
  assert.equal(await decodeReport('A'.repeat(70_000)), null);
});

test('a forged link cannot claim a better grade than its checks', () => {
  const forged = cleanReport({ ...report, score: { value: 100, grade: 'A', counts: {} } });
  // One pass, one warning, one failure: 50, a D, whatever the link says.
  assert.equal(forged?.score.value, 50);
  assert.equal(forged?.score.grade, 'D');
});

test('a link cannot inject a foreign docs link, a bad status or a javascript: address', () => {
  const r = cleanReport({
    ...report,
    checks: [
      { ...checks[0], docs: 'javascript:alert(1)' },
      { ...checks[1], docs: 'https://evil.example/' },
      { ...checks[2], status: 'great' },
    ],
  });
  assert.equal(r?.checks.length, 2);
  assert.equal(r?.checks[0].docs, undefined);
  assert.equal(r?.checks[1].docs, undefined);
  assert.equal(cleanReport({ ...report, finalUrl: 'javascript:alert(1)' }), null);
  assert.equal(cleanReport({ checks: 'no' }), null);
});
