// Convierte los elementos de una página en capas de trazado. Lo usan la pantalla y el PDF.
import { FIG, SYM, TAU, braid, cir, hash, place, poly, r2, ring, rng, sphere, star, tf } from './art';
import { A_PINCEL } from './circulos';
import { FALL, adv, alfabeto, glyph, mul, space, symH, symLayers } from './letras';
import type { Caja, Capa, Dibujo, ElCirculo, ElClave, ElTexto, Elemento, Matriz, Punto, Tinta } from './tipos';

/** Tamaño de página en puntos (A4). */
export const W = 595;
export const H = 842;

type Signo = [letra: string, ancho: number];
interface Fila {
  line: Signo[];
  lw: number;
  start: boolean;
}
const legible = (lang: string, read: boolean) => (read && alfabeto(lang).magic ? FALL : lang);

function text(e: ElTexto, ink: Tinta, read: boolean): Dibujo {
  const lang = legible(e.lang, read),
    k = e.size / 1000,
    R = rng(hash(e.id)),
    lh = e.size * (e.lh || 1.4);
  const capK = e.cap ? 1.7 : 1,
    lines: Fila[] = [];
  let first = true;
  if (e.vert) return column(e, lang, ink);
  const cw = (ch: string) => {
    const w = adv(lang, ch) * k;
    if (first && ch !== ' ') {
      first = false;
      return w * capK;
    }
    return w;
  };
  for (const para of e.text.split('\n')) {
    if (e.cap === 2 && para.trim()) first = true;
    const from = lines.length;
    let line: Signo[] = [],
      lw = 0;
    for (const word of para.split(/ +/)) {
      const cs = [...word].map((ch): Signo => [ch, cw(ch)]),
        ww = cs.reduce((s, c) => s + c[1], 0);
      const sp = space(lang) * k;
      if (line.length && lw + sp + ww > e.w) {
        lines.push({ line, lw, start: false });
        line = [];
        lw = 0;
      }
      if (line.length) {
        line.push([' ', sp]);
        lw += sp;
      }
      for (const c of cs) {
        // una palabra más ancha que la caja se parte
        if (lw + c[1] > e.w && line.length && ww > e.w) {
          lines.push({ line, lw, start: false });
          line = [];
          lw = 0;
        }
        line.push(c);
        lw += c[1];
      }
    }
    lines.push({ line, lw, start: false });
    lines[from]!.start = true;
  }
  let d = '',
    cap = '',
    ul = '',
    y = 0,
    started = false;
  for (const row of lines) {
    const { line, lw } = row;
    if (e.cap && line.length && (y === 0 || (e.cap === 2 && row.start))) {
      started = false;
      y += e.size * 0.55;
    }
    const x0 = e.align === 'center' ? (e.w - lw) / 2 : e.align === 'right' ? e.w - lw : 0,
      by = y + lh / 2 + e.size * 0.28;
    let x = x0;
    for (const [ch, w] of line) {
      const g = ch !== ' ' && glyph(lang, ch);
      if (g) {
        const big = e.cap && !started,
          s = k * (big ? capK : 1),
          j = e.wob ? 1 : 0;
        started = true;
        const t = tf(g.d, place(x, by + j * (R() - 0.5) * e.size * 0.06, s, j * (R() - 0.5) * 0.07));
        if (big) cap += t;
        else d += t;
      }
      x += w;
    }
    if (e.ul && line.length) {
      const u = by + e.size * 0.2,
        a = () => u + (R() - 0.5) * e.size * 0.08;
      ul += `M${r2(x0 - 2)} ${r2(a())}Q${r2(x0 + lw / 2)} ${r2(a())} ${r2(x0 + lw + 2)} ${r2(a())}`;
    }
    y += lh;
  }
  const layers: Capa[] = [{ d, fill: ink(e.color) }];
  if (cap) layers.push({ d: cap, fill: ink('sangre') });
  if (ul) layers.push({ d: ul, stroke: ink('sangre'), lw: Math.max(0.8, e.size * 0.05) });
  if (e.tr && !read && alfabeto(e.lang).magic) {
    const t = text(
      { ...e, id: e.id + 't', lang: 'mano', size: Math.max(9, e.size * 0.55), lh: 1.15, cap: 0, ul: 0, tr: 0 },
      ink,
      false,
    );
    layers.push(...t.layers.map((l) => ({ ...l, d: tf(l.d, [1, 0, 0, 1, 0, y]) })));
    y += t.h;
  }
  return { layers, w: e.w, h: Math.max(y, lh) };
}

// Columna vertical: una letra debajo de otra; cada párrafo abre columna.
function column(e: ElTexto, lang: string, ink: Tinta): Dibujo {
  const k = e.size / 1000,
    st = e.size * (e.lh || 1.4) * 0.8,
    cw = e.size * 1.25;
  let d = '',
    cap = '',
    max = 0;
  e.text.split('\n').forEach((para, i) => {
    let y = 0;
    [...para].forEach((ch, j) => {
      if (ch === ' ') {
        y += st * 0.6;
        return;
      }
      const g = glyph(lang, ch);
      if (!g) return;
      const big = e.cap && j === 0 && (e.cap === 2 || i === 0),
        s = big ? 1.7 : 1,
        t = tf(g.d, [k * s, 0, 0, k * s, cw * (i + 0.5) - (g.w * k * s) / 2, y + st * s * 0.5 + 0.28 * e.size * s]);
      if (big) cap += t;
      else d += t;
      y += st * s;
    });
    max = Math.max(max, y);
  });
  const layers: Capa[] = [{ d, fill: ink(e.color) }];
  if (cap) layers.push({ d: cap, fill: ink('sangre') });
  return { layers, w: e.w, h: Math.max(max, e.size) };
}

// Texto a lo largo de una circunferencia; repite la frase hasta llenarla.
function around(str: string, lang: string, r: number, size: number) {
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
function circle(e: ElCirculo, ink: Tinta, read: boolean): Dibujo {
  const R0 = e.w / 2,
    c = ink(e.color),
    c2 = ink(e.color2 || e.color),
    lang = legible(e.lang, read),
    lw = e.lw || 1.2;
  const hand = A_PINCEL[e.style];
  if (hand)
    return {
      layers: hand(e, R0, c, c2, lang, rng(hash(e.id) + (e.seed || 0) * 977), lw / 1.2).map((l) => ({
        ...l,
        d: tf(l.d, [1, 0, 0, 1, R0, R0]),
      })),
      w: e.w,
      h: e.w,
    };
  let r = R0 - lw,
    line = cir(0, 0, r),
    fill = '',
    fig = '';
  const L: Capa[] = [];
  const band = (str: string, th: number) => {
    r -= th * 0.16;
    line += cir(0, 0, r);
    if (str.trim()) {
      fill += around(str, lang, r - th * 0.5, th * 0.62);
      r -= th;
      line += cir(0, 0, r);
    }
  };
  band(e.outer || '', R0 * 0.15);
  const F = FIG[e.fig] ?? FIG['nada']!,
    node = SYM[e.node] && F[1];
  const nr = node ? R0 * 0.085 : 0;
  let rf = r - nr * 2;
  const nodes: Punto[] = [];
  if (e.fig === 'esfera') {
    const [a, b] = sphere(rf * 0.96);
    L.push({ d: a, stroke: c2, lw: lw * 0.55 }, { d: b, fill: c2 });
    rf = 0;
  } else {
    fig = F[2](rf);
    if (node)
      for (const [x, y] of ring(F[1], rf + nr)) {
        line += cir(x, y, nr * 0.96);
        nodes.push([x, y]);
      }
    rf *= F[3];
  }
  if (e.fig !== 'esfera') {
    r = rf * (F[1] ? 0.98 : 1);
    if ((e.inner || '').trim()) {
      if (F[1]) line += cir(0, 0, r);
      band(e.inner, Math.min(R0 * 0.12, r * 0.3));
    } else if (F[1] && e.center) {
      r *= 0.86;
      line += cir(0, 0, r);
    }
  }
  L.push({ d: line, stroke: c, lw });
  if (fig) L.push({ d: fig, stroke: c2, lw: lw * 1.1 });
  if (fill) L.push({ d: fill, fill: c });
  for (const [x, y] of nodes) {
    const s = nr * 1.15,
      h = symH(e.node, s);
    L.push(...symLayers(e.node, x - s / 2, y - h / 2, s, c, lw * 0.8));
  }
  if (e.fig !== 'esfera' && e.center === 'letra') {
    const g = glyph(lang, [...(e.outer || 'a').trim()][0] ?? 'a');
    if (g) L.push({ d: tf(g.d, mul(place(0, 0, (r * 1.7) / 1000), [1, 0, 0, 1, -g.w / 2, 280])), fill: c2 });
  }
  if (e.fig !== 'esfera' && SYM[e.center]) {
    const s = r * 1.15,
      h = symH(e.center, s);
    L.push(...symLayers(e.center, -s / 2, -h / 2, s, c2, lw * 1.2));
  }
  return { layers: L.map((l) => ({ ...l, d: tf(l.d, [1, 0, 0, 1, R0, R0]) })), w: e.w, h: e.w };
}

// Tabla del alfabeto con su equivalencia.
function key(e: ElClave, ink: Tinta): Dibujo {
  const cs = [...'abcdefghijklmnopqrstuvwxyz0123456789'].filter((c) => alfabeto(e.lang).g[c]),
    n = 6,
    cw = e.w / n,
    ch = cw * 1.05;
  let d = '',
    t = '';
  cs.forEach((c, i) => {
    const x = ((i % n) + 0.5) * cw,
      y = Math.floor(i / n) * ch,
      g = glyph(e.lang, c)!,
      k = cw * 0.0005,
      q = glyph(FALL, c.toUpperCase())!,
      z = cw * 0.00026;
    d += tf(g.d, [k, 0, 0, k, x - (g.w * k) / 2, y + cw * 0.55]);
    t += tf(q.d, [z, 0, 0, z, x - (q.w * z) / 2, y + cw * 0.92]);
  });
  return {
    layers: [
      { d, fill: ink(e.color) },
      { d: t, fill: ink('sangre') },
    ],
    w: e.w,
    h: Math.ceil(cs.length / n) * ch,
  };
}

export function el(e: Elemento, ink: Tinta, read = false): Dibujo {
  if (e.t === 'text') return text(e, ink, read);
  if (e.t === 'circle') return circle(e, ink, read);
  if (e.t === 'key') return key(e, ink);
  if (e.t === 'img') return { layers: [], w: e.w, h: e.h };
  return { layers: symLayers(e.sym, 0, 0, e.w, ink(e.color), e.lw || 2), w: e.w, h: symH(e.sym, e.w) };
}
export const matrix = (e: Caja, h: number): Matriz => {
  const a = ((e.rot || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    x = e.w / 2,
    y = h / 2;
  return [c, s, -s, c, e.x + x - c * x + s * y, e.y + y - s * x - c * y];
};

export function border(kind: string, ink: Tinta, lang: string, phrase: string): Capa[] {
  const c = ink('tinta'),
    rect = (m: number) =>
      poly([
        [m, m],
        [W - m, m],
        [W - m, H - m],
        [m, H - m],
      ]);
  if (kind === 'filete') {
    const m = 26,
      q: Punto[] = [
        [m, m],
        [W - m, m],
        [W - m, H - m],
        [m, H - m],
      ];
    return [
      { d: rect(22), stroke: c, lw: 1.6 },
      { d: rect(29), stroke: c, lw: 0.6 },
      { d: q.map((p) => poly(ring(4, 10, p[0], p[1]))).join(''), fill: c },
    ];
  }
  if (kind === 'esquinas') {
    const one =
        'M26 210L26 60L20 54L20 20L54 20L60 26L170 26M32 180L32 66L40 58L40 40L58 40L66 32L150 32M20 20L40 40M26 210L26 226M170 26L186 26',
      f =
        poly([
          [26, 14],
          [34, 26],
          [26, 38],
          [18, 26],
        ]) +
        cir(26, 232, 1.6) +
        cir(192, 26, 1.6),
      o: Matriz[] = [
        [1, 0, 0, 1, 0, 0],
        [-1, 0, 0, 1, W, 0],
        [1, 0, 0, -1, 0, H],
        [-1, 0, 0, -1, W, H],
      ];
    return [
      { d: o.map((m) => tf(one, m)).join(''), stroke: ink('sepia'), lw: 1.5 },
      { d: o.map((m) => tf(f, m)).join(''), fill: ink('sepia') },
    ];
  }
  if (kind === 'trenza') {
    const x = 40,
      y = H - 38,
      top = 78,
      bl = y - 22 - top - 14,
      bw = W - 30 - x - 22;
    const v = tf(braid(bl, 9, 15), [0, 1, -1, 0, x, top + 14]),
      h = tf(braid(bw, 9, 15), [1, 0, 0, 1, x + 22, y]);
    const knot = tf(SYM['triquetra']!.s, [0.56, 0, 0, 0.56, x - 28, 30]),
      corner = star(8, 2, 19, x, y) + star(8, 3, 19, x, y) + poly(ring(4, 27, x, y, Math.PI / 4));
    return [
      { d: v + h, stroke: c, lw: 3.4 },
      { d: knot, stroke: c, lw: 3 },
      { d: corner, stroke: c, lw: 1.6 },
    ];
  }
  if (kind === 'runas') {
    const s = 13,
      k = s / 1000,
      m = 29,
      str = [...((phrase || 'grimorio').toLowerCase().replace(/\s+/g, ' ') + ' ')];
    let d = '',
      i = 0;
    for (const [x, y, a, len] of [
      [m + 14, m, 0, W - 2 * m - 28],
      [W - m, m + 14, 1, H - 2 * m - 28],
      [W - m - 14, H - m, 2, W - 2 * m - 28],
      [m, H - m - 14, 3, H - 2 * m - 28],
    ] as const) {
      const row: Signo[] = [];
      let t = 0;
      for (;;) {
        const c = str[i % str.length]!,
          w = adv(lang, c) * k * 1.05;
        if (t + w > len) break;
        row.push([c, t]);
        t += w;
        i++;
      }
      const ex = (len - t) / Math.max(1, row.length - 1),
        b = place(x, y, 1, (a * Math.PI) / 2);
      row.forEach(([ch, p], j) => {
        const g = ch !== ' ' && glyph(lang, ch);
        if (g) d += tf(g.d, mul(b, [k, 0, 0, k, p + ex * j, 0.28 * s]));
      });
    }
    return [
      { d: rect(17), stroke: c, lw: 1 },
      { d: rect(41), stroke: c, lw: 1 },
      { d, fill: c },
      {
        d: [
          [m, m],
          [W - m, m],
          [W - m, H - m],
          [m, H - m],
        ]
          .map((p) => poly(ring(4, 7, p[0], p[1])))
          .join(''),
        fill: ink('sangre'),
      },
    ];
  }
  return [];
}
