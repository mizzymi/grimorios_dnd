// Convierte los elementos de una página en capas de trazado. Lo usan la pantalla y el PDF.
import { trazos } from './alfabetos';
import { TAU, braid, cir, hash, place, poly, r2, ring, rng, star, tf } from './art';
import { brush, seg } from './circulos';
import { trazador } from './circulosIdioma';
import { destino } from './destino';
import { DEL_SIMBOLO, ORIGINAL, PALETA, SELLO, SOMBRAS } from './elementos';
import { FALL, adv, alfabeto, glyph, moveLayer, mul, space, symH, symLayers } from './letras';
import type {
  Caja,
  Capa,
  Dibujo,
  ElCirculo,
  ElClave,
  ElTexto,
  Elemento,
  Marcado,
  Matriz,
  Pagina,
  Punto,
  Tinta,
} from './tipos';

/** Tamaño de página en puntos (A4). */
export const W = 595;
const ANCHO = W;
export const H = 842;

// Nudo que remata el marco de trenza.
const TRIQUETA =
  [0, 1, 2].map((i) => tf('M0 6C-34 -14 -26 -36 0 -44C26 -36 34 -14 0 6Z', place(50, 54, 1, (i * TAU) / 3))).join('') +
  cir(50, 54, 24);

type Signo = [letra: string, ancho: number];
/** Letra con su ancho y su sitio en el texto. */
type Puesta = [letra: string, ancho: number, sitio: number];
interface Fila {
  line: Puesta[];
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
  let pos = 0;
  for (const para of e.text.split('\n')) {
    if (e.cap === 2 && para.trim()) first = true;
    const from = lines.length;
    let line: Puesta[] = [],
      lw = 0;
    for (const m of para.matchAll(/[^ ]+/g)) {
      let en = pos + m.index;
      const cs = [...m[0]].map((ch): Puesta => {
          const c: Puesta = [ch, cw(ch), en];
          en += ch.length;
          return c;
        }),
        ww = cs.reduce((s, c) => s + c[1], 0);
      const sp = space(lang) * k;
      if (line.length && lw + sp + ww > e.w) {
        lines.push({ line, lw, start: false });
        line = [];
        lw = 0;
      }
      if (line.length) {
        line.push([' ', sp, pos + m.index - 1]);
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
    pos += para.length + 1;
    lines.push({ line, lw, start: false });
    lines[from]!.start = true;
  }
  const marcas = marcador(e, ink);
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
    marcas.fila(line, x0, by - e.size * 0.36, false);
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
  const layers: Capa[] = [...marcas.debajo, { d, fill: ink(e.color) }];
  if (cap) layers.push({ d: cap, fill: ink(e.capColor) });
  layers.push(...marcas.encima);
  if (ul) layers.push({ d: ul, stroke: ink(e.ulColor), lw: Math.max(0.8, e.size * 0.05) });
  if (e.tr && !read && alfabeto(e.lang).magic) {
    const t = text(
      {
        ...e,
        id: e.id + 't',
        color: e.trColor === 'igual' ? e.color : e.trColor,
        lang: 'mano',
        size: Math.max(9, e.size * 0.55),
        lh: 1.15,
        cap: 0,
        ul: 0,
        tr: 0,
        marcas: [],
      },
      ink,
      false,
    );
    layers.push(...t.layers.map((l) => moveLayer(l, [1, 0, 0, 1, 0, y])));
    y += t.h;
  }
  return { layers, w: e.w, h: Math.max(y, lh) };
}

// Columna vertical: una letra debajo de otra; cada párrafo abre columna.
function column(e: ElTexto, lang: string, ink: Tinta): Dibujo {
  const k = e.size / 1000,
    st = e.size * (e.lh || 1.4) * 0.8,
    cw = e.size * 1.25,
    marcas = marcador(e, ink);
  let d = '',
    cap = '',
    max = 0,
    pos = 0;
  e.text.split('\n').forEach((para, i) => {
    let y = 0,
      en = pos;
    const fila: Puesta[] = [];
    [...para].forEach((ch, j) => {
      const g = ch === ' ' ? null : glyph(lang, ch),
        big = !!g && !!e.cap && j === 0 && (e.cap === 2 || i === 0),
        s = big ? 1.7 : 1,
        alto = ch === ' ' ? st * 0.6 : g ? st * s : 0;
      if (g) {
        const t = tf(g.d, [
          k * s,
          0,
          0,
          k * s,
          cw * (i + 0.5) - (g.w * k * s) / 2,
          y + st * s * 0.5 + 0.28 * e.size * s,
        ]);
        if (big) cap += t;
        else d += t;
      }
      fila.push([ch, alto, en]);
      en += ch.length;
      y += alto;
    });
    marcas.fila(fila, 0, cw * (i + 0.5), true);
    pos += para.length + 1;
    max = Math.max(max, y);
  });
  const layers: Capa[] = [...marcas.debajo, { d, fill: ink(e.color) }];
  if (cap) layers.push({ d: cap, fill: ink(e.capColor) });
  return { layers: layers.concat(marcas.encima), w: e.w, h: Math.max(max, e.size) };
}

/** Rotuladores y lápices sobre palabras sueltas. El fluorescente va debajo de la letra; lo demás, encima. */
function marcador(e: ElTexto, ink: Tinta) {
  const debajo: Capa[] = [],
    encima: Capa[] = [],
    S = e.size,
    noche = parseInt(ink('tinta').slice(1, 3), 16) > 128;
  // (a, b) a lo largo del renglón y (c) a lo ancho; en columna se cambian
  const tramo = (m: Marcado, a: number, b: number, c: number, vert: boolean, n: number) => {
    const R = rng(hash(e.id + m.a + m.k + n)),
      j = (h: number) => (R() - 0.5) * h * S,
      p = (u: number, v: number): Punto => (vert ? [c - v, u] : [u, c + v]),
      medio = vert ? S * 0.62 : S * 0.56,
      color = ink(m.color),
      lw = Math.max(0.9, S * 0.06),
      raya = (q: Punto[]) =>
        `M${q[0]!.map(r2).join(' ')}` +
        q
          .slice(1)
          .map((z, i) => {
            const o = q[i]!;
            return `Q${r2((o[0] + z[0]) / 2 + j(0.07))} ${r2((o[1] + z[1]) / 2 + j(0.07))} ${r2(z[0])} ${r2(z[1])}`;
          })
          .join('');
    if (m.k === 'fluor')
      debajo.push({
        d: brush(
          seg(p(a - S * 0.12, j(0.06)), p(b + S * 0.12, j(0.06)), Math.max(4, Math.round((b - a) / S))),
          () => medio * 2,
          R,
          S * 0.07,
        ),
        fill: color,
        op: noche ? 0.45 : 0.85,
        mul: !noche,
      });
    else if (m.k === 'sub')
      encima.push({
        d: raya([
          p(a - 1, medio * 0.98 + j(0.05)),
          p((a + b) / 2, medio * 0.98 + j(0.06)),
          p(b + 1, medio * 0.98 + j(0.05)),
        ]),
        stroke: color,
        lw,
      });
    else if (m.k === 'caja') {
      const g = S * 0.14,
        q = [
          p(a - g, -medio),
          p(b + g, -medio + j(0.08)),
          p(b + g + j(0.08), medio),
          p(a - g + j(0.08), medio + j(0.08)),
          p(a - g, -medio - S * 0.05),
        ];
      encima.push({ d: raya(q), stroke: color, lw });
    } else {
      const m1 = (a + b) / 2,
        rx = (b - a) / 2 + S * 0.42,
        ry = medio * 1.28,
        q = Array.from({ length: 30 }, (_, i): Punto => {
          const t = -2 + (i / 29) * (2 * Math.PI + 0.45),
            z = 1 + (i / 29) * 0.06;
          return p(m1 + rx * z * Math.cos(t), ry * z * Math.sin(t));
        });
      encima.push({ d: poly(q, false), stroke: color, lw });
    }
  };
  return {
    debajo,
    encima,
    /** Marca lo que toque de un renglón: desde es donde empieza y centro, su eje. */
    fila(letras: Puesta[], desde: number, centro: number, vert: boolean) {
      (e.marcas ?? []).forEach((m, n) => {
        let t = desde,
          a = NaN,
          b = 0;
        for (const [ch, w, en] of letras) {
          if (en >= m.a && en < m.b && (ch !== ' ' || !isNaN(a))) {
            if (isNaN(a)) a = t;
            if (ch !== ' ') b = t + w;
          }
          t += w;
        }
        if (!isNaN(a)) tramo(m, a, b, centro, vert, n);
      });
    },
  };
}

function circle(e: ElCirculo, ink: Tinta, read: boolean): Dibujo {
  const R0 = e.w / 2,
    D = destino(e),
    // Sin símbolo a la vista, los colores salen del que le toca por el texto
    own = PALETA[D.center] ?? PALETA[D.node] ?? ['tinta', 'sangre'],
    c = ink(e.color === DEL_SIMBOLO ? own[0] : e.color),
    c2 = ink(e.color2 === DEL_SIMBOLO ? own[1] : e.color2),
    traza = trazador(alfabeto(e.lang).group),
    capas = traza(
      { ...e, inner: e.inner.trim() ? e.inner : e.outer, center: D.center, node: D.node },
      D,
      R0,
      c,
      c2,
      legible(e.lang, read),
      rng(D.seed),
      (e.lw || 1.2) / 1.2,
    );
  return { layers: capas.map((l) => moveLayer(l, [1, 0, 0, 1, R0, R0])), w: e.w, h: e.w };
}

// Tabla del alfabeto con su equivalencia.
function key(e: ElClave, ink: Tinta): Dibujo {
  const cs = [...'abcdefghijklmnopqrstuvwxyz0123456789'].filter((c) => trazos(e.lang)?.[c]),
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
      q = glyph(FALL, c.toUpperCase()),
      z = cw * 0.00026;
    d += tf(g.d, [k, 0, 0, k, x - (g.w * k) / 2, y + cw * 0.55]);
    if (q) t += tf(q.d, [z, 0, 0, z, x - (q.w * z) / 2, y + cw * 0.92]);
  });
  return {
    layers: [
      { d, fill: ink(e.color) },
      { d: t, fill: ink(e.color2) },
    ],
    w: e.w,
    h: Math.ceil(cs.length / n) * ch,
  };
}

/** La luz no cambia de sitio: gire como gire el sello, su sombra cae hacia la derecha de la página. */
const sombrasDelSello = (e: Caja): Capa[] => {
  const a = ((e.rot || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    k = e.w / 100;
  return SOMBRAS.flatMap(([id, x, y]) => symLayers(id, k * (c * x + s * y), k * (c * y - s * x), e.w, ORIGINAL));
};
export function el(e: Elemento, ink: Tinta, read = false): Dibujo {
  // Sin sus letras no se dibuja nada; al llegar se repinta.
  if ('lang' in e && !trazos(legible(e.lang, read))) return { layers: [], w: e.w, h: e.t === 'text' ? e.size : e.w };
  if (e.t === 'text') return text(e, ink, read);
  if (e.t === 'circle') return circle(e, ink, read);
  if (e.t === 'key') return key(e, ink);
  if (e.t === 'img') return { layers: [], w: e.w, h: e.h };
  const dibujo = symLayers(e.sym, 0, 0, e.w, ink(e.color));
  if (e.sym === SELLO) dibujo.unshift(...sombrasDelSello(e));
  return { layers: dibujo, w: e.w, h: symH(e.sym, e.w) };
}
export const matrix = (e: Caja, h: number): Matriz => {
  const a = ((e.rot || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    x = e.w / 2,
    y = h / 2;
  return [c, s, -s, c, e.x + x - c * x + s * y, e.y + y - s * x - c * y];
};

/** Colores propios de cada marco: [marco, remates]. */
export const MARCO: Record<string, [string, string]> = {
  filete: ['tinta', 'libro'],
  trenza: ['tinta', 'libro'],
  runas: ['tinta', 'libro'],
  esquinas: ['libro', 'libro'],
};
/** Ancho del lomo: del canto de la tapa al pliegue. Lo útil de una tapa empieza después. */
export const LOMO = 54;
/** Qué tapa es: 1 la portada, con el lomo a la izquierda; -1 la contraportada; 0 una página. */
export type Tapa = 0 | 1 | -1;
/** Zona útil de una página: dónde empieza y cuánto mide de ancho. */
export const util = (t: Tapa): [x: number, w: number] => [t > 0 ? LOMO : 0, t ? ANCHO - LOMO : ANCHO];
export function border(p: Pagina, ink: Tinta, lang: string, tapa: Tapa = 0): Capa[] {
  const [x, w] = util(tapa);
  return marco(p, ink, lang, w).map((l) => moveLayer(l, [1, 0, 0, 1, x, 0]));
}
/** El pliegue de la tapa, para el PDF: en pantalla lo pone la hoja de estilos. */
export const bisagra = (t: Tapa): Capa[] => {
  if (!t) return [];
  const X = (v: number) => (t > 0 ? v : ANCHO - v),
    raya = (v: number, lw: number, stroke: string, op: number): Capa => ({
      d: `M${X(v)} 0L${X(v)} ${H}`,
      stroke,
      lw,
      op,
    });
  return [
    raya(5, 10, '#000000', 0.25),
    raya(11, 3, '#ffffff', 0.12),
    raya(LOMO - 13, 9, '#000000', 0.16),
    raya(LOMO - 12, 4, '#000000', 0.24),
    raya(LOMO - 7, 2.5, '#ffffff', 0.16),
  ];
};
function marco(p: Pagina, ink: Tinta, lang: string, W: number): Capa[] {
  const kind = p.border,
    own = MARCO[kind];
  if (!own) return [];
  const c = ink(p.bcolor === 'marco' ? own[0] : p.bcolor),
    c2 = ink(p.bcolor2 === 'marco' ? own[1] : p.bcolor2),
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
      { d: q.map((p) => poly(ring(4, 10, p[0], p[1]))).join(''), fill: c2 },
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
      { d: o.map((m) => tf(one, m)).join(''), stroke: c, lw: 1.5 },
      { d: o.map((m) => tf(f, m)).join(''), fill: c2 },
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
    const knot = tf(TRIQUETA, [0.56, 0, 0, 0.56, x - 28, 30]),
      corner = star(8, 2, 19, x, y) + star(8, 3, 19, x, y) + poly(ring(4, 27, x, y, Math.PI / 4));
    return [
      { d: v + h, stroke: c, lw: 3.4 },
      { d: knot, stroke: c2, lw: 3 },
      { d: corner, stroke: c2, lw: 1.6 },
    ];
  }
  if (kind === 'runas') {
    if (!trazos(lang)) return [];
    const s = 13,
      k = s / 1000,
      m = 29,
      str = [...((p.bphrase || 'grimorio').toLowerCase().replace(/\s+/g, ' ') + ' ')];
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
      row.forEach(([ch, at], j) => {
        const g = ch !== ' ' && glyph(lang, ch);
        if (g) d += tf(g.d, mul(b, [k, 0, 0, k, at + ex * j, 0.28 * s]));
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
        fill: c2,
      },
    ];
  }
  return [];
}
