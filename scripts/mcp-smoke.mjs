// Calls the demo MCP server like the SDK does: list the tools, then search and read a tea.
// Run with the app started: node scripts/mcp-smoke.mjs http://localhost:3000/api/mcp
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = new URL(process.argv[2] ?? 'http://localhost:3000/api/mcp');
const client = new Client({ name: 'smoke', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(url));

const { tools } = await client.listTools();
console.log('tools:', tools.map((t) => `${t.name}${t.annotations?.readOnlyHint ? ' (read only)' : ''}`).join(', '));

const found = await client.callTool({ name: 'search_teas', arguments: { query: 'calm', caffeine: 'none' } });
const teas = JSON.parse(found.content[0].text);
console.log('search calm, no caffeine:', teas.map((t) => `${t.name} ₹${t.priceInr}`).join(', '));

const one = await client.callTool({ name: 'get_tea', arguments: { slug: teas[0].slug } });
console.log('get_tea:', JSON.parse(one.content[0].text).brew);

const missing = await client.callTool({ name: 'get_tea', arguments: { slug: 'nope' } });
console.log('missing tea is an error:', missing.isError === true);

await client.close();
