// What a Studio design holds, its defaults, the theme presets, and how a design travels in a link.

import { TOKEN_NAMES } from './tokens.ts';

export const MODULES = ['popup', 'panel', 'inline', 'page', 'search'] as const;
export type ModuleKind = (typeof MODULES)[number];

export const LOCALES = ['en', 'fr', 'he', 'ar', 'zh'] as const;
export type Locale = (typeof LOCALES)[number];

export const APPROVALS = ['off', 'ask', 'auto', 'trust'] as const;
export type Approval = (typeof APPROVALS)[number];

export const THEME_MODES = ['light', 'dark', 'auto'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export interface StudioConfig {
  module: ModuleKind;
  title: string;
  intro: string;
  placeholder: string;
  launcherLabel: string;
  defaultOpen: boolean;
  suggestions: string[];
  system: string;
  mcp: string;
  toolLabels: Record<string, string>;
  approval: Approval;
  attachments: boolean;
  toolImages: boolean;
  credit: boolean;
  footer: string;
  locale: Locale;
  themeMode: ThemeMode;
  // Only the tokens the design changes. The rest keep the SDK defaults.
  light: Record<string, string>;
  dark: Record<string, string>;
}

export const MODULE_INFO: Record<ModuleKind, { label: string; component: string; element: string; hint: string }> = {
  popup: { label: 'Popup', component: 'AiChatPopup', element: 'aiconnect-chat', hint: 'A floating button that opens a chat.' },
  panel: { label: 'Side panel', component: 'AiChatPanel', element: 'aiconnect-chat', hint: 'A chat docked at the edge of the page.' },
  inline: { label: 'Inline', component: 'AiChatInline', element: 'aiconnect-chat', hint: 'A chat placed inside your page content.' },
  page: { label: 'Full page', component: 'AiChatPage', element: 'aiconnect-chat', hint: 'A full screen AI mode.' },
  search: { label: 'Search bar', component: 'AiSearch', element: 'aiconnect-search', hint: 'A search bar that answers.' },
};

export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English', fr: 'Français', he: 'עברית (RTL)', ar: 'العربية (RTL)', zh: '中文',
};

export const DEMO_MCP = '/api/mcp';

export const DEFAULT_SYSTEM = 'You are the shopping assistant of Leaf & Kettle, a small online tea shop. '
  + 'Always search the catalog before you recommend a tea, and give the price and a link to the product page. '
  + 'If nothing matches, say so and suggest a close alternative.';

export const DEFAULT_CONFIG: StudioConfig = {
  module: 'popup',
  title: 'Ask our tea expert',
  intro: 'Tell me what you like and I will find a tea for you.',
  placeholder: 'A calm tea for the evening…',
  launcherLabel: 'Ask AI',
  defaultOpen: true,
  suggestions: ['A calm tea for tonight', 'Something strong for the morning', 'Gift ideas under ₹800'],
  system: DEFAULT_SYSTEM,
  mcp: DEMO_MCP,
  toolLabels: { search_teas: 'Searching the catalog', get_tea: 'Reading the tea', list_tea_types: 'Checking tea types' },
  approval: 'off',
  attachments: false,
  toolImages: true,
  credit: true,
  footer: '',
  locale: 'en',
  themeMode: 'light',
  light: {},
  dark: {},
};

export interface Preset {
  id: string;
  name: string;
  light: Record<string, string>;
  dark: Record<string, string>;
}

export const PRESETS: Preset[] = [
  { id: 'default', name: 'TensorPass', light: {}, dark: {} },
  {
    id: 'tea',
    name: 'Leaf & Kettle',
    light: {
      '--aic-ink': '#1f2a1f', '--aic-muted': '#55624f', '--aic-surface': '#fffdf7', '--aic-ground': '#f3efe2',
      '--aic-border': '#e1dccb', '--aic-accent': '#2f5d3a', '--aic-accent-ink': '#ffffff', '--aic-chip': '#fffdf7',
      '--aic-chip-ink': '#1f2a1f', '--aic-focus': '#2f5d3a', '--aic-radius': '18px',
    },
    dark: {
      '--aic-ink': '#eef2e8', '--aic-muted': '#a7b39f', '--aic-surface': '#1a201a', '--aic-ground': '#121712',
      '--aic-border': '#2c352b', '--aic-accent': '#9fd3a8', '--aic-accent-ink': '#102012', '--aic-chip': '#1a201a',
      '--aic-chip-ink': '#eef2e8', '--aic-focus': '#9fd3a8',
    },
  },
  {
    id: 'indigo',
    name: 'Indigo SaaS',
    light: {
      '--aic-ink': '#14142b', '--aic-muted': '#5b5b76', '--aic-surface': '#ffffff', '--aic-ground': '#f4f4fb',
      '--aic-border': '#e3e3f0', '--aic-accent': '#4338ca', '--aic-accent-ink': '#ffffff', '--aic-focus': '#4338ca',
      '--aic-cyan': '#6366f1', '--aic-cyan-soft': '#a5b4fc', '--aic-cyan-faint': '#e0e7ff', '--aic-halo': '#eef2ff',
      '--aic-radius': '14px',
    },
    dark: {
      '--aic-ink': '#ececf8', '--aic-muted': '#a3a3c2', '--aic-surface': '#161629', '--aic-ground': '#0e0e1c',
      '--aic-border': '#2a2a45', '--aic-accent': '#a5b4fc', '--aic-accent-ink': '#14142b', '--aic-focus': '#a5b4fc',
      '--aic-cyan-faint': '#25255a', '--aic-halo': '#1c1c40',
    },
  },
  {
    id: 'sunset',
    name: 'Warm sunset',
    light: {
      '--aic-ink': '#2b1a12', '--aic-muted': '#6e5446', '--aic-surface': '#fffaf5', '--aic-ground': '#fbeee3',
      '--aic-border': '#f0dccd', '--aic-accent': '#b4441b', '--aic-accent-ink': '#ffffff', '--aic-focus': '#b4441b',
      '--aic-cyan': '#f08a4b', '--aic-cyan-soft': '#f7b98f', '--aic-cyan-faint': '#fde3d1', '--aic-halo': '#fff0e5',
      '--aic-radius': '28px',
    },
    dark: {},
  },
  {
    id: 'mono',
    name: 'Sharp mono',
    light: {
      '--aic-ink': '#000000', '--aic-muted': '#555555', '--aic-surface': '#ffffff', '--aic-ground': '#f2f2f2',
      '--aic-border': '#000000', '--aic-accent': '#000000', '--aic-accent-ink': '#ffffff', '--aic-radius': '0px',
      '--aic-shadow': '6px 6px 0 #000000',
    },
    dark: {},
  },
];

// A token value goes into a stylesheet and an HTML attribute, so it may not close a rule or a tag.
const SAFE_VALUE = /^[#(),.%\w\s'"/+-]{1,120}$/;

export function isSafeTokenValue(value: string): boolean {
  return SAFE_VALUE.test(value) && !/[;{}<>\\]/.test(value);
}

const MAX_TEXT = 400;
const MAX_SYSTEM = 4000;

function text(value: unknown, fallback: string, max = MAX_TEXT): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

function oneOf<T extends string>(value: unknown, list: readonly T[], fallback: T): T {
  return typeof value === 'string' && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function tokens(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== 'object') return out;
  for (const [name, v] of Object.entries(value)) {
    if (TOKEN_NAMES.has(name) && typeof v === 'string' && isSafeTokenValue(v)) out[name] = v.trim();
  }
  return out;
}

function labels(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== 'object') return out;
  for (const [name, v] of Object.entries(value).slice(0, 20)) {
    if (/^[\w.-]{1,64}$/.test(name) && typeof v === 'string' && v.trim()) out[name] = v.slice(0, 80);
  }
  return out;
}

// Reads anything (a link, an old save) back into a valid design. Unknown keys are dropped.
export function normalize(input: unknown): StudioConfig {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_CONFIG;
  const suggestions = Array.isArray(raw.suggestions)
    ? raw.suggestions.filter((s): s is string => typeof s === 'string' && s.trim() !== '').slice(0, 6).map((s) => s.slice(0, 120))
    : d.suggestions;
  const mcp = text(raw.mcp, d.mcp, 300).trim();
  return {
    module: oneOf(raw.module, MODULES, d.module),
    title: text(raw.title, d.title, 80),
    intro: text(raw.intro, d.intro, 200),
    placeholder: text(raw.placeholder, d.placeholder, 120),
    launcherLabel: text(raw.launcherLabel, d.launcherLabel, 40),
    defaultOpen: bool(raw.defaultOpen, d.defaultOpen),
    suggestions,
    system: text(raw.system, d.system, MAX_SYSTEM),
    // Only a path on the site or an https address, never javascript: or data:.
    mcp: mcp === '' || mcp.startsWith('/') || mcp.startsWith('https://') ? mcp : d.mcp,
    toolLabels: raw.toolLabels === undefined ? d.toolLabels : labels(raw.toolLabels),
    approval: oneOf(raw.approval, APPROVALS, d.approval),
    attachments: bool(raw.attachments, d.attachments),
    toolImages: bool(raw.toolImages, d.toolImages),
    credit: bool(raw.credit, d.credit),
    footer: text(raw.footer, d.footer, 160),
    locale: oneOf(raw.locale, LOCALES, d.locale),
    themeMode: oneOf(raw.themeMode, THEME_MODES, d.themeMode),
    light: tokens(raw.light),
    dark: tokens(raw.dark),
  };
}

function toBase64Url(textValue: string): string {
  const bytes = new TextEncoder().encode(textValue);
  let binary = '';
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): string {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

export function encodeConfig(config: StudioConfig): string {
  return toBase64Url(JSON.stringify(config));
}

export function decodeConfig(value: string | null | undefined): StudioConfig {
  if (!value) return DEFAULT_CONFIG;
  try {
    return normalize(JSON.parse(fromBase64Url(value)));
  } catch {
    return DEFAULT_CONFIG;
  }
}
