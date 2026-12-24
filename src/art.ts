// Dibujo vectorial: utilidades de trazado, símbolos, círculos mágicos y marcos.
// Todo acaba en cadenas de trazado con M L Q C Z absolutos, que sirven igual para SVG y para PDF.
import type { Azar, Matriz, Orden, Punto, Simbolo } from './tipos';

export const TAU = Math.PI * 2;
export const r2 = (n: number) => Math.round(n * 100) / 100;
const cache = new Map<string, Orden[]>();
export const parse = (d: string): Orden[] => {
  let c = cache.get(d);
  if (!c) {
    c = [...d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)].map((m) => [m[1]!, (m[2]!.match(/-?\d*\.?\d+/g) || []).map(Number)]);
    cache.set(d, c);
  }
  return c;
};
// Aplica la matriz [a b c d e f] a un trazado.
export const tf = (d: string, [a, b, c, e, x, y]: Matriz): string => {
  let o = '';
  for (const [k, n] of parse(d)) {
    o += k;
    for (let i = 0; i < n.length; i += 2)
      o += (i ? ' ' : '') + r2(a * n[i]! + c * n[i + 1]! + x) + ' ' + r2(b * n[i]! + e * n[i + 1]! + y);
  }
  return o;
};
export const place = (x: number, y: number, s: number, rot = 0): Matriz => {
  const c = Math.cos(rot) * s,
    q = Math.sin(rot) * s;
  return [c, q, -q, c, x, y];
};
// Arco de circunferencia en curvas cúbicas (ángulos en radianes).
export const arc = (cx: number, cy: number, r: number, a0: number, a1: number, move = 'M') => {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-6)),
    s = (a1 - a0) / n,
    k = (4 / 3) * Math.tan(s / 4) * r;
  let o = move + r2(cx + r * Math.cos(a0)) + ' ' + r2(cy + r * Math.sin(a0));
  for (let i = 0; i < n; i++) {
    const p = a0 + i * s,
      q = p + s;
    o +=
      'C' +
      [
        cx + r * Math.cos(p) - k * Math.sin(p),
        cy + r * Math.sin(p) + k * Math.cos(p),
        cx + r * Math.cos(q) + k * Math.sin(q),
        cy + r * Math.sin(q) - k * Math.cos(q),
        cx + r * Math.cos(q),
        cy + r * Math.sin(q),
      ]
        .map(r2)
        .join(' ');
  }
  return o;
};
export const cir = (x: number, y: number, r: number) => arc(x, y, r, 0, TAU) + 'Z';
export const deg = (a: number) => (a * Math.PI) / 180;
export const poly = (pts: Punto[], close = true) =>
  'M' + pts.map((p) => r2(p[0]) + ' ' + r2(p[1])).join('L') + (close ? 'Z' : '');
export const ring = (n: number, r: number, cx = 0, cy = 0, off = -Math.PI / 2): Punto[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos(off + (i * TAU) / n), cy + r * Math.sin(off + (i * TAU) / n)]);
export const star = (n: number, k: number, r: number, cx = 0, cy = 0, off?: number) => {
  // estrella {n/k}, también si se parte en varios polígonos
  const p = ring(n, r, cx, cy, off),
    seen = new Set<number>();
  let o = '';
  for (let i = 0; i < n; i++)
    if (!seen.has(i)) {
      const q: Punto[] = [];
      let j = i;
      while (!seen.has(j)) {
        seen.add(j);
        q.push(p[j]!);
        j = (j + k) % n;
      }
      o += poly(q);
    }
  return o;
};
export const rays = (n: number, a: number, b: number, cx = 50, cy = 50) =>
  ring(n, 1)
    .map(([x, y]) => `M${r2(cx + x * a)} ${r2(cy + y * a)}L${r2(cx + x * b)} ${r2(cy + y * b)}`)
    .join('');
export const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const rng =
  (seed: number): Azar =>
  () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

// Todos los símbolos por su id. Se apuntan en elementos.ts y, los retirados, en antiguos.ts.
export const SYM: Record<string, Simbolo> = {};

// Trenza de dos cabos con pasos por encima y por debajo, a lo largo del eje x.
export function braid(len: number, amp: number, step: number, cy = 0) {
  const n = Math.max(1, Math.round(len / step)),
    P = len / n,
    gap = 0.2;
  let o = '';
  for (const s of [0, 1])
    for (let k = 0; k < n; k++) {
      const a = k % 2 === s && k > 0 ? gap : 0,
        b = (k + 1) % 2 === s && k + 1 < n ? 1 - gap : 1,
        sg = (k % 2 ? -1 : 1) * (s ? -1 : 1),
        p: Punto[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = a + ((b - a) * i) / 8;
        p.push([(k + t) * P, cy + sg * amp * Math.sin(Math.PI * t)]);
      }
      o += poly(p, false);
    }
  return o;
}

export const FIG: Record<string, [nombre: string, puntas: number, traza: (r: number) => string, interior: number]> = {
  hexagrama: ['Hexagrama', 6, (r) => star(6, 2, r), 0.5],
  cuadrados: ['Dos cuadrados', 8, (r) => star(8, 2, r), 0.707],
  pentagrama: ['Pentagrama', 5, (r) => star(5, 2, r), 0.309],
  heptagrama: ['Heptagrama', 7, (r) => star(7, 2, r), 0.623],
  eneagrama: ['Eneagrama', 9, (r) => star(9, 3, r), 0.5],
  triangulo: ['Triángulo', 3, (r) => poly(ring(3, r)), 0.5],
  flor: [
    'Flor de círculos',
    6,
    (r) =>
      ring(6, r / 2)
        .map((p) => cir(p[0], p[1], r / 2))
        .join(''),
    0.5,
  ],
  esfera: ['Esfera de estrellas', 0, () => '', 0],
  nada: ['Sin figura', 0, () => '', 1],
};
export const sphere = (r: number): [linea: string, nodos: string] => {
  const n = 62,
    p: [number, number, number][] = [],
    g = Math.PI * (3 - Math.sqrt(5));
  let s = '',
    f = '';
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n,
      q = Math.sqrt(1 - z * z);
    const x = q * Math.cos(i * g),
      y = q * Math.sin(i * g);
    const c = 0.82,
      k = 0.57;
    p.push([x, y * c - z * k, y * k + z * c]);
  }
  const seen = new Set<string>();
  p.forEach((a, i) =>
    p
      .map((b, j): [number, number] => [j, (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2])
      .sort((u, v) => u[1] - v[1])
      .slice(1, 6)
      .forEach(([j]) => {
        const k = Math.min(i, j) + '-' + Math.max(i, j);
        if (seen.has(k)) return;
        seen.add(k);
        s += poly(
          [
            [a[0] * r, a[1] * r],
            [p[j]![0] * r, p[j]![1] * r],
          ],
          false,
        );
      }),
  );
  for (const a of p) f += cir(a[0] * r, a[1] * r, r * (0.014 + 0.012 * (a[2] + 1)));
  return [s, f];
};
