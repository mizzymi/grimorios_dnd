// Los símbolos del grimorio: un dibujo en color por elemento, con sus dos colores principales.
// Para añadir otro: guarda su imagen con fondo transparente en src/simbolos/ y apúntalo en LISTA.
import { SYM } from './art';
import type { CapaImagen } from './tipos';

const LISTA: [archivo: string, nombre: string, ancho: number, alto: number, primario: string, secundario: string][] = [
  ['fuego', 'Fuego', 281, 860, '#83392d', '#d18241'],
  ['agua', 'Agua', 315, 860, '#2f5b5d', '#97b5ae'],
  ['tierra', 'Tierra', 223, 860, '#5e6a41', '#a0804c'],
  ['viento', 'Viento', 316, 860, '#50553c', '#969c8b'],
  ['rayo', 'Rayo', 290, 860, '#6b7a9f', '#837493'],
  ['hielo', 'Hielo', 296, 860, '#444c56', '#798592'],
  ['magma', 'Magma', 339, 860, '#3d2d25', '#c8581a'],
  ['naturaleza', 'Naturaleza', 283, 860, '#61673e', '#a0a772'],
  ['luz', 'Luz', 310, 860, '#745c38', '#e2b563'],
  ['sombra', 'Sombra', 293, 860, '#4a353b', '#765861'],
  ['celestial', 'Celestial', 277, 860, '#453b7c', '#b8935a'],
  ['mistico', 'Místico', 297, 860, '#5f4e6e', '#9e8cae'],
  ['neutral', 'Neutral', 322, 860, '#3b3834', '#8a847e'],
];
const FOTOS = import.meta.glob<string>('./simbolos/*.webp', { eager: true, query: '?url', import: 'default' });
/** Las mismas imágenes reducidas al compilar (vite-imagetools). */
const MINIS = import.meta.glob<string>('./simbolos/*.webp', {
  eager: true,
  query: '?h=224&format=webp&quality=80',
  import: 'default',
});

/** El prefijo distingue estos ids de los de la primera versión, que ya no existen. */
export const idElemento = (archivo: string) => 'el-' + archivo;
export const ELEMENTOS = LISTA.map(([archivo]) => idElemento(archivo));
function imagenes(archivo: string) {
  const img = FOTOS[`./simbolos/${archivo}.webp`],
    // En la versión de un solo archivo no hay reducidas: se reutiliza la grande.
    mini = import.meta.env.MODE === 'unico' ? img : MINIS[`./simbolos/${archivo}.webp`];
  if (!img || !mini) throw new Error('Falta la imagen del símbolo ' + archivo);
  return { img, mini };
}
for (const [archivo, name, w, h] of LISTA)
  SYM[idElemento(archivo)] = { name, group: 'Elementos', w: 100, h: (100 * h) / w, ...imagenes(archivo) };

/** El sello de lacre que hace oficial un libro. No sale entre los símbolos ni lo usan los círculos. */
export const SELLO = 'sello-arcano';
/** La cera tiene grosor: una sombra pegada al canto y otra que cae sobre el papel. Van sueltas porque no giran con el sello. */
export const SOMBRAS: [id: string, dx: number, dy: number][] = [
  ['sello-sombra', 3.4, 2.6],
  ['sello-canto', 1.3, 1],
];
for (const [id, archivo] of [[SELLO, 'sello'], ...SOMBRAS.map(([id]) => [id, id])] as [string, string][])
  SYM[id] = {
    name: 'Sello arcano',
    group: 'Sellos',
    w: 100,
    h: (100 * 704) / 692,
    ...imagenes(archivo),
  };

/** Colores principales de cada símbolo, tomados de su dibujo: [primario, secundario]. */
export const PALETA: Partial<Record<string, [string, string]>> = Object.fromEntries(
  LISTA.map(([archivo, , , , a, b]) => [idElemento(archivo), [a, b]]),
);
/** Color especial de los círculos: el de su símbolo. */
export const DEL_SIMBOLO = 'simbolo';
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
  im.src = SYM[sym]!.img;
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
  if (i.tint === ORIGINAL) return SYM[i.sym]!.img;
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
