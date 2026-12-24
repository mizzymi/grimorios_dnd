// Dentro de claude.ai los libros se guardan también en la base de datos privada de la página, en la zona de cada persona.
// En cualquier otra web no existe y todo queda en el navegador.
import type { Grimorio } from './tipos';

interface Doc {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
interface Coleccion {
  get(): Promise<{ docs: Doc[]; metadata: { fromCache: boolean } }>;
  doc(id: string): { set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> };
}
export interface Capacidades {
  downloads: { save(r: { filename: string; data: Blob }): Promise<unknown> };
  db: { collection(path: string): Coleccion };
  user: { id(): Promise<string | null> };
}
declare global {
  interface Window {
    claude?: { use<K extends keyof Capacidades>(name: K): Promise<Capacidades[K] | null> };
  }
}

/** Letras por documento: cada uno admite 256 KB ya convertido a JSON. */
const TROZO = 80000;
const LOTE = 6;
/** Zona privada de quien mira, o null si aquí no hay base de datos. */
const zona: Promise<Coleccion | null> = (async () => {
  try {
    if (!window.claude?.use) return null;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]),
      id = await user?.id();
    return db && id ? db.collection(`data/users/${id}`) : null;
  } catch {
    return null;
  }
})();
export const hayNube = () => zona.then((z) => z !== null);

/** Lo que se sabe guardado de cada libro: en qué juego de trozos está y qué imágenes tiene ya. */
const sabido: Record<string, { juego: number; n: number; imgs: Record<string, number> }> = {};
const partes = (s: string) =>
  Array.from({ length: Math.ceil(s.length / TROZO) }, (_, i) => s.slice(i * TROZO, (i + 1) * TROZO));
async function enLotes<X>(xs: X[], f: (x: X) => Promise<unknown>) {
  for (let i = 0; i < xs.length; i += LOTE) await Promise.all(xs.slice(i, i + LOTE).map(f));
}

async function subir(z: Coleccion, g: Grimorio) {
  const antes = sabido[g.id] ?? { juego: 1, n: 0, imgs: {} },
    { imgs, ...resto } = g,
    juego = 1 - antes.juego,
    texto = partes(JSON.stringify(resto)),
    fotos = { ...antes.imgs };
  // Las imágenes no cambian: se suben una vez.
  for (const [k, v] of Object.entries(imgs)) {
    if (fotos[k]) continue;
    const ps = partes(v);
    await enLotes([...ps.keys()], (i) => z.doc(`i-${g.id}-${k}-${i}`).set({ s: ps[i] }));
    fotos[k] = ps.length;
  }
  // El texto va a un juego de trozos distinto del que está en uso; la ficha cambia al final, de una vez.
  await enLotes([...texto.keys()], (i) => z.doc(`t-${g.id}-${juego}-${i}`).set({ s: texto[i] }));
  await z.doc('l-' + g.id).set({ at: g.at, juego, n: texto.length, imgs: fotos });
  sabido[g.id] = { juego, n: texto.length, imgs: fotos };
}

/** Libros pendientes de subir: solo la última versión de cada uno, y de uno en uno. */
const cola = new Map<string, Grimorio | null>();
let subiendo = false;
async function vaciar() {
  if (subiendo) return;
  subiendo = true;
  try {
    const z = await zona;
    if (!z) return cola.clear();
    let fallos = 0;
    while (cola.size) {
      const [id, g] = cola.entries().next().value!;
      cola.delete(id);
      try {
        if (g) await subir(z, g);
        else await borrar(z, id);
      } catch (e) {
        console.error(e);
        if (!cola.has(id)) cola.set(id, g);
        if (++fallos > 3) return;
        await new Promise((ok) => setTimeout(ok, 1500 * fallos));
      }
    }
  } finally {
    subiendo = false;
  }
}
async function borrar(z: Coleccion, id: string) {
  const s = sabido[id];
  // La marca evita que otro dispositivo lo vuelva a subir.
  await z.doc('l-' + id).set({ at: Date.now(), borrado: true });
  if (!s) return;
  const ids = [0, 1].flatMap((j) => Array.from({ length: Math.max(s.n, 1) }, (_, i) => `t-${id}-${j}-${i}`));
  for (const [k, n] of Object.entries(s.imgs)) for (let i = 0; i < n; i++) ids.push(`i-${id}-${k}-${i}`);
  await enLotes(ids, (d) => z.doc(d).delete());
  delete sabido[id];
}
/** null: borrarlo. */
export const encolar = (id: string, g: Grimorio | null) => {
  cola.set(id, g);
  void vaciar();
};

/** Todo lo guardado en la nube, o null si no la hay o no contesta. */
export async function bajar(): Promise<{ libros: Grimorio[]; borrados: Record<string, number> } | null> {
  const z = await zona;
  if (!z) return null;
  try {
    const r = await z.get();
    if (r.metadata.fromCache && !r.docs.length) return null;
    const d: Record<string, Record<string, unknown>> = {};
    for (const x of r.docs) d[x.id] = x.data() ?? {};
    const libros: Grimorio[] = [],
      borrados: Record<string, number> = {},
      junta = (pre: string, n: number) => {
        let s = '';
        for (let i = 0; i < n; i++) {
          const t = d[pre + i]?.['s'];
          if (typeof t !== 'string') throw new Error('Falta un trozo');
          s += t;
        }
        return s;
      };
    for (const [k, f] of Object.entries(d)) {
      if (!k.startsWith('l-')) continue;
      const id = k.slice(2);
      if (f['borrado']) {
        borrados[id] = Number(f['at']);
        continue;
      }
      try {
        const n = Number(f['n']),
          juego = Number(f['juego']),
          fotos = { ...(f['imgs'] as Record<string, number>) },
          g = JSON.parse(junta(`t-${id}-${juego}-`, n)) as Grimorio;
        g.imgs = {};
        for (const [q, m] of Object.entries(fotos)) g.imgs[q] = junta(`i-${id}-${q}-`, m);
        sabido[id] ??= { juego, n, imgs: fotos };
        libros.push(g);
      } catch (e) {
        console.error(e);
      }
    }
    return { libros, borrados };
  } catch (e) {
    console.error(e);
    return null;
  }
}
