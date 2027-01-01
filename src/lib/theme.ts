import DOMPurify from 'dompurify';

/** The places a theme has to draw. `door` is outside; the rest sit inside. */
export const SPOTS = ['pet', 'menu', 'board', 'notepad', 'links', 'learn'] as const;
export type Spot = (typeof SPOTS)[number];
export type Box = [x: number, y: number, w: number, h: number];
export type Piece = { art: string; wide: Box; tall: Box };
export const WIDE = { w: 1600, h: 1000 };
export const TALL = { w: 900, h: 1600 };

export const COLOR_KEYS = ['paper', 'paper2', 'ink', 'soft', 'line', 'accent', 'accentInk', 'wood', 'wood2', 'woodInk', 'good', 'alert'] as const;
export type Colors = Record<(typeof COLOR_KEYS)[number], string>;
export const FONTS: Record<string, string> = {
  mincho: "'Shippori Mincho', Georgia, serif",
  maru: "'Zen Maru Gothic', system-ui, sans-serif",
  klee: "'Klee One', cursive",
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, Menlo, Consolas, monospace",
};
export type Theme = {
  /** The ray traced café is built in. Theme files are always drawings. */
  scene?: '3d';
  format: 'semester-cafe-theme-1'; id: string; name: string; blurb: string; dark: boolean;
  colors: Colors; fonts: { display: string; body: string; hand: string };
  words: Record<Spot | 'door', string>;
  outside: { wide: string; tall: string; door: Piece };
  inside: { wide: string; tall: string; objects: Record<Spot, Piece> };
};

const HEX = /^#[0-9a-f]{6}$/i;
const MAX_ART = 200_000;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Artwork comes from a file someone else may have made, so only drawing tags survive: no scripts, links,
 * outside pictures or style sheets. Ids are renamed so that two drawings on one page can't clash.
 */
export function cleanArt(source: string, prefix: string, fit = 'xMidYMax meet'): string {
  const inner = source.trim();
  const safe = DOMPurify.sanitize(/^<svg[\s>]/i.test(inner) ? inner : `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['a', 'image', 'feImage', 'style', 'foreignObject', 'script', 'animate', 'set', 'animateTransform', 'animateMotion'],
    RETURN_DOM: true,
  }) as unknown as HTMLElement;
  for (const el of safe.querySelectorAll('*')) {
    for (const a of [...el.attributes]) {
      if (/^(xlink:)?href$/i.test(a.name)) {
        if (a.value.startsWith('#')) el.setAttribute(a.name, `#${prefix}${a.value.slice(1)}`); else el.removeAttribute(a.name);
      } else if (a.name === 'id') el.setAttribute('id', prefix + a.value);
      else if (/url\s*\(|@import|\\/i.test(a.value)) {
        const ref = a.value.match(/^url\(\s*['"]?#([\w-]+)['"]?\s*\)$/);
        if (ref) el.setAttribute(a.name, `url(#${prefix}${ref[1]})`); else el.removeAttribute(a.name);
      }
    }
  }
  const svg = safe.querySelector('svg');
  if (!svg) return '';
  for (const a of ['width', 'height', 'x', 'y', 'style', 'class']) svg.removeAttribute(a);
  svg.setAttribute('preserveAspectRatio', fit);
  svg.setAttribute('aria-hidden', 'true');
  return svg.outerHTML;
}

export function parseTheme(text: string): { theme: Theme } | { problems: string[] } {
  // Claude often answers with the file inside a code fence.
  const raw = text.trim().replace(/^```\w*\s*/, '').replace(/\s*```$/, '');
  let t: Theme;
  try { t = JSON.parse(raw); } catch { return { problems: ['This is not a complete theme file. Copy everything from the first { to the last }.'] }; }
  const problems: string[] = [];
  if (!t || typeof t !== 'object' || t.format !== 'semester-cafe-theme-1') return { problems: ['This is not a Semester Café theme file. It should start with "format": "semester-cafe-theme-1".'] };
  if (typeof t.name !== 'string' || !t.name.trim()) problems.push('The theme needs a name.');
  for (const k of COLOR_KEYS) if (!HEX.test(t.colors?.[k] ?? '')) problems.push(`colors.${k} should be a colour like #2f4560.`);
  if (!problems.length) {
    const pairs: [keyof Colors, keyof Colors, number][] = [['ink', 'paper', 4.5], ['ink', 'paper2', 4.5], ['soft', 'paper', 4.5], ['accentInk', 'accent', 4.5], ['woodInk', 'wood', 4.5]];
    for (const [a, b, min] of pairs) if (contrast(t.colors[a], t.colors[b]) < min) problems.push(`colors.${a} is too hard to read on colors.${b} (contrast ${contrast(t.colors[a], t.colors[b]).toFixed(1)}, needs ${min}).`);
  }
  const art = (value: unknown, where: string) => {
    if (typeof value !== 'string' || !value.includes('<')) problems.push(`${where} has no drawing.`);
    else if (!/viewBox\s*=/.test(value)) problems.push(`${where} needs a viewBox on its <svg>.`);
    else if (value.length > MAX_ART) problems.push(`${where} is too large (over 200 KB).`);
  };
  const piece = (p: Piece | undefined, where: string) => {
    if (!p) { problems.push(`${where} is missing.`); return; }
    art(p.art, `${where}.art`);
    for (const [shape, size] of [['wide', WIDE], ['tall', TALL]] as const) {
      const b = p[shape];
      if (!Array.isArray(b) || b.length !== 4 || b.some((n) => typeof n !== 'number' || !Number.isFinite(n)) || b[2] < 40 || b[3] < 40) problems.push(`${where}.${shape} should be [x, y, width, height], at least 40 wide and tall.`);
      else if (b[0] < -b[2] / 2 || b[1] < -b[3] / 2 || b[0] + b[2] / 2 > size.w || b[1] + b[3] / 2 > size.h) problems.push(`${where}.${shape} is outside the picture.`);
    }
  };
  for (const s of ['wide', 'tall'] as const) { art(t.outside?.[s], `outside.${s}`); art(t.inside?.[s], `inside.${s}`); }
  piece(t.outside?.door, 'outside.door');
  for (const s of SPOTS) piece(t.inside?.objects?.[s], `inside.objects.${s}`);
  if (problems.length) return { problems };
  return {
    theme: {
      ...t, scene: undefined, id: 'custom', name: t.name.slice(0, 60), blurb: String(t.blurb ?? '').slice(0, 160), dark: !!t.dark,
      fonts: { display: FONTS[t.fonts?.display] ? t.fonts.display : 'maru', body: FONTS[t.fonts?.body] ? t.fonts.body : 'maru', hand: FONTS[t.fonts?.hand] ? t.fonts.hand : 'klee' },
      words: Object.fromEntries(['door', ...SPOTS].map((k) => [k, String(t.words?.[k as Spot] ?? k).slice(0, 24)])) as Theme['words'],
    },
  };
}

export function themeVars(t: Theme): Record<string, string> {
  return {
    ...Object.fromEntries(COLOR_KEYS.map((k) => [`--${k}`, t.colors[k]])),
    '--display': FONTS[t.fonts.display], '--body': FONTS[t.fonts.body], '--hand': FONTS[t.fonts.hand],
    colorScheme: t.dark ? 'dark' : 'light',
  };
}
