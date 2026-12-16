// A small CSP reader: enough to answer "would this policy let the page reach X?" for the sources
// AI Connect needs. Follows the fallback rules of CSP Level 3 for the directives we read.

export type Policy = Map<string, string[]>;

export function parseCsp(header: string): Policy {
  const policy: Policy = new Map();
  for (const part of header.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens[0].toLowerCase();
    // The first occurrence of a directive wins.
    if (!policy.has(name)) policy.set(name, tokens.slice(1));
  }
  return policy;
}

// Several policies (headers and meta) all apply, so a request must pass each one.
export function parseAll(sources: string[]): Policy[] {
  return sources.filter(Boolean).flatMap((s) => s.split(',')).map(parseCsp).filter((p) => p.size > 0);
}

const FALLBACK: Record<string, string[]> = {
  'connect-src': ['connect-src', 'default-src'],
  'script-src-elem': ['script-src-elem', 'script-src', 'default-src'],
  'style-src-elem': ['style-src-elem', 'style-src', 'default-src'],
};

export function effective(policy: Policy, directive: string): string[] | undefined {
  for (const name of FALLBACK[directive] ?? [directive]) {
    const list = policy.get(name);
    if (list) return list;
  }
  return undefined;
}

function hostMatches(pattern: string, host: string): boolean {
  if (pattern === '*') return true;
  if (pattern.startsWith('*.')) return host.endsWith(pattern.slice(1)) && host !== pattern.slice(2);
  return pattern === host;
}

// Whether one source expression lets `target` through, on a page served from `self`.
export function sourceAllows(source: string, target: URL, self: URL): boolean {
  const s = source.toLowerCase();
  if (s === "'none'") return false;
  if (s === "'self'") {
    if (target.origin === self.origin) return true;
    // 'self' also covers the ws(s) and upgraded http(s) of the page's own host.
    const sameHost = target.host === self.host;
    return sameHost && ((self.protocol === 'http:' && target.protocol === 'https:') || target.protocol === (self.protocol === 'https:' ? 'wss:' : 'ws:'));
  }
  if (s.startsWith("'")) return false;
  if (s === '*') return !['data:', 'blob:', 'filesystem:'].includes(target.protocol);
  if (/^[a-z][a-z0-9+.-]*:$/.test(s)) {
    if (s === target.protocol) return true;
    return s === 'http:' && target.protocol === 'https:' || s === 'ws:' && target.protocol === 'wss:';
  }
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/:]+)(?::(\d+|\*))?(\/.*)?$/.exec(s);
  if (!m) return false;
  const [, scheme, host, port, path] = m;
  if (scheme) {
    const okScheme = scheme === target.protocol.slice(0, -1)
      || (scheme === 'http' && target.protocol === 'https:') || (scheme === 'ws' && target.protocol === 'wss:');
    if (!okScheme) return false;
  } else if (!['http:', 'https:', 'ws:', 'wss:'].includes(target.protocol) || (self.protocol === 'https:' && target.protocol === 'http:')) {
    return false;
  }
  if (!hostMatches(host, target.hostname)) return false;
  const defaultPort = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443' }[target.protocol] ?? '';
  const targetPort = target.port || defaultPort;
  if (port === '*') { /* any port */ } else if (port) { if (port !== targetPort) return false; } else if (targetPort !== defaultPort) return false;
  if (path && path !== '/') {
    return path.endsWith('/') ? target.pathname.startsWith(path) : target.pathname === path;
  }
  return true;
}

// true: allowed by every policy. A policy without the directive (or its fallbacks) allows it.
export function allows(policies: Policy[], directive: string, target: URL, self: URL): boolean {
  return policies.every((p) => {
    const list = effective(p, directive);
    return !list || list.some((src) => sourceAllows(src, target, self));
  });
}

export function hasKeyword(policies: Policy[], directive: string, keyword: string): boolean {
  return policies.every((p) => {
    const list = effective(p, directive);
    if (!list) return true;
    // A nonce or hash turns 'unsafe-inline' off in CSP Level 2 and later.
    if (keyword === "'unsafe-inline'" && list.some((s) => /^'(nonce|sha256|sha384|sha512)-/.test(s))) return false;
    return list.includes(keyword);
  });
}

export const LOCAL_PORTS = Array.from({ length: 10 }, (_, i) => 47760 + i);
export const LOCAL_SOURCES = LOCAL_PORTS.map((p) => `ws://127.0.0.1:${p}`);

export function wildcardLoopback(policies: Policy[]): boolean {
  return policies.some((p) => (effective(p, 'connect-src') ?? []).some((s) => /^wss?:\/\/(127\.0\.0\.1|localhost):\*$/i.test(s)));
}
