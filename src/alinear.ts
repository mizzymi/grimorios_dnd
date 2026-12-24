import type { Marco4 } from './tipos';

/** Con qué se alinea: entre sí, cada cosa con la página o todo el conjunto con la página. */
export type Referencia = 'sel' | 'pagina' | 'conjunto';
/** Eje 0: horizontal. Eje 1: vertical. */
export type Eje = 0 | 1;
/** 0 al principio, 0.5 al centro, 1 al final. */
export type Sitio = 0 | 0.5 | 1;

export const union = (b: readonly Marco4[]): Marco4 => [
  Math.min(...b.map((r) => r[0])),
  Math.min(...b.map((r) => r[1])),
  Math.max(...b.map((r) => r[2])),
  Math.max(...b.map((r) => r[3])),
];
const punto = (r: Marco4, eje: Eje, s: Sitio) => r[eje] + (r[eje === 0 ? 2 : 3] - r[eje]) * s;

/** Cuánto hay que mover cada caja en el eje para alinearlas. */
export function alinear(cajas: readonly Marco4[], eje: Eje, s: Sitio, ref: Referencia, hoja: Marco4): number[] {
  const todo = union(cajas),
    meta = punto(ref === 'sel' ? todo : hoja, eje, s);
  return cajas.map((c) => meta - punto(ref === 'conjunto' ? todo : c, eje, s));
}

/** Reparte las cajas dejando el mismo hueco entre ellas, de extremo a extremo. */
export function distribuir(cajas: readonly Marco4[], eje: Eje, ref: Referencia, hoja: Marco4): number[] {
  const fin = eje === 0 ? 2 : 3,
    orden = cajas.map((_, i) => i).sort((a, b) => punto(cajas[a]!, eje, 0.5) - punto(cajas[b]!, eje, 0.5)),
    out = cajas.map(() => 0);
  if (orden.length < 2) return out;
  const desde = ref === 'pagina' ? hoja[eje] : cajas[orden[0]!]![eje],
    hasta = ref === 'pagina' ? hoja[fin] : cajas[orden.at(-1)!]![fin],
    ocupa = cajas.reduce((n, c) => n + c[fin] - c[eje], 0),
    hueco = (hasta - desde - ocupa) / (orden.length - 1);
  let en = desde;
  for (const i of orden) {
    const c = cajas[i]!;
    out[i] = en - c[eje];
    en += c[fin] - c[eje] + hueco;
  }
  return out;
}

/** Imán al arrastrar: la línea más cercana a un borde o al centro de la caja, si está a tiro. */
export function iman(
  caja: Marco4,
  eje: Eje,
  lineas: readonly number[],
  cerca: number,
): { d: number; en: number } | null {
  let mejor: { d: number; en: number } | null = null;
  // El centro va primero: gana los empates.
  for (const s of [0.5, 0, 1] as const)
    for (const en of lineas) {
      const d = en - punto(caja, eje, s);
      if (Math.abs(d) <= cerca && (!mejor || Math.abs(d) < Math.abs(mejor.d) - 0.01)) mejor = { d, en };
    }
  return mejor;
}
