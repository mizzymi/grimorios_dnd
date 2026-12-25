// Guardado en este navegador y lectura segura de copias.
import { ALFABETOS } from './alfabetos';
import { SYM } from './art';
import { DEL_SIMBOLO } from './elementos';
import './letras';
import { bajar, encolar, hayNube } from './nube';
import { LIBRO, METALES, esPapel } from './papel';
import { BORDERS, book, newBack, newCover, page, uid } from './plantillas';
import { LOMO } from './render';
import type { Elemento, Grimorio, Marcado, Pagina } from './tipos';

type Suelto = Record<string, unknown>;

const DB = new Promise<IDBDatabase | null>((ok) => {
  try {
    const r = indexedDB.open('grimorios', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('g', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
    setTimeout(ok, 3000, null);
  } catch {
    ok(null);
  }
});
const tx = async <R>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<R>): Promise<R | null> => {
  const db = await DB;
  if (!db) return null;
  return new Promise<R>((ok, no) => {
    const r = f(db.transaction('g', mode).objectStore('g'));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
};
/** Todos los libros de esta visita. Es lo único que queda si el navegador no deja guardar. */
const memoria = new Map<string, Grimorio>();
export const store = {
  /** Todos los libros: los de esta visita y los guardados en el navegador; de cada uno, la versión más nueva. */
  all: async (): Promise<Grimorio[]> => {
    for (const g of (await tx<Grimorio[]>('readonly', (s) => s.getAll()).catch(() => null)) ?? [])
      if ((memoria.get(g.id)?.at ?? 0) < g.at) memoria.set(g.id, g);
    return [...memoria.values()];
  },
  remove: async (id: string) => {
    memoria.delete(id);
    encolar(id, null);
    await tx('readwrite', (s) => s.delete(id)).catch(() => null);
  },
  /** Dónde queda guardado. «nada»: se perderá al cerrar la página. */
  put: async (g: Grimorio): Promise<Sitio> => {
    memoria.set(g.id, g);
    encolar(g.id, g);
    const local = await tx('readwrite', (s) => s.put(g)).then(
      (r) => r !== null,
      () => false,
    );
    return local ? 'navegador' : (await hayNube()) ? 'cuenta' : 'nada';
  },
  /** Junta los libros de la cuenta con los de aquí y sube los que faltaban. Devuelve si ha cambiado algo. */
  juntar: async (): Promise<boolean> => {
    const n = await bajar();
    if (!n) return false;
    await store.all();
    let cambio = false;
    const at: Record<string, number> = { ...n.borrados };
    for (const g of n.libros) {
      at[g.id] = g.at;
      if ((memoria.get(g.id)?.at ?? 0) >= g.at) continue;
      memoria.set(g.id, g);
      await tx('readwrite', (s) => s.put(g)).catch(() => null);
      cambio = true;
    }
    for (const [id, g] of memoria) {
      if (g.at > (at[id] ?? 0)) encolar(id, g);
      else if (id in n.borrados) {
        memoria.delete(id);
        await tx('readwrite', (s) => s.delete(id)).catch(() => null);
        cambio = true;
      }
    }
    return cambio;
  },
  donde: async (): Promise<Sitio> => ((await hayNube()) ? 'cuenta' : (await DB) ? 'navegador' : 'nada'),
};
export type Sitio = 'cuenta' | 'navegador' | 'nada';

/** Pone al día un grimorio guardado: quita los símbolos retirados, completa los círculos y pone las tapas. */
export function upgrade(g: Grimorio): Grimorio {
  for (const p of g.pages) {
    p.bcolor ??= 'marco';
    p.bcolor2 ??= 'marco';
    p.els = p.els.filter((e) => e.t !== 'sym' || Object.hasOwn(SYM, e.sym));
    for (const e of p.els) {
      if (e.t === 'text') {
        e.capColor ??= 'sangre';
        e.ulColor ??= 'sangre';
        e.trColor ??= 'igual';
      }
      if (e.t === 'key') e.color2 ??= 'sangre';
      if (e.t !== 'circle') continue;
      if (g.v < 2) Object.assign(e, { color: DEL_SIMBOLO, color2: DEL_SIMBOLO });
      if (e.auto === undefined) Object.assign(e, { auto: 1, seed: 0 });
      if (e.full === undefined) e.full = 1;
      if (!Object.hasOwn(SYM, e.node)) e.node = '';
      if (e.center !== 'letra' && !Object.hasOwn(SYM, e.center)) e.center = '';
    }
  }
  g.lang ??= 'pluma';
  g.pag ??= 1;
  if (g.v < 3) g.pages = [newCover(g.title || 'Grimorio'), ...g.pages, newBack()];
  else if (g.v < 4) {
    // Lo útil de las tapas empieza ahora en el pliegue: lo que llevaban se corre con ello
    for (const e of g.pages[0]!.els) e.x += LOMO / 2;
    for (const e of g.pages.at(-1)!.els) e.x -= LOMO / 2;
    g.pages.slice(1, -1).forEach(detalles);
  }
  g.v = 4;
  return g;
}

/** Los adornos que iban en rojo de serie pasan a seguir el color del cuero. */
function detalles(p: Pagina) {
  for (const e of p.els) {
    if (e.t === 'text' && e.capColor === 'sangre') e.capColor = LIBRO;
    if (e.t === 'text' && e.ulColor === 'sangre') e.ulColor = LIBRO;
    if (e.t === 'key' && e.color2 === 'sangre') e.color2 = LIBRO;
  }
}

export function clean(raw: unknown): Grimorio {
  const g = raw as Suelto;
  const n = (v: unknown, d: number, a = -2000, b = 2000) =>
      Number.isFinite(Number(v)) && v !== null ? Math.min(b, Math.max(a, Number(v))) : d,
    s = (v: unknown, m = 4000) => String(v ?? '').slice(0, m),
    of = (o: object, v: unknown, d: string) => (typeof v === 'string' && Object.hasOwn(o, v) ? v : d);
  const col = (v: unknown, d = 'tinta') =>
      typeof v === 'string' &&
      (Object.hasOwn(METALES, v) ||
        /^(tinta|sangre|lapis|verde|sepia|original|simbolo|igual|marco|libro|#[0-9a-f]{6})$/i.test(v))
        ? v
        : d,
    imgs: Record<string, string> = {};
  if (!g || !Array.isArray(g['pages']) || !g['pages'].length) throw new Error('No es un grimorio');
  for (const [k, v] of Object.entries(g['imgs'] || {}))
    if (/^\w+$/.test(k) && typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v))
      imgs[k] = v;
  // El id decide por dónde se gasta la tinta: una copia lo conserva para verse igual
  const vistos = new Set<string>(),
    propio = (v: unknown) => {
      const id = typeof v === 'string' && /^\w{1,24}$/.test(v) && !vistos.has(v) ? v : uid();
      vistos.add(id);
      return id;
    };
  const fix = (e: Suelto): Elemento | undefined => {
    const b = {
      id: propio(e['id']),
      x: n(e['x'], 50),
      y: n(e['y'], 50),
      w: n(e['w'], 100, 5, 1500),
      rot: n(e['rot'], 0, -360, 360),
      color: col(e['color']),
      op: n(e['op'], 1, 0.05, 1),
      viejo: +!!e['viejo'],
      gasto: n(e['gasto'], 0.4, 0.1, 0.9),
    };
    if (e['t'] === 'text')
      return {
        ...b,
        t: 'text',
        text: s(e['text']),
        lang: of(ALFABETOS, e['lang'], 'mano'),
        size: n(e['size'], 20, 4, 200),
        lh: n(e['lh'], 1.35, 0.8, 4),
        align: of({ left: 1, center: 1, right: 1 }, e['align'], 'left'),
        cap: n(e['cap'], 0, 0, 2),
        capColor: col(e['capColor'], 'sangre'),
        ulColor: col(e['ulColor'], 'sangre'),
        trColor: col(e['trColor'], 'igual'),
        ul: +!!e['ul'],
        wob: +!!e['wob'],
        tr: +!!e['tr'],
        vert: +!!e['vert'],
        marcas: (Array.isArray(e['marcas']) ? (e['marcas'] as Suelto[]) : []).slice(0, 300).map((m) => ({
          a: n(m['a'], 0, 0, 4000),
          b: n(m['b'], 0, 0, 4000),
          k: of({ fluor: 1, sub: 1, caja: 1, circulo: 1 }, m['k'], 'fluor') as Marcado['k'],
          color: col(m['color'], '#fff04a'),
        })),
      };
    if (e['t'] === 'sym' && typeof e['sym'] === 'string' && Object.hasOwn(SYM, e['sym']))
      return { ...b, t: 'sym', sym: e['sym'], lw: n(e['lw'], 2, 0.2, 12) };
    if (e['t'] === 'circle')
      return {
        ...b,
        t: 'circle',
        auto: e['auto'] === undefined ? 1 : +!!e['auto'],
        full: e['full'] === undefined ? 1 : +!!e['full'],
        outer: s(e['outer'], 400),
        inner: s(e['inner'], 400),
        lang: of(ALFABETOS, e['lang'], 'pluma'),
        node: of(SYM, e['node'], ''),
        center: e['center'] === 'letra' ? 'letra' : of(SYM, e['center'], ''),
        color2: col(e['color2']),
        lw: n(e['lw'], 1.2, 0.2, 6),
        seed: n(e['seed'], 0, 0, 1e6),
      };
    if (e['t'] === 'key')
      return { ...b, t: 'key', lang: of(ALFABETOS, e['lang'], 'pluma'), color2: col(e['color2'], 'sangre') };
    if (e['t'] === 'img' && typeof e['src'] === 'string' && imgs[e['src']])
      return { ...b, t: 'img', h: n(e['h'], 100, 5, 1500), src: e['src'], mul: +!!e['mul'] };
    return undefined;
  };
  return {
    ...book(
      s(g['title'], 80) || 'Grimorio',
      (g['pages'] as Suelto[]).slice(0, 200).map((p) =>
        page(
          (Array.isArray(p['els']) ? (p['els'] as Suelto[]) : [])
            .slice(0, 500)
            .map(fix)
            .filter((e) => e !== undefined),
          {
            paper: typeof p['paper'] === 'string' && esPapel(p['paper']) ? p['paper'] : 'pergamino',
            border: of(BORDERS, p['border'], 'nada'),
            bcolor: col(p['bcolor'], 'marco'),
            bcolor2: col(p['bcolor2'], 'marco'),
            bphrase: s(p['bphrase'], 200),
            blang: of(ALFABETOS, p['blang'], 'pluma'),
          },
        ),
      ),
    ),
    v: n(g['v'], 1, 1, 4),
    mesa: s(g['mesa'], 20),
    lang: of(ALFABETOS, g['lang'], 'pluma'),
    imgs,
  };
}
