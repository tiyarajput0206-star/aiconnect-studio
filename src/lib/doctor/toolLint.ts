// Checks MCP tools against the AI Connect tool design guide: the model reads only names, descriptions and
// schemas, every input is bounded, no tool takes an address from the model, and every tool says whether it
// only reads (tool approval treats an unannotated tool as one that changes data).

import type { CheckResult } from './types.ts';
import { DOCS } from './types.ts';

export interface ToolInfo {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean; openWorldHint?: boolean; title?: string };
}

type Schema = Record<string, unknown>;

const ADDRESS_NAME = /(^|_)(url|uri|href|endpoint|webhook|callback|redirect|link)(s)?($|_)/i;

// Every field path of a schema that has no upper bound.
export function unboundedFields(schema: Schema | undefined, path = ''): string[] {
  if (!schema || typeof schema !== 'object') return [];
  const out: string[] = [];
  const type = schema.type;
  const types = Array.isArray(type) ? type : [type];
  if (types.includes('string') && schema.maxLength === undefined && !Array.isArray(schema.enum) && schema.const === undefined && schema.format !== 'date' && schema.format !== 'date-time') {
    out.push(path || '(root)');
  }
  // zod's .int() writes the largest safe integer as the maximum, which bounds nothing.
  const max = (schema.maximum ?? schema.exclusiveMaximum) as number | undefined;
  if ((types.includes('number') || types.includes('integer')) && (max === undefined || max > 1_000_000) && !Array.isArray(schema.enum)) {
    if (/limit|count|size|page|max/i.test(path)) out.push(path);
  }
  if (types.includes('array')) {
    if (schema.maxItems === undefined) out.push(`${path || '(root)'}[]`);
    out.push(...unboundedFields(schema.items as Schema, `${path}[]`));
  }
  const props = schema.properties as Record<string, Schema> | undefined;
  if (props) for (const [k, v] of Object.entries(props)) out.push(...unboundedFields(v, path ? `${path}.${k}` : k));
  for (const key of ['anyOf', 'oneOf', 'allOf']) {
    const list = schema[key];
    if (Array.isArray(list)) list.forEach((s) => out.push(...unboundedFields(s as Schema, path)));
  }
  return [...new Set(out)];
}

export function addressFields(schema: Schema | undefined, path = ''): string[] {
  if (!schema || typeof schema !== 'object') return [];
  const out: string[] = [];
  const props = schema.properties as Record<string, Schema> | undefined;
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      const p = path ? `${path}.${k}` : k;
      // webhookUrl and webhook_url read the same.
      const words = k.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/-/g, '_').toLowerCase();
      if (ADDRESS_NAME.test(words) || v?.format === 'uri' || v?.format === 'url') out.push(p);
      out.push(...addressFields(v, p));
    }
  }
  if (schema.items) out.push(...addressFields(schema.items as Schema, `${path}[]`));
  return out;
}

const list = (items: string[], max = 6) => items.slice(0, max).join(', ') + (items.length > max ? ` and ${items.length - max} more` : '');

export function lintTools(tools: ToolInfo[]): CheckResult[] {
  const results: CheckResult[] = [];
  const base = { category: 'tools' as const, docs: `${DOCS}expose-your-sites-tools-over-mcp` };

  if (!tools.length) {
    return [{ ...base, id: 'tools.count', title: 'Tools', status: 'warn', detail: 'The server lists no tools, so the AI can only answer from what it already knows.' }];
  }
  results.push({
    ...base, id: 'tools.count', title: 'Number of tools',
    status: tools.length > 20 ? 'warn' : 'pass',
    detail: tools.length > 20
      ? `${tools.length} tools. Every tool's schema is sent with each question and counts against the visitor's plan; three to eight cover most sites.`
      : `${tools.length} tool${tools.length === 1 ? '' : 's'}: ${list(tools.map((t) => t.name), 10)}.`,
  });

  const noAnnotation = tools.filter((t) => t.annotations?.readOnlyHint === undefined);
  results.push({
    ...base, id: 'tools.readonly', title: 'Read only annotations',
    status: noAnnotation.length ? 'warn' : 'pass',
    detail: noAnnotation.length
      ? `${list(noAnnotation.map((t) => t.name))} ${noAnnotation.length === 1 ? 'has' : 'have'} no readOnlyHint. With tool approval on, the SDK treats such a tool as one that changes data and asks the visitor before each call.`
      : 'Every tool says whether it only reads.',
    fix: noAnnotation.length ? `annotations: { readOnlyHint: true, openWorldHint: false } // on searches, lists and lookups` : undefined,
    fixLang: 'ts',
  });

  const thin = tools.filter((t) => (t.description ?? '').trim().length < 30);
  results.push({
    ...base, id: 'tools.description', title: 'Descriptions the model can use',
    status: thin.length ? 'warn' : 'pass',
    detail: thin.length
      ? `${list(thin.map((t) => t.name))} ${thin.length === 1 ? 'has' : 'have'} a missing or very short description. The model reads only names, descriptions and schemas, so say what the tool does, which filters to send and what to do when nothing matches.`
      : 'Every tool explains what it does.',
  });

  const untitled = tools.filter((t) => !t.title && !t.annotations?.title);
  results.push({
    ...base, id: 'tools.title', title: 'Titles for the approval card',
    status: untitled.length ? 'info' : 'pass',
    detail: untitled.length ? `${list(untitled.map((t) => t.name))} ${untitled.length === 1 ? 'has' : 'have'} no title. The approval card shows the title to the visitor.` : 'Every tool has a title.',
  });

  const unbounded = tools.flatMap((t) => unboundedFields(t.inputSchema).map((f) => `${t.name}.${f}`));
  results.push({
    ...base, id: 'tools.bounds', title: 'Bounded inputs',
    status: unbounded.length ? 'warn' : 'pass',
    detail: unbounded.length
      ? `No upper bound on ${list(unbounded)}. Cap string lengths, list sizes and limits in the schema, since your server is reachable without the page.`
      : 'Every input has a cap or a fixed set of values.',
    fix: unbounded.length ? 'query: z.string().max(120).optional(),\nlimit: z.number().int().min(1).max(25).optional(),' : undefined,
    fixLang: 'ts',
  });

  const addresses = tools.flatMap((t) => addressFields(t.inputSchema).map((f) => `${t.name}.${f}`));
  results.push({
    ...base, id: 'tools.addresses', title: 'No address taken from the model',
    status: addresses.length ? 'fail' : 'pass',
    detail: addresses.length
      ? `${list(addresses)} look${addresses.length === 1 ? 's' : ''} like an address the model fills in. A parameter holding a URL, an endpoint or a webhook lets the model send data to any server. Take an identifier and build the address on your server.`
      : 'No tool takes a URL, endpoint or webhook from the model.',
  });

  const badNames = tools.filter((t) => !/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(t.name));
  results.push({
    ...base, id: 'tools.names', title: 'Names that say what the tool does',
    status: badNames.length ? 'info' : 'pass',
    detail: badNames.length
      ? `${list(badNames.map((t) => t.name))}: the guide suggests a verb and a noun in snake case, such as search_events or get_event.`
      : 'Every name is a verb and a noun in snake case.',
  });

  const risky = tools.filter((t) => t.annotations?.readOnlyHint === false && t.annotations?.destructiveHint === undefined);
  if (risky.length) {
    results.push({
      ...base, id: 'tools.destructive', title: 'Writing tools say what they change',
      status: 'info',
      detail: `${list(risky.map((t) => t.name))} change data but don't say whether they delete or overwrite (destructiveHint) or repeat safely (idempotentHint).`,
    });
  }
  return results;
}
