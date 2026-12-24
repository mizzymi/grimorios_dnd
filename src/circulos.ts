// Estilos de círculo mágico hechos a pincel: caligráfico, sangriento y quebrado.
// Cada estilo devuelve capas centradas en 0,0 para un radio R0.
import { SYM, TAU, cir, place, poly, r2, ring, star, tf } from './art';
import { adv, glyph, mul, symH, symLayers } from './letras';
import type { Azar, Capa, ElCirculo, Punto } from './tipos';

const rad = (g: number) => (g * Math.PI) / 180;
const pol = (r: number, a: number): Punto => [r * Math.cos(a), r * Math.sin(a)];
// Pincelada: polígono que sigue los puntos con el grosor w(t) y algo de aspereza.
const brush = (pts: Punto[], w: (t: number) => number, R: Azar, rough = 0) => {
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
const seg = (a: Punto, b: Punto, n = 12, bend = 0): Punto[] =>
  Array.from({ length: n + 1 }, (_, i): Punto => {
    const t = i / n,
      q = bend * Math.sin(Math.PI * t),
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    return [a[0] + dx * t - dy * q, a[1] + dy * t + dx * q];
  });
const arcP = (r: number, a0: number, a1: number) => {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 16));
  return Array.from({ length: n + 1 }, (_, i) => pol(r, a0 + ((a1 - a0) * i) / n));
};
const taper =
  (w: number, a = 0.15) =>
  (t: number) =>
    w * Math.min(1, t / a, (1 - t) / a) ** 0.7 + w * 0.08;
const spike = (w: number) => (t: number) => w * (1 - t) + w * 0.05;
// Va sacando letras del texto, en bucle.
const stream = (s: string) => {
  const c = [...s.replace(/\s+/g, ' ').trim()];
  let i = 0;
  return (): string => (c.length ? (i % (c.length + 1) === c.length ? (i++, ' ') : c[i++ % (c.length + 1)]!) : ' ');
};
const arcText = (next: () => string, lang: string, r: number, a0: number, a1: number, size: number) => {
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
const letter = (lang: string, c: string, x: number, y: number, size: number, rot = 0) => {
  const g = glyph(lang, c);
  return g ? tf(g.d, mul(place(x, y, size / 1000, rot), [1, 0, 0, 1, -g.w / 2, 280])) : '';
};
const center = (e: ElCirculo, lang: string, size: number, col: string, lw: number): Capa[] => {
  if (e.center === 'letra') {
    const c = [...(e.outer || 'a').trim()][0] || 'a';
    return [{ d: letter(lang, c, 0, 0, size * 2), fill: col }];
  }
  if (!SYM[e.center]) return [];
  const h = symH(e.center, size);
  return symLayers(e.center, -size / 2, -h / 2, size, col, lw);
};

function caligrafico(e: ElCirculo, R0: number, c: string, c2: string, lang: string, R: Azar, lw: number): Capa[] {
  let ink = '',
    red = '';
  const T = [
    stream(e.outer || e.inner || ''),
    stream(e.inner || e.outer || ''),
    stream((e.inner || e.outer || '').split(' ').reverse().join(' ')),
  ];
  const rings: [number, number, number][] = [
    [0.9, 5, 0.13],
    [0.6, 4, 0.11],
    [0.33, 3, 0.085],
  ];
  rings.forEach(([q, n, sz], i) => {
    const r = R0 * q,
      off = -Math.PI / 2 - 0.3 + R() * 0.25,
      st = TAU / n;
    for (let s = 0; s < n; s++) {
      const a = off + s * st,
        m = a + st * (0.36 + R() * 0.08),
        b = a + st,
        w = R0 * 0.022 * lw;
      ink += brush(arcP(r, a, m), taper(w), R, w * 0.15);
      red += brush(arcP(r + R0 * 0.008, a + 0.04, m - 0.03), taper(w * 0.5), R);
      // Ganchos al principio y al final de cada arco
      for (const [z, dir] of [
        [a, -1],
        [m, 1],
      ] as const) {
        const p = pol(r, z),
          l = R0 * (0.05 + R() * 0.09),
          o = pol(r + l, z + (dir * (0.05 + R() * 0.1)) / q);
        ink += brush(seg(p, o, 8, dir * 0.25), spike(w * 1.2), R);
        if (R() > 0.5) {
          const v = pol(r - l * 0.6, z - (dir * 0.06) / q);
          ink += brush(seg(p, v, 6, -dir * 0.3), spike(w), R);
        }
      }
      ink += arcText(T[i]!, lang, r, m + 0.07 / q, b - 0.07 / q, R0 * sz);
    }
    if (i === 0)
      for (let j = 0; j < 4; j++) {
        // púas hacia fuera
        const z = off + ((j + 0.2 + R() * 0.2) * TAU) / 4,
          p = pol(r, z),
          l = R0 * (0.12 + R() * 0.2),
          o = pol(r + l, z + 0.1 * (R() - 0.3)),
          w = R0 * 0.03 * lw;
        ink += brush(seg(o, p, 10, 0.1), taper(w, 0.3), R);
        const k = pol(r + l * 0.5, z + 0.1);
        ink += brush(seg(pol(r + l * 0.35, z), k, 6, -0.4), spike(w * 0.7), R);
      }
  });
  // Goteos que cuelgan de los anillos
  (
    [
      [-0.32, 0.84, 0.55],
      [-0.14, 0.58, 0.42],
      [0.02, 0.6, 1.1],
      [0.3, 0.85, 0.4],
    ] as const
  ).forEach(([x, y, l]) => {
    const a: Punto = [x * R0, y * R0],
      w = R0 * 0.032 * lw,
      b: Punto = [x * R0 + (R() - 0.5) * R0 * 0.05, (y + l) * R0];
    if (l > 0.8) {
      const k = a[1] + (b[1] - a[1]) * 0.5;
      ink +=
        brush(seg(a, [a[0], k - R0 * 0.04], 8), (t) => w * (0.6 + t * 0.4), R) +
        poly([
          [a[0], k - R0 * 0.025],
          [a[0] + w * 0.6, k],
          [a[0], k + R0 * 0.025],
          [a[0] - w * 0.6, k],
        ]) +
        brush(
          seg([a[0], k + R0 * 0.04], b, 8),
          (t) => w * (0.5 + 0.5 * Math.sin(Math.PI * t ** 3)) * (t > 0.97 ? 0.1 : 1),
          R,
        );
    } else ink += brush(seg(a, b, 10, (R() - 0.5) * 0.08), (t) => w * (0.45 + 0.75 * t) * (t > 0.95 ? 0.1 : 1), R);
  });
  return [{ d: red, fill: c2 }, { d: ink, fill: c }, ...center(e, lang, R0 * 0.3, c, lw * 2)];
}

function sangriento(e: ElCirculo, R0: number, c: string, c2: string, lang: string, R: Azar, lw: number): Capa[] {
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
  const t = R0 * 0.045 * lw,
    ri = R0 * 0.58;
  let red = rough(R0 * 0.76, t * 1.25, t * 0.7),
    ink = rough(ri + t / 2, t, t * 0.5);
  ink += arcText(stream(e.outer || ''), lang, R0 * 0.68, -Math.PI / 2, 1.5 * Math.PI, R0 * 0.085);
  const line =
    star(8, 3, ri) +
    ring(8, ri)
      .map((p) => `M0 0L${r2(p[0])} ${r2(p[1])}`)
      .join('');
  const nx = stream((e.inner || e.outer || '').replace(/ /g, ''));
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) * TAU) / 8;
    for (const [q, s, da] of [
      [0.5, 0.075, 0.09],
      [0.41, 0.05, -0.18],
      [0.31, 0.085, 0.05],
    ] as const)
      ink += letter(lang, nx(), ...pol(R0 * q, a + da), R0 * s * (0.8 + R() * 0.4), (R() - 0.5) * 0.9);
  }
  // Salpicaduras y runas que salen del anillo
  const N = 11;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) * TAU) / N - Math.PI / 2 + (R() - 0.5) * 0.2,
      l = R0 * (0.08 + R() * 0.15),
      p = pol(R0 * 0.77, a),
      q = pol(R0 * 0.78 + l, a + (R() - 0.5) * 0.12),
      w = t * 0.8;
    red += brush(seg(p, q, 10, (R() - 0.5) * 0.3), (z) => w * (1.1 - z * 0.6), R, w * 0.4);
    if (R() > 0.35) {
      const m = pol(R0 * 0.78 + l * 0.6, a);
      red += brush(
        seg(m, pol(R0 * 0.78 + l * 0.9, a + (R() > 0.5 ? 0.16 : -0.16)), 8, 0.3),
        spike(w * 0.9),
        R,
        w * 0.3,
      );
    }
    if (R() > 0.5) red += cir(...pol(R0 * 0.8 + l, a + 0.1), w * 0.4);
  }
  for (const [s, a] of [
    [1, -Math.PI / 2],
    [-1, Math.PI / 2],
  ] as const) {
    // triángulos arriba y abajo
    const y = s * -R0 * 0.8,
      z = R0 * 0.085,
      P: Punto[] = [
        [-z, y - s * z * 1.7],
        [z, y - s * z * 1.7],
        [0, y],
      ];
    for (let i = 0; i < 3; i++) red += brush(seg(P[i]!, P[(i + 1) % 3]!, 8), () => t * 0.55, R, t * 0.2);
    red += brush(
      arcP(z * 0.5, a - 1.2, a + 1.2).map((p): Punto => [p[0], p[1] + y - s * z * 1.7]),
      taper(t * 0.5),
      R,
      t * 0.15,
    );
  }
  for (let i = 0; i < 9; i++) red += cir(...pol(R0 * (0.2 + R() * 0.4), R() * TAU), R0 * (0.004 + R() * 0.008));
  return [
    { d: line, stroke: c, lw: lw * 0.8 },
    { d: red, fill: c2 },
    { d: ink, fill: c },
    ...center(e, lang, R0 * 0.3, c, lw * 3),
  ];
}

function quebrado(e: ElCirculo, R0: number, c: string, c2: string, lang: string, R: Azar, lw: number): Capa[] {
  const w = R0 * 0.02 * lw,
    r = R0 * 0.72;
  let ink = '',
    red = '';
  const T = stream(e.outer || ''),
    I = stream(e.inner || e.outer || '');
  const A = (q: number, a: number, b: number, k = 1) => {
    ink += brush(arcP(R0 * q, rad(a), rad(b)), (t) => w * k * (0.75 + 0.5 * Math.sin(t * 9) ** 2), R, w * 0.3);
  };
  const L = (a: Punto, b: Punto, k = 1) => {
    ink += brush(seg(a, b, 10), () => w * k, R, w * 0.3);
  };
  for (const s of [0, 180]) {
    // dos medias bandas enfrentadas
    A(0.72, s - 90, s + 2);
    A(0.62, s - 90, s);
    L(pol(R0 * 0.62, rad(s)), pol(R0 * 0.72, rad(s + 1)));
    ink += arcText(T, lang, R0 * 0.67, rad(s - 86), rad(s - 1), R0 * 0.075);
    A(0.8, s - 62, s + 6, 1.7);
    A(0.93, s - 50, s - 4);
    ink += arcText(T, lang, R0 * 0.865, rad(s - 50), rad(s - 5), R0 * 0.085);
    const u = s ? 1 : -1;
    ink +=
      poly([
        [-w * 1.6, u * r],
        [w * 1.6, u * r],
        [w * 0.3, u * R0 * 1.12],
        [-w * 0.2, u * R0 * 1.12],
      ]) +
      poly([
        [-w * 1.5, u * R0 * 0.62],
        [w * 1.2, u * R0 * 0.62],
        [0, u * R0 * 0.42],
      ]);
  }
  // Eje inclinado con escritura a ambos lados
  const ax = rad(-32);
  L(pol(-R0, ax), pol(R0, ax), 0.8);
  for (const s of [-1, 1])
    for (let i = 0; i < 15; i++) {
      const d = (i - 7) * R0 * 0.078;
      if (Math.abs(d) < R0 * 0.07) continue;
      const p = pol(d, ax),
        q = pol(s * R0 * 0.055, ax + Math.PI / 2);
      red += letter(lang, I(), p[0] + q[0], p[1] + q[1], R0 * 0.065, ax);
    }
  // Cuñas con símbolos en los sectores
  const node = SYM[e.node] ? e.node : 'fuego',
    shape = SYM[node]!,
    S: Capa[] = [];
  (
    [
      [-68, 0.5],
      [-45, 0.5],
      [12, 0.46],
      [112, 0.46],
      [135, 0.48],
      [168, 0.5],
      [-112, 0.5],
      [-148, 0.48],
    ] as const
  ).forEach(([g, q], i) => {
    const a = rad(g),
      h = R0 * 0.1,
      m = pol(R0 * q, a);
    if (i % 2) {
      S.push(...symLayers(node, m[0] - h * 0.75, m[1] - (h * 0.75 * shape.h) / shape.w, h * 1.5, c, lw * 1.8));
      return;
    }
    const d = 0.17,
      p = pol(R0 * 0.57, a - d),
      z = pol(R0 * 0.57, a + d),
      t = pol(R0 * 0.3, a + d * 0.2);
    ink += brush(seg(p, t, 8), spike(w * 2.2), R, w * 0.2) + brush(seg(z, t, 8), spike(w * 1.6), R, w * 0.2);
    L(p, z, 0.9);
    ink += letter(lang, I(), ...pol(R0 * 0.49, a), R0 * 0.11, a + Math.PI / 2);
  });
  A(0.29, 185, 262, 1.3);
  A(0.35, 180, 250, 0.8);
  ink += arcText(I, lang, R0 * 0.235, rad(188), rad(258), R0 * 0.07);
  A(0.6, 15, 52, 1.6);
  ink += arcText(I, lang, R0 * 0.665, rad(8), rad(52), R0 * 0.07);
  return [{ d: ink, fill: c }, { d: red, fill: c2 }, ...S, ...center(e, lang, R0 * 0.2, c, lw * 2.4)];
}

type Trazador = typeof caligrafico;
export const A_PINCEL: Partial<Record<string, Trazador>> = { caligrafico, sangriento, quebrado };
