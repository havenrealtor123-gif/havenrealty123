// Colours and font of a micropage. Three colours are turned into the variables
// of each model; every text keeps a readable contrast whatever the choice.
// No choice at all means no variable: the model keeps its original look.
import type { MicropageLayout } from './micropage';

export type Colors = { primary: string; secondary: string; accent: string };
export type MicropageTheme = Colors & { palette: string; font: string };

export const PALETTES: (Colors & { id: string; name: string; description: string })[] = [
  { id: 'ocean', name: 'Océan', description: 'Bord de mer, confiance', primary: '#12406b', secondary: '#e2eef7', accent: '#f2b84b' },
  { id: 'foret', name: 'Forêt', description: 'Nature, maisons de charme', primary: '#1f4d3a', secondary: '#e6f0e6', accent: '#d9b036' },
  { id: 'terracotta', name: 'Terracotta', description: 'Sud, matières chaudes', primary: '#99402a', secondary: '#f8e8de', accent: '#f0a35e' },
  { id: 'bordeaux', name: 'Bordeaux', description: 'Élégance, hôtels particuliers', primary: '#6b1a33', secondary: '#f6e4e9', accent: '#e5a95c' },
  { id: 'ardoise', name: 'Ardoise', description: 'Sobre, contemporain', primary: '#2f4256', secondary: '#e6ebf0', accent: '#6cbdd0' },
  { id: 'prestige', name: 'Prestige', description: 'Luxe, bleu nuit et or', primary: '#14213d', secondary: '#f0ebdd', accent: '#d4a24c' },
  { id: 'lagon', name: 'Lagon', description: 'Tropical, vacances', primary: '#0b666d', secondary: '#dcf2f0', accent: '#ff8a70' },
  { id: 'olivier', name: 'Olivier', description: 'Campagne, authenticité', primary: '#55612c', secondary: '#f0f1de', accent: '#e39a4c' },
  { id: 'lavande', name: 'Lavande', description: 'Douceur, Provence', primary: '#4f3d8f', secondary: '#ebe6fa', accent: '#f4bd4f' },
  { id: 'graphite', name: 'Graphite', description: 'Loft, architecture', primary: '#2a2a2c', secondary: '#eeeeec', accent: '#f0714a' },
];

/** `stack` uses the variables declared in micropage-fonts.ts; `width` compensates wide letters. */
export const FONTS: { id: string; name: string; description: string; head: string; body: string; weight: number; width: number }[] = [
  { id: 'urbanist', name: 'Urbanist', description: 'Moderne et ronde', head: 'essentiel', body: 'essentiel', weight: 700, width: 1 },
  { id: 'outfit', name: 'Outfit', description: 'Géométrique', head: 'immersion', body: 'immersion', weight: 600, width: 0.95 },
  { id: 'figtree', name: 'Figtree', description: 'Simple et nette', head: 'carnet-text', body: 'carnet-text', weight: 700, width: 0.95 },
  { id: 'dm-sans', name: 'DM Sans', description: 'Neutre, agence', head: 'dm-sans', body: 'dm-sans', weight: 700, width: 0.93 },
  { id: 'montserrat', name: 'Montserrat', description: 'Classique de l’immobilier', head: 'montserrat', body: 'montserrat', weight: 700, width: 0.8 },
  { id: 'poppins', name: 'Poppins', description: 'Dynamique', head: 'poppins', body: 'poppins', weight: 600, width: 0.82 },
  { id: 'gabarito', name: 'Gabarito', description: 'Amicale', head: 'mosaique', body: 'mosaique', weight: 700, width: 1 },
  { id: 'playfair', name: 'Playfair Display', description: 'Élégante, haut de gamme', head: 'playfair', body: 'carnet-text', weight: 600, width: 0.92 },
  { id: 'cormorant', name: 'Cormorant Garamond', description: 'Luxe, très fine', head: 'cormorant', body: 'carnet-text', weight: 600, width: 1 },
  { id: 'lora', name: 'Lora', description: 'Chaleureuse', head: 'lora', body: 'carnet-text', weight: 600, width: 0.93 },
  { id: 'newsreader', name: 'Newsreader', description: 'Magazine', head: 'carnet', body: 'carnet-text', weight: 500, width: 1 },
  { id: 'marcellus', name: 'Marcellus', description: 'Méditerranéenne', head: 'riviera', body: 'carnet-text', weight: 400, width: 0.95 },
];

/** Original colours of each model, used as the starting point of a custom palette. */
export const MODEL_COLORS: Record<MicropageLayout, Colors> = {
  essentiel: { primary: '#0e5c49', secondary: '#eef3f1', accent: '#c98300' },
  immersion: { primary: '#241a22', secondary: '#fbf3f0', accent: '#ffb4a0' },
  carnet: { primary: '#23483f', secondary: '#f7f4ec', accent: '#23483f' },
  riviera: { primary: '#1f3fc4', secondary: '#dfeaff', accent: '#ffdc4e' },
  mosaique: { primary: '#23153d', secondary: '#cdb9ff', accent: '#ff7a45' },
};

export const EMPTY_THEME: MicropageTheme = { palette: '', primary: '', secondary: '', accent: '', font: '' };
export const hexColor = (value: unknown) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : '');

export function sanitizeTheme(raw: unknown): MicropageTheme {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const font = FONTS.find((item) => item.id === r.font)?.id ?? '';
  const known = PALETTES.find((item) => item.id === r.palette);
  if (known) return { palette: known.id, primary: known.primary, secondary: known.secondary, accent: known.accent, font };
  const [primary, secondary, accent] = [hexColor(r.primary), hexColor(r.secondary), hexColor(r.accent)];
  return r.palette === 'custom' && primary && secondary && accent ? { palette: 'custom', primary, secondary, accent, font } : { ...EMPTY_THEME, font };
}

// --- Colour maths ---------------------------------------------------------
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const triplet = (hex: string) => rgb(hex).join(' ');
/** `amount` of `b` poured into `a`. */
const mix = (a: string, b: string, amount: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
};
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Moves a colour towards white or black, as little as possible, until `fits`. */
const shift = (color: string, towards: string, fits: (value: string) => boolean) => {
  for (let amount = 0; amount < 1; amount += 0.03) { const value = mix(color, towards, amount); if (fits(value)) return value; }
  return towards;
};
const W = '#ffffff', K = '#000000';
const darker = (color: string, on: string[], ratio: number) => shift(color, K, (value) => on.every((bg) => contrast(value, bg) >= ratio));
const lighter = (color: string, on: string[], ratio: number) => shift(color, W, (value) => on.every((bg) => contrast(value, bg) >= ratio));

const dataURI = (width: number, height: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`)}")`;
/** Same drawing as frise.svg. */
const tiles = (main: string, star: string, dot: string, line: string) => dataURI(56, 56, `<path fill="#fff" d="M0 0h56v56H0z"/><path d="M0 0h20a20 20 0 0 1-20 20zM56 0v20a20 20 0 0 1-20-20zM0 56V36a20 20 0 0 1 20 20zM56 56H36a20 20 0 0 1 20-20z" fill="${main}"/><path d="M28 6C34 20 36 22 50 28C36 34 34 36 28 50C22 36 20 34 6 28C20 22 22 20 28 6z" fill="${star}"/><circle cx="28" cy="28" r="6" fill="${dot}"/><path d="M0 0h56v56H0z" fill="none" stroke="${line}"/>`);
const SHAPES: Record<string, string> = {
  q: 'M0 0h100a100 100 0 0 1-100 100z', h: 'M0 100a50 50 0 0 1 100 0z', d: 'M18 50a32 32 0 0 1 64 0a32 32 0 0 1-64 0z',
  s: 'M0 100L50 30L100 100z', a: 'M15 100V50a35 35 0 0 1 70 0v50z',
};
type Piece = [shape: string, x: number, y: number, color: string, turn: number, ground: string];
/** Same drawings as mosaique-large.svg and mosaique-carre.svg. */
const mosaic = (width: number, height: number, pieces: Piece[]) => dataURI(width, height, pieces.map(([shape, x, y, color, turn, ground]) =>
  `<g transform="translate(${x * 100} ${y * 100}) rotate(${turn} 50 50)"><path fill="${ground}" d="M-.5-.5h101v101h-101z"/><path d="${SHAPES[shape]}" fill="${color}"/></g>`).join(''));

/** CSS variables of a model for three colours. */
export function colorVars(layout: MicropageLayout, { primary, secondary, accent }: Colors): Record<string, string> {
  // A pale ground from the secondary colour, a near-black ink from the main one.
  const ground = shift(secondary, W, (value) => luminance(value) >= 0.8);
  const ink = darker(mix(primary, K, 0.45), [ground, W], 11);
  const main = darker(primary, [ground, W], 5);
  const soft = darker(mix(ink, ground, 0.35), [ground, W], 5);
  const line = mix(ground, ink, 0.13);
  // White or dark lettering on the accent, whichever reads best.
  const accentInk = contrast(accent, ink) >= contrast(accent, W) ? ink : W;
  const flag = accentInk === W ? darker(accent, [W], 4.6) : lighter(accent, [ink], 4.6);
  const star = darker(accent, [W, ground], 3);
  const light = { '--ink': ink, '--soft': soft, '--line': line, '--main': main, '--on': W, '--bar-ink': ink, '--bar-main': main, '--bar-on': W, '--star': star, '--tag': flag, '--tag-ink': accentInk, '--send': main };

  if (layout === 'essentiel') return { ...light, '--bg': ground, '--card': W, '--tint': mix(W, main, 0.09), '--bar': W };
  if (layout === 'carnet') {
    const paper = mix(ground, W, 0.35);
    return { ...light, '--bg': paper, '--card': paper, '--tint': mix(ground, main, 0.08), '--bar': W };
  }
  if (layout === 'immersion') {
    const night = shift(mix(primary, K, 0.2), K, (value) => luminance(value) <= 0.022);
    const card = mix(night, W, 0.09), glow = lighter(accent, [night, card, mix(night, W, 0.17)], 5);
    const pale = mix(ground, W, 0.5), shade = triplet(night);
    return {
      '--bg': night, '--card': card, '--ink': pale, '--soft': lighter(mix(pale, night, 0.25), [night, card], 5), '--line': mix(night, W, 0.2), '--main': glow, '--on': darker(night, [glow], 5), '--tint': mix(night, W, 0.17),
      '--shade': shade, '--shade-area': shade, '--fig': ground, '--fig-on': ink, '--bar': pale, '--bar-ink': ink, '--bar-main': night, '--bar-on': W, '--tag': flag, '--tag-ink': accentInk, '--send': main,
    };
  }
  if (layout === 'riviera') {
    const sea = darker(primary, [W, ground], 6);
    return {
      ...light, '--bg': W, '--card': W, '--main': sea, '--bar': W, '--bar-main': sea, '--send': sea, '--tint': ground, '--star': sea,
      '--lemon': flag, '--lemon-ink': accentInk, '--lead': mix(W, sea, 0.1), '--chip': mix(sea, K, 0.32), '--wash': lighter(mix(W, flag, 0.24), [soft, ink], 4.8), '--rule': mix(ground, sea, 0.25),
      '--frise': tiles(sea, mix(sea, W, 0.5), flag, line),
    };
  }
  // Mosaïque: every tile carries the dark ink, so each one stays light enough for it.
  const tile = (color: string) => lighter(color, [ink], 5.5);
  const deep = darker(primary, [W], 6), hello = tile(mix(ground, primary, luminance(primary) < 0.03 ? 0.08 : 0.2)), warm = tile(accent), sun = tile(mix(accent, W, 0.45)), rose = tile(mix(primary, W, 0.76)), card = mix(ground, W, 0.3);
  return {
    ...light, '--bg': W, '--card': card, '--main': ink, '--bar': ink, '--bar-ink': W, '--bar-main': warm, '--bar-on': ink, '--send': ink, '--soft': darker(soft, [card, mix(W, sun, 0.4), mix(W, rose, 0.45)], 5),
    '--tint': hello, '--lilac': hello, '--tang': warm, '--sun': sun, '--pink': rose, '--star': sun, '--card-2': mix(W, sun, 0.4), '--card-3': mix(W, rose, 0.45), '--rule': mix(ink, W, 0.25),
    '--geo-large': mosaic(400, 200, [['q', 0, 0, sun, 0, rose], ['h', 1, 0, warm, 0, card], ['d', 2, 0, deep, 0, sun], ['a', 3, 0, W, 0, warm], ['s', 0, 1, deep, 0, hello], ['q', 1, 1, W, 90, warm], ['a', 2, 1, rose, 0, deep], ['q', 3, 1, hello, 180, card]]),
    '--geo-square': mosaic(200, 200, [['a', 0, 0, W, 0, warm], ['q', 1, 0, sun, 90, deep], ['h', 0, 1, rose, 0, deep], ['d', 1, 1, warm, 0, sun]]),
  };
}

/** Everything to put on the `.mp` element; empty when the agent kept the original look. */
export function themeVars(layout: MicropageLayout, theme: MicropageTheme): Record<string, string> {
  const font = FONTS.find((item) => item.id === theme.font);
  const serif = font && ['playfair', 'cormorant', 'lora', 'newsreader', 'marcellus'].includes(font.id);
  return {
    ...(theme.palette ? colorVars(layout, theme) : {}),
    ...(font ? { '--head': `var(--font-mp-${font.head}),${serif ? 'Georgia,serif' : 'sans-serif'}`, '--body': `var(--font-mp-${font.body}),'Segoe UI',sans-serif`, '--head-weight': String(font.weight), '--head-width': String(font.width) } : {}),
  };
}
