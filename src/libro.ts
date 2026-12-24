// Cómo se reparten las páginas en un libro: la primera es la portada y la última, la contraportada.
import type { Pagina } from './tipos';

/** Hoja en blanco que cierra el libro cuando el interior tiene un número impar de páginas. */
export const HUECO = -1;
/** Página de la izquierda y de la derecha. null: ese lado no existe porque el libro está cerrado. */
export type Abierto = readonly [number | null, number | null];

export const esTapa = (ps: readonly Pagina[], i: number) => i === 0 || i === ps.length - 1;
export const nombre = (ps: readonly Pagina[], i: number) =>
  i === 0 ? 'Portada' : i === ps.length - 1 ? 'Contraportada' : `Página ${i}`;
/** Aperturas del libro: 0 es cerrado por delante y la última, cerrado por detrás. */
const ultima = (n: number) => Math.ceil((n - 2) / 2) + 1;
export const apertura = (n: number, i: number) => (i <= 0 ? 0 : i >= n - 1 ? ultima(n) : Math.ceil(i / 2));
export const lados = (n: number, a: number): Abierto => {
  if (a <= 0) return [null, 0];
  if (a >= ultima(n)) return [n - 1, null];
  return [2 * a - 1, 2 * a < n - 1 ? 2 * a : HUECO];
};
/** Primera página de la apertura vecina, o null si el libro no sigue. */
export const vecina = (n: number, i: number, paso: 1 | -1): number | null => {
  const a = apertura(n, i) + paso;
  if (a < 0 || a > ultima(n)) return null;
  const [izq, der] = lados(n, a);
  return izq ?? der;
};
