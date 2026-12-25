// Lo que el texto de un círculo decide sobre su dibujo.
// El mismo texto da siempre el mismo círculo; mayúsculas, tildes y espacios de más no cuentan.
import { hash, rng } from './art';
import { ELEMENTOS } from './elementos';
import { elementosDe } from './sentido';
import type { ElCirculo } from './tipos';

export interface Destino {
  seed: number;
  /** Palabras del texto exterior: más palabras, más anillos y trazos. */
  words: number;
  /** Letras en total: deciden las puntas de la figura. */
  letters: number;
  node: string;
  center: string;
}

const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export function destino(e: ElCirculo): Destino {
  const outer = normal(e.outer),
    inner = normal(e.inner),
    all = outer.split(' ').concat(inner.split(' ')).filter(Boolean);
  const words = all.map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  const seed = (hash(outer + '|' + inner) + (e.seed || 0) * 977) >>> 0,
    R = rng(seed ^ 0x5bd1e995),
    pick = (l: string[]) => l[Math.floor(R() * l.length)]!;
  R();
  const a = R() > 0.5 ? 'letra' : pick(ELEMENTOS),
    b = pick(ELEMENTOS),
    // Si el texto solo habla de un elemento, ese va en todas partes
    [uno, dos = uno] = elementosDe(outer + ' . ' + inner);
  return {
    seed,
    words: outer.split(' ').filter(Boolean).length,
    letters: words.join('').length,
    center: e.auto ? (uno ?? a) : e.center,
    node: e.auto ? (dos ?? b) : e.node,
  };
}
