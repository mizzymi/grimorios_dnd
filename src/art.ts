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
const deg = (a: number) => (a * Math.PI) / 180;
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
const rays = (n: number, a: number, b: number, cx = 50, cy = 50) =>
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

// Símbolos en una caja de 100 de ancho: [nombre, grupo, línea, relleno, alto]
export const SYM: Record<string, Simbolo> = {};
const add = (id: string, name: string, group: string, s: string, f = '', h = 100) => {
  SYM[id] = { name, group, s, f, h, w: 100 };
};
const M = 'Magia',
  E = 'Elementos y alquimia',
  A = 'Astros',
  Z = 'Zodiaco',
  O = 'Objetos',
  D = 'Adornos';
add(
  'abjuracion',
  'Abjuración',
  M,
  'M50 8L86 22L82 60Q74 82 50 94Q26 82 18 60L14 22Z' + cir(50, 46, 16) + 'M50 30L50 62M34 46L66 46',
);
add(
  'conjuracion',
  'Conjuración',
  M,
  arc(50, 50, 40, deg(-60), deg(240)) + arc(50, 50, 26, deg(120), deg(420)) + 'M50 34L58 50L50 66L42 50Z',
);
add(
  'adivinacion',
  'Adivinación',
  M,
  'M8 50Q50 12 92 50Q50 88 8 50Z' + cir(50, 50, 16) + 'M50 6L50 20M22 14L30 26M78 14L70 26',
  cir(50, 50, 6),
);
add(
  'encantamiento',
  'Encantamiento',
  M,
  'M50 88C10 60 10 24 34 24C46 24 50 36 50 42C50 36 54 24 66 24C90 24 90 60 50 88Z' +
    'M50 42C50 60 34 58 36 48M50 42C50 60 66 58 64 48',
);
add('evocacion', 'Evocación', M, star(8, 3, 42, 50, 50), cir(50, 50, 6));
add(
  'ilusion',
  'Ilusión',
  M,
  'M50 10L88 76L12 76Z' + 'M28 62Q50 42 72 62Q50 78 28 62Z' + 'M12 88L88 88',
  cir(50, 61, 5),
);
add(
  'nigromancia',
  'Nigromancia',
  M,
  'M22 52C14 14 86 14 78 52C78 62 68 62 68 72L68 86L32 86L32 72C32 62 22 62 22 52Z' + 'M44 86L44 76M56 86L56 76',
  cir(38, 50, 8) + cir(62, 50, 8) + 'M50 58L55 68L45 68Z',
);
add(
  'transmutacion',
  'Transmutación',
  M,
  cir(50, 50, 42) + poly(ring(3, 42, 50, 50)) + poly(ring(4, 21, 50, 50, Math.PI / 4)) + cir(50, 50, 10),
);
add('pentaculo', 'Pentáculo', M, cir(50, 50, 44) + star(5, 2, 44, 50, 50));
add('hexagrama', 'Hexagrama', M, cir(50, 50, 44) + star(6, 2, 44, 50, 50));
add(
  'ojo',
  'Ojo arcano',
  M,
  'M6 48Q50 12 94 48Q50 78 6 48Z' + cir(50, 46, 14) + 'M34 70Q36 88 22 90M50 74L50 94M66 70Q66 84 80 88',
  cir(50, 46, 6),
);
add(
  'runa',
  'Runa de poder',
  M,
  'M50 6L50 94M50 20L78 40M50 20L22 40M50 80L74 62M50 80L26 62M36 50L64 50',
  cir(50, 50, 5),
);

const tri = 'M50 12L90 82L10 82Z',
  inv = 'M50 88L10 18L90 18Z';
add('fuego', 'Fuego', E, tri);
add('agua', 'Agua', E, inv);
add('aire', 'Aire', E, tri + 'M20 56L80 56');
add('tierra', 'Tierra', E, inv + 'M20 44L80 44');
add('azufre', 'Azufre', E, 'M50 8L80 56L20 56Z' + 'M50 56L50 94M34 76L66 76');
add('mercurio', 'Mercurio', E, cir(50, 44, 18) + arc(50, 8, 18, 0, Math.PI) + 'M50 62L50 94M34 78L66 78');
add('sal', 'Sal', E, cir(50, 50, 36) + 'M14 50L86 50');
add('oro', 'Oro', E, cir(50, 50, 36), cir(50, 50, 6));
add('plata', 'Plata', E, arc(42, 50, 36, deg(-75), deg(75)) + 'M51.3 15.2Q26 50 51.3 84.8');
add('cobre', 'Cobre', E, cir(50, 34, 24) + 'M50 58L50 94M32 76L68 76');
add('hierro', 'Hierro', E, cir(40, 60, 26) + 'M59 41L86 14M64 14L86 14L86 36');
add(
  'filosofal',
  'Piedra filosofal',
  E,
  cir(50, 50, 45) + 'M50 5L89 72.5L11 72.5Z' + 'M31 38.5L69 38.5L69 72.5L31 72.5Z' + cir(50, 55.5, 17),
);

add(
  'sol',
  'Sol',
  A,
  cir(50, 50, 20) + rays(8, 28, 46) + 'M42 46L42 48M58 46L58 48M42 56Q50 62 58 56',
  'M' +
    ring(8, 1, 0, 0, deg(-67.5))
      .map(
        ([x, y]) =>
          `${r2(50 + x * 40)} ${r2(50 + y * 40)}L${r2(50 + x * 28 - y * 4)} ${r2(50 + y * 28 + x * 4)}L${r2(50 + x * 28 + y * 4)} ${r2(50 + y * 28 - x * 4)}Z`,
      )
      .join('M'),
);
add('luna', 'Luna', A, 'M64 10C20 14 20 86 64 90C40 76 40 24 64 10Z' + star(5, 2, 9, 72, 44));
add(
  'fases',
  'Fases de la luna',
  A,
  [16, 50, 84, 118, 152].map((x) => cir(x, 18, 13)).join(''),
  'M16 5C-1.3 5 -1.3 31 16 31C10 26 10 10 16 5Z' +
    'M50 5C32.7 5 32.7 31 50 31Z' +
    cir(84, 18, 13) +
    'M118 5C135.3 5 135.3 31 118 31Z' +
    'M152 5C169.3 5 169.3 31 152 31C158 26 158 10 152 5Z',
  36,
);
add('estrella', 'Estrella', A, star(5, 2, 44, 50, 54));
add(
  'cometa',
  'Cometa',
  A,
  'M60 48L8 92M52 38L10 66M66 58L36 94',
  star(4, 1, 8, 70, 32) +
    poly(
      [...Array(8)].map((_, i): Punto => {
        const r = i % 2 ? 9 : 26,
          a = (i * TAU) / 8;
        return [70 + r * Math.cos(a), 32 + r * Math.sin(a)];
      }),
    ),
);
add('saturno', 'Saturno', A, cir(50, 50, 24) + 'M27 58C-6 76 0 88 50 62C100 36 100 14 72 40');
add(
  'constelacion',
  'Constelación',
  A,
  'M12 74L30 46L52 54L66 26L88 14M52 54L74 80',
  [
    [12, 74, 4],
    [30, 46, 5],
    [52, 54, 6],
    [66, 26, 4],
    [88, 14, 5],
    [74, 80, 4],
  ]
    .map((a) => cir(a[0]!, a[1]!, a[2]!))
    .join(''),
);
add('eclipse', 'Eclipse', A, cir(50, 50, 26) + rays(16, 32, 44), cir(50, 50, 20));

add('aries', 'Aries', Z, 'M50 90L50 40C48 8 16 8 16 30C16 40 26 42 28 34M50 40C52 8 84 8 84 30C84 40 74 42 72 34');
add('tauro', 'Tauro', Z, cir(50, 64, 24) + 'M18 12C22 34 36 40 50 40C64 40 78 34 82 12');
add('geminis', 'Géminis', Z, 'M18 12Q50 28 82 12M18 88Q50 72 82 88M36 19L36 81M64 19L64 81');
add('cancer', 'Cáncer', Z, cir(28, 40, 12) + cir(72, 60, 12) + 'M16 40C20 14 66 12 88 28M84 60C80 86 34 88 12 72');
add('leo', 'Leo', Z, cir(30, 58, 13) + 'M40 50C28 28 34 10 52 10C74 10 72 34 64 54C56 74 62 90 82 82');
add(
  'virgo',
  'Virgo',
  Z,
  'M12 18Q22 18 22 30L22 80M22 30Q30 14 40 28L40 80M40 30Q48 14 58 28L58 74Q60 90 78 94M58 40Q76 26 78 46Q78 66 48 90',
);
add('libra', 'Libra', Z, 'M10 84L90 84M10 66L38 66C18 46 28 20 50 20C72 20 82 46 62 66L90 66');
add(
  'escorpio',
  'Escorpio',
  Z,
  'M10 18Q20 18 20 30L20 78M20 30Q28 14 38 28L38 78M38 30Q46 14 56 28L56 74Q58 88 74 84L88 72M76 70L88 72L88 84',
);
add('sagitario', 'Sagitario', Z, 'M14 86L86 14M54 14L86 14L86 46M28 50L50 72');
add(
  'capricornio',
  'Capricornio',
  Z,
  'M12 20Q26 20 28 40L28 72M28 40Q40 12 52 34L52 68Q52 88 36 92M52 66C56 46 86 48 84 66C82 84 56 82 52 66',
);
add('acuario', 'Acuario', Z, 'M8 44L24 30L40 44L56 30L72 44L90 30M8 70L24 56L40 70L56 56L72 70L90 56');
add('piscis', 'Piscis', Z, 'M22 10Q48 50 22 90M78 10Q52 50 78 90M20 50L80 50');

add(
  'llama',
  'Llama',
  O,
  'M50 6C56 28 84 40 80 66C78 84 64 94 50 94C34 94 20 84 20 64C20 50 30 44 32 30C40 36 42 42 42 48C50 38 52 22 50 6Z' +
    'M50 94C38 90 36 76 44 68C50 62 50 58 50 52C60 62 68 74 60 86C58 90 54 93 50 94Z',
);
add(
  'dado',
  'Dado de veinte',
  O,
  poly(ring(6, 46, 50, 50)) +
    'M50 24L72.5 63L27.5 63Z' +
    'M50 4L50 24M10.2 27L50 24L89.8 27M10.2 27L27.5 63L10.2 73M89.8 27L72.5 63L89.8 73M27.5 63L50 96L72.5 63',
);
add(
  'pocion',
  'Poción',
  O,
  'M40 10L60 10M43 10L43 36C16 48 14 92 38 92L62 92C86 92 84 48 57 36L57 10M24 62Q38 54 50 62Q64 70 76 62',
  cir(42, 76, 4) + cir(56, 80, 3) + cir(60, 73, 2.5),
);
add(
  'espada',
  'Espada',
  O,
  'M50 4L57 14L57 64L43 64L43 14Z' +
    'M50 14L50 58M26 64L74 64M26 64Q24 70 28 72M74 64Q76 70 72 72M46 64L46 84M54 64L54 84M46 71L54 71M46 78L54 78' +
    cir(50, 90, 6),
);
add(
  'baculo',
  'Báculo',
  O,
  'M46 94L52 40M52 40C30 34 32 6 54 8C74 10 74 34 58 34M47 82L53 82' + 'M54 14L60 21L54 28L48 21Z',
);
add(
  'calavera',
  'Calavera',
  O,
  'M16 44C12 0 88 0 84 44C84 56 74 58 72 66L70 78L30 78L28 66C26 58 16 56 16 44Z' +
    'M34 78L34 92L66 92L66 78M42 78L42 92M50 78L50 92M58 78L58 92',
  'M26 46C28 34 46 38 44 48C42 58 28 58 26 46Z' +
    'M74 46C72 34 54 38 56 48C58 58 72 58 74 46Z' +
    'M50 54L55 66L50 63L45 66Z',
);
add(
  'mano',
  'Mano y ojo',
  O,
  'M30 94C30 78 16 66 12 52C10 44 18 42 22 48L30 58L27 22C27 14 36 14 37 22L40 46L42 12C42 4 52 4 52 12L52 46L58 16C60 8 69 10 67 18L62 50L72 32C76 25 84 29 81 37C74 56 72 78 70 94' +
    'M34 68Q50 54 64 68Q50 82 34 68Z',
  cir(50, 68, 5),
);
add(
  'llave',
  'Llave',
  O,
  cir(50, 22, 15) + cir(50, 22, 7) + 'M50 37L50 92M50 76L66 76L66 88L50 88M50 66L60 66' + cir(50, 5, 2),
);
add(
  'cristal',
  'Cristal',
  O,
  'M50 6L72 28L66 90L34 90L28 28Z' +
    'M28 28L46 34L72 28M46 34L48 90M50 6L46 34' +
    'M28 50L14 58L18 90L34 90M70 48L86 60L80 90L66 90',
);
add(
  'vela',
  'Vela',
  O,
  'M36 44L36 84M64 44L64 84M36 44Q50 38 64 44Q50 52 36 44Z' +
    'M20 84L80 84L74 94L26 94Z' +
    'M50 42L50 34M58 47L58 58Q61 62 64 56' +
    'M50 6C60 18 60 34 50 34C40 34 40 18 50 6Z',
);
add(
  'dragon',
  'Dragón',
  O,
  'M10 56C16 44 28 40 40 40L34 22L48 34L56 14L62 34C78 38 88 52 86 72C84 84 76 92 64 94C70 84 66 74 56 72L44 72C34 74 22 72 10 66L22 62L28 66L34 61L40 65L46 60M62 34L82 24L74 42L94 44L83 54L96 64L86 68M12 55L18 52',
  'M42 48L54 46L48 54Z',
);
add(
  'hoja',
  'Hoja',
  O,
  'M50 94L50 20M50 6C80 30 80 62 50 80C20 62 20 30 50 6Z' +
    'M50 34L62 26M50 34L38 26M50 48L68 38M50 48L32 38M50 62L66 52M50 62L34 52',
);
add(
  'seta',
  'Seta',
  O,
  'M10 50C12 4 88 4 90 50C70 58 30 58 10 50Z' +
    'M40 55C42 72 36 82 32 92Q50 98 68 92C64 82 58 72 60 55' +
    cir(36, 32, 7) +
    cir(62, 26, 5) +
    cir(70, 42, 4),
);
add(
  'serpiente',
  'Uróboros',
  O,
  arc(50, 52, 34, deg(-65), deg(255)) +
    arc(50, 52, 42, deg(-58), deg(255)) +
    'M64 21L72 16M39 11L52 8L66 16L54 24L41 19',
  cir(53, 14, 2.4),
);

add(
  'triquetra',
  'Triqueta',
  D,
  [0, 1, 2].map((i) => tf('M0 6C-34 -14 -26 -36 0 -44C26 -36 34 -14 0 6Z', place(50, 54, 1, (i * TAU) / 3))).join('') +
    cir(50, 54, 24),
);
add(
  'separador',
  'Separador',
  D,
  'M4 12L84 12M116 12L196 12M84 12Q90 4 96 12Q90 20 84 12Z' + 'M116 12Q110 4 104 12Q110 20 116 12Z',
  'M100 3L105 12L100 21L95 12Z' + cir(4, 12, 2.5) + cir(196, 12, 2.5),
  24,
);
add('trenza', 'Trenza', D, braid(200, 8, 18, 12), '', 24);
add(
  'filigrana',
  'Filigrana',
  D,
  'M8 92L8 40C8 16 30 16 30 32C30 44 16 42 18 32M8 92L60 92C84 92 84 70 68 70C56 70 58 84 68 82M8 60C30 60 40 70 40 92M8 92L34 66C46 54 40 40 52 40C64 40 60 56 50 52',
);
add('flecha', 'Flecha', D, 'M4 14Q80 2 190 14M176 5L192 14L177 23', '', 28);
add('circulo', 'Rodeo', D, 'M160 10C110 -4 20 4 8 30C0 56 80 68 140 58C196 48 206 22 150 9C126 4 90 4 66 8', '', 66);
add('subrayado', 'Subrayado', D, 'M4 8Q60 3 196 7M20 14Q90 9 180 13', '', 18);
// Los adornos alargados y las fases se dibujan sobre un ancho propio.
const wide: Record<string, number> = {
  fases: 168,
  separador: 200,
  trenza: 200,
  flecha: 196,
  circulo: 200,
  subrayado: 200,
};
for (const [k, s] of Object.entries(SYM)) s.w = wide[k] || 100;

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
