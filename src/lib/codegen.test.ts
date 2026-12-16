import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, PRESETS, decodeConfig, encodeConfig, normalize, type StudioConfig } from './config.ts';
import { designHints, htmlSnippet, nextFiles, reactFiles, themeCss } from './codegen.ts';
import { contrastRatio, grade, parseColor } from './contrast.ts';

const design = (patch: Partial<StudioConfig>): StudioConfig => ({ ...DEFAULT_CONFIG, ...patch });

test('a design survives the trip through a link, unicode included', () => {
  const c = design({ title: 'चाय विशेषज्ञ 🍵', suggestions: ['שלום', '你好'], locale: 'he' });
  assert.deepEqual(decodeConfig(encodeConfig(c)), c);
});

test('a broken or missing link falls back to the default design', () => {
  assert.deepEqual(decodeConfig('not-base64!!'), DEFAULT_CONFIG);
  assert.deepEqual(decodeConfig(null), DEFAULT_CONFIG);
});

test('normalize drops unknown tokens and values that could break out of CSS or HTML', () => {
  const c = normalize({
    light: { '--aic-ink': '#111', '--aic-evil': '#fff', '--aic-surface': 'red;} body{display:none' },
    dark: { '--aic-ink': '</style><script>' },
  });
  assert.deepEqual(c.light, { '--aic-ink': '#111' });
  assert.deepEqual(c.dark, {});
});

test('normalize refuses an MCP address that is not a path or https', () => {
  assert.equal(normalize({ mcp: 'javascript:alert(1)' }).mcp, DEFAULT_CONFIG.mcp);
  assert.equal(normalize({ mcp: 'https://tools.example.com/mcp' }).mcp, 'https://tools.example.com/mcp');
  assert.equal(normalize({ mcp: '' }).mcp, '');
});

test('the theme file holds only the tokens that differ from the defaults', () => {
  assert.match(themeCss(DEFAULT_CONFIG), /keeps the SDK default tokens/);
  const css = themeCss(design({ light: { '--aic-ink': '#0b0d12', '--aic-accent': '#4338ca' } }));
  assert.doesNotMatch(css, /--aic-ink/);
  assert.match(css, /:root \{\n {2}--aic-accent: #4338ca;\n\}/);
});

test('dark tokens go under the dark theme and under auto in a dark system', () => {
  const css = themeCss(design({ dark: { '--aic-accent': '#a5b4fc' } }));
  assert.match(css, /\[data-aic-theme='dark'\] \{\n {2}--aic-accent: #a5b4fc;/);
  assert.match(css, /@media \(prefers-color-scheme: dark\) \{\n {2}\[data-aic-theme='auto'\]/);
});

test('every preset passes normalize unchanged', () => {
  for (const p of PRESETS) {
    const c = normalize({ light: p.light, dark: p.dark });
    assert.deepEqual(c.light, p.light, p.name);
    assert.deepEqual(c.dark, p.dark, p.name);
  }
});

test('React code uses the chosen module and leaves out props it does not take', () => {
  const app = reactFiles(design({ module: 'search' })).find((f) => f.path === 'src/App.tsx')!.code;
  assert.match(app, /import \{ AiSearch \}/);
  assert.doesNotMatch(app, /title=|intro=|launcherLabel|defaultOpen/);
  const popup = reactFiles(DEFAULT_CONFIG).find((f) => f.path === 'src/App.tsx')!.code;
  assert.match(popup, /<AiChatPopup/);
  assert.match(popup, /defaultOpen/);
});

test('text with quotes or braces becomes a JS string in JSX', () => {
  const app = reactFiles(design({ title: 'Say "hi" {now}' })).find((f) => f.path === 'src/App.tsx')!.code;
  assert.match(app, /title=\{"Say \\"hi\\" \{now\}"\}/);
});

test('the system prompt is a JSON string, so new lines and quotes stay valid', () => {
  const app = reactFiles(design({ system: 'Line one\nSay "yes"' })).find((f) => f.path === 'src/App.tsx')!.code;
  assert.match(app, /const SYSTEM = "Line one\\nSay \\"yes\\"";/);
});

test('Next.js code adds the provider, the callback page and the theme attribute', () => {
  const files = nextFiles(design({ themeMode: 'auto', light: { '--aic-accent': '#000000' } }));
  const paths = files.map((f) => f.path);
  assert.ok(paths.includes('app/providers.tsx'));
  assert.ok(paths.includes('app/aiconnect/callback/page.tsx'));
  assert.ok(paths.includes('app/aiconnect-theme.css'));
  assert.match(files.find((f) => f.path === 'app/layout.tsx')!.code, /data-aic-theme="auto"/);
  assert.match(files.find((f) => f.path === 'app/ask-ai.tsx')!.code, /^'use client';/);
});

test('HTML escapes attributes so a prompt cannot open a tag', () => {
  const html = htmlSnippet(design({ system: 'Use <b> & "quotes"', suggestions: ["It's fine"] }));
  assert.match(html, /system="Use &lt;b&gt; &amp; &quot;quotes&quot;"/);
  assert.match(html, /suggestions='\["It&#39;s fine"\]'/);
  assert.doesNotMatch(html, /<b>/);
});

test('HTML uses the search element without variant or heading', () => {
  const html = htmlSnippet(design({ module: 'search' }));
  assert.match(html, /<aiconnect-search\n/);
  assert.doesNotMatch(html, /variant=|heading=/);
});

test('HTML uses heading, not title, and the module attributes of the SDK', () => {
  const html = htmlSnippet(design({ module: 'panel', approval: 'ask', attachments: true, toolImages: false, locale: 'fr' }));
  for (const part of ['variant="panel"', 'heading="', 'approval="ask"', '\n  attachments\n', 'tool-images="false"', 'locale="fr"', 'launcher-label=']) {
    assert.ok(html.includes(part), part);
  }
});

test('hints warn about a thin prompt and the trust mode', () => {
  const texts = designHints(design({ system: 'Help.', approval: 'trust' })).map((h) => h.text).join(' ');
  assert.match(texts, /very short/);
  assert.match(texts, /Trust runs every tool/);
});

test('contrast follows WCAG', () => {
  assert.equal(contrastRatio('#000', '#fff'), 21);
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
  assert.equal(grade(4.6), 'AA');
  assert.equal(grade(3.2), 'AA large');
  assert.equal(parseColor('rgba(0,0,0,0.5)'), null);
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30 });
});
