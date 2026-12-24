// Acceso a las letras y a los símbolos, ya como trazados.
import { ALFABETOS } from './alfabetos';
import { SYM, tf } from './art';
import type { Alfabeto, Capa, Letra, Matriz, Simbolo } from './tipos';

/** Alfabeto de imprenta: se usa cuando falta un signo y para leer en español. */
export const FALL = 'libro';
export const alfabeto = (id: string): Alfabeto => ALFABETOS[id] ?? ALFABETOS[FALL]!;
const simbolo = (id: string): Simbolo => SYM[id] ?? SYM['estrella']!;

const TILDE = 'M-90 0C-70 -70 -30 -70 0 -35C30 0 70 0 90 -70L70 -80C50 -40 30 -45 0 -75C-35 -110 -85 -90 -110 -10Z';

// Busca el trazo de una letra; si el alfabeto no la tiene, usa la letra sin tilde o la imprenta.
export function glyph(lang: string, ch: string): Letra | null {
  const f = alfabeto(lang);
  let g = f.g[ch] || f.g[ch.toLowerCase()];
  if (g) return { w: g[0], d: g[1] };
  const base = ch.normalize('NFD')[0]!.toLowerCase();
  g = f.g[base];
  if (g) return { w: g[0], d: g[1] + (/ñ/i.test(ch) ? tf(TILDE, [1, 0, 0, 1, g[0] / 2, -690]) : '') };
  g = alfabeto(FALL).g[ch];
  return g ? { w: g[0] + 60, d: tf(g[1], [1, 0, 0, 1, 30, 0]) } : null;
}
export const space = (lang: string) => alfabeto(lang).s;
export const adv = (lang: string, ch: string) => (ch === ' ' ? space(lang) : glyph(lang, ch)?.w || 0);

export const mul = (m: Matriz, n: Matriz): Matriz => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

export function symLayers(id: string, x: number, y: number, w: number, ink: string, lw: number): Capa[] {
  const s = simbolo(id),
    k = w / s.w,
    m: Matriz = [k, 0, 0, k, x, y],
    o: Capa[] = [];
  if (s.s) o.push({ d: tf(s.s, m), stroke: ink, lw });
  if (s.f) o.push({ d: tf(s.f, m), fill: ink });
  return o;
}
export const symH = (id: string, w: number) => {
  const s = simbolo(id);
  return (w * s.h) / s.w;
};
