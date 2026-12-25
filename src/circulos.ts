// Herramientas para trazar círculos mágicos y el círculo del dracónico.
// Cada círculo devuelve capas centradas en 0,0 para un radio R0; el texto decide los detalles.
import { SYM, TAU, cir, place, poly, r2, ring, star, tf } from './art';
import type { Destino } from './destino';
import { ORIGINAL } from './elementos';
import { adv, glyph, mul, stamp } from './letras';
import type { Azar, Capa, ElCirculo, Punto } from './tipos';

export const rad = (g: number) => (g * Math.PI) / 180;
export const pol = (r: number, a: number): Punto => [r * Math.cos(a), r * Math.sin(a)];
// Pincelada: polígono que sigue los puntos con el grosor w(t) y algo de aspereza.
export const brush = (pts: Punto[], w: (t: number) => number, R: Azar, rough = 0) => {
  const A: Punto[] = [],
    B: Punto[] = [],
    n = pts.length - 1;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]!,
      b = pts[Math.min(n, i + 1)]!,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = -(b[1] - a[1]) / l,
      ny = (b[0] - a[0]) / l,
      h = w(i / n) / 2,
      j = () => (R() - 0.5) * rough;
    const u = h + j(),
      v = h + j();
    A.push([p[0] + nx * u, p[1] + ny * u]);
    B.push([p[0] - nx * v, p[1] - ny * v]);
  });
  return poly(A.concat(B.reverse()));
};
export const seg = (a: Punto, b: Punto, n = 12, bend = 0): Punto[] =>
  Array.from({ length: n + 1 }, (_, i): Punto => {
    const t = i / n,
      q = bend * Math.sin(Math.PI * t),
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    return [a[0] + dx * t - dy * q, a[1] + dy * t + dx * q];
  });
export const arcP = (r: number, a0: number, a1: number) => {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 16));
  return Array.from({ length: n + 1 }, (_, i) => pol(r, a0 + ((a1 - a0) * i) / n));
};
export const taper =
  (w: number, a = 0.15) =>
  (t: number) =>
    w * Math.min(1, t / a, (1 - t) / a) ** 0.7 + w * 0.08;
export const spike = (w: number) => (t: number) => w * (1 - t) + w * 0.05;
// Va sacando letras del texto, en bucle.
export const stream = (s: string) => {
  const c = [...s.replace(/\s+/g, ' ').trim()];
  let i = 0;
  return (): string => (c.length ? (i % (c.length + 1) === c.length ? (i++, ' ') : c[i++ % (c.length + 1)]!) : ' ');
};
export const arcText = (next: () => string, lang: string, r: number, a0: number, a1: number, size: number) => {
  const k = size / 1000,
    row: [string, number, number][] = [];
  let t = 0;
  const len = Math.abs(a1 - a0) * r;
  for (let g = 0; g < 400; g++) {
    const c = next(),
      w = c === ' ' ? size * 0.35 : adv(lang, c) * k * 1.06;
    if (t + w > len) break;
    if (c === ' ' && !row.length) continue;
    row.push([c, t, w]);
    t += w;
  }
  const ex = (len - t) / Math.max(1, row.length);
  let o = '';
  row.forEach(([c, p, w], i) => {
    const g = c !== ' ' && glyph(lang, c);
    if (!g) return;
    const f = (p + w / 2 + ex * (i + 0.5)) / r,
      a = a0 + f;
    o += tf(g.d, mul(place(...pol(r, a), k, a + Math.PI / 2), [1, 0, 0, 1, -g.w / 2, 280]));
  });
  return o;
};
export const letter = (lang: string, c: string, x: number, y: number, size: number, rot = 0) => {
  const g = glyph(lang, c);
  return g ? tf(g.d, mul(place(x, y, size / 1000, rot), [1, 0, 0, 1, -g.w / 2, 280])) : '';
};
export const center = (e: ElCirculo, lang: string, size: number, col: string, tall = 1.7): Capa[] => {
  if (e.center === 'letra') {
    const c = [...(e.outer || 'a').trim()][0] || 'a';
    return [{ d: letter(lang, c, 0, 0, size * 2), fill: col }];
  }
  if (!SYM[e.center]) return [];
  return stamp(e.center, 0, 0, size, e.full ? ORIGINAL : col, tall);
};

export const int = (R: Azar, a: number, b: number) => a + Math.floor(R() * (b - a + 1));
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const pick = <X>(R: Azar, l: readonly X[]): X => l[Math.floor(R() * l.length)]!;
/** Puntas según las letras y salto {n/k} que deja sitio en el centro. */
const figure = (D: Destino, R: Azar, min = 3, max = 12) => {
  const n = min + (D.letters % (max - min + 1)),
    ks: number[] = [];
  for (let k = 1; k < n / 2; k++)
    if (Math.cos((Math.PI * k) / n) >= (n === 5 ? 0.3 : 0.42) && (k > 1 || n < 5)) ks.push(k);
  return { n, k: pick(R, ks) };
};

export const arcBand = (a: number, b: number, t0: number, t1: number) =>
  poly(arcP(a, t0, t1).concat(arcP(b, t0, t1).reverse()));

/** Dracónico: anillo rugoso, trazos que saltan y sellos rojos. */
export function draconico(
  e: ElCirculo,
  D: Destino,
  R0: number,
  c: string,
  c2: string,
  lang: string,
  R: Azar,
  lw: number,
): Capa[] {
  // Anillo rugoso: dos contornos en sentidos opuestos dejan el hueco
  const rough = (r: number, w: number, j: number) => {
    const n = 260,
      f = (s: number) => {
        const o: Punto[] = [];
        let v = 0;
        for (let i = 0; i < n; i++) {
          v = v * 0.6 + (R() - 0.5) * j;
          o.push(pol(r + (s * w) / 2 + v, (i / n) * TAU));
        }
        return o;
      };
    return poly(f(1)) + poly(f(-1).reverse());
  };
  const { n, k } = figure(D, R, 5, 12),
    fat = 0.7 + R() * 0.8,
    t = R0 * 0.045 * lw * fat,
    ri = R0 * (0.54 + R() * 0.06),
    ro = ri + R0 * 0.18,
    swap = R() > 0.7;
  let red = rough(ro, t * 1.25, t * 0.7),
    ink = rough(ri + t / 2, t * (swap ? 0.6 : 1), t * 0.5);
  ink += arcText(
    stream(e.outer),
    lang,
    (ri + t + ro - t * 0.6) / 2,
    -Math.PI / 2,
    1.5 * Math.PI,
    (ro - ri - t * 1.7) * 0.82,
  );
  let line = star(n, k, ri);
  if (R() > 0.4)
    line += ring(n, ri)
      .map((p) => `M0 0L${r2(p[0])} ${r2(p[1])}`)
      .join('');
  if (R() > 0.5) line += poly(ring(n, ri));
  if (R() > 0.6) red += rough(ri * 0.52, t * 0.45, t * 0.3);
  const nx = stream((e.inner || e.outer).replace(/ /g, ''));
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) * TAU) / n;
    for (const q of n > 9 ? [0.86, 0.6] : [0.86, 0.7, 0.54])
      ink += letter(
        lang,
        nx(),
        ...pol(ri * q, a + ((R() - 0.5) * 1.6) / n),
        R0 * (0.05 + R() * 0.05),
        (R() - 0.5) * 0.9,
      );
  }
  // Trazos que salen del anillo
  const N = int(R, 5, 16),
    reach = 0.06 + R() * 0.1,
    bend = R() * 0.8;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) * TAU) / N - Math.PI / 2 + (R() - 0.5) * 0.2,
      l = R0 * (reach + R() * 0.14),
      p = pol(ro, a),
      q = pol(ro + l, a + (R() - 0.5) * 0.16),
      w = t * 0.7;
    red += brush(seg(p, q, 10, (R() - 0.5) * bend), (z) => w * (1.1 - z * 0.6), R, w * 0.4);
    const kind = int(R, 0, 3),
      m = pol(ro + l * 0.6, a);
    if (kind === 1 || kind === 2)
      for (const s of kind === 1 ? [R() > 0.5 ? 1 : -1] : [1, -1])
        red += brush(seg(m, pol(ro + l * 0.95, a + s * 0.15), 8, s * 0.3), spike(w * 0.9), R, w * 0.3);
    if (kind === 3)
      red += brush(seg(pol(ro + l * 0.7, a - 0.08), pol(ro + l * 0.7, a + 0.08), 6), () => w * 0.7, R, w * 0.3);
    if (R() > 0.5) red += cir(...pol(ro + l * 1.1, a + 0.1), w * 0.4);
  }
  // Sellos rojos en los puntos cardinales
  const seals = int(R, 1, 4),
    z = R0 * 0.085,
    shape = int(R, 3, 5);
  for (let i = 0; i < seals; i++) {
    const a = -Math.PI / 2 + (i * TAU) / seals,
      m = pol(ro + z * 1.4, a),
      P = ring(shape, z, m[0], m[1], a + Math.PI);
    P.forEach((p, j) => {
      red += brush(seg(p, P[(j + 1) % shape]!, 8), () => t * 0.5, R, t * 0.2);
    });
    red += cir(m[0], m[1], z * 0.18);
  }
  for (let i = 0; i < 9; i++) red += cir(...pol(R0 * (0.2 + R() * 0.35), R() * TAU), R0 * (0.004 + R() * 0.008));
  return [
    { d: line, stroke: c, lw: lw * 0.8 },
    { d: red, fill: c2 },
    { d: ink, fill: c },
    ...center(e, lang, R0 * 0.3, c, 2.7),
  ];
}

export type Trazador = typeof draconico;
