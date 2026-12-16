// WCAG 2.1 contrast between two colours written as #rgb, #rrggbb or rgb()/rgba().
// A colour we can't read (a var(), a name) gives null, and so does a see-through one.

export interface Rgb { r: number; g: number; b: number }

export function parseColor(value: string): Rgb | null {
  const v = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) < 1) return null;
    const [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number);
    if ([r, g, b].some((n) => n > 255)) return null;
    return { r, g, b };
  }
  return null;
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a: string, b: string): number | null {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb) return null;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

// AA for normal text is 4.5, for large text and icons 3.
export type Grade = 'AAA' | 'AA' | 'AA large' | 'Fail';

export function grade(ratio: number): Grade {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA large';
  return 'Fail';
}

// The pairs the modules actually draw text on.
export const CHECKED_PAIRS: { fg: string; bg: string; label: string; min: number }[] = [
  { fg: '--aic-ink', bg: '--aic-surface', label: 'Text on the chat', min: 4.5 },
  { fg: '--aic-muted', bg: '--aic-surface', label: 'Hints on the chat', min: 4.5 },
  { fg: '--aic-ink', bg: '--aic-ground', label: 'Text on cards', min: 4.5 },
  { fg: '--aic-accent-ink', bg: '--aic-accent', label: 'Send button', min: 4.5 },
  { fg: '--aic-chip-ink', bg: '--aic-chip', label: 'Suggestion chips', min: 4.5 },
  { fg: '--aic-danger', bg: '--aic-surface', label: 'Error text', min: 4.5 },
  { fg: '--aic-focus', bg: '--aic-surface', label: 'Focus ring', min: 3 },
];
