// Los símbolos del grimorio: un dibujo en color por elemento.
// Para añadir otro: guarda su imagen con fondo transparente en src/simbolos/ y apúntalo en LISTA.
import { SYM } from './art';
import type { CapaImagen } from './tipos';

const LISTA: [archivo: string, nombre: string, ancho: number, alto: number][] = [
  ['fuego', 'Fuego', 281, 860],
  ['agua', 'Agua', 315, 860],
  ['tierra', 'Tierra', 223, 860],
  ['viento', 'Viento', 316, 860],
  ['rayo', 'Rayo', 290, 860],
  ['hielo', 'Hielo', 296, 860],
  ['magma', 'Magma', 339, 860],
  ['naturaleza', 'Naturaleza', 283, 860],
  ['luz', 'Luz', 310, 860],
  ['sombra', 'Sombra', 293, 860],
  ['celestial', 'Celestial', 383, 860],
  ['mistico', 'Místico', 297, 860],
  ['neutral', 'Neutral', 322, 860],
];
const FOTOS = import.meta.glob<string>('./simbolos/*.webp', { eager: true, query: '?url', import: 'default' });

/** Los ids llevan prefijo para no chocar con los símbolos antiguos del mismo nombre. */
export const idElemento = (archivo: string) => 'el-' + archivo;
export const ELEMENTOS = LISTA.map(([archivo]) => idElemento(archivo));
for (const [archivo, name, w, h] of LISTA) {
  const img = FOTOS[`./simbolos/${archivo}.webp`];
  if (!img) throw new Error('Falta la imagen del símbolo ' + archivo);
  SYM[idElemento(archivo)] = { name, group: 'Elementos', s: '', f: '', w: 100, h: (100 * h) / w, img };
}

/** Color especial: el dibujo con sus propios colores. */
export const ORIGINAL = 'original';

export interface Pixeles {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}
const pixeles: Record<string, Promise<Pixeles>> = {};
export const claveImagen = (i: Pick<CapaImagen, 'sym' | 'tint'>) => i.sym + '|' + i.tint;

/** Píxeles del dibujo, en su color o pasados a una tinta: lo oscuro cubre más y lo claro queda aguado. */
export const getPixels = (i: Pick<CapaImagen, 'sym' | 'tint'>): Promise<Pixeles> =>
  (pixeles[claveImagen(i)] ??= load(i.sym, i.tint));
async function load(sym: string, tint: string): Promise<Pixeles> {
  const im = new Image();
  im.src = SYM[sym]!.img!;
  await im.decode();
  const w = im.naturalWidth,
    h = im.naturalHeight,
    c = Object.assign(document.createElement('canvas'), { width: w, height: h }),
    x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(im, 0, 0);
  const { data } = x.getImageData(0, 0, w, h);
  if (tint === ORIGINAL) return { data, w, h };
  const luz = (k: number) => data[k]! * 0.3 + data[k + 1]! * 0.59 + data[k + 2]! * 0.11,
    all: number[] = [];
  for (let k = 0; k < data.length; k += 4) if (data[k + 3]! > 128) all.push(luz(k));
  all.sort((a, b) => a - b);
  const lo = all[Math.floor(all.length * 0.03)] ?? 0,
    hi = all[Math.floor(all.length * 0.95)] ?? 255,
    rgb = [1, 3, 5].map((k) => parseInt(tint.slice(k, k + 2), 16));
  for (let k = 0; k < data.length; k += 4) {
    const t = Math.min(1, Math.max(0, (luz(k) - lo) / (hi - lo || 1)));
    data[k] = rgb[0]!;
    data[k + 1] = rgb[1]!;
    data[k + 2] = rgb[2]!;
    data[k + 3] = data[k + 3]! * (1 - 0.85 * t);
  }
  return { data, w, h };
}

const urls: Record<string, string> = {},
  waiting = new Set<string>();
/** Dirección para la pantalla. Las versiones a tinta se preparan aparte: `ready` avisa cuando están. */
export function imageUrl(i: CapaImagen, ready: () => void): string {
  if (i.tint === ORIGINAL) return SYM[i.sym]!.img!;
  const k = claveImagen(i);
  if (!urls[k] && !waiting.has(k)) {
    waiting.add(k);
    void getPixels(i).then(({ data, w, h }) => {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
      c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
      c.toBlob((b) => {
        waiting.delete(k);
        if (b) {
          urls[k] = URL.createObjectURL(b);
          ready();
        }
      });
    });
  }
  return urls[k] ?? '';
}
