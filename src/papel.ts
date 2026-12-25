// Fondos de página generados en el navegador (sin imágenes externas).
import { ORIGINAL, PALETA } from './elementos';
import { H, W, pintar, type Encargo, type RGB } from './pergamino';
import type { Respuesta } from './pergamino.worker';
import type { Tinta } from './tipos';

export interface Fondo {
  url: string;
  jpg: Uint8Array<ArrayBuffer>;
  w: number;
  h: number;
}
export const TIPOS: Record<string, { name: string; a: RGB; b: RGB; edge: RGB; burn: number }> = {
  pergamino: { name: 'Pergamino', a: [226, 201, 150], b: [198, 160, 104], edge: [104, 62, 26], burn: 0.75 },
  antiguo: { name: 'Quemado', a: [203, 165, 108], b: [160, 112, 62], edge: [38, 18, 8], burn: 1.25 },
  marfil: { name: 'Marfil', a: [244, 238, 226], b: [222, 208, 186], edge: [150, 116, 78], burn: 0.45 },
  blanco: { name: 'Blanco', a: [255, 255, 255], b: [255, 255, 255], edge: [255, 255, 255], burn: 0 },
  noche: { name: 'Pergamino negro', a: [38, 32, 42], b: [22, 18, 27], edge: [4, 3, 6], burn: 0.9 },
};
/** El cuero lleva su color en el propio nombre: «cuero:#5c1a27». */
export const CUERO = 'cuero:';
export const esPapel = (id: string) => Object.hasOwn(TIPOS, id) || /^cuero:#[0-9a-f]{6}$/i.test(id);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const tipo = (id: string): { a: RGB; b: RGB; edge: RGB; burn: number } => {
  if (!id.startsWith(CUERO)) return TIPOS[id] ?? TIPOS['pergamino']!;
  const c = rgb(id.slice(CUERO.length)),
    f = (k: number, m = 0) => c.map((v) => Math.min(255, v * k + m)) as RGB;
  return { a: f(1.12, 8), b: f(0.86), edge: f(0.35), burn: 0.7 };
};
/** Color plano que resume un papel. */
export const tono = (id: string) => `rgb(${tipo(id).b.map(Math.round).join(' ')})`;
const TINTAS: Record<'claro' | 'oscuro', Record<string, string>> = {
  claro: { tinta: '#1b120c', sangre: '#a21a10', lapis: '#1f3f8f', oro: '#96690f', verde: '#2c5a34', sepia: '#6d4521' },
  oscuro: { tinta: '#ece0c2', sangre: '#f0583f', lapis: '#86a8ff', oro: '#e5b94c', verde: '#86c48e', sepia: '#c79a68' },
};
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Oscurece o aclara un color, sin cambiarle el tono, solo lo necesario para que se vea sobre el papel. */
const fondo = (paper: string) => {
  const t = tipo(paper);
  return luminance(t.a.map((v, i) => (v + t.b[i]!) / 2));
};
export const oscuro = (paper: string) => fondo(paper) < 0.2;
function readable(hex: string, paper: string): string {
  const bg = fondo(paper),
    dark = bg < 0.2,
    min = dark ? 4.5 : 2;
  const c = rgb(hex);
  let out: number[] = c;
  for (let k = 0; k <= 1; k += 0.04) {
    out = c.map((v) => (dark ? v + (255 - v) * k : v * (1 - k)));
    const l = luminance(out);
    if ((Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05) >= min) break;
  }
  return '#' + out.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
const DE_ELEMENTOS = new Set(Object.values(PALETA).flat());
/** Los colores de los elementos se ajustan al papel; uno elegido a mano se respeta tal cual. */
export const inkFor = (paper: string): Tinta => {
  const t = oscuro(paper) ? TINTAS.oscuro : TINTAS.claro;
  return (c) =>
    c === ORIGINAL
      ? c
      : (t[c] ?? (/^#[0-9a-f]{6}$/i.test(c) ? (DE_ELEMENTOS.has(c) ? readable(c, paper) : c) : t['tinta']!));
};

/** Hilo que pinta los fondos, o null si aquí no se puede: entonces se pintan en la propia página. */
let hilo: Worker | null = null;
const espera: Record<string, { ok: (b: Blob) => void; no: (e: Error) => void }> = {};
if (import.meta.env.MODE !== 'unico' && typeof Worker === 'function' && typeof OffscreenCanvas === 'function') {
  try {
    hilo = new Worker(new URL('./pergamino.worker.ts', import.meta.url), { type: 'module' });
    hilo.onmessage = ({ data }: MessageEvent<Respuesta>) => {
      if ('blob' in data) espera[data.id]?.ok(data.blob);
      else espera[data.id]?.no(new Error(data.error));
      delete espera[data.id];
    };
    hilo.onerror = () => {
      hilo = null;
      for (const [id, { no }] of Object.entries(espera)) {
        delete espera[id];
        no(new Error('No arranca el hilo de los fondos'));
      }
    };
  } catch {
    hilo = null;
  }
}
const enHilo = (e: Encargo) =>
  new Promise<Blob>((ok, no) => {
    if (!hilo) return no(new Error('Sin hilo'));
    espera[e.id] = { ok, no };
    hilo.postMessage(e);
  });
async function make(id: string): Promise<Fondo> {
  const { a, b, edge, burn } = tipo(id),
    e: Encargo = { id, cuero: id.startsWith(CUERO), a, b, edge, burn },
    blob = await enHilo(e).catch(() => pintar(e));
  return { url: URL.createObjectURL(blob), jpg: new Uint8Array(await blob.arrayBuffer()), w: W, h: H };
}
const cache: Record<string, Promise<Fondo>> = {};
export const getPaper = (id: string): Promise<Fondo> => (cache[id] ??= make(id));
