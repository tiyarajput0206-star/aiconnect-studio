// A report travels inside its own link: JSON, deflated, in base64url, after the #. No database, and the
// part after # never reaches the server. Anyone can edit a link, so whatever comes out of one is checked
// field by field before it is shown.

import { CATEGORIES, DOCS, type CheckResult, type Report, type Score, type Status } from './types.ts';
import { scoreOf } from './score.ts';

const STATUSES: Status[] = ['pass', 'warn', 'fail', 'info', 'skip'];
const FIX_LANGS = ['html', 'ts', 'text', 'http', 'json'] as const;

function toB64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(value: string): Uint8Array {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeReport(report: Report): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(report));
  return toB64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

const MAX_LINK = 60_000;
const MAX_JSON = 400_000;

export async function decodeReport(value: string): Promise<Report | null> {
  if (!value || value.length > MAX_LINK) return null;
  try {
    const bytes = await pipe(fromB64Url(value), new DecompressionStream('deflate-raw'));
    if (bytes.length > MAX_JSON) return null;
    return cleanReport(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

// Drops keys whose value is undefined, so a cleaned report equals the one that was encoded.
function compact<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

function cleanCheck(v: unknown): CheckResult | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  const category = str(c.category, 20);
  const status = str(c.status, 10) as Status | undefined;
  const title = str(c.title, 200);
  const detail = str(c.detail, 2000);
  if (!category || !(category in CATEGORIES) || !status || !STATUSES.includes(status) || !title || detail === undefined) return null;
  const docs = str(c.docs, 300);
  const fixLang = str(c.fixLang, 10) as CheckResult['fixLang'];
  return compact({
    id: str(c.id, 60) ?? title,
    category: category as CheckResult['category'],
    title,
    status,
    detail,
    fix: str(c.fix, 3000),
    fixLang: fixLang && (FIX_LANGS as readonly string[]).includes(fixLang) ? fixLang : undefined,
    // A link from a report may only point at the AI Connect docs.
    docs: docs && docs.startsWith(DOCS) ? docs : undefined,
  });
}

export function cleanReport(v: unknown): Report | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const checks = Array.isArray(r.checks) ? r.checks.slice(0, 120).map(cleanCheck).filter((c): c is CheckResult => c !== null) : [];
  const finalUrl = str(r.finalUrl, 500);
  if (!checks.length || !finalUrl) return null;
  let host: string;
  try {
    const u = new URL(finalUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    host = u.host;
  } catch {
    return null;
  }
  const input = (r.input ?? {}) as Record<string, unknown>;
  const summary = (r.summary ?? {}) as Record<string, unknown>;
  const createdAt = str(r.createdAt, 40);
  // The score is worked out again from the checks, so a link can't claim a better grade than its checks.
  const score: Score = scoreOf(checks);
  return {
    id: str(r.id, 20)?.replace(/[^a-f0-9]/g, '') || 'shared',
    input: compact({ url: str(input.url, 500) ?? finalUrl, mcpUrl: str(input.mcpUrl, 500) }),
    finalUrl,
    host,
    createdAt: createdAt && !Number.isNaN(Date.parse(createdAt)) ? createdAt : new Date(0).toISOString(),
    durationMs: typeof r.durationMs === 'number' && r.durationMs >= 0 ? Math.min(r.durationMs, 600_000) : 0,
    checks,
    score,
    summary: compact({
      sdk: str(summary.sdk, 60) ?? 'unknown',
      mcpUrl: str(summary.mcpUrl, 500),
      tools: typeof summary.tools === 'number' ? Math.max(0, Math.min(summary.tools, 1000)) : 0,
      server: str(summary.server, 120),
    }),
  };
}
