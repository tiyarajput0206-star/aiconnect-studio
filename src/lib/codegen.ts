// Turns a Studio design into code a site can paste: React (Vite), Next.js App Router, plain HTML with the
// Web Components, and the theme stylesheet. Everything here is a pure function so it is easy to test.

import { MODULE_INFO, type StudioConfig } from './config.ts';
import { hasDarkValue, tokenDefault } from './tokens.ts';

export interface CodeFile {
  path: string;
  language: 'tsx' | 'ts' | 'css' | 'html' | 'bash';
  code: string;
}

export const ELEMENTS_CDN = 'https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1/dist/aiconnect-elements.js';

const isOverlay = (c: StudioConfig) => c.module === 'popup' || c.module === 'panel' || c.module === 'page';
const isSearch = (c: StudioConfig) => c.module === 'search';

// Only the tokens that differ from the SDK default for that mode.
function changed(values: Record<string, string>, mode: 'light' | 'dark'): [string, string][] {
  return Object.entries(values).filter(([name, value]) => {
    if (mode === 'dark' && !hasDarkValue(name)) return value !== tokenDefault(name, 'light');
    return value !== tokenDefault(name, mode);
  });
}

function block(selector: string, entries: [string, string][], indent = ''): string {
  const body = entries.map(([n, v]) => `${indent}  ${n}: ${v};`).join('\n');
  return `${indent}${selector} {\n${body}\n${indent}}`;
}

export function themeCss(c: StudioConfig): string {
  const light = changed(c.light, 'light');
  const dark = changed(c.dark, 'dark');
  if (!light.length && !dark.length) {
    return '/* This design keeps the SDK default tokens, so no theme file is needed. */\n';
  }
  const parts = ['/* Load this after @tensorpass/aiconnect-react/styles.css (or after the elements script). */'];
  if (light.length) parts.push(block(':root', light));
  if (dark.length) {
    parts.push(block("[data-aic-theme='dark']", dark));
    parts.push(`@media (prefers-color-scheme: dark) {\n${block("[data-aic-theme='auto']", dark, '  ')}\n}`);
  }
  return parts.join('\n\n') + '\n';
}

// A JSX attribute: plain quotes when the text allows it, a JS string otherwise.
function jsxString(name: string, value: string): string {
  return /^[^"{}\\\n<>]*$/.test(value) ? `${name}="${value}"` : `${name}={${JSON.stringify(value)}}`;
}

function moduleProps(c: StudioConfig): string[] {
  const props: string[] = ['system={SYSTEM}'];
  if (c.mcp) props.push(jsxString('mcp', c.mcp));
  if (!isSearch(c) && c.title) props.push(jsxString('title', c.title));
  if (!isSearch(c) && c.intro) props.push(jsxString('intro', c.intro));
  if (c.placeholder) props.push(jsxString('placeholder', c.placeholder));
  if (c.suggestions.length) props.push(`suggestions={${JSON.stringify(c.suggestions)}}`);
  if (Object.keys(c.toolLabels).length) props.push(`toolLabels={${JSON.stringify(c.toolLabels)}}`);
  if (c.approval !== 'off') props.push(`approval="${c.approval}"`);
  if (c.attachments) props.push('attachments={{}}');
  if (!c.toolImages) props.push('toolImages={false}');
  if (c.footer) props.push(jsxString('footer', c.footer));
  if (c.credit) props.push('credit');
  if (isOverlay(c) && c.launcherLabel) props.push(jsxString('launcherLabel', c.launcherLabel));
  if (isOverlay(c) && c.defaultOpen) props.push('defaultOpen');
  return props;
}

function moduleJsx(c: StudioConfig, indent: string): string {
  const name = MODULE_INFO[c.module].component;
  const props = moduleProps(c).map((p) => `${indent}  ${p}`).join('\n');
  return `${indent}<${name}\n${props}\n${indent}/>`;
}

function systemConst(c: StudioConfig): string {
  return `const SYSTEM = ${JSON.stringify(c.system)};`;
}

const INSTALL: CodeFile = { path: 'Terminal', language: 'bash', code: 'npm install @tensorpass/aiconnect @tensorpass/aiconnect-react\n' };

const needsThemeFile = (c: StudioConfig) => !themeCss(c).startsWith('/* This design keeps');

export function reactFiles(c: StudioConfig): CodeFile[] {
  const name = MODULE_INFO[c.module].component;
  const themeLine = c.themeMode === 'light' ? '' : `\n// The modules follow this: light, dark or auto (the visitor's system setting).\ndocument.documentElement.dataset.aicTheme = '${c.themeMode}';\n`;
  const files: CodeFile[] = [
    {
      path: 'src/main.tsx',
      language: 'tsx',
      code: `import { createRoot } from 'react-dom/client';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
${needsThemeFile(c) ? "import './aiconnect-theme.css';\n" : ''}import { App } from './App.tsx';

// The visitor's own AI account, through AI Wallet or a sign in on the page.
const client = new AiConnect({ siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY });
${themeLine}
createRoot(document.getElementById('root')!).render(
  <AiConnectProvider client={client} locale="${c.locale}">
    <App />
  </AiConnectProvider>,
);
`,
    },
    {
      path: 'src/App.tsx',
      language: 'tsx',
      code: `import { ${name} } from '@tensorpass/aiconnect-react';

${systemConst(c)}

export function App() {
  return (
    <>
      {/* Your site */}
${moduleJsx(c, '      ')}
    </>
  );
}
`,
    },
  ];
  if (needsThemeFile(c)) files.push({ path: 'src/aiconnect-theme.css', language: 'css', code: themeCss(c) });
  files.push(INSTALL);
  return files;
}

export function nextFiles(c: StudioConfig): CodeFile[] {
  const name = MODULE_INFO[c.module].component;
  const htmlAttr = c.themeMode === 'light' ? '' : ` data-aic-theme="${c.themeMode}"`;
  const files: CodeFile[] = [
    {
      path: 'app/providers.tsx',
      language: 'tsx',
      code: `'use client';

import { useState, type ReactNode } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiConnectProvider } from '@tensorpass/aiconnect-react';

export function Providers({ children }: { children: ReactNode }) {
  // One client for the whole app. The sign in popup comes back to /aiconnect/callback.
  const [client] = useState(() => new AiConnect({
    siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY,
    signInCallback: '/aiconnect/callback',
  }));
  return <AiConnectProvider client={client} locale="${c.locale}">{children}</AiConnectProvider>;
}
`,
    },
    {
      path: 'app/layout.tsx',
      language: 'tsx',
      code: `import type { ReactNode } from 'react';
import '@tensorpass/aiconnect-react/styles.css';
${needsThemeFile(c) ? "import './aiconnect-theme.css';\n" : ''}import { Providers } from './providers';
import { AskAi } from './ask-ai';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="${c.locale}"${htmlAttr}>
      <body>
        <Providers>
          {children}
          <AskAi />
        </Providers>
      </body>
    </html>
  );
}
`,
    },
    {
      path: 'app/ask-ai.tsx',
      language: 'tsx',
      code: `'use client';

import { ${name} } from '@tensorpass/aiconnect-react';

${systemConst(c)}

export function AskAi() {
  return (
${moduleJsx(c, '    ')}
  );
}
`,
    },
    {
      path: 'app/aiconnect/callback/page.tsx',
      language: 'tsx',
      code: `'use client';

import { useEffect } from 'react';
import { finishSignIn } from '@tensorpass/aiconnect/callback';

// The sign in popup lands here, hands the answer to the page that opened it, then closes.
export default function SignInCallback() {
  useEffect(() => {
    void finishSignIn();
  }, []);
  return <p>Signing you in…</p>;
}
`,
    },
  ];
  if (needsThemeFile(c)) files.push({ path: 'app/aiconnect-theme.css', language: 'css', code: themeCss(c) });
  files.push(INSTALL);
  return files;
}

// HTML attributes. JSON goes in single quotes so it stays readable.
function escapeAttr(value: string, quote: '"' | "'"): string {
  const out = value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return quote === '"' ? out.replace(/"/g, '&quot;') : out.replace(/'/g, '&#39;');
}

function attr(name: string, value: string): string {
  return `${name}="${escapeAttr(value, '"')}"`;
}

function jsonAttr(name: string, value: unknown): string {
  return `${name}='${escapeAttr(JSON.stringify(value), "'")}'`;
}

export function htmlSnippet(c: StudioConfig): string {
  const search = isSearch(c);
  const tag = MODULE_INFO[c.module].element;
  const attrs: string[] = [];
  if (!search) attrs.push(attr('variant', c.module));
  attrs.push(attr('system', c.system));
  if (c.mcp) attrs.push(attr('mcp', c.mcp));
  if (!search && c.title) attrs.push(attr('heading', c.title));
  if (!search && c.intro) attrs.push(attr('intro', c.intro));
  if (c.placeholder) attrs.push(attr('placeholder', c.placeholder));
  if (c.suggestions.length) attrs.push(jsonAttr('suggestions', c.suggestions));
  if (Object.keys(c.toolLabels).length) attrs.push(jsonAttr('tool-labels', c.toolLabels));
  if (c.locale !== 'en') attrs.push(attr('locale', c.locale));
  if (c.approval !== 'off') attrs.push(attr('approval', c.approval));
  if (c.attachments) attrs.push('attachments');
  if (!c.toolImages) attrs.push('tool-images="false"');
  if (c.credit) attrs.push('credit');
  if (isOverlay(c) && c.launcherLabel) attrs.push(attr('launcher-label', c.launcherLabel));

  const css = needsThemeFile(c) ? `\n<style>\n${themeCss(c).trimEnd()}\n</style>\n` : '';
  const themeNote = c.themeMode === 'light' ? '' : `<!-- Put data-aic-theme="${c.themeMode}" on your <html> tag. -->\n`;
  const footerNote = c.footer ? '<!-- The footer line is a React prop only; the element has no attribute for it. -->\n' : '';
  return `<!-- In <head> -->
<script src="${ELEMENTS_CDN}" defer></script>${css}
${themeNote}${footerNote}<!-- Where the ${MODULE_INFO[c.module].label.toLowerCase()} goes -->
<${tag}
  ${attrs.join('\n  ')}
></${tag}>
`;
}

// Short checks shown next to the code, so a site owner fixes problems before shipping.
export interface Hint { level: 'warn' | 'info'; text: string }

export function designHints(c: StudioConfig): Hint[] {
  const hints: Hint[] = [];
  if (c.system.trim().length < 40) hints.push({ level: 'warn', text: 'The system prompt is very short. Tell the model what your site is and when to use the tools.' });
  if (!c.mcp) hints.push({ level: 'info', text: 'No MCP server: the AI can only answer from what it already knows, not from your data.' });
  if (c.mcp.startsWith('https://')) hints.push({ level: 'info', text: 'An MCP server on another origin must answer CORS preflights and expose mcp-session-id.' });
  if (c.suggestions.length > 4) hints.push({ level: 'info', text: 'More than four suggestions crowd a small screen.' });
  if (c.approval === 'trust') hints.push({ level: 'warn', text: 'Trust runs every tool without asking. Keep it for read-only tools.' });
  if (c.attachments && !c.toolImages) hints.push({ level: 'info', text: 'Visitors can attach files, but tool images are off.' });
  if (c.module === 'search' && (c.title || c.intro)) hints.push({ level: 'info', text: 'The search bar has no title or intro, so those fields are left out of the code.' });
  return hints;
}
