// The --aic-* tokens of @tensorpass/aiconnect-design 0.1.24, with their light and dark defaults.
// Tokens with no dark value keep the light one in dark mode.

export type TokenKind = 'color' | 'length' | 'font' | 'shadow';

export interface Token {
  name: string;
  group: 'Text' | 'Surfaces' | 'Accent' | 'Live connection' | 'States' | 'Shape and size' | 'Type';
  kind: TokenKind;
  light: string;
  dark?: string;
  note: string;
}

export const TOKENS: Token[] = [
  { name: '--aic-ink', group: 'Text', kind: 'color', light: '#0b0d12', dark: '#f3f4f6', note: 'Main text and icons.' },
  { name: '--aic-muted', group: 'Text', kind: 'color', light: '#5e636d', dark: '#9aa0aa', note: 'Secondary text, hints and the model name.' },
  { name: '--aic-surface', group: 'Surfaces', kind: 'color', light: '#ffffff', dark: '#17181d', note: 'Background of the chat, the popup and the connect window.' },
  { name: '--aic-ground', group: 'Surfaces', kind: 'color', light: '#f6f7f9', dark: '#0e0f13', note: 'Background behind cards and the question box.' },
  { name: '--aic-border', group: 'Surfaces', kind: 'color', light: '#e6e8ec', dark: '#2a2c33', note: 'Lines between parts of the module.' },
  { name: '--aic-chip', group: 'Surfaces', kind: 'color', light: '#ffffff', note: 'Suggestion chips.' },
  { name: '--aic-chip-ink', group: 'Surfaces', kind: 'color', light: '#0b0d12', note: 'Text on suggestion chips.' },
  { name: '--aic-stripe', group: 'Surfaces', kind: 'color', light: '#15161a', dark: '#050506', note: 'Dark stripe of the connect window.' },
  { name: '--aic-backdrop', group: 'Surfaces', kind: 'color', light: 'rgba(11, 13, 18, 0.42)', dark: 'rgba(0, 0, 0, 0.6)', note: 'Dim layer behind a full screen module.' },
  { name: '--aic-accent', group: 'Accent', kind: 'color', light: '#0b0d12', dark: '#f3f4f6', note: 'Send button, launcher and main actions.' },
  { name: '--aic-accent-ink', group: 'Accent', kind: 'color', light: '#ffffff', dark: '#0e0f13', note: 'Text and icons on the accent colour.' },
  { name: '--aic-cyan', group: 'Live connection', kind: 'color', light: '#0ab9f7', note: 'The live connection ring.' },
  { name: '--aic-cyan-soft', group: 'Live connection', kind: 'color', light: '#7fddfb', note: 'Soft ring and progress.' },
  { name: '--aic-cyan-faint', group: 'Live connection', kind: 'color', light: '#cff4fc', dark: '#0f3a49', note: 'Faint highlight of a running tool.' },
  { name: '--aic-halo', group: 'Live connection', kind: 'color', light: '#e3f8fd', dark: '#0c2a35', note: 'Halo around the connected mark.' },
  { name: '--aic-danger', group: 'States', kind: 'color', light: '#c4321f', dark: '#ff8a7a', note: 'Errors and refusals.' },
  { name: '--aic-focus', group: 'States', kind: 'color', light: '#046b92', dark: '#0ab9f7', note: 'Keyboard focus ring.' },
  { name: '--aic-field-edge', group: 'States', kind: 'color', light: '#7c818b', dark: '#747986', note: 'Edge of the question field.' },
  { name: '--aic-shadow', group: 'Shape and size', kind: 'shadow', light: '0 24px 64px rgba(11, 13, 18, 0.2)', dark: '0 24px 64px rgba(0, 0, 0, 0.55)', note: 'Shadow of floating modules.' },
  { name: '--aic-radius', group: 'Shape and size', kind: 'length', light: '24px', note: 'Corner radius of the module.' },
  { name: '--aic-panel-width', group: 'Shape and size', kind: 'length', light: '420px', note: 'Width of the side panel.' },
  { name: '--aic-popup-width', group: 'Shape and size', kind: 'length', light: '400px', note: 'Width of the popup.' },
  { name: '--aic-popup-height', group: 'Shape and size', kind: 'length', light: '640px', note: 'Height of the popup.' },
  { name: '--aic-inline-height', group: 'Shape and size', kind: 'length', light: '560px', note: 'Height of the inline chat.' },
  { name: '--aic-page-width', group: 'Shape and size', kind: 'length', light: '760px', note: 'Reading width of the full page mode.' },
  { name: '--aic-font', group: 'Type', kind: 'font', light: 'inherit', note: 'Font of the module. inherit takes the page font.' },
  { name: '--aic-mono', group: 'Type', kind: 'font', light: "'Reddit Mono', ui-monospace, 'SF Mono', Menlo, monospace", note: 'Font of code blocks.' },
];

export const TOKEN_NAMES = new Set(TOKENS.map((token) => token.name));

export function tokenDefault(name: string, mode: 'light' | 'dark'): string | undefined {
  const token = TOKENS.find((t) => t.name === name);
  if (!token) return undefined;
  return mode === 'dark' ? token.dark ?? token.light : token.light;
}

export function hasDarkValue(name: string): boolean {
  return TOKENS.some((t) => t.name === name && t.dark !== undefined);
}
