// The demo shop's MCP server. The preview chat (and any page that points `mcp` here) reads its tools.
// Stateless: a new server and transport per request, as the AI Connect MCP guide asks.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { CAFFEINE, TEA_TYPES, getTea, productUrl, searchTeas } from '@/lib/teaCatalog';

const MAX_BODY = 64 * 1024;
const PER_MINUTE = 60;
const hits = new Map<string, { count: number; reset: number }>();

// Rough limit per address. Good enough for a demo on one instance.
function limited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + 60_000 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > PER_MINUTE;
}

const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });

function teaServer(): McpServer {
  const server = new McpServer({ name: 'leaf-and-kettle', version: '1.0.0' });

  server.registerTool('search_teas', {
    title: 'Search teas',
    description: 'Search the tea catalog. Send only the filters the visitor asked for. '
      + 'query matches name, taste notes, origin and brewing. Returns up to 12 teas with slug, price and page url. '
      + 'If nothing matches, drop a filter and search again.',
    inputSchema: {
      query: z.string().max(120).optional().describe('Words the visitor used, such as "calm evening" or "spicy".'),
      type: z.enum(TEA_TYPES).optional().describe('Kind of tea. Call list_tea_types to see what each means.'),
      caffeine: z.enum(CAFFEINE).optional().describe('none for bedtime, high for a strong morning cup.'),
      maxPriceInr: z.number().int().min(1).max(10000).optional().describe('Highest price in rupees.'),
      inStockOnly: z.boolean().optional().describe('true to hide teas that are sold out.'),
      limit: z.number().int().min(1).max(12).optional(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async (args) => text(searchTeas(args)));

  server.registerTool('get_tea', {
    title: 'Read a tea',
    description: 'Full details of one tea by its slug from search_teas: origin, brewing, stock and page url.',
    inputSchema: { slug: z.string().max(80) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async ({ slug }) => {
    const tea = getTea(slug);
    if (!tea) return { isError: true, content: [{ type: 'text' as const, text: `No tea with slug ${slug}.` }] };
    return text({ ...tea, url: productUrl(tea.slug) });
  });

  server.registerTool('list_tea_types', {
    title: 'List tea types',
    description: 'The tea types and caffeine levels the catalog uses, with what each means.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => text({
    types: {
      black: 'Fully oxidised, strong, often taken with milk.',
      green: 'Not oxidised, fresh and grassy.',
      oolong: 'Partly oxidised, between green and black.',
      white: 'Young buds, very delicate.',
      herbal: 'No tea leaf, so no caffeine.',
      chai: 'Black tea with Indian spices, brewed with milk.',
    },
    caffeine: CAFFEINE,
  }));

  return server;
}

export async function POST(request: Request): Promise<Response> {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (limited(ip)) {
    return Response.json({ jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests, try again in a minute.' }, id: null }, { status: 429 });
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) {
    return Response.json({ jsonrpc: '2.0', error: { code: -32600, message: 'Request too large.' }, id: null }, { status: 413 });
  }
  const server = teaServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(request);
}

const notAllowed = () => new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
export const GET = notAllowed;
export const DELETE = notAllowed;
