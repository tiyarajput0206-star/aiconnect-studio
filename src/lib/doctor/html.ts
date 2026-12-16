// Reads what the Doctor needs from a page's HTML without a DOM: the AI Connect elements and their
// attributes, the scripts, the <link rel="mcp">, the CSP meta tag and the site key.

export interface Tag {
  name: string;
  attrs: Record<string, string>;
}

const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function decode(value: string): string {
  return value
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

export function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of source.matchAll(ATTR)) {
    const name = m[1].toLowerCase();
    if (!(name in attrs)) attrs[name] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

export function findTags(html: string, names: string[]): Tag[] {
  const pattern = new RegExp(`<(${names.join('|')})(\\s[^>]*)?>`, 'gi');
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  return [...clean.matchAll(pattern)].map((m) => ({ name: m[1].toLowerCase(), attrs: parseAttrs(m[2] ?? '') }));
}

export interface PageFacts {
  elements: Tag[];
  scripts: Tag[];
  sdkScripts: { src: string; kind: 'elements' | 'loader' | 'callback' | 'other'; version?: string; cdn: boolean }[];
  mcpLinks: string[];
  cspMeta?: string;
  siteKey?: string;
  siteKeyWhere?: string;
  devId?: string;
  signInCallback?: string;
  mcpAttr?: string;
  bundledHint: boolean;
}

const SDK_SCRIPT = /@tensorpass\/aiconnect-elements(?:@([^/]+))?\/dist\/(aiconnect-[a-z]+)\.js|\/(aiconnect-(?:elements|loader|callback))\.js/i;

export function pageFacts(html: string): PageFacts {
  const elements = findTags(html, ['aiconnect-chat', 'aiconnect-search']);
  const scripts = findTags(html, ['script']);
  const sdkScripts = scripts.flatMap((s) => {
    const src = s.attrs.src;
    if (!src) return [];
    const m = SDK_SCRIPT.exec(src);
    if (!m) return [];
    const file = (m[2] ?? m[3] ?? '').toLowerCase();
    const kind = file.endsWith('elements') ? 'elements' : file.endsWith('loader') ? 'loader' : file.endsWith('callback') ? 'callback' : 'other';
    return [{ src, kind: kind as 'elements' | 'loader' | 'callback' | 'other', version: m[1], cdn: /cdn\.jsdelivr\.net|unpkg\.com/.test(src) }];
  });
  const links = findTags(html, ['link']).filter((l) => (l.attrs.rel ?? '').toLowerCase().split(/\s+/).includes('mcp') && l.attrs.href);
  const meta = findTags(html, ['meta']).find((m) => (m.attrs['http-equiv'] ?? '').toLowerCase() === 'content-security-policy');

  let siteKey: string | undefined;
  let siteKeyWhere: string | undefined;
  for (const el of [...elements, ...scripts]) {
    const key = el.attrs['site-key'] ?? el.attrs['data-site-key'];
    if (key) { siteKey = key; siteKeyWhere = `<${el.name}> ${el.attrs['site-key'] ? 'site-key' : 'data-site-key'}`; break; }
  }
  if (!siteKey) {
    const m = /\btpk_[a-z0-9]{8,64}\b/i.exec(html);
    if (m) { siteKey = m[0]; siteKeyWhere = 'the page source'; }
  }
  const all = [...elements, ...sdkScripts.map((s) => scripts.find((t) => t.attrs.src === s.src)!).filter(Boolean)];
  const pick = (a: string, b?: string) => all.map((t) => t.attrs[a] ?? (b ? t.attrs[b] : undefined)).find(Boolean);

  return {
    elements,
    scripts,
    sdkScripts,
    mcpLinks: links.map((l) => l.attrs.href),
    cspMeta: meta?.attrs.content,
    siteKey,
    siteKeyWhere,
    devId: pick('dev-id', 'data-dev-id'),
    signInCallback: pick('sign-in-callback', 'data-sign-in-callback'),
    mcpAttr: elements.map((e) => e.attrs.mcp).find(Boolean),
    // A React or Next.js site bundles the SDK, so only traces of it show in the HTML.
    bundledHint: /aiconnect|tensorpass/i.test(html) && !elements.length && !sdkScripts.length,
  };
}

// The site key file at /.well-known/tensorpass-site.txt holds a line `tensorpass-key=<key>`.
export function keyInSiteFile(text: string, key: string): boolean {
  return text.split(/\r?\n/).some((line) => line.trim() === `tensorpass-key=${key}`);
}
