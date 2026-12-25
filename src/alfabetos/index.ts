// Descarga de los dibujos de las letras. Para añadir un idioma: crea su .json y apúntalo en fichas.ts.
import type { Trazos } from '../tipos';
import { ALFABETOS } from './fichas';

export { ALFABETOS, HABLANTES } from './fichas';

const ARCHIVOS = import.meta.glob<{ g: Trazos }>('./*.json', { import: 'default' });
const listos: Record<string, Trazos> = {},
  bajando: Record<string, Promise<void> | undefined> = {},
  pedidos = new Set<string>();
let avisar = () => {};
/** Función que repinta cuando llegan letras que hacían falta en un dibujo. */
export const alLlegar = (f: () => void) => {
  avisar = f;
};

const bajar = (id: string) =>
  (bajando[id] ??= ARCHIVOS[`./${id}.json`]!()
    .then(({ g }) => {
      listos[id] = g;
    })
    .catch((e: unknown) => {
      delete bajando[id]; // para poder reintentarlo
      throw e;
    }));
/** Descarga los alfabetos que falten. Falla si no hay conexión. */
export const cargar = async (ids: Iterable<string>): Promise<void> => {
  await Promise.all([...new Set(ids)].filter((id) => Object.hasOwn(ALFABETOS, id)).map(bajar));
};
/** Dibujos de un alfabeto, o null si aún no están; en ese caso los pide y se avisa cuando llegan. */
export function trazos(id: string): Trazos | null {
  const g = listos[id];
  if (g) return g;
  if (!pedidos.has(id)) {
    pedidos.add(id);
    bajar(id).then(
      () => {
        pedidos.delete(id);
        avisar();
      },
      (e: unknown) => {
        pedidos.delete(id);
        console.error(e);
      },
    );
  }
  return null;
}
/** Repite un dibujo hasta que no le falte ninguna letra. */
export async function completo<R>(f: () => R): Promise<R> {
  for (;;) {
    const r = f();
    if (!pedidos.size) return r;
    await cargar(pedidos);
  }
}
