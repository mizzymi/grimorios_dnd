// Dibujo de los fondos. Tarda, así que se hace en un hilo aparte (pergamino.worker.ts) si el navegador puede.
import { hash, rng } from './art';
import type { Azar } from './tipos';

export type RGB = [number, number, number];
/** Todo lo que hace falta para pintar un papel. */
export interface Encargo {
  id: string;
  cuero: boolean;
  a: RGB;
  b: RGB;
  edge: RGB;
  burn: number;
}
type Contexto = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export const W = 1000,
  H = 1415;
// En el hilo aparte no hay «document».
const lienzo = (width: number, height: number): HTMLCanvasElement | OffscreenCanvas =>
  typeof document === 'undefined'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
function noise(R: Azar, cells: number) {
  const w = cells,
    h = Math.ceil(cells * 1.415),
    c = lienzo(w, h),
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
function grain(x: Contexto, R: Azar) {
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
/** Dibuja un fondo y lo devuelve como JPEG. */
export async function pintar({ id, cuero, ...t }: Encargo): Promise<Blob> {
  const R = rng(hash(id) + 5),
    c = lienzo(W, H),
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
      p = im.data,
      [a0, a1, a2] = t.a,
      [b0, b1, b2] = t.b,
      [e0, e1, e2] = t.edge;
    for (let y = 0, i = 0; y < H; y++)
      for (let q = 0; q < W; q++, i += 4) {
        const n = p[i]! / 255,
          m = Math.min(1, Math.max(0, (n - 0.5) * 2.6 + 0.5)),
          e = Math.min(q, W - q, y, H - y),
          f = Math.min(1, t.burn * Math.exp(-(e + (n - 0.5) * 150) / 42)),
          g = f < 0 ? 0 : f;
        // Sin bucle interior: son 1,4 millones de puntos.
        const r0 = b0 + (a0 - b0) * m,
          r1 = b1 + (a1 - b1) * m,
          r2 = b2 + (a2 - b2) * m;
        p[i] = r0 + (e0 - r0) * g;
        p[i + 1] = r1 + (e1 - r1) * g;
        p[i + 2] = r2 + (e2 - r2) * g;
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
  if ('toBlob' in c) {
    return new Promise((ok, no) =>
      c.toBlob((v) => (v ? ok(v) : no(new Error('Sin memoria para el fondo'))), 'image/jpeg', 0.86),
    );
  }
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
}
