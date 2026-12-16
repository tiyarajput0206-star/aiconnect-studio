// Runs every check against a live site, in order, and reports each one as soon as it is known.
// Nothing here calls a tool: the Doctor only reads the page, the well known files and the tool list.

import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { LOCAL_SOURCES, allows, hasKeyword, parseAll, wildcardLoopback } from './csp.ts';
import { keyInSiteFile, pageFacts, type PageFacts } from './html.ts';
import { BlockedTarget, mcpFetch, rawFetch, safeFetch, type SafeResponse } from './safeFetch.ts';
import { scoreOf } from './score.ts';
import { lintTools, type ToolInfo } from './toolLint.ts';
import { DOCS, type CheckResult, type DoctorEvent, type DoctorInput, type Report } from './types.ts';

type Emit = (event: DoctorEvent) => void;

const VARIANTS = ['panel', 'popup', 'inline', 'page'];
const APPROVAL_MODES = ['', 'ask', 'auto', 'trust'];

export function normalizeUrl(raw: string): string {
  const value = raw.trim();
  if (!value) throw new BlockedTarget('Type the address of a page.');
  return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).toString();
}

function initializeBody() {
  return JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aiconnect-doctor', version: '1.0.0' } },
  });
}

const MCP_HEADERS = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

async function postInitialize(url: URL, origin?: string) {
  const response = await rawFetch(url, {
    method: 'POST',
    headers: { ...MCP_HEADERS, ...(origin ? { origin } : {}) },
    body: initializeBody(),
  }, 10000);
  const text = (await response.text()).slice(0, 20000);
  return { status: response.status, headers: response.headers, looksMcp: /"jsonrpc"\s*:\s*"2\.0"/.test(text) && /"(result|error)"/.test(text) };
}

async function latestElementsVersion(): Promise<string | undefined> {
  try {
    const r = await safeFetch('https://registry.npmjs.org/@tensorpass/aiconnect-elements/latest', { headers: { accept: 'application/json' } }, 200_000);
    return (JSON.parse(r.text) as { version?: string }).version;
  } catch {
    return undefined;
  }
}

function semverLess(a: string, b: string): boolean {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}

const errorText = (e: unknown) => (e instanceof Error ? (e.cause instanceof Error ? `${e.message} (${e.cause.message})` : e.message) : String(e));

export async function runDoctor(input: DoctorInput, emit: Emit): Promise<Report> {
  const started = Date.now();
  const checks: CheckResult[] = [];
  const add = (check: CheckResult) => { checks.push(check); emit({ type: 'check', check }); };
  const step = (label: string) => emit({ type: 'step', label });
  let tools: ToolInfo[] = [];
  let serverName: string | undefined;
  let mcpFoundAt: string | undefined;

  const url = normalizeUrl(input.url);
  let finalUrl = url;
  emit({ type: 'start', url });

  // 1. The page
  step('Loading the page');
  let page: SafeResponse;
  try {
    page = await safeFetch(url, { headers: { accept: 'text/html,application/xhtml+xml' } });
  } catch (e) {
    if (e instanceof BlockedTarget) throw e;
    add({ id: 'page.reach', category: 'page', title: 'The page loads', status: 'fail', detail: `The page could not be loaded: ${errorText(e)}` });
    return finish();
  }
  const pageUrl = new URL(page.url);
  finalUrl = page.url;
  const origin = pageUrl.origin;
  add({
    id: 'page.reach', category: 'page', title: 'The page loads',
    status: page.status >= 200 && page.status < 300 ? 'pass' : 'fail',
    detail: page.status < 300 ? `HTTP ${page.status} from ${page.url}${page.truncated ? ' (only the first 2 MB were read)' : ''}.` : `The page answered HTTP ${page.status}.`,
  });
  add({
    id: 'page.https', category: 'page', title: 'Served over HTTPS',
    status: pageUrl.protocol === 'https:' ? 'pass' : 'fail',
    detail: pageUrl.protocol === 'https:' ? 'The page is served over HTTPS.' : 'The page is served over plain HTTP. Sign in popups and site keys need https://<domain>.',
  });

  const facts: PageFacts = pageFacts(page.text);
  const sdkFound = facts.elements.length > 0 || facts.sdkScripts.length > 0;
  add({
    id: 'page.sdk', category: 'page', title: 'AI Connect on the page',
    status: sdkFound ? 'pass' : facts.bundledHint || input.mcpUrl ? 'info' : 'warn',
    detail: sdkFound
      ? [
        facts.elements.length ? `${facts.elements.length} element${facts.elements.length === 1 ? '' : 's'}: ${facts.elements.map((e) => `<${e.name}${e.attrs.variant ? ` variant="${e.attrs.variant}"` : ''}>`).join(', ')}.` : '',
        facts.sdkScripts.length ? `Script: ${facts.sdkScripts.map((s) => s.src).join(', ')}.` : '',
      ].filter(Boolean).join(' ')
      : facts.bundledHint
        ? 'The HTML mentions AI Connect but has no Web Components, which is normal for a React or Next.js site that bundles the SDK. The checks below still run.'
        : 'No <aiconnect-chat>, <aiconnect-search> or AI Connect script in the HTML. A site that bundles the SDK in React shows none either; the checks below still run.',
    fix: sdkFound || facts.bundledHint ? undefined : '<script src="https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1/dist/aiconnect-elements.js" defer></script>\n<aiconnect-chat variant="popup" mcp="/api/mcp" system="You answer questions about this site."></aiconnect-chat>',
    fixLang: 'html',
    docs: `${DOCS}add-it-to-your-site`,
  });

  const cdnScripts = facts.sdkScripts.filter((s) => s.cdn && s.kind !== 'callback');
  if (cdnScripts.length) {
    step('Comparing the SDK version with npm');
    const latest = await latestElementsVersion();
    const s = cdnScripts[0];
    const v = s.version;
    let status: CheckResult['status'] = 'pass';
    let detail: string;
    if (!v || v === 'latest') {
      status = 'warn';
      detail = `The script is not pinned (${v ? '@latest' : 'no version'}), so a breaking release reaches your visitors untested. Pin the minor version, such as @0.1.`;
    } else if (/^\d+\.\d+$/.test(v)) {
      detail = `Pinned to @${v}, so you get fixes within ${v}.x${latest ? ` (latest is ${latest})` : ''}.`;
    } else if (latest && /^\d+\.\d+\.\d+$/.test(v) && semverLess(v, latest)) {
      status = 'warn';
      detail = `Pinned to ${v}, while ${latest} is out. Pinning @${latest.split('.').slice(0, 2).join('.')} picks up fixes automatically.`;
    } else {
      detail = `Pinned to ${v}${latest ? `; latest is ${latest}` : ''}.`;
    }
    add({ id: 'page.version', category: 'page', title: 'SDK version', status, detail, docs: `${DOCS}add-it-to-your-site` });
  }

  for (const [i, el] of facts.elements.entries()) {
    const problems: string[] = [];
    if (!el.attrs.system?.trim()) problems.push('no system attribute, so the model gets no instructions about your site');
    if (el.name === 'aiconnect-chat' && el.attrs.variant && !VARIANTS.includes(el.attrs.variant)) problems.push(`variant="${el.attrs.variant}" is not one of ${VARIANTS.join(', ')}`);
    if (el.attrs.title !== undefined) problems.push('title shows as the browser tooltip over the whole element; use heading');
    for (const json of ['suggestions', 'tool-labels', 'guards']) {
      if (el.attrs[json] === undefined) continue;
      try { JSON.parse(el.attrs[json]); } catch { problems.push(`${json} is not valid JSON, so the SDK leaves it out`); }
    }
    if (el.attrs.approval !== undefined && !APPROVAL_MODES.includes(el.attrs.approval)) problems.push(`approval="${el.attrs.approval}" is not ask, auto or trust`);
    add({
      id: `page.element.${i}`, category: 'page', title: `<${el.name}> attributes`,
      status: problems.some((p) => p.startsWith('no system')) ? 'fail' : problems.length ? 'warn' : 'pass',
      detail: problems.length ? `${problems.join('; ')}.` : 'The attributes are valid.',
      docs: `${DOCS}interface-modules`,
    });
  }

  if (facts.signInCallback) {
    step('Checking the sign in return page');
    try {
      const cb = await safeFetch(new URL(facts.signInCallback, pageUrl), {}, 300_000);
      const ok = cb.status < 300;
      add({
        id: 'page.callback', category: 'page', title: 'Sign in return page', status: ok ? 'pass' : 'fail',
        detail: ok ? `${facts.signInCallback} loads${/aiconnect-callback|finishSignIn/.test(cb.text) ? ' and finishes the sign in' : ''}.` : `${facts.signInCallback} answered HTTP ${cb.status}, so sign ins come back to an error.`,
        docs: `${DOCS}visitors-without-ai-wallet-web-accounts`,
      });
    } catch (e) {
      add({ id: 'page.callback', category: 'page', title: 'Sign in return page', status: 'fail', detail: `${facts.signInCallback} could not be loaded: ${errorText(e)}` });
    }
  } else if (sdkFound) {
    add({
      id: 'page.callback', category: 'page', title: 'Sign in return page', status: 'info',
      detail: 'No sign-in-callback. The OpenRouter and TensorPass sign ins then come back to the page itself, which loads your whole site inside the popup.',
      fix: '<script src=".../aiconnect-elements.js" data-sign-in-callback="/aiconnect/callback.html" defer></script>',
      fixLang: 'html',
      docs: `${DOCS}visitors-without-ai-wallet-web-accounts`,
    });
  }

  // 2. Site key and discovery
  step('Checking the site key and MCP discovery');
  if (facts.siteKey) {
    let verified: string | undefined;
    const homeHasKey = pageUrl.pathname === '/' && page.text.includes(facts.siteKey) && facts.siteKeyWhere !== 'the page source';
    if (homeHasKey) verified = 'the home page holds it in a script or element attribute';
    if (!verified) {
      try {
        const file = await safeFetch(new URL('/.well-known/tensorpass-site.txt', origin), {}, 20_000);
        if (file.status === 200 && keyInSiteFile(file.text, facts.siteKey)) verified = '/.well-known/tensorpass-site.txt holds it';
      } catch { /* not there */ }
    }
    if (!verified && pageUrl.pathname !== '/') {
      try {
        const home = await safeFetch(new URL('/', origin));
        const homeFacts = pageFacts(home.text);
        if (homeFacts.siteKey === facts.siteKey && homeFacts.siteKeyWhere !== 'the page source') verified = 'the home page holds it in a script or element attribute';
      } catch { /* ignore */ }
    }
    add({
      id: 'disc.sitekey', category: 'discovery', title: 'Site key verified',
      status: verified ? 'pass' : 'warn',
      detail: verified
        ? `Key ${facts.siteKey.slice(0, 8)}… found in ${facts.siteKeyWhere}; ${verified}, so TensorPass can list the site and count its visitors.`
        : `Key ${facts.siteKey.slice(0, 8)}… is on the page, but neither the home page attributes nor /.well-known/tensorpass-site.txt prove it. Until then the site is not listed in Explore and visitors don't count.`,
      fix: verified ? undefined : `# https://${pageUrl.host}/.well-known/tensorpass-site.txt\ntensorpass-key=${facts.siteKey}`,
      fixLang: 'text',
      docs: `${DOCS}visitors-without-ai-wallet-web-accounts`,
    });
  } else {
    add({
      id: 'disc.sitekey', category: 'discovery', title: 'Site key', status: 'info',
      detail: 'No TensorPass site key found in the HTML. Without one, visitors without AI Wallet can only sign in with OpenRouter, and the site is not listed in the TensorPass app. A bundled key may simply not show from outside.',
      fix: `npx @tensorpass/aiconnect site-key ${pageUrl.hostname}`,
      fixLang: 'text',
      docs: `${DOCS}visitors-without-ai-wallet-web-accounts`,
    });
  }

  let discovered: string | undefined;
  let discoveredFrom: string | undefined;
  const cardEndpoint = (card: unknown): string | undefined => {
    const remotes = (card as { remotes?: { type?: string; url?: string }[] })?.remotes;
    return Array.isArray(remotes) ? remotes.find((r) => r?.type === 'streamable-http' && typeof r.url === 'string')?.url : undefined;
  };
  for (const href of facts.mcpLinks) {
    try {
      const card = await safeFetch(new URL(href, pageUrl), { headers: { accept: 'application/json' } }, 200_000);
      const endpoint = card.status === 200 ? cardEndpoint(JSON.parse(card.text)) : undefined;
      add({
        id: 'disc.link', category: 'discovery', title: '<link rel="mcp"> server card',
        status: endpoint ? 'pass' : 'fail',
        detail: endpoint ? `${href} names the endpoint ${endpoint}.` : `${href} has no remotes entry of type streamable-http with a url (HTTP ${card.status}).`,
        docs: `${DOCS}let-apps-find-your-mcp-server`,
      });
      if (endpoint) { discovered = endpoint; discoveredFrom = '<link rel="mcp">'; break; }
    } catch (e) {
      add({ id: 'disc.link', category: 'discovery', title: '<link rel="mcp"> server card', status: 'fail', detail: `${href} could not be read as JSON: ${errorText(e)}` });
    }
  }
  try {
    const catalog = await safeFetch(new URL('/.well-known/ai-catalog.json', origin), { headers: { accept: 'application/json' } }, 300_000);
    if (catalog.status === 200) {
      const doc = JSON.parse(catalog.text) as Record<string, unknown>;
      const entries = (Array.isArray(doc.entries) ? doc.entries : Array.isArray(doc.servers) ? doc.servers : []) as Record<string, unknown>[];
      const entry = entries.find((e) => e?.type === 'application/mcp-server-card+json');
      let endpoint: string | undefined;
      if (entry?.data) endpoint = cardEndpoint(entry.data);
      else if (typeof entry?.url === 'string') {
        const card = await safeFetch(new URL(entry.url, origin), { headers: { accept: 'application/json' } }, 200_000);
        endpoint = card.status === 200 ? cardEndpoint(JSON.parse(card.text)) : undefined;
      }
      add({
        id: 'disc.catalog', category: 'discovery', title: 'AI Catalog', status: endpoint ? 'pass' : 'warn',
        detail: endpoint ? `/.well-known/ai-catalog.json lists the endpoint ${endpoint}.` : '/.well-known/ai-catalog.json exists but has no server card entry with a streamable-http endpoint.',
        docs: `${DOCS}let-apps-find-your-mcp-server`,
      });
      if (endpoint && !discovered) { discovered = endpoint; discoveredFrom = 'the AI Catalog'; }
    }
  } catch { /* no catalog */ }
  if (!facts.mcpLinks.length && !checks.some((c) => c.id === 'disc.catalog')) {
    add({
      id: 'disc.none', category: 'discovery', title: 'MCP server discoverable', status: 'info',
      detail: "No <link rel=\"mcp\"> and no /.well-known/ai-catalog.json. The TensorPass app's browser finds a site's MCP server through one of them and offers its tools to the user's agents.",
      fix: '<link rel="mcp" href="/mcp/server-card">',
      fixLang: 'html',
      docs: `${DOCS}let-apps-find-your-mcp-server`,
    });
  }

  // 3. Where the MCP server is
  let mcpUrl: URL | undefined;
  let mcpFrom = '';
  if (input.mcpUrl?.trim()) { mcpUrl = new URL(input.mcpUrl.trim(), pageUrl); mcpFrom = 'the address you gave'; }
  else if (facts.mcpAttr) { mcpUrl = new URL(facts.mcpAttr, pageUrl); mcpFrom = 'the element\'s mcp attribute'; }
  else if (discovered) { mcpUrl = new URL(discovered, pageUrl); mcpFrom = discoveredFrom ?? 'discovery'; }
  else {
    step('Looking for an MCP server at the usual paths');
    for (const path of ['/api/mcp', '/mcp']) {
      try {
        const probe = await postInitialize(new URL(path, origin), origin);
        if (probe.looksMcp) { mcpUrl = new URL(path, origin); mcpFrom = `a probe of ${path}`; break; }
      } catch { /* keep looking */ }
    }
  }

  // 4. Content Security Policy
  step('Reading the Content Security Policy');
  const headerPolicies = [page.headers.get('content-security-policy') ?? ''];
  const policies = parseAll([...headerPolicies, facts.cspMeta ?? '']);
  if (!policies.length) {
    const reportOnly = page.headers.get('content-security-policy-report-only');
    add({
      id: 'sec.none', category: 'security', title: 'Content Security Policy',
      status: 'pass',
      detail: reportOnly ? 'Only a report-only policy is sent, which blocks nothing.' : 'No policy is sent, so nothing blocks the SDK. If you add one later, run this check again.',
      docs: `${DOCS}content-security-policy`,
    });
  } else {
    const connect = (target: string) => allows(policies, 'connect-src', new URL(target), pageUrl);
    if (mcpUrl) {
      add({
        id: 'sec.connect.mcp', category: 'security', title: 'connect-src reaches the MCP server',
        status: connect(mcpUrl.toString()) ? 'pass' : 'fail',
        detail: connect(mcpUrl.toString()) ? `${mcpUrl.origin} is allowed.` : `The policy blocks ${mcpUrl.origin}, so the chat cannot read or call any tool.`,
        fix: connect(mcpUrl.toString()) ? undefined : `connect-src ${mcpUrl.origin === origin ? "'self'" : mcpUrl.origin}`,
        fixLang: 'http',
        docs: `${DOCS}content-security-policy`,
      });
    }
    const missingWeb = ['https://openrouter.ai', 'https://plan.tensorpass.app'].filter((t) => !connect(`${t}/`));
    add({
      id: 'sec.connect.web', category: 'security', title: 'connect-src allows the web accounts',
      status: missingWeb.length ? 'warn' : 'pass',
      detail: missingWeb.length ? `Blocked: ${missingWeb.join(', ')}. Visitors without AI Wallet can't use Sign in with OpenRouter${missingWeb.includes('https://plan.tensorpass.app') ? ' or the TensorPass plan' : ''}.` : 'OpenRouter and the TensorPass plan are reachable.',
      fix: missingWeb.length ? `connect-src ... ${missingWeb.join(' ')}` : undefined,
      fixLang: 'http',
      docs: `${DOCS}content-security-policy`,
    });
    const missingLocal = LOCAL_SOURCES.filter((s) => !connect(s));
    const wild = wildcardLoopback(policies);
    add({
      id: 'sec.connect.local', category: 'security', title: 'connect-src allows the TensorPass app on Android',
      status: wild ? 'warn' : missingLocal.length ? 'warn' : 'pass',
      detail: wild
        ? 'The policy allows every port of the loopback (ws://127.0.0.1:*), which also lets the page reach other services on the phone. List the ten ports instead.'
        : missingLocal.length ? `${missingLocal.length} of the 10 local ports (47760 to 47769) are blocked, so a visitor who uses the TensorPass app on Android comes back to a page that cannot reach it.` : 'All ten local ports are listed one by one.',
      fix: wild || missingLocal.length ? `connect-src ... ${LOCAL_SOURCES.join(' ')}` : undefined,
      fixLang: 'http',
      docs: `${DOCS}content-security-policy`,
    });
    for (const s of cdnScripts.slice(0, 1)) {
      const ok = allows(policies, 'script-src-elem', new URL(s.src, pageUrl), pageUrl);
      add({
        id: 'sec.script', category: 'security', title: 'script-src loads the SDK', status: ok ? 'pass' : 'fail',
        detail: ok ? `${new URL(s.src, pageUrl).host} is allowed.` : `The policy blocks ${new URL(s.src, pageUrl).host}, so the chat never loads.`,
        fix: ok ? undefined : 'script-src ... https://cdn.jsdelivr.net', fixLang: 'http',
      });
    }
    if (facts.elements.length) {
      const inline = hasKeyword(policies, 'style-src-elem', "'unsafe-inline'");
      add({
        id: 'sec.style', category: 'security', title: 'Styles of the Web Components', status: inline ? 'pass' : 'warn',
        detail: inline
          ? "style-src allows 'unsafe-inline', so the elements' styles apply."
          : "style-src has no 'unsafe-inline'. The elements of SDK 0.1.24 add their CSS as <style> elements, so the chat shows unstyled (AI Connect issue #645).",
      });
    }
  }

  // 5. The MCP server
  if (!mcpUrl) {
    add({
      id: 'mcp.found', category: 'mcp', title: 'MCP server', status: 'info',
      detail: 'No MCP server found: none in the element, the discovery files or at /api/mcp and /mcp. Give its address in the Doctor to check it. Without one, the AI answers only from what it knows.',
      docs: `${DOCS}expose-your-sites-tools-over-mcp`,
    });
  } else {
    mcpFoundAt = mcpUrl.toString();
    add({ id: 'mcp.found', category: 'mcp', title: 'MCP server', status: 'pass', detail: `${mcpUrl.toString()}, from ${mcpFrom}.` });
    if (mcpUrl.protocol !== 'https:' && pageUrl.protocol === 'https:') {
      add({ id: 'mcp.https', category: 'mcp', title: 'MCP over HTTPS', status: 'fail', detail: 'An https page cannot call an http MCP server: the browser blocks it as mixed content.' });
    }

    step('Connecting to the MCP server');
    const client = new Client({ name: 'aiconnect-doctor', version: '1.0.0' });
    const t0 = Date.now();
    try {
      const transport = new StreamableHTTPClientTransport(mcpUrl, { fetch: mcpFetch(), requestInit: { headers: { origin } } });
      await client.connect(transport);
      const ms = Date.now() - t0;
      const v = client.getServerVersion();
      serverName = v ? `${v.name} ${v.version}` : undefined;
      add({
        id: 'mcp.connect', category: 'mcp', title: 'Connects over Streamable HTTP', status: ms > 3000 ? 'warn' : 'pass',
        detail: `Initialized in ${ms} ms${serverName ? ` with ${serverName}` : ''}.${ms > 3000 ? ' Slow: the chat connects when the first question is sent, so visitors wait.' : ''}`,
      });
      step('Reading the tool list');
      let cursor: string | undefined;
      for (let pageNo = 0; pageNo < 5; pageNo += 1) {
        const res = await client.listTools(cursor ? { cursor } : undefined);
        tools.push(...(res.tools as ToolInfo[]));
        cursor = res.nextCursor;
        if (!cursor) break;
      }
      tools = tools.slice(0, 200);
    } catch (e) {
      add({ id: 'mcp.connect', category: 'mcp', title: 'Connects over Streamable HTTP', status: 'fail', detail: `The MCP client could not connect: ${errorText(e)}`, docs: `${DOCS}expose-your-sites-tools-over-mcp` });
    } finally {
      await client.close().catch(() => undefined);
    }

    try {
      const get = await rawFetch(mcpUrl, { method: 'GET', headers: { accept: 'text/event-stream', origin } }, 6000);
      await get.body?.cancel();
      add({
        id: 'mcp.get', category: 'mcp', title: 'GET answered as a stateless server',
        status: get.status === 405 ? 'pass' : 'info',
        detail: get.status === 405 ? 'GET answers 405, as a stateless server should.' : `GET answers HTTP ${get.status}. The AI Connect guide serves the tools statelessly and answers GET and DELETE with 405.`,
      });
    } catch { /* a server that keeps GET open past the timeout */ }

    if (mcpUrl.origin !== origin) {
      step('Checking CORS for a server on another origin');
      try {
        const asked = ['accept', 'content-type', 'mcp-method', 'mcp-name', 'mcp-protocol-version', 'mcp-session-id'];
        const pre = await rawFetch(mcpUrl, {
          method: 'OPTIONS',
          headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': asked.join(',') },
        }, 8000);
        await pre.body?.cancel();
        const h = (n: string) => (pre.headers.get(n) ?? '').toLowerCase();
        const allowOrigin = h('access-control-allow-origin');
        const allowHeaders = h('access-control-allow-headers');
        const problems: string[] = [];
        if (pre.status >= 300) problems.push(`the preflight answers HTTP ${pre.status}`);
        if (allowOrigin !== '*' && allowOrigin !== origin.toLowerCase()) problems.push(`Access-Control-Allow-Origin is ${allowOrigin || 'missing'}`);
        if (!h('access-control-allow-methods').includes('post') && h('access-control-allow-methods') !== '*') problems.push('POST is not in Access-Control-Allow-Methods');
        const missing = allowHeaders === '*' ? [] : asked.filter((x) => !allowHeaders.split(/\s*,\s*/).includes(x));
        if (missing.length) problems.push(`Access-Control-Allow-Headers leaves out ${missing.join(', ')}`);
        if (!h('access-control-max-age')) problems.push('no Access-Control-Max-Age, so every question pays a preflight');
        const post = await postInitialize(mcpUrl, origin);
        if (!(post.headers.get('access-control-expose-headers') ?? '').toLowerCase().includes('mcp-session-id')) problems.push('mcp-session-id is not in Access-Control-Expose-Headers');
        add({
          id: 'mcp.cors', category: 'mcp', title: 'CORS for the page\'s origin',
          status: problems.some((p) => /preflight|Allow-Origin|POST|leaves out/.test(p)) ? 'fail' : problems.length ? 'warn' : 'pass',
          detail: problems.length ? `The server is on ${mcpUrl.origin}, the page on ${origin}: ${problems.join('; ')}.` : `The server on ${mcpUrl.origin} lets ${origin} call it.`,
          fix: problems.length ? `Access-Control-Allow-Origin: ${origin}\nAccess-Control-Allow-Methods: POST\nAccess-Control-Allow-Headers: ${asked.join(', ')}\nAccess-Control-Expose-Headers: mcp-session-id\nAccess-Control-Max-Age: 86400` : undefined,
          fixLang: 'http',
          docs: `${DOCS}expose-your-sites-tools-over-mcp`,
        });
      } catch (e) {
        add({ id: 'mcp.cors', category: 'mcp', title: 'CORS for the page\'s origin', status: 'fail', detail: `The preflight failed: ${errorText(e)}` });
      }
    }

    try {
      const foreign = await postInitialize(mcpUrl, 'https://aiconnect-doctor.invalid');
      add({
        id: 'mcp.origin', category: 'mcp', title: 'Origin check', status: foreign.status === 403 ? 'pass' : 'info',
        detail: foreign.status === 403
          ? 'A request from an unknown origin gets 403, as the MCP specification asks.'
          : `A request from an unknown origin is answered (HTTP ${foreign.status}). That is fine for public read only tools; before serving a visitor's own data, check Origin and answer 403.`,
      });
    } catch { /* covered by the connect check */ }

    if (checks.find((c) => c.id === 'mcp.connect')?.status !== 'fail') lintTools(tools).forEach(add);
  }

  return finish();

  function finish(): Report {
    const sdk = checks.find((c) => c.id === 'page.sdk');
    const report: Report = {
      id: randomUUID().replace(/-/g, '').slice(0, 12),
      input: { url: input.url, mcpUrl: input.mcpUrl || undefined },
      finalUrl,
      host: new URL(finalUrl).host,
      createdAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      checks,
      score: scoreOf(checks),
      summary: {
        sdk: !sdk ? 'unknown' : sdk.status === 'pass' ? 'Web Components' : sdk.status === 'info' ? 'Bundled or not visible' : 'Not found',
        mcpUrl: mcpFoundAt,
        tools: tools.length,
        server: serverName,
      },
    };
    emit({ type: 'done', report });
    return report;
  }
}
