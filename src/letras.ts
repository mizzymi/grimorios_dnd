// Acceso a las letras y a los símbolos, ya como trazados.
import { ALFABETOS, trazos } from './alfabetos';
import { SYM, TAU, place, poly, tf } from './art';
import { ELEMENTOS } from './elementos';
import type { Alfabeto, Capa, Letra, Matriz, Simbolo } from './tipos';

/** Alfabeto de imprenta: se usa cuando falta un signo y para leer en español. */
export const FALL = 'libro';
export const alfabeto = (id: string): Alfabeto => ALFABETOS[id] ?? ALFABETOS[FALL]!;
/** Otro alfabeto del mismo idioma, si lo hay; si no, el mismo. */
export const variante = (id: string) =>
  Object.keys(ALFABETOS).find((k) => k !== id && alfabeto(k).group === alfabeto(id).group) ?? id;
const simbolo = (id: string): Simbolo => SYM[id] ?? SYM[ELEMENTOS[0]!]!;

const TILDE = 'M-90 0C-70 -70 -30 -70 0 -35C30 0 70 0 90 -70L70 -80C50 -40 30 -45 0 -75C-35 -110 -85 -90 -110 -10Z';

// Busca el trazo de una letra; si el alfabeto no la tiene, usa la letra sin tilde o la imprenta.
export function glyph(lang: string, ch: string): Letra | null {
  const f = trazos(lang);
  if (!f) return null;
  let g = f[ch] || f[ch.toLowerCase()];
  if (g) return { w: g[0], d: g[1] };
  const base = ch.normalize('NFD')[0]!.toLowerCase();
  g = f[base];
  if (g) return { w: g[0], d: g[1] + (/ñ/i.test(ch) ? tf(TILDE, [1, 0, 0, 1, g[0] / 2, -690]) : '') };
  g = trazos(FALL)?.[ch];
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

export function symLayers(id: string, x: number, y: number, w: number, ink: string): Capa[] {
  const s = simbolo(id),
    k = w / s.w;
  return [{ d: '', img: { sym: SYM[id] ? id : ELEMENTOS[0]!, tint: ink, w: s.w, h: s.h, m: [k, 0, 0, k, x, y] } }];
}
export const symH = (id: string, w: number) => {
  const s = simbolo(id);
  return (w * s.h) / s.w;
};

// Texto a lo largo de una circunferencia; repite la frase hasta llenarla.
export function around(str: string, lang: string, r: number, size: number) {
  const s = [...str.replace(/\s+/g, ' ').trim()];
  if (!s.length) return '';
  const k = size / 1000,
    w1 = s.reduce((a, c) => a + adv(lang, c) * k, 0) + size * 1.1,
    C = TAU * r;
  const n = Math.max(1, Math.round(C / w1)),
    sq = C / (n * w1);
  return around2(s, lang, r, sq < 0.75 ? size * sq : size, n);
}
function around2(s: string[], lang: string, r: number, size: number, n: number) {
  const k = size / 1000,
    tot = n * (s.reduce((a, c) => a + adv(lang, c) * k, 0) + size * 1.1),
    f = TAU / tot;
  let a = -Math.PI / 2 + size * 0.55 * f,
    o = '';
  for (let i = 0; i < n; i++) {
    for (const ch of s) {
      const w = adv(lang, ch) * k,
        g = ch !== ' ' && glyph(lang, ch),
        m = a + (w / 2) * f;
      if (g)
        o += tf(g.d, mul(place(r * Math.cos(m), r * Math.sin(m), k, m + Math.PI / 2), [1, 0, 0, 1, -g.w / 2, 280]));
      a += w * f;
    }
    const q = a + size * 0.55 * f;
    o += tf(
      poly([
        [0, -1],
        [0.6, 0],
        [0, 1],
        [-0.6, 0],
      ]),
      place(r * Math.cos(q), r * Math.sin(q), size * 0.16, q + Math.PI / 2),
    );
    a += size * 1.1 * f;
  }
  return o;
}

/** Símbolo centrado en un punto. Los que son altos se ajustan a `tall` veces el hueco. */
export function stamp(id: string, x: number, y: number, s: number, ink: string, tall = 1.5): Capa[] {
  const ratio = symH(id, 1),
    w = ratio > 1.5 ? (s * tall) / ratio : s;
  return symLayers(id, x - w / 2, y - symH(id, w) / 2, w, ink);
}
/** Mueve una capa, sea trazado o imagen. */
export const moveLayer = (l: Capa, m: Matriz): Capa => ({
  ...l,
  d: tf(l.d, m),
  ...(l.img && { img: { ...l.img, m: mul(m, l.img.m) } }),
});
