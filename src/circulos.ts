// Círculos mágicos cuyo trazado depende del texto: clásico generado, caligráfico, sangriento y quebrado.
// Cada estilo devuelve capas centradas en 0,0 para un radio R0.
import { SYM, TAU, cir, place, poly, r2, ring, star, tf } from './art';
import type { Destino } from './destino';
import { adv, around, glyph, mul, symH, symLayers } from './letras';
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

const int = (R: Azar, a: number, b: number) => a + Math.floor(R() * (b - a + 1));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const pick = <X>(R: Azar, l: readonly X[]): X => l[Math.floor(R() * l.length)]!;
/** Puntas según las letras y salto {n/k} que deja sitio en el centro. */
const figure = (D: Destino, R: Azar, min = 3, max = 12) => {
  const n = min + (D.letters % (max - min + 1)),
    ks: number[] = [];
  for (let k = 1; k < n / 2; k++) if (Math.cos((Math.PI * k) / n) >= 0.3 && (k > 1 || n < 5)) ks.push(k);
  return { n, k: pick(R, ks) };
};
/** Símbolo centrado en un punto. */
const stamp = (id: string, x: number, y: number, s: number, col: string, lw: number) =>
  symLayers(id, x - s / 2, y - symH(id, s) / 2, s, col, lw);

/** Clásico: limpio y simétrico. El texto decide borde, anillos, figura, puntas y centro. */
export function generado(
  e: ElCirculo,
  D: Destino,
  R0: number,
  c: string,
  c2: string,
  lang: string,
  R: Azar,
  lw: number,
): Capa[] {
  let line = '',
    thin = '',
    fill = '',
    fig = '';
  const S: Capa[] = [];
  const up = -Math.PI / 2,
    { n, k } = figure(D, R);
  let r = R0 - lw;
  const circle = () => {
    line += cir(0, 0, r);
  };
  const radial = (m: number, a: number, b: number, off = up) =>
    ring(m, 1, 0, 0, off)
      .map(([x, y]) => `M${r2(x * a)} ${r2(y * a)}L${r2(x * b)} ${r2(y * b)}`)
      .join('');
  // Cenefa: una franja decorada entre dos anillos
  const frieze = (kind: number, h: number) => {
    const m = n * Math.max(2, Math.round((TAU * r) / (h * 2.2) / n)),
      q = r - h / 2,
      half = Math.PI / m;
    if (kind === 0) thin += radial(m * 2, r, r - h);
    else if (kind === 1)
      fill += ring(m, q)
        .map((p) => cir(p[0], p[1], h * 0.2))
        .join('');
    else if (kind === 2)
      for (let i = 0; i < m; i++) {
        const a = up + 2 * i * half;
        fill += poly([pol(r, a - half), pol(r, a + half), pol(r - h * 0.8, a)]);
      }
    else if (kind === 3)
      for (let i = 0; i < m; i++) {
        const a = up + 2 * i * half;
        thin +=
          poly([pol(r, a - half), pol(r - h, a), pol(r, a + half)], false) +
          poly([pol(r - h, a - half), pol(r, a), pol(r - h, a + half)], false);
      }
    else if (kind === 4)
      thin += ring(m, q)
        .map((p) => cir(p[0], p[1], h * 0.42))
        .join('');
    else
      for (let i = 0; i < m; i += 2) {
        const a = up + 2 * i * half;
        thin += poly([pol(r - h * 0.25, a), pol(r - h * 0.75, a)], false);
        fill += arcBand(r - h * 0.3, r - h * 0.7, a + half * 0.8, a + half * 3.2);
      }
    r -= h;
    circle();
  };
  const order = [0, 1, 2, 3, 4, 5].sort(() => R() - 0.5),
    friezes = clamp(Math.ceil(D.words / 2), 1, 3);
  circle();
  const first = R() > 0.5;
  if (first) frieze(order[0]!, R0 * 0.05);
  r -= R0 * 0.02;
  circle();
  if (e.outer.trim()) {
    const h = R0 * 0.14;
    fill += around(e.outer, lang, r - h / 2, h * 0.62);
    r -= h;
    circle();
  }
  if (!first || friezes > 1) frieze(order[1]!, R0 * 0.05);
  // Símbolos en las puntas: dentro de un aro, sueltos entre ellas o solo un punto
  const mode = n <= 9 ? int(R, 0, 2) : 2,
    nr = mode === 0 ? R0 * clamp(0.62 / n, 0.055, 0.11) : 0;
  let rf = r - nr * 2;
  const V = ring(n, 1, 0, 0, up);
  if (mode === 0)
    for (const [x, y] of V) {
      line += cir(x * (rf + nr), y * (rf + nr), nr * 0.95);
      S.push(...stamp(D.node, x * (rf + nr), y * (rf + nr), nr * 1.15, c, lw * 0.8));
    }
  else if (mode === 2) fill += V.map(([x, y]) => cir(x * rf, y * rf, R0 * 0.018)).join('');
  fig += k === 1 && n > 4 ? poly(ring(n, rf)) : star(n, k, rf);
  if (n < 5 && R() > 0.4) fig += star(n, 1, rf, 0, 0, up + Math.PI / n);
  if (R() > 0.55) fig += poly(ring(n, rf));
  if (R() > 0.6) thin += radial(n, rf, rf * 0.3);
  let ri = rf * Math.cos((Math.PI * k) / n);
  if (mode === 1) {
    const s = Math.min(R0 * 0.15, (rf - ri) * 0.7, (rf * 1.4) / n),
      q = (rf + ri) / 2 + (n > 4 ? s * 0.1 : 0);
    for (const [x, y] of ring(n, q, 0, 0, up + Math.PI / n)) S.push(...stamp(D.node, x, y, s, c, lw * 0.8));
  }
  r = ri * 0.97;
  line += cir(0, 0, r);
  if (e.inner.trim() && r > R0 * 0.2) {
    const h = Math.min(R0 * 0.11, r * 0.32);
    fill += around(e.inner, lang, r - h / 2, h * 0.66);
    r -= h;
    circle();
  }
  if (friezes > 2 && r > R0 * 0.28) frieze(order[2]!, R0 * 0.04);
  // Corazón: a veces otra figura más pequeña alrededor del centro
  if (r > R0 * 0.26 && R() > 0.35) {
    const m = pick(R, [3, 4, 5, 6, 8]),
      flower = R() > 0.5;
    ri = r;
    if (flower) {
      thin += ring(m, r / 2)
        .map((p) => cir(p[0], p[1], r / 2))
        .join('');
      r *= 0.62;
    } else {
      fig += star(m, m > 4 ? 2 : 1, r);
      r *= Math.cos((Math.PI * (m > 4 ? 2 : 1)) / m);
    }
    if (r < R0 * 0.13) r = R0 * 0.13;
  }
  const centre = center(e, lang, r * (e.center === 'letra' ? 0.85 : 1.1), c2, lw * 1.5);
  return [
    { d: thin, stroke: c, lw: lw * 0.7 },
    { d: line, stroke: c, lw: lw * 1.2 },
    { d: fig, stroke: c2, lw: lw * 1.35 },
    { d: fill, fill: c },
    ...S,
    ...centre,
  ];
}
const arcBand = (a: number, b: number, t0: number, t1: number) =>
  poly(arcP(a, t0, t1).concat(arcP(b, t0, t1).reverse()));

function caligrafico(
  e: ElCirculo,
  D: Destino,
  R0: number,
  c: string,
  c2: string,
  lang: string,
  R: Azar,
  lw: number,
): Capa[] {
  let ink = '',
    red = '';
  const T = [
    stream(e.outer || e.inner),
    stream(e.inner || e.outer),
    stream((e.inner || e.outer).split(' ').reverse().join(' ')),
  ];
  const count = clamp(1 + D.words, 2, 4),
    turn = -Math.PI / 2 - 0.6 + R() * 1.2,
    cover = 0.28 + R() * 0.24,
    curl = 0.6 + R() * 1.1,
    big = 0.88 + R() * 0.06,
    small = 0.3 + R() * 0.06;
  const rings = Array.from({ length: count }, (_, i): [number, number, number] => {
    const q = big + ((small - big) * i) / (count - 1);
    return [q, clamp(int(R, 2, 6) - i, 2, 6), clamp(0.27 / count, 0.075, 0.13) * (0.65 + 0.35 * q)];
  });
  rings.forEach(([q, n, sz], i) => {
    const r = R0 * q,
      off = turn + R() * TAU * (i ? 1 : 0.1),
      st = TAU / n;
    for (let s = 0; s < n; s++) {
      const a = off + s * st,
        m = a + st * (cover + R() * 0.12),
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
          l = R0 * (0.04 + R() * 0.09 * curl),
          o = pol(r + l, z + (dir * (0.05 + R() * 0.1 * curl)) / q);
        ink += brush(seg(p, o, 8, dir * 0.25 * curl), spike(w * 1.2), R);
        if (R() > 0.5) {
          const v = pol(r - l * 0.6, z - (dir * 0.06) / q);
          ink += brush(seg(p, v, 6, -dir * 0.3 * curl), spike(w), R);
        }
      }
      ink += arcText(T[i % 3]!, lang, r, m + 0.07 / q, b - 0.07 / q, R0 * sz);
    }
  });
  // Púas hacia fuera
  const spikes = int(R, 2, 8),
    r = R0 * big;
  for (let j = 0; j < spikes; j++) {
    const z = turn + ((j + 0.2 + R() * 0.4) * TAU) / spikes,
      p = pol(r, z),
      l = R0 * (0.08 + R() * 0.24),
      o = pol(r + l, z + 0.1 * (R() - 0.3)),
      w = R0 * 0.03 * lw;
    ink += brush(seg(o, p, 10, 0.1), taper(w, 0.3), R);
    const k = pol(r + l * 0.5, z + (R() > 0.5 ? 0.1 : -0.1));
    ink += brush(seg(pol(r + l * 0.35, z), k, 6, -0.4), spike(w * 0.7), R);
  }
  // Goteos que cuelgan de los anillos
  const drips = int(R, 1, 6);
  for (let j = 0; j < drips; j++) {
    const x = drips === 1 ? 0 : -0.5 + (j + 0.2 + R() * 0.6) / drips,
      q = R0 * pick(R, rings.slice(0, 2))[0],
      a: Punto = [x * q, q * Math.sqrt(1 - x * x)],
      long = R() > 0.65 || drips === 1,
      l = R0 * (long ? 0.8 + R() * 0.3 : 0.22 + R() * 0.4),
      w = R0 * 0.032 * lw,
      b: Punto = [a[0] + (R() - 0.5) * R0 * 0.05, a[1] + l];
    if (long) {
      const k = a[1] + l * (0.35 + R() * 0.3),
        g = R0 * 0.04;
      ink +=
        brush(seg(a, [a[0], k - g], 8), (t) => w * (0.6 + t * 0.4), R) +
        poly([
          [a[0], k - g * 0.6],
          [a[0] + w * 0.6, k],
          [a[0], k + g * 0.6],
          [a[0] - w * 0.6, k],
        ]) +
        brush(seg([a[0], k + g], b, 8), (t) => w * (0.5 + 0.5 * Math.sin(Math.PI * t ** 3)) * (t > 0.97 ? 0.1 : 1), R);
    } else ink += brush(seg(a, b, 10, (R() - 0.5) * 0.08), (t) => w * (0.45 + 0.75 * t) * (t > 0.95 ? 0.1 : 1), R);
  }
  return [{ d: red, fill: c2 }, { d: ink, fill: c }, ...center(e, lang, R0 * small * 0.95, c, lw * 2)];
}

function sangriento(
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
    ...center(e, lang, R0 * 0.3, c, lw * 3),
  ];
}

function quebrado(
  e: ElCirculo,
  D: Destino,
  R0: number,
  c: string,
  c2: string,
  lang: string,
  R: Azar,
  lw: number,
): Capa[] {
  const w = R0 * 0.02 * lw;
  let ink = '',
    red = '';
  const T = stream(e.outer),
    I = stream(e.inner || e.outer),
    S: Capa[] = [];
  const A = (q: number, a: number, b: number, k = 1) => {
    ink += brush(arcP(R0 * q, rad(a), rad(b)), (t) => w * k * (0.75 + 0.5 * Math.sin(t * 9) ** 2), R, w * 0.3);
  };
  const L = (a: Punto, b: Punto, k = 1) => {
    ink += brush(seg(a, b, 10), () => w * k, R, w * 0.3);
  };
  const parts = clamp(D.words, 2, 4),
    turn = -90 + (parts > 2 ? int(R, -40, 40) : 0),
    step = 360 / parts,
    span = step * (0.42 + R() * 0.3),
    out = int(R, 0, 2),
    lean = R() > 0.5 ? 1 : -1;
  for (let i = 0; i < parts; i++) {
    // bandas de escritura, una por palabra
    const s = turn + i * step,
      z = s + span,
      a = rad(s);
    A(0.72, s, z + 2);
    A(0.62, s, z);
    L(pol(R0 * 0.62, rad(z)), pol(R0 * 0.72, rad(z + 1)));
    ink += arcText(T, lang, R0 * 0.67, rad(s + 3), rad(z - 1), R0 * 0.08);
    if (out > 0) {
      const d = lean > 0 ? span * 0.3 : 0;
      A(0.8, s + d, s + d + span * 0.72, 1.7);
      if (out > 1) {
        A(0.94, s + d + 8, s + d + span * 0.66);
        ink += arcText(T, lang, R0 * 0.87, rad(s + d + 8), rad(s + d + span * 0.66), R0 * 0.09);
      }
    }
    // Púa que nace en el arranque de la banda
    const u = (r: number, h: number): Punto => {
        const p = pol(r, a);
        return [p[0] - Math.sin(a) * h, p[1] + Math.cos(a) * h];
      },
      tip = R0 * (0.95 + R() * 0.2);
    ink +=
      poly([u(R0 * 0.72, -w * 1.6), u(R0 * 0.72, w * 1.6), u(tip, w * 0.2), u(tip, -w * 0.2)]) +
      poly([u(R0 * 0.62, -w * 1.5), u(R0 * 0.62, w * 1.3), u(R0 * 0.42, 0)]);
  }
  // Ejes inclinados con escritura a ambos lados
  const axes = parts === 2 ? int(R, 1, 2) : 1,
    tilt = int(R, 20, 65) * lean;
  for (let j = 0; j < axes; j++) {
    const ax = rad(tilt + j * 90),
      l = j ? 0.55 : 1;
    L(pol(-R0 * l, ax), pol(R0 * l, ax), 0.8);
    if (!j)
      for (const s of [-1, 1])
        for (let i = 0; i < 15; i++) {
          const d = (i - 7) * R0 * 0.078;
          if (Math.abs(d) < R0 * 0.17) continue;
          const p = pol(d, ax),
            q = pol(s * R0 * 0.055, ax + Math.PI / 2);
          red += letter(lang, I(), p[0] + q[0], p[1] + q[1], R0 * 0.065, ax);
        }
  }
  // Cuñas y símbolos en los sectores que dejan libres los ejes
  const total = int(R, 5, 9),
    node = SYM[e.node] ? e.node : '';
  for (let i = 0; i < total; i++) {
    const g = tilt + (360 / total) * (i + 0.5),
      near = Math.min(...[0, 180, 90, 270].slice(0, axes * 2).map((v) => Math.abs(((g - tilt - v + 540) % 360) - 180)));
    if (near < 16) continue;
    const a = rad(g);
    if (i % 2 && node) {
      S.push(...stamp(node, ...pol(R0 * 0.48, a), R0 * 0.15, c, lw * 1.8));
      continue;
    }
    const d = 0.13 + R() * 0.06,
      p = pol(R0 * 0.57, a - d),
      z = pol(R0 * 0.57, a + d),
      t = pol(R0 * (0.26 + R() * 0.08), a + d * 0.2);
    ink += brush(seg(p, t, 8), spike(w * 2.2), R, w * 0.2) + brush(seg(z, t, 8), spike(w * 1.6), R, w * 0.2);
    L(p, z, 0.9);
    ink += letter(lang, I(), ...pol(R0 * 0.49, a), R0 * 0.11, a + Math.PI / 2);
  }
  // Arco interior roto
  const g = tilt + int(R, 30, 60),
    s2 = int(R, 60, 100);
  A(0.24, g, g + s2, 1.3);
  A(0.29, g - 5, g + s2 - 12, 0.8);
  return [{ d: ink, fill: c }, { d: red, fill: c2 }, ...S, ...center(e, lang, R0 * 0.2, c, lw * 2.4)];
}

type Trazador = typeof caligrafico;
export const A_PINCEL: Partial<Record<string, Trazador>> = { caligrafico, sangriento, quebrado };
