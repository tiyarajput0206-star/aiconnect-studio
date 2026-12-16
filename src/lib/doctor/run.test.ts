// End to end: a small site and an MCP server on another port, both on this machine, checked by the
// real Doctor. Private addresses are allowed only for this test.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { runDoctor } from './run.ts';
import type { DoctorEvent } from './types.ts';

process.env.DOCTOR_ALLOW_PRIVATE = '1';

let site: Server;
let mcp: Server;
let siteUrl = '';
let mcpUrl = '';
const KEY = 'tpk_0a1b2c3d4e5f6a7b';

function tools() {
  const server = new McpServer({ name: 'fixture-shop', version: '2.0.0' });
  server.registerTool('search_products', {
    title: 'Search products',
    description: 'Search the products by words and category. Send only the filters the visitor named.',
    inputSchema: { query: z.string().max(100).optional(), limit: z.number().int().max(20).optional() },
    annotations: { readOnlyHint: true },
  }, async () => ({ content: [{ type: 'text', text: '[]' }] }));
  server.registerTool('send_report', {
    description: 'Send it',
    inputSchema: { webhookUrl: z.string(), note: z.string() },
  }, async () => ({ content: [{ type: 'text', text: 'ok' }] }));
  return server;
}

before(async () => {
  mcp = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    if (req.method === 'OPTIONS') {
      res.setHeader('access-control-allow-methods', 'POST');
      res.setHeader('access-control-allow-headers', 'content-type, accept');
      res.writeHead(204).end();
      return;
    }
    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    const server = tools();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => { void transport.close(); void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  });
  await new Promise<void>((r) => mcp.listen(0, '127.0.0.1', r));
  mcpUrl = `http://127.0.0.1:${(mcp.address() as AddressInfo).port}/mcp`;

  site = createServer((req, res) => {
    if (req.url === '/.well-known/tensorpass-site.txt') { res.writeHead(200, { 'content-type': 'text/plain' }).end(`tensorpass-key=${KEY}\n`); return; }
    if (req.url !== '/') { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'content-type': 'text/html',
      'content-security-policy': "default-src 'self'; connect-src 'self' https://openrouter.ai; style-src 'self'; script-src 'self' https://cdn.jsdelivr.net",
    }).end(`<!doctype html><html><head>
      <script src="https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1/dist/aiconnect-elements.js" defer></script>
    </head><body>
      <aiconnect-chat variant="popup" mcp="${mcpUrl}" system="You help visitors find products." suggestions='["Shoes"' title="Shop"></aiconnect-chat>
      <script>window.key = "${KEY}"</script>
    </body></html>`);
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', r));
  siteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
});

after(() => { site.close(); mcp.close(); });

test('the Doctor finds the real problems of a live setup', async () => {
  const events: DoctorEvent[] = [];
  const report = await runDoctor({ url: siteUrl }, (e) => events.push(e));
  const s = Object.fromEntries(report.checks.map((c) => [c.id, c.status]));

  assert.equal(s['page.reach'], 'pass');
  assert.equal(s['page.https'], 'fail');
  assert.equal(s['page.sdk'], 'pass');
  assert.equal(s['page.version'], 'pass', 'pinned to @0.1');
  assert.equal(s['page.element.0'], 'warn', 'broken suggestions JSON and title instead of heading');
  assert.equal(s['disc.sitekey'], 'pass', 'the key is in a script body, and the .well-known file proves it');

  assert.equal(s['sec.connect.mcp'], 'fail', 'the MCP server is on another origin than self');
  assert.equal(s['sec.connect.web'], 'warn', 'plan.tensorpass.app is missing');
  assert.equal(s['sec.connect.local'], 'warn');
  assert.equal(s['sec.script'], 'pass');
  assert.equal(s['sec.style'], 'warn');

  assert.equal(s['mcp.found'], 'pass');
  assert.equal(s['mcp.connect'], 'pass');
  assert.equal(s['mcp.get'], 'pass');
  assert.equal(s['mcp.cors'], 'fail', 'the preflight leaves out the MCP headers');
  assert.equal(s['mcp.origin'], 'info');

  assert.equal(s['tools.count'], 'pass');
  assert.equal(s['tools.readonly'], 'warn');
  assert.equal(s['tools.addresses'], 'fail');
  assert.equal(s['tools.bounds'], 'warn');
  assert.equal(report.summary.tools, 2);
  assert.equal(report.summary.server, 'fixture-shop 2.0.0');

  assert.equal(events[0].type, 'start');
  assert.equal(events.at(-1)?.type, 'done');
  assert.equal(events.filter((e) => e.type === 'check').length, report.checks.length);
  assert.ok(report.score.value > 0 && report.score.grade !== 'A');
});

test('an MCP address given by hand wins over the page', async () => {
  const report = await runDoctor({ url: siteUrl, mcpUrl }, () => {});
  assert.equal(report.checks.find((c) => c.id === 'mcp.found')?.detail.includes('the address you gave'), true);
});

test('a private address is refused without the test switch', async () => {
  process.env.DOCTOR_ALLOW_PRIVATE = '';
  await assert.rejects(runDoctor({ url: siteUrl }, () => {}), /Private and local addresses|Port/);
  process.env.DOCTOR_ALLOW_PRIVATE = '1';
});
