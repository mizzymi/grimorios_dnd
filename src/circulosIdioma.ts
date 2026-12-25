// Un círculo mágico propio para cada idioma. El idioma decide la forma y el texto, los detalles.
import { TAU, arc, cir, place, poly, r2, ring, star, tf } from './art';
import {
  arcBand,
  arcP,
  arcText,
  brush,
  center,
  clamp,
  draconico,
  int,
  letter,
  pick,
  pol,
  seg,
  spike,
  stream,
  taper,
  type Trazador,
} from './circulos';
import { ELEMENTOS, ORIGINAL } from './elementos';
import { adv, around, glyph, mul, stamp } from './letras';
import type { Capa, Punto } from './tipos';

const UP = -Math.PI / 2;
type Args = Parameters<Trazador>;
/** Reúne los trazos por grosor y tinta; al final salen como capas en el orden en que se pintan. */
function lienzo([e, D, U, c, c2, lang, R, lw]: Args) {
  const next = stream(e.outer || e.inner),
    inner = stream(e.inner || e.outer),
    letters = stream((e.inner || e.outer).replace(/ /g, '')),
    S: Capa[] = [];
  const l = {
    fino: '',
    linea: '',
    figura: '',
    tinta: '',
    roja: '',
    S,
    next,
    inner,
    /** Letra suelta del texto interior, para los sellos. */
    sigil: (x: number, y: number, size: number, rot = 0) => letter(lang, letters(), x, y, size, rot),
    simbolo: (x: number, y: number, r: number, id = D.node) =>
      S.push(...stamp(id, x, y, r * 1.15, e.full ? ORIGINAL : c, 1.5)),
    /** Aro con el texto entero repetido; r es el centro de la franja. */
    aro: (text: string, r: number, size: number) => (text.trim() ? around(text, lang, r, size) : ''),
    arco: (n: () => string, r: number, a: number, b: number, size: number) => arcText(n, lang, r, a, b, size),
    capas: (centro: number, alto = 1.7, col = c2): Capa[] => [
      { d: l.fino, stroke: c, lw: lw * 0.75 },
      { d: l.linea, stroke: c, lw: lw * 1.3 },
      { d: l.figura, stroke: c2, lw: lw * 1.4 },
      { d: l.roja, fill: c2 },
      { d: l.tinta, fill: c },
      ...S,
      ...center(e, lang, centro * U, col, alto),
    ],
  };
  return { l, e, D, U, lang, R, lw };
}
type Lienzo = ReturnType<typeof lienzo>['l'];

/** Texto sobre una recta, centrado en ella. */
function recta(next: () => string, lang: string, a: Punto, b: Punto, size: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    rot = Math.atan2(b[1] - a[1], b[0] - a[0]),
    k = size / 1000,
    row: [string, number, number][] = [];
  let t = 0,
    o = '';
  for (let i = 0; i < 200; i++) {
    const c = next(),
      w = c === ' ' ? size * 0.4 : adv(lang, c) * k * 1.08;
    if (t + w > len) break;
    if (c === ' ' && !row.length) continue;
    row.push([c, t, w]);
    t += w;
  }
  const s = (len - t) / 2;
  for (const [c, p, w] of row) {
    const g = c !== ' ' && glyph(lang, c),
      q = s + p + w / 2;
    if (g)
      o += tf(g.d, mul(place(a[0] + Math.cos(rot) * q, a[1] + Math.sin(rot) * q, k, rot), [1, 0, 0, 1, -g.w / 2, 280]));
  }
  return o;
}
const linea = (a: Punto, b: Punto) => poly([a, b], false);
/** Recta entre dos puntos que se detiene a ra y rb de sus extremos. */
const tramo = (a: Punto, b: Punto, ra: number, rb: number) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    x = (b[0] - a[0]) / l,
    y = (b[1] - a[1]) / l;
  return l > ra + rb ? linea([a[0] + x * ra, a[1] + y * ra], [b[0] - x * rb, b[1] - y * rb]) : '';
};
const rombo = (x: number, y: number, r: number, rot = 0) => poly(ring(4, r, x, y, rot));
/** Medio ángulo que tapa, sobre el aro de radio r, un sello de radio nr puesto a distancia d. */
const tapa = (r: number, d: number, nr: number) => Math.acos(clamp((r * r + d * d - nr * nr) / (2 * r * d), -1, 1));
/** Aro cortado donde están los sellos. */
const aroCon = (r: number, as: number[], d: number, nr: number) => {
  const t = tapa(r, d, nr);
  return as.map((a, i) => arc(0, 0, r, a + t, (as[i + 1] ?? as[0]! + TAU) - t)).join('');
};
/** Luna: arco exterior y otro desplazado; f de 0 (llena) a 1 (fina). */
const luna = (x: number, y: number, r: number, f: number, rot: number) => {
  const d = r * (1.15 - f * 0.85),
    q = Math.hypot(d, r) * 0.98,
    h = Math.acos(clamp((d * d + r * r - q * q) / (2 * d * r), -1, 1)),
    A = arcP(r, h, TAU - h),
    [px, py] = A[0]!,
    b = Math.atan2(py, px - d),
    B = arcP(q, b > 0 ? b : b + TAU, TAU - (b > 0 ? b : b + TAU)).map(([u, v]): Punto => [u + d, v]),
    c = Math.cos(rot),
    s = Math.sin(rot);
  return poly(A.concat(B.reverse()).map(([u, v]): Punto => [x + u * c - v * s, y + u * s + v * c]));
};
/** Pétalo de r0 a r1 con ancho w. */
const petalo = (a: number, r0: number, r1: number, w: number) => {
  const p = pol(r0, a),
    q = pol(r1, a),
    m = (r0 + r1) / 2,
    s = (k: number) => {
      const o = pol(k * w, a + Math.PI / 2),
        z = pol(m, a);
      return `${r2(z[0] + o[0])} ${r2(z[1] + o[1])}`;
    };
  return `M${r2(p[0])} ${r2(p[1])}Q${s(1)} ${r2(q[0])} ${r2(q[1])}Q${s(-1)} ${r2(p[0])} ${r2(p[1])}Z`;
};
const engranaje = (x: number, y: number, r: number, h: number, m: number, off = 0) =>
  poly(
    Array.from({ length: m }, (_, i) =>
      (
        [
          [-0.3, 0],
          [-0.19, 1],
          [0.19, 1],
          [0.3, 0],
        ] as const
      ).map(([t, k]): Punto => {
        const p = pol(r - h + h * k, off + ((i + t) * TAU) / m);
        return [x + p[0], y + p[1]];
      }),
    ).flat(),
  );
/** Curva cerrada que ondula: base más ondas [cuántas, cuánto, fase]. */
const ondas = (r: number, w: [number, number, number][], n = 240) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    return pol(r + w.reduce((s, [k, h, f]) => s + h * Math.sin(k * a + f), 0), a);
  });
const sellos = (n: number, off = UP) => Array.from({ length: n }, (_, i) => off + (i * TAU) / n);
/** Sello: doble aro con un símbolo o una letra dentro. */
const sello = (l: Lienzo, a: number, d: number, r: number, id?: string) => {
  const [x, y] = pol(d, a);
  l.linea += cir(x, y, r);
  l.fino += cir(x, y, r * 0.84);
  if (id) l.simbolo(x, y, r * 0.95, id);
  else l.tinta += l.sigil(x, y, r * 1.05);
};

/** Silvano: sellos unidos por ramas de líneas y rombos, con todo colgando de un eje. */
function silvano(...x: Args): Capa[] {
  const { l, D, U, R } = lienzo(x),
    n = 3 + (D.letters % 4),
    nr = U * (n > 4 ? 0.105 : 0.125),
    d = U * 0.865,
    as = sellos(n),
    P = U * (0.56 + R() * 0.08),
    H = Math.PI / n;
  for (const r of [0.985, 0.95]) l.fino += aroCon(U * r, as, d, nr);
  l.linea += aroCon(U * 0.785, as, d, nr) + aroCon(U * 0.765, as, d, nr);
  as.forEach((a, i) => {
    sello(l, a, d, nr, i % 2 && R() > 0.5 ? undefined : D.node);
    const t = tapa(d, d, nr) + 0.06,
      b = a + 2 * H,
      m = a + H;
    l.tinta += l.arco(l.next, d, a + t, b - t, U * 0.095);
    l.tinta += cir(...pol(U * 0.985, a), U * 0.01);
    // Eje de cada sello: rombo, cuentas y punta de la figura
    const v = pol(P, a),
      z = d - nr;
    l.fino += linea(pol(z, a), v);
    l.figura += rombo(...pol(z - U * 0.045, a), U * 0.028, a);
    l.tinta += cir(...pol((z + P) / 2 - U * 0.03, a), U * 0.01);
    l.figura += linea(v, pol(P, b));
    // Rama de un sello al siguiente, con un nudo en medio
    const k = pol(U * 0.72, m);
    l.fino += tramo(pol(d, a), k, nr, U * 0.024) + tramo(k, pol(d, b), U * 0.024, nr);
    l.linea += poly(ring(5, U * 0.024, k[0], k[1], m));
    const q = P * Math.cos(H) + U * 0.06;
    if (q < U * 0.64) for (const s of [-1, 0, 1]) l.linea += cir(...pol(q, m + s * 0.07), U * (s ? 0.008 : 0.014));
  });
  const ri = P * Math.cos(H);
  const c = Math.max(ri * 0.88, U * 0.24),
    gap = 0.35 + R() * 0.25;
  // Arcos abiertos, como un tallo que se abre
  for (const s of [0, Math.PI]) {
    l.linea += arc(0, 0, c, s - Math.PI / 2 + gap, s + Math.PI / 2 - gap);
    l.fino += arc(0, 0, c * 0.8, s - Math.PI / 2 + gap * 1.6, s + Math.PI / 2 - gap * 1.6);
    l.linea += cir(...pol(c * 0.9, s), U * 0.013);
  }
  const top = c * 0.42;
  l.fino += cir(0, -c * 0.5, top) + arc(0, c * 0.5, top, 0, Math.PI);
  return l.capas((c / U) * 0.8, 2);
}

/** Celestial: un gran triángulo que se sale del aro, lunas en los huecos y una luna abierta en el centro. */
function celestial(...x: Args): Capa[] {
  const { l, U, R, lang, lw } = lienzo(x),
    n = 3,
    off = UP + (R() > 0.7 ? Math.PI / n : 0),
    ro = U * 0.86,
    ri = ro * Math.cos(Math.PI / n) * 1.32,
    w = U * 0.022 * lw,
    V = ring(n, ro, 0, 0, off);
  // Aros de trazo vivo, más gruesos por un lado
  const giro = R() * TAU,
    vivo = (r: number, k: number, f: number) =>
      brush(arcP(r, f, f + TAU), (t) => w * k * (0.35 + 0.9 * Math.sin(t * TAU * 1.5) ** 2), R);
  l.tinta += vivo(ro, 1, giro) + vivo(ri, 1.1, giro + 2);
  l.fino += cir(0, 0, ro * 1.025);
  V.forEach((p, i) => {
    const q = V[(i + 1) % n]!,
      ex = 0.06 + R() * 0.14,
      ey = 0.06 + R() * 0.14,
      a: Punto = [p[0] + (p[0] - q[0]) * ex, p[1] + (p[1] - q[1]) * ex],
      b: Punto = [q[0] + (q[0] - p[0]) * ey, q[1] + (q[1] - p[1]) * ey];
    l.roja += brush(seg(a, b, 20), taper(w * 0.75, 0.3), R);
    // Escritura pegada al lado, por fuera
    const m = pol(U * 0.065, off + ((2 * i + 1) * Math.PI) / n),
      at = (t: number): Punto => [p[0] + (q[0] - p[0]) * t + m[0], p[1] + (q[1] - p[1]) * t + m[1]],
      flip = Math.cos(off + ((2 * i + 1) * Math.PI) / n - Math.PI / 2) > 0.2;
    for (const [s, e] of [
      [0.05, 0.3],
      [0.7, 0.95],
    ] as const)
      l.tinta += flip ? recta(l.inner, lang, at(e), at(s), U * 0.085) : recta(l.inner, lang, at(s), at(e), U * 0.085);
    // Astro en el hueco entre los dos aros
    const h = off + ((2 * i + 1) * Math.PI) / n,
      r = Math.min(U * 0.1, (ro - ri) * 0.4),
      [cx, cy] = pol((ro + ri) / 2, h);
    if (i % 3 === 2) l.simbolo(cx, cy, r * 1.1);
    else {
      l.linea += cir(cx, cy, r);
      l.tinta += luna(cx, cy, r * 0.72, 0.35 + R() * 0.55, R() * TAU);
    }
    for (const s of [-1, 1]) l.tinta += l.sigil(...pol((ro + ri) / 2, h + s * 0.32), U * 0.13, h + s * 0.32 - UP);
    const g = pol(ro * 0.77, off + (i * TAU) / n);
    l.tinta += l.sigil(g[0], g[1], U * 0.2);
  });
  l.tinta += l.arco(l.next, ri - U * 0.065, 0, TAU, U * 0.09);
  const rc = ri * 0.6;
  l.roja += luna(0, 0, rc, 0.72 + R() * 0.15, pick(R, [-0.5, 0, 0.4, 2.7, 3.4]));
  for (let i = int(R, 2, 5); i--;) {
    const [a, b] = pol(ri * (0.66 + R() * 0.12), R() * TAU),
      s = U * (0.018 + R() * 0.018);
    for (const k of [0, 1, 2, 3])
      l.fino += linea(pol(s, (k * Math.PI) / 4), pol(-s, (k * Math.PI) / 4)).replace(
        /(-?[\d.]+) (-?[\d.]+)/g,
        (_, u: string, v: string) => `${r2(+u + a)} ${r2(+v + b)}`,
      );
  }
  return l.capas((rc / U) * 0.72, 1.9);
}

/** Abisal: corona dentada de garras, runas sueltas por fuera y una maquinaria en el corazón. */
function abisal(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = 5 + (D.letters % 5),
    st = TAU / n,
    ra = U * 0.63;
  // Medio perfil al azar, repetido y reflejado en cada sector
  const m = int(R, 4, 6),
    prof: Punto[] = [[0, 0.7]];
  for (let i = 1; i < m; i++) {
    const t = i / m,
      h = i % 2 ? 0.76 + R() * 0.1 : 0.68 + R() * 0.05;
    prof.push([t - 0.05, h], [t + (R() - 0.3) * 0.12, h + 0.03]);
  }
  prof.push([0.94, 0.7], [1, 0.88]);
  const side = R() > 0.4,
    borde = (k: number) =>
      sellos(n).flatMap((a) =>
        side
          ? prof.map(([t, h]) => pol(U * h * k, a + t * st))
          : [
              ...prof.map(([t, h]) => pol(U * h * k, a + (t * st) / 2)),
              ...[...prof].reverse().map(([t, h]) => pol(U * h * k, a + st - (t * st) / 2)),
            ],
      );
  l.linea += poly(borde(1)) + poly(borde(0.965));
  l.linea += cir(0, 0, ra) + cir(0, 0, ra * 0.79);
  l.fino += cir(0, 0, ra * 1.025);
  l.tinta += l.aro(e.outer, ra * 0.895, U * 0.095);
  for (const a of sellos(n, UP + st * (side ? 0.55 : 0))) {
    l.tinta += l.sigil(...pol(U * 0.95, a), U * 0.27, a - UP);
    // Garra triple hacia dentro
    for (const s of [-1, 0, 1]) {
      const p = pol(ra * 0.77, a + s * 0.07),
        q = pol(ra * (s ? 0.62 : 0.56), a + s * 0.17);
      l.roja += brush(seg(p, q, 8, s * 0.3), spike(U * 0.028), R);
    }
  }
  const k = pick(R, [3, 3, 4, 5, 6]),
    rc = ra * 0.56,
    off = UP + (R() > 0.5 ? Math.PI / k : 0),
    placa = (r: number, corte: number) =>
      ring(k, r, 0, 0, off).flatMap((p, i, V): Punto[] =>
        [V[(i + k - 1) % k]!, V[(i + 1) % k]!].map((q): Punto => [
          p[0] + (q[0] - p[0]) * corte,
          p[1] + (q[1] - p[1]) * corte,
        ]),
      );
  l.figura += poly(placa(rc, 0.2)) + poly(placa(rc * 0.84, 0.24));
  for (const a of sellos(k, off)) {
    l.fino += tramo(pol(rc * 0.82, a), [0, 0], 0, rc * 0.5);
    for (const s of [-1, 1])
      l.fino += poly([pol(rc * 0.98, a + s * 0.5), pol(rc * 0.8, a + s * 0.42), pol(rc * 0.62, a + s * 0.55)], false);
  }
  l.figura += cir(0, 0, rc * 0.42);
  return l.capas((rc / U) * 0.55, 1.6);
}

/** Primordial: satélites con los elementos, cuadros cruzados y aspas que giran. */
function primordial(...x: Args): Capa[] {
  const { l, e, D, U, R, lw } = lienzo(x),
    n = 4 + (D.letters % 4),
    nr = U * 0.125,
    d = U * 0.835,
    as = sellos(n, UP + R() * (TAU / n)),
    primero = Math.max(0, ELEMENTOS.indexOf(D.node));
  l.linea += cir(0, 0, U * 0.985);
  l.fino += cir(0, 0, U * 0.965) + aroCon(U * 0.7, as, d, nr) + aroCon(U * 0.835, as, d, nr * 1.9);
  as.forEach((a, i) => {
    sello(l, a, d, nr, ELEMENTOS[(primero + i * 5) % ELEMENTOS.length]);
    const [q, z] = pol(d + U * 0.02, a + 0.03);
    l.fino += cir(q, z, nr * 1.22);
    const t = tapa(d, d, nr * 1.22) + 0.07;
    l.tinta += l.arco(l.next, d, a + t, a + TAU / n - t, U * 0.15);
  });
  // Dos cuadros de triple línea que se cruzan
  const giro = pick(R, [0, 0, Math.PI / 8]),
    lado = pick(R, [4, 4, 3, 6]);
  for (const k of [0.68, 0.655, 0.63]) {
    l.linea += poly(ring(lado, U * k, 0, 0, UP + giro));
    l.fino += poly(ring(lado, U * k, 0, 0, UP + giro + Math.PI / lado));
  }
  const ri = U * 0.62 * Math.cos(Math.PI / lado) * 0.98,
    dentro = Math.max(ri, U * 0.4);
  l.fino += cir(0, 0, dentro) + cir(0, 0, dentro - U * 0.06);
  l.tinta += l.aro(e.inner || e.outer, dentro - U * 0.03, U * 0.042);
  const rs = dentro - U * 0.06;
  l.fino += star(7 + (D.letters % 5), 3, rs) + cir(0, 0, rs * 0.62);
  // Aspas: cada una son tres plumas curvas
  const aspas = 3 + (D.words % 3),
    dir = R() > 0.5 ? 1 : -1;
  for (const a of sellos(aspas, UP + R()))
    for (const [j, largo] of [0.98, 0.84, 0.64].entries()) {
      const p = pol(rs * 0.3, a + dir * j * 0.34),
        q = pol(rs * largo, a + dir * (0.12 + j * 0.34));
      l.roja += brush(
        seg(p, q, 16, -dir * 0.28),
        (t) => rs * 0.15 * lw ** 0.5 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.8,
        R,
      );
    }
  l.linea += rombo(0, 0, rs * 0.24) + rombo(0, 0, rs * 0.19);
  return l.capas((rs / U) * 0.24, 1.3);
}

/** Élfico: hojas entrelazadas y arcos finos que acaban en estrellas. */
function elfico(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = 5 + (D.letters % 5),
    H = Math.PI / n,
    ancho = U * (0.16 + R() * 0.1);
  const r = U * 0.86;
  l.linea += cir(0, 0, r);
  l.fino += cir(0, 0, r * 0.975) + cir(0, 0, r * 0.82);
  l.tinta += l.aro(e.outer, r * 0.897, U * 0.09);
  for (const a of sellos(n)) {
    // Punta que sale del aro y ojiva que la abraza
    l.roja += petalo(a, r, U * 1.0, U * 0.022);
    const p = pol(r, a - H),
      q = pol(r, a + H),
      c = pol(U * (1.0 + 0.06 * Math.cos(H)), a);
    l.fino += `M${r2(p[0])} ${r2(p[1])}Q${r2(c[0])} ${r2(c[1])} ${r2(q[0])} ${r2(q[1])}`;
    l.linea += petalo(a, U * 0.2, r * 0.8, ancho * 1.5);
    l.fino += petalo(a, U * 0.24, r * 0.75, ancho * 1.05);
    l.figura += petalo(a + H, U * 0.2, r * 0.66, ancho * 1.1);
    l.tinta += luna(...pol(r * 0.73, a + H), U * 0.032, 0.7, a + H);
    const [sx, sy] = pol(U * 0.57, a);
    l.roja += poly(
      ring(8, 1).map(([u, v], i): Punto => {
        const k = U * (i % 2 ? 0.009 : 0.03);
        return [sx + u * k, sy + v * k];
      }),
    );
  }
  const rc = U * 0.24;
  l.linea += cir(0, 0, rc);
  if (R() > 0.35) l.roja += luna(0, 0, rc * 1.22, 0.9, UP + Math.PI * pick(R, [0, 0.5, 1]));
  if (e.inner.trim()) {
    l.fino += cir(0, 0, U * 0.33);
    l.tinta += l.aro(e.inner, U * 0.285, U * 0.06);
  }
  return l.capas((rc / U) * 1.05, 1.7);
}

/** Enano: marcos de piedra tallada, con las runas grabadas en cada lado. */
function enano(...x: Args): Capa[] {
  const { l, e, D, U, R, lang } = lienzo(x),
    n = pick(R, [4, 6, 6, 8, 8]),
    off = UP + Math.PI / n,
    V = (r: number, o = off) => ring(n, U * r, 0, 0, o),
    ap = Math.cos(Math.PI / n);
  const lh = n === 4 ? 0.2 : 0.15;
  l.linea += poly(V(0.99)) + poly(V(0.95));
  l.linea += poly(V(0.95 - lh / ap)) + poly(V(0.92 - lh / ap));
  const mid = 0.95 - lh / ap / 2;
  V(mid).forEach((p, i, P) => {
    const q = P[(i + 1) % n]!,
      m = 0.14,
      a: Punto = [p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m],
      b: Punto = [q[0] + (p[0] - q[0]) * m, q[1] + (p[1] - q[1]) * m];
    l.tinta += recta(l.next, lang, a, b, U * lh * 0.68);
    // Sillar de la esquina
    const s = U * lh * 0.3,
      rot = off + (i * TAU) / n;
    l.roja += poly(ring(4, s, p[0], p[1], rot)) + poly(ring(4, s * 0.55, p[0], p[1], rot).reverse());
    for (const z of [0.95, 0.95 - lh / ap]) l.fino += tramo(pol(U * z, rot), p, 0, s);
  });
  let r = 0.9 - lh / ap;
  // Figura de dobles líneas, como una filigrana de metal
  const k = n === 4 ? 1 : 2,
    dos = n === 4 ? 2 : 1;
  for (let j = 0; j < dos; j++)
    for (const z of [1, 0.9])
      l.figura +=
        n === 4 ? poly(ring(4, U * r * z * (j ? ap : 1), 0, 0, j ? UP : off)) : star(n, k, U * r * z, 0, 0, off);
  for (const p of V(r * 0.95)) l.tinta += rombo(p[0], p[1], U * 0.02);
  r *= n === 4 ? 0.5 : Math.cos((Math.PI * k) / n) * 0.88;
  const m = pick(R, [4, 6, 8]);
  l.linea += poly(ring(m, U * r, 0, 0, UP + Math.PI / m)) + poly(ring(m, U * r * 0.93, 0, 0, UP + Math.PI / m));
  if (r > 0.36 && e.inner.trim()) {
    const P = ring(m, U * r * 0.8, 0, 0, UP + Math.PI / m);
    P.forEach((p, i) => {
      const q = P[(i + 1) % m]!;
      l.tinta += recta(
        l.inner,
        lang,
        [p[0] * 0.94 + q[0] * 0.06, p[1] * 0.94 + q[1] * 0.06],
        [q[0] * 0.94 + p[0] * 0.06, q[1] * 0.94 + p[1] * 0.06],
        U * 0.07,
      );
    });
    r *= 0.72;
    l.linea += poly(ring(m, U * r * 0.94, 0, 0, UP + Math.PI / m));
  }
  // Muescas de cincel
  const c = 1 + (D.words % 3);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < c; j++) {
      const a = off + ((i + 0.5) * TAU) / n + (j - (c - 1) / 2) * 0.05;
      l.fino += linea(pol(U * 0.985 * ap, a), pol(U * 0.95 * ap, a));
    }
  return l.capas(r * 0.85 * Math.cos(Math.PI / m), 1.6);
}

/** Gnomo: una maquinaria de ruedas dentadas que encajan. */
function gnomo(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    m = 20 + 2 * (D.letters % 9);
  l.linea += engranaje(0, 0, U * 0.99, U * 0.065, m) + cir(0, 0, U * 0.885);
  l.fino += cir(0, 0, U * 0.735) + cir(0, 0, U * 0.715);
  l.tinta += l.aro(e.outer, U * 0.81, U * 0.1);
  for (let i = 0; i < 60; i++) {
    const a = (i * TAU) / 60;
    l.fino += linea(pol(U * 0.715, a), pol(U * (i % 5 ? 0.695 : 0.67), a));
  }
  // Rueda central y las que engranan con ella; todas comparten el tamaño del diente
  const n = pick(R, [3, 4, 5, 6]),
    rc = U * (n > 4 ? 0.36 : 0.32),
    q = (U * 0.67 - rc) / 2,
    h = U * 0.035,
    paso = 0.095 * U,
    mc = Math.round((TAU * rc) / paso / n) * n,
    mq = Math.max(8, Math.round((TAU * q) / paso)),
    giro = R() * TAU;
  l.figura += engranaje(0, 0, rc, h, mc, giro);
  l.linea += cir(0, 0, rc * 0.76);
  l.fino += cir(0, 0, rc * 0.7);
  const cabe = q * 2.1 < 2 * Math.PI * ((rc + q) / n);
  for (const [i, a] of sellos(n, giro).entries()) {
    const k = cabe ? 1 : 0.8,
      d = rc + q * k - h * 0.5,
      [cx, cy] = pol(d, a);
    l.linea += engranaje(cx, cy, q * k + h * 0.4, h, mq, a + Math.PI + Math.PI / mq);
    l.fino += cir(cx, cy, q * k * 0.68);
    if (i % 2) {
      for (const b of sellos(5, a))
        l.fino += linea(
          [cx + Math.cos(b) * q * 0.2, cy + Math.sin(b) * q * 0.2],
          [cx + Math.cos(b) * q * k * 0.68, cy + Math.sin(b) * q * k * 0.68],
        );
      l.roja += cir(cx, cy, q * 0.16);
    } else l.tinta += l.sigil(cx, cy, q * k * 1.05);
    const g = a + Math.PI / n;
    l.roja += cir(...pol(U * 0.6, g), U * 0.014);
    l.fino += cir(...pol(U * 0.6, g), U * 0.03);
    if (n < 5) l.S.length < 4 && l.simbolo(...pol(U * 0.5, g), U * 0.07);
  }
  if (e.inner.trim()) l.tinta += l.aro(e.inner, rc * 0.6, U * 0.05);
  return l.capas((rc / U) * 0.55, 1.6);
}

/** Mediano: cuerda trenzada, ondas de mantel y una flor de círculos. */
function mediano(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = 5 + (D.letters % 4),
    vueltas = n * 5;
  for (const f of [0, Math.PI]) l.linea += poly(ondas(U * 0.94, [[vueltas, U * 0.03, f]], vueltas * 12));
  l.fino += cir(0, 0, U * 0.89);
  l.tinta += l.aro(e.outer, U * 0.81, U * 0.11);
  l.linea += cir(0, 0, U * 0.735);
  // Puntilla
  const p = n * 4;
  for (let i = 0; i < p; i++) {
    const [a, b] = pol(U * 0.735, (i * TAU) / p),
      [c, d] = pol(U * 0.735, ((i + 1) * TAU) / p),
      [q, z] = pol(U * 0.63, ((i + 0.5) * TAU) / p);
    l.fino += `M${r2(a)} ${r2(b)}Q${r2(q)} ${r2(z)} ${r2(c)} ${r2(d)}`;
    l.roja += cir(...pol(U * 0.705, ((i + 0.5) * TAU) / p), U * 0.008);
  }
  const r = U * 0.3;
  l.figura += ring(n, r)
    .map(([u, v]) => cir(u, v, r))
    .join('');
  for (const [i, a] of sellos(n).entries()) {
    const [u, v] = pol(U * 0.45, a);
    if (i % 2 || n % 2) l.tinta += l.sigil(u, v, U * 0.1, a - UP);
    else l.simbolo(u, v, U * 0.075);
  }
  const rc = U * 0.2;
  l.linea += cir(0, 0, rc);
  for (const a of sellos(n * 2)) l.tinta += cir(...pol(rc * 1.14, a), U * (R() > 0.5 ? 0.007 : 0.01));
  return l.capas(0.2, 1.6);
}

/** Gigante: un corro de piedras, cada una con su runa. */
function gigante(...x: Args): Capa[] {
  const { l, e, D, U, R, lang, lw } = lienzo(x),
    n = clamp([...e.outer.replace(/\s/g, '')].length, 6, 11),
    st = TAU / n,
    runas = stream(e.outer.replace(/\s/g, '') || 'a'),
    w = U * 0.03 * lw;
  for (const [i, a] of sellos(n).entries()) {
    const k = 0.4 + R() * 0.05,
      ro = 0.93 + R() * 0.07,
      ri = 0.66 - R() * 0.03,
      j = () => (R() - 0.5) * 0.03,
      P = [
        ...arcP(U * ro, a - st * k, a + st * k).map(([u, v]): Punto => [u * (1 + j()), v * (1 + j())]),
        ...arcP(U * ri, a - st * (k - 0.03), a + st * (k - 0.03)).reverse(),
      ];
    P.forEach((p, q) => (l.tinta += brush(seg(p, P[(q + 1) % P.length]!, 3), () => w * 0.75, R, w * 0.35)));
    let c = runas();
    if (c === ' ') c = runas();
    l.roja += letter(lang, c, ...pol(U * 0.805, a), U * clamp(1.7 / n, 0.17, 0.27), a - UP);
    // Dinteles sobre algunos pares
    if (i % 2 === 0 && R() > 0.35) l.tinta += arcBand(U * 0.61, U * 0.575, a + st * 0.12, a + st * 0.88);
  }
  const m = 3 + (D.letters % 3),
    V = ring(m, U * 0.52, 0, 0, UP + (R() > 0.5 ? Math.PI / m : 0));
  V.forEach((p, i) => (l.tinta += brush(seg(p, V[(i + 1) % m]!, 14), () => w * 1.5, R, w * 0.5)));
  for (const p of V) l.roja += cir(p[0], p[1], w * 1.5);
  const ap = 0.52 * Math.cos(Math.PI / m);
  if (m > 3) l.linea += cir(0, 0, U * ap * 0.86);
  return l.capas(ap * 0.8, 1.7);
}

/** Orco: brochazos, colmillos y zarpazos. */
function orco(...x: Args): Capa[] {
  const { l, D, U, R, lw } = lienzo(x),
    w = U * 0.05 * lw,
    trozos = int(R, 3, 5);
  for (const [r, k] of [
    [0.76, 1],
    [0.5, 0.65],
  ] as const) {
    const g = R() * TAU;
    for (let i = 0; i < trozos; i++) {
      const a = g + (i * TAU) / trozos + (R() - 0.5) * 0.15;
      l.tinta += brush(
        arcP(U * (r + (R() - 0.5) * 0.03), a, a + (TAU / trozos) * (1.02 + R() * 0.12)),
        (t) => w * k * (1.1 - t * 0.65),
        R,
        w * 0.35,
      );
    }
  }
  // Letras grandes y torcidas entre los dos aros
  const m = clamp(D.letters, 8, 16);
  let c = '';
  for (let i = 0; i < m; i++) {
    c = l.next();
    const a = UP + (i * TAU) / m;
    if (c !== ' ')
      l.roja += letter(
        x[5],
        c,
        ...pol(U * (0.63 + (R() - 0.5) * 0.03), a),
        U * (0.24 + R() * 0.07),
        a - UP + (R() - 0.5) * 0.45,
      );
  }
  // Pares de colmillos hacia fuera
  const n = 3 + (D.words % 4) + int(R, 0, 1);
  for (const a of sellos(n, UP + R()))
    for (const s of [-1, 1])
      l.tinta += brush(
        seg(pol(U * 0.76, a + s * 0.13), pol(U * (0.98 + R() * 0.05), a + s * 0.03), 12, s * -0.35),
        (t) => w * 1.7 * (1 - t) + w * 0.05,
        R,
        w * 0.15,
      );
  // Aspa de huesos y zarpazo
  const g = R() * 0.5 + 0.5;
  for (const a of [g, g + Math.PI / 2 + (R() - 0.5) * 0.3])
    for (const s of [0, Math.PI])
      l.tinta += brush(
        seg(pol(U * 0.5, a + s), pol(U * 0.24, a + s), 10, 0.08),
        (t) => w * (0.8 - t * 0.5),
        R,
        w * 0.3,
      );
  const z = R() * TAU;
  for (const i of [-1, 0, 1]) {
    const o = pol(U * 0.075 * i, z + Math.PI / 2),
      p = pol(U * 0.95, z - 0.2),
      q = pol(U * 0.3, z + 0.35);
    l.roja += brush(
      seg([p[0] + o[0], p[1] + o[1]], [q[0] + o[0], q[1] + o[1]], 14, 0.08),
      taper(w * 0.6, 0.35),
      R,
      w * 0.2,
    );
  }
  for (let i = 0; i < 14; i++) l.roja += cir(...pol(U * (0.8 + R() * 0.2), R() * TAU), U * (0.004 + R() * 0.012));
  return l.capas(0.27, 2);
}

/** Goblin: aros descentrados, una espiral garabateada y palotes de contar. */
function goblin(...x: Args): Capa[] {
  const { l, D, U, R, lang, lw } = lienzo(x),
    w = U * 0.014 * lw;
  for (let i = 0; i < 3; i++) {
    const [u, v] = pol(U * 0.035, R() * TAU),
      P = ondas(U * (0.9 + R() * 0.03), [
        [2, U * 0.014, R() * 6],
        [5, U * 0.008, R() * 6],
      ]).map(([a, b]): Punto => [a + u, b + v]);
    l.tinta += brush([...P, ...P.slice(0, 6)], () => w * (i ? 0.7 : 1.3), R, w * 0.5);
  }
  // Escritura en espiral hacia dentro
  const dir = 1,
    vueltas = 1.6 + (D.words % 4) * 0.25,
    r0 = 0.79,
    r1 = 0.42,
    largo = vueltas * TAU;
  let t = 0;
  for (let i = 0; i < 160 && t < largo; i++) {
    const c = l.next(),
      r = U * (r0 + ((r1 - r0) * t) / largo),
      s = U * 0.1 * (1 - (0.3 * t) / largo),
      a = UP + dir * t;
    if (c !== ' ')
      l.tinta += letter(
        lang,
        c,
        ...pol(r + (R() - 0.5) * U * 0.02, a),
        s * (0.85 + R() * 0.35),
        a - UP + (R() - 0.5) * 0.4,
      );
    t += ((c === ' ' ? 0.045 * U : (adv(lang, c) * s) / 1000) * 1.12) / r;
  }
  const esp = (o: number) =>
    Array.from({ length: 160 }, (_, i) => pol(U * (r0 + o + ((r1 - r0) * i) / 159), UP + (i / 159) * largo));
  l.roja += brush(esp(-0.075), () => w * 0.7, R, w * 0.5);
  // Figura chapucera cuyos trazos no acaban donde deben
  const n = 3 + (D.letters % 3),
    V = ring(n, U * 0.34, 0, 0, R() * TAU).map(([a, b]): Punto => [
      a + (R() - 0.5) * U * 0.07,
      b + (R() - 0.5) * U * 0.07,
    ]);
  V.forEach((p, i) => {
    const q = V[(i + 1) % n]!,
      k = 0.08 + R() * 0.2;
    l.roja += brush(
      seg(
        [p[0] - (q[0] - p[0]) * k, p[1] - (q[1] - p[1]) * k],
        [q[0] + (q[0] - p[0]) * k * 0.6, q[1] + (q[1] - p[1]) * k * 0.6],
        12,
        (R() - 0.5) * 0.1,
      ),
      () => w * 1.3,
      R,
      w * 0.6,
    );
  });
  // Palotes por fuera, de cinco en cinco
  for (const a of sellos(int(R, 3, 6), R() * TAU)) {
    for (const j of [0, 1, 2, 3])
      l.tinta += brush(
        seg(pol(U * 0.95, a + j * 0.035), pol(U * (1.02 + R() * 0.02), a + j * 0.035 + 0.01), 4),
        () => w,
        R,
        w * 0.4,
      );
    l.tinta += brush(seg(pol(U * 0.96, a - 0.03), pol(U * 1.02, a + 0.14), 5), () => w, R, w * 0.4);
  }
  for (let i = int(R, 3, 7); i--;) l.linea += cir(...pol(U * (0.3 + R() * 0.08), R() * TAU), U * (0.01 + R() * 0.025));
  return l.capas(0.24, 1.8);
}

/** Infernal: estrella invertida, corona de espinas y cláusulas en varios aros, como un contrato. */
function infernal(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = pick(R, [5, 5, 5, 7]),
    esp = n * (4 + (D.letters % 4)),
    dir = R() > 0.5 ? 1 : -1;
  l.linea += cir(0, 0, U * 0.9) + cir(0, 0, U * 0.88);
  for (let i = 0; i < esp; i++) {
    const a = Math.PI / 2 + (i * TAU) / esp,
      big = i % (esp / n) === 0;
    l.tinta += brush(
      seg(pol(U * 0.9, a), pol(U * (big ? 1.03 : 0.965), a + dir * (big ? 0.09 : 0.06)), 8, dir * 0.25),
      spike(U * (big ? 0.055 : 0.032)),
      R,
    );
  }
  l.tinta += l.aro(e.outer, U * 0.815, U * 0.1);
  l.linea += cir(0, 0, U * 0.75);
  const al = [e.inner, e.outer].filter((s) => s.trim()).join(' ');
  l.tinta += l.aro(al, U * 0.715, U * 0.05);
  l.fino += cir(0, 0, U * 0.68);
  const r = 0.68,
    k = n === 7 ? pick(R, [2, 3]) : 2;
  for (const z of [1, 0.93]) l.figura += star(n, k, U * r * z, 0, 0, Math.PI / 2);
  const ri = r * Math.cos((Math.PI * k) / n);
  // Sellos entre las puntas
  for (const a of sellos(n, Math.PI / 2 + Math.PI / n)) {
    const d = (r + ri) / 2 + 0.05;
    l.linea += cir(...pol(U * d, a), U * 0.062);
    l.tinta += l.sigil(...pol(U * d, a), U * 0.09);
  }
  // Astas a los lados de la punta de abajo
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 + s * 0.34;
    l.roja += brush(seg(pol(U * 0.935, a), pol(U * 1.08, a + s * 0.16), 12, s * 0.35), spike(U * 0.07), R);
  }
  const rc = ri * 0.9;
  l.linea += cir(0, 0, U * rc);
  if (rc > 0.24) {
    l.fino += cir(0, 0, U * rc * 0.76);
    l.tinta += l.aro(al, U * rc * 0.88, U * rc * 0.17);
  }
  return l.capas(rc * 0.75, 1.7);
}

/** Infracomún: una telaraña, con su dueña insinuada en las patas. */
function infracomun(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = 8 + 2 * (D.letters % 3),
    as = sellos(n, UP + Math.PI / n);
  l.tinta += l.aro(e.outer, U * 0.86, U * 0.1);
  l.linea += cir(0, 0, U * 0.93);
  l.fino += cir(0, 0, U * 0.95) + cir(0, 0, U * 0.79);
  const hilos = clamp(3 + D.words, 4, 7),
    seda = R() * 0.35 + 0.25;
  for (let h = 0; h < hilos; h++) {
    const r = U * (0.79 - (h * 0.56) / hilos),
      d: string[] = [];
    as.forEach((a, i) => {
      const j = h && R() > 0.93 ? 0.94 : 1,
        p = pol(r * j, a),
        q = pol(r, as[(i + 1) % n]!),
        c = pol(r * Math.cos(Math.PI / n) * (1 - seda * 0.55), a + Math.PI / n);
      d.push(`M${r2(p[0])} ${r2(p[1])}Q${r2(c[0])} ${r2(c[1])} ${r2(q[0])} ${r2(q[1])}`);
      if (R() > 0.8) l.roja += cir(p[0], p[1], U * 0.009);
    });
    if (h % 2) l.fino += d.join('');
    else l.linea += d.join('');
  }
  const rc = U * 0.21;
  for (const a of as) l.fino += linea(pol(U * 0.79, a), pol(rc, a));
  // Ocho patas articuladas que asoman del aro
  for (const s of [-1, 1])
    for (const [i, g] of [0.35, 0.95, 1.6, 2.35].entries()) {
      const a = UP + s * g,
        rod = pol(U * 1.05, a + s * (i < 2 ? -0.05 : 0.05)),
        pie = pol(U * 0.965, a + s * (i < 2 ? -0.2 : 0.2));
      l.tinta +=
        brush(seg(pol(U * 0.93, a), rod, 6), (t) => U * 0.024 * (1 - t * 0.3), R) +
        brush(seg(rod, pie, 8, 0), spike(U * 0.018), R);
    }
  l.linea += cir(0, 0, rc);
  // Reloj de arena
  if (R() > 0.4)
    for (const s of [-1, 1])
      l.roja += poly([
        [0, s * U * 0.235],
        [-U * 0.035, s * U * 0.3],
        [U * 0.035, s * U * 0.3],
      ]);
  for (const a of sellos(int(R, 3, 5), UP + Math.PI / n + Math.PI / 5))
    l.tinta += l.sigil(...pol(U * 0.42, a), U * 0.12);
  return l.capas(0.2, 1.7);
}

/** Habla profunda: nada es del todo redondo; tentáculos en espiral alrededor de un ojo. */
function profunda(...x: Args): Capa[] {
  const { l, D, U, R, lw } = lienzo(x),
    n = 5 + (D.letters % 5),
    f = R() * TAU,
    dir = R() > 0.5 ? 1 : -1;
  for (const [i, k] of [0, 0.35, 0.7].entries()) {
    const d = poly(
      ondas(U * (0.95 - i * 0.012), [
        [n, U * 0.035, f + k * 1.4],
        [2 * n + 1, U * 0.01, k * 5],
      ]),
    );
    if (i === 1) l.linea += d;
    else l.fino += d;
  }
  l.tinta += l.arco(l.next, U * 0.8, UP, UP + TAU, U * 0.115);
  l.linea += poly(ondas(U * 0.71, [[n, U * 0.014, f]]));
  const rc = 0.27;
  for (const a of sellos(n, f)) {
    // Tentáculo que sale del ojo y se enrosca
    const P: Punto[] = Array.from({ length: 46 }, (_, i) => {
      const t = i / 45,
        base = pol(U * (rc + 0.02 + 0.3 * Math.min(1, t * 1.6)), a + dir * t * 0.55);
      if (t < 0.6) return base;
      const u = (t - 0.6) / 0.4,
        c = pol(U * (rc + 0.235), a + dir * 0.36),
        g = a + dir * u * 4.6,
        rr = U * 0.085 * (1 - u * 0.75);
      return [c[0] + Math.cos(g) * rr, c[1] + Math.sin(g) * rr];
    });
    l.roja += brush(P, (t) => U * 0.085 * lw ** 0.5 * (1 - t) ** 0.8 + U * 0.006, R);
    // Ojillos entre ellos
    const o = pol(U * 0.625, a + Math.PI / n + dir * 0.3);
    if (R() > 0.45) {
      l.linea += cir(o[0], o[1], U * 0.032);
      l.tinta += cir(o[0], o[1], U * 0.014);
    }
  }
  l.figura += petalo(0, -U * rc * 1.0, U * rc * 1.0, U * rc * 1.25);
  l.linea += cir(0, 0, U * rc) + cir(0, 0, U * rc * 0.62);
  for (const a of sellos(24)) l.fino += linea(pol(U * rc * 0.98, a), pol(U * rc * 0.84, a));
  return l.capas(rc * 0.62, 1.7);
}

/** Común de los Reinos: rosa de los vientos y grados de carta de navegar. */
function comun(...x: Args): Capa[] {
  const { l, e, D, U, R } = lienzo(x),
    n = pick(R, [4, 4, 6, 8]);
  l.linea += cir(0, 0, U * 0.985) + cir(0, 0, U * 0.74);
  l.fino += cir(0, 0, U * 0.93) + cir(0, 0, U * 0.72);
  for (let i = 0; i < 120; i++) {
    const a = (i * TAU) / 120;
    if (i % 10 < 5) l.tinta += i % 5 === 0 ? arcBand(U * 0.985, U * 0.958, a, a + (5 * TAU) / 120) : '';
    if (i % 2 === 0) l.fino += linea(pol(U * 0.93, a), pol(U * (i % 10 ? 0.944 : 0.958), a));
  }
  l.tinta += l.aro(e.outer, U * 0.83, U * 0.115);
  const hub = U * 0.17;
  // Puntas mitad llenas y mitad vacías; las largas encima
  const rosa = (r: number, base: number, off: number, d: 'roja' | 'tinta') => {
    for (const a of sellos(n, off)) {
      const p = pol(r, a),
        s = pol(base, a + Math.PI / n),
        t = pol(base, a - Math.PI / n);
      // Las puntas arrancan del aro central, que queda libre para el símbolo
      l[d] += poly([pol(hub, a), p, s, pol(hub, a + Math.PI / n)]);
      l.linea += poly([pol(hub, a), p, t, pol(hub, a - Math.PI / n)]);
    }
  };
  const b = U * (n === 8 ? 0.24 : 0.2);
  rosa(U * 0.5, b * 0.9, UP + Math.PI / n, 'tinta');
  rosa(U * 0.7, b, UP, 'roja');
  l.fino += arc(0, 0, U * 0.56, 0, TAU);
  for (const [i, a] of sellos(n, UP + Math.PI / n).entries()) {
    const [u, v] = pol(U * 0.61, a);
    if (i % 2) l.simbolo(u, v, U * 0.075);
    else l.tinta += l.sigil(u, v, U * 0.12, 0);
  }
  if (D.words > 2 && R() > 0.3) l.fino += star(16, 5, U * 0.72);
  l.linea += cir(0, 0, hub) + cir(0, 0, hub * 0.9);
  return l.capas((hub / U) * 0.95, 1.6);
}
const POR_IDIOMA: Record<string, Trazador> = {
  Dracónico: draconico,
  Élfico: elfico,
  Enano: enano,
  Gnomo: gnomo,
  Mediano: mediano,
  Gigante: gigante,
  Orco: orco,
  Goblin: goblin,
  Infernal: infernal,
  Abisal: abisal,
  Celestial: celestial,
  Silvano: silvano,
  Primordial: primordial,
  Infracomún: infracomun,
  'Habla profunda': profunda,
  'Común de los Reinos': comun,
};
/** El trazador de un idioma. Las letras normales usan el del común. */
export const trazador = (idioma: string): Trazador => POR_IDIOMA[idioma] ?? comun;
