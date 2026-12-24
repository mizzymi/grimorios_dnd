// Fondos de página generados en el navegador (sin imágenes externas).
import { hash, rng } from './art';
import { ORIGINAL, PALETA } from './elementos';
import type { Azar, Tinta } from './tipos';

type RGB = [number, number, number];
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
const cache: Record<string, Promise<Fondo>> = {},
  W = 1000,
  H = 1415;
function noise(R: Azar, cells: number) {
  const w = cells,
    h = Math.ceil(cells * 1.415),
    c = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    x = c.getContext('2d')!,
    d = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = R() * 255;
    d.data.set([v, v, v, 255], i * 4);
  }
  x.putImageData(d, 0, 0);
  return c;
}
/** Grano del cuero: bultitos con la luz arriba y la sombra abajo. */
function grain(x: CanvasRenderingContext2D, R: Azar) {
  x.lineWidth = 1.6;
  for (let i = 0; i < 9000; i++) {
    const a = R() * W,
      b = R() * H,
      r = 4 + R() * 6,
      z = R() * 0.8;
    x.strokeStyle = '#0000002e';
    x.beginPath();
    x.arc(a, b, r, z, z + 2.4);
    x.stroke();
    x.strokeStyle = '#ffffff12';
    x.beginPath();
    x.arc(a, b, r, z + 3.3, z + 5.2);
    x.stroke();
  }
}
async function make(id: string): Promise<Fondo> {
  const t = tipo(id),
    cuero = id.startsWith(CUERO),
    R = rng(hash(id) + 5),
    c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    x = c.getContext('2d', { willReadFrequently: true })!;
  x.fillStyle = '#808080';
  x.fillRect(0, 0, W, H);
  if (t.burn) {
    x.imageSmoothingQuality = 'high';
    for (const [n, a] of [
      [4, 0.5],
      [9, 0.45],
      [22, 0.38],
      [60, 0.28],
      [170, 0.2],
      [480, 0.16],
    ] as const) {
      x.globalAlpha = a;
      x.drawImage(noise(R, n), -40, -40, W + 80, H + 80);
    }
    x.globalAlpha = 1;
    const im = x.getImageData(0, 0, W, H),
      p = im.data;
    for (let y = 0, i = 0; y < H; y++)
      for (let q = 0; q < W; q++, i += 4) {
        const n = p[i]! / 255,
          m = Math.min(1, Math.max(0, (n - 0.5) * 2.6 + 0.5)),
          e = Math.min(q, W - q, y, H - y),
          f = Math.min(1, t.burn * Math.exp(-(e + (n - 0.5) * 150) / 42)),
          g = f < 0 ? 0 : f;
        for (const k of [0, 1, 2] as const) {
          const v = t.b[k] + (t.a[k] - t.b[k]) * m;
          p[i + k] = v + (t.edge[k] - v) * g;
        }
      }
    x.putImageData(im, 0, 0);
    if (cuero) grain(x, R);
    x.globalCompositeOperation = id === 'noche' ? 'screen' : 'multiply'; // fibras y manchas
    x.strokeStyle = id === 'noche' ? '#1b1620' : '#d9bf90';
    x.lineWidth = 1;
    for (let i = 0; i < (cuero ? 0 : 240); i++) {
      const a = R() * W,
        b = R() * H,
        l = 10 + R() * 40,
        z = R() * 6;
      x.globalAlpha = 0.35;
      x.beginPath();
      x.moveTo(a, b);
      x.quadraticCurveTo(
        a + (l / 2) * Math.cos(z),
        b + (l / 2) * Math.sin(z) + 6,
        a + l * Math.cos(z),
        b + l * Math.sin(z),
      );
      x.stroke();
    }
  } else {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, W, H);
  }
  const blob = await new Promise<Blob>((ok, no) =>
    c.toBlob((v) => (v ? ok(v) : no(new Error('Sin memoria para el fondo'))), 'image/jpeg', 0.86),
  );
  return { url: URL.createObjectURL(blob), jpg: new Uint8Array(await blob.arrayBuffer()), w: W, h: H };
}
export const getPaper = (id: string): Promise<Fondo> => (cache[id] ??= make(id));
