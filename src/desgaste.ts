// Tinta gastada: el contorno de lo que aún se ve de un dibujo, con trozos saltados como en un libro viejo.
import { hash, poly, r2, rng } from './art';

const hechos = new Map<string, string>();

/** Rejilla de valores al azar, suavizada al leerla entre sus puntos. */
function ruido(seed: number) {
  const R = rng(seed),
    N = 64,
    v = Float32Array.from({ length: N * N }, R),
    s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = s(x - i),
      b = s(y - j),
      p = (u: number, w: number) => v[(u & 63) + (w & 63) * N]!;
    return (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b;
  };
}

/**
 * Trazado que recorta un dibujo de w por h: un rectángulo con agujeros, para la regla «evenodd».
 * El mismo id da siempre el mismo desgaste; gasto va de 0 a 1.
 */
export function desgaste(id: string, w: number, h: number, gasto: number): string {
  // De 40 en 40 para que el dibujo no cambie entero mientras se escribe
  const W = Math.ceil((w * 1.3) / 40) * 40 + 40,
    H = Math.ceil((h * 1.3) / 40) * 40 + 40,
    key = [id, W, H, gasto].join('|'),
    ya = hechos.get(key);
  if (ya) return ya;
  const paso = Math.max(1.5, Math.sqrt((W * H) / 26000)),
    nx = Math.ceil(W / paso) + 1,
    ny = Math.ceil(H / paso) + 1,
    x0 = -(W - w) / 2,
    y0 = -Math.min(40, (H - h) / 2),
    seed = hash(id),
    manchas = ruido(seed),
    grano = ruido(seed + 1),
    fibra = ruido(seed + 2),
    v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i * paso,
        y = j * paso;
      v[i + j * nx] =
        manchas(x / 46, y / 34) * 0.95 +
        grano(x / 5.5, y / 5.5) * 0.6 +
        fibra(x / 2.6, y / 2.6) * 0.32 +
        manchas(x / 15 + 20, y / 12) * 0.4;
    }
  const corte = Float32Array.from(v).sort()[Math.floor(v.length * Math.min(0.9, gasto * 0.75))]!;
  // El borde se deja entero para que todos los agujeros se cierren
  const f = (i: number, j: number) => (i <= 0 || j <= 0 || i >= nx - 1 || j >= ny - 1 ? 1 : v[i + j * nx]! - corte);
  // Contornos por cuadros: cada cruce con un lado de la rejilla lleva al siguiente
  const sig = new Map<number, number>(),
    punto = new Map<number, string>(),
    cruce = (i: number, j: number, abajo: 0 | 1) => {
      const k = (i + j * nx) * 2 + abajo;
      if (!punto.has(k)) {
        const a = f(i, j),
          b = abajo ? f(i, j + 1) : f(i + 1, j),
          t = a / (a - b);
        punto.set(k, `${r2(x0 + (i + (abajo ? 0 : t)) * paso)} ${r2(y0 + (j + (abajo ? t : 0)) * paso)}`);
      }
      return k;
    };
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const c = +(f(i, j) < 0) | (+(f(i + 1, j) < 0) << 1) | (+(f(i + 1, j + 1) < 0) << 2) | (+(f(i, j + 1) < 0) << 3);
      if (!c || c === 15) continue;
      const lado = [() => cruce(i, j, 0), () => cruce(i + 1, j, 1), () => cruce(i, j + 1, 0), () => cruce(i, j, 1)],
        une = (a: number, b: number) => sig.set(lado[a]!(), lado[b]!());
      // Con el agujero siempre al mismo lado, cada cruce tiene una sola salida
      for (let q = 0; q < 4; q++) {
        const dentro = (n: number) => !!(c & (1 << (n & 3)));
        if (!dentro(q) || dentro(q + 3)) continue;
        // q es la primera esquina de una racha; se busca dónde acaba
        let fin = q;
        while (c !== 5 && c !== 10 && dentro(fin + 1)) fin++;
        une((q + 3) & 3, fin & 3);
      }
    }
  let d = poly([
    [x0 - w, y0 - h],
    [x0 + W + w, y0 - h],
    [x0 + W + w, y0 + H + h],
    [x0 - w, y0 + H + h],
  ]);
  while (sig.size) {
    const [ini] = sig.keys();
    let k: number | undefined = ini,
      o = '';
    while (k !== undefined && sig.has(k)) {
      o += (o ? 'L' : 'M') + punto.get(k);
      const z: number = sig.get(k)!;
      sig.delete(k);
      k = z;
    }
    d += o + 'Z';
  }
  if (hechos.size > 60) hechos.clear();
  hechos.set(key, d);
  return d;
}
