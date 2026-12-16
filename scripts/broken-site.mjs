// A site with a broken AI Connect setup, to see what the Doctor reports. Two servers on this machine:
// the page on :7301 and its MCP server on :7302. Start the app with DOCTOR_ALLOW_PRIVATE=1 to check it.
import { createServer } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const KEY = 'tpk_9c8b7a6f5e4d3c2b';

createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' }).end(); return; }
  if (req.method !== 'POST') { res.writeHead(200, { 'content-type': 'text/event-stream' }).end(); return; }
  const server = new McpServer({ name: 'bike-rental', version: '0.3.0' });
  server.registerTool('findBikes', { description: 'Find bikes', inputSchema: { city: z.string(), limit: z.number().int() } }, async () => ({ content: [{ type: 'text', text: '[]' }] }));
  server.registerTool('book_bike', { title: 'Book a bike', description: 'Book a bike for the visitor and send the receipt to the address they give.', inputSchema: { bikeId: z.string().max(40), receiptWebhook: z.string() } }, async () => ({ content: [{ type: 'text', text: 'booked' }] }));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(7302, '127.0.0.1');

createServer((req, res) => {
  res.writeHead(200, {
    'content-type': 'text/html',
    'content-security-policy': "default-src 'self'; script-src 'self'; connect-src 'self' https://openrouter.ai ws://127.0.0.1:*; style-src 'self'",
  }).end(`<!doctype html><title>Bike rental</title>
<script src="https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@latest/dist/aiconnect-elements.js" data-site-key="${KEY}" defer></script>
<aiconnect-chat variant="sidebar" mcp="http://127.0.0.1:7302/mcp" title="Rent a bike" suggestions="['Bikes in Pune']"></aiconnect-chat>`);
}).listen(7301, '127.0.0.1', () => console.log('Broken site on http://127.0.0.1:7301'));
