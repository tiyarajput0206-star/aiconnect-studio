import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allows, hasKeyword, parseAll, sourceAllows, wildcardLoopback, LOCAL_SOURCES } from './csp.ts';
import { keyInSiteFile, pageFacts } from './html.ts';
import { checkUrl, isPrivateAddress } from './safeFetch.ts';
import { scoreOf } from './score.ts';
import { addressFields, lintTools, unboundedFields } from './toolLint.ts';
import type { CheckResult } from './types.ts';

const self = new URL('https://shop.example/');

test('CSP: self, schemes, hosts, wildcards, ports and paths', () => {
  assert.ok(sourceAllows("'self'", new URL('https://shop.example/api/mcp'), self));
  assert.ok(!sourceAllows("'self'", new URL('https://tools.example/mcp'), self));
  assert.ok(sourceAllows("'self'", new URL('wss://shop.example/ws'), self));
  assert.ok(sourceAllows('https:', new URL('https://openrouter.ai/x'), self));
  assert.ok(sourceAllows('*.tensorpass.app', new URL('https://plan.tensorpass.app/'), self));
  assert.ok(!sourceAllows('*.tensorpass.app', new URL('https://tensorpass.app/'), self));
  assert.ok(sourceAllows('ws://127.0.0.1:47761', new URL('ws://127.0.0.1:47761'), self));
  assert.ok(!sourceAllows('ws://127.0.0.1:47761', new URL('ws://127.0.0.1:47762'), self));
  assert.ok(sourceAllows('https://cdn.jsdelivr.net/npm/', new URL('https://cdn.jsdelivr.net/npm/x.js'), self));
  assert.ok(!sourceAllows('https://cdn.jsdelivr.net/gh/', new URL('https://cdn.jsdelivr.net/npm/x.js'), self));
  assert.ok(!sourceAllows("'none'", new URL('https://shop.example/'), self));
});

test('CSP: connect-src falls back to default-src, and every policy must allow', () => {
  const policies = parseAll(["default-src 'self'; style-src 'self' 'unsafe-inline'", 'connect-src https://openrouter.ai']);
  assert.equal(policies.length, 2);
  assert.ok(!allows(policies, 'connect-src', new URL('https://openrouter.ai/'), self), 'the first policy has only self');
  assert.ok(allows(parseAll(["default-src 'self'"]), 'connect-src', new URL('https://shop.example/mcp'), self));
  assert.ok(allows(parseAll(['img-src *']), 'connect-src', new URL('https://any.example/'), self), 'no directive, no limit');
});

test("CSP: a nonce turns 'unsafe-inline' off", () => {
  assert.ok(hasKeyword(parseAll(["style-src 'self' 'unsafe-inline'"]), 'style-src-elem', "'unsafe-inline'"));
  assert.ok(!hasKeyword(parseAll(["style-src 'unsafe-inline' 'nonce-abc'"]), 'style-src-elem', "'unsafe-inline'"));
  assert.ok(wildcardLoopback(parseAll(['connect-src ws://127.0.0.1:*'])));
  assert.equal(LOCAL_SOURCES.length, 10);
});

test('HTML: finds the elements, the script version, the site key and rel=mcp', () => {
  const html = `<html><head>
    <!-- <aiconnect-chat variant="ghost"></aiconnect-chat> -->
    <script src="https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1/dist/aiconnect-elements.js" data-site-key="tpk_3f9a8c1e7b2d4a6f" data-sign-in-callback="/cb.html" defer></script>
    <link rel="mcp" href="/mcp/server-card">
    <meta http-equiv="Content-Security-Policy" content="connect-src 'self'">
  </head><body>
    <aiconnect-chat variant="panel" mcp="/api/mcp" system="Help &quot;visitors&quot;" suggestions='["A","B"]'></aiconnect-chat>
  </body></html>`;
  const f = pageFacts(html);
  assert.equal(f.elements.length, 1, 'the commented element is ignored');
  assert.equal(f.elements[0].attrs.system, 'Help "visitors"');
  assert.equal(f.sdkScripts[0].version, '0.1');
  assert.equal(f.sdkScripts[0].kind, 'elements');
  assert.equal(f.siteKey, 'tpk_3f9a8c1e7b2d4a6f');
  assert.equal(f.signInCallback, '/cb.html');
  assert.deepEqual(f.mcpLinks, ['/mcp/server-card']);
  assert.equal(f.cspMeta, "connect-src 'self'");
  assert.equal(f.mcpAttr, '/api/mcp');
  assert.ok(keyInSiteFile('# comment\ntensorpass-key=tpk_3f9a8c1e7b2d4a6f\n', 'tpk_3f9a8c1e7b2d4a6f'));
  assert.ok(!keyInSiteFile('tensorpass-key=tpk_other', 'tpk_3f9a8c1e7b2d4a6f'));
});

test('SSRF guard: private, loopback, link local and mapped addresses are refused', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
    assert.ok(isPrivateAddress(ip), ip);
  }
  for (const ip of ['8.8.8.8', '104.16.0.1', '2606:4700::1111']) assert.ok(!isPrivateAddress(ip), ip);
  assert.throws(() => checkUrl('file:///etc/passwd'));
  assert.throws(() => checkUrl('http://localhost:3000/'));
  assert.throws(() => checkUrl('http://169.254.169.254/latest/meta-data/'));
  assert.throws(() => checkUrl('https://example.com:22/'));
  assert.throws(() => checkUrl('https://user:pass@example.com/'));
  assert.equal(checkUrl('https://example.com/').host, 'example.com');
});

test('tool lint: bounds, addresses, annotations and names', () => {
  assert.deepEqual(unboundedFields({ type: 'object', properties: { q: { type: 'string' }, kind: { type: 'string', enum: ['a'] }, limit: { type: 'integer' }, tags: { type: 'array', items: { type: 'string', maxLength: 20 } } } }), ['q', 'limit', 'tags[]']);
  assert.deepEqual(unboundedFields({ type: 'object', properties: { limit: { type: 'integer', maximum: 9007199254740991 }, page: { type: 'integer', maximum: 50 } } }), ['limit']);
  assert.deepEqual(addressFields({ type: 'object', properties: { webhook_url: { type: 'string' }, callbackUrl: { type: 'string' }, site: { type: 'string', format: 'uri' }, name: { type: 'string' }, urlencoded: { type: 'string' } } }), ['webhook_url', 'callbackUrl', 'site']);
  const results = lintTools([
    { name: 'search_events', title: 'Search events', description: 'Search the events by city and date. Leave out a filter the visitor did not name.', inputSchema: { type: 'object', properties: { city: { type: 'string', maxLength: 80 } } }, annotations: { readOnlyHint: true } },
    { name: 'Notify', description: 'Ping', inputSchema: { type: 'object', properties: { callback: { type: 'string' } } } },
  ]);
  const by = Object.fromEntries(results.map((r) => [r.id, r.status]));
  assert.equal(by['tools.readonly'], 'warn');
  assert.equal(by['tools.addresses'], 'fail');
  assert.equal(by['tools.bounds'], 'warn');
  assert.equal(by['tools.description'], 'warn');
  assert.equal(by['tools.names'], 'info');
  assert.equal(lintTools([])[0].status, 'warn');
});

test('score: warnings count half, a failure caps the grade at C', () => {
  const c = (status: CheckResult['status']): CheckResult => ({ id: Math.random().toString(), category: 'page', title: '', detail: '', status });
  assert.deepEqual(scoreOf([c('pass'), c('pass'), c('info')]).value, 100);
  assert.equal(scoreOf([c('pass'), c('warn')]).value, 75);
  const capped = scoreOf([...Array(19).fill(0).map(() => c('pass')), c('fail')]);
  assert.equal(capped.value, 95);
  assert.equal(capped.grade, 'C');
});
