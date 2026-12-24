// Lo que el texto de un círculo decide sobre su dibujo.
// El mismo texto da siempre el mismo círculo; mayúsculas, tildes y espacios de más no cuentan.
import { hash, rng } from './art';
import { ELEMENTOS, idElemento } from './elementos';
import { POR_IDIOMA } from './circulosIdioma';
import { alfabeto } from './letras';
import type { ElCirculo } from './tipos';

export interface Destino {
  seed: number;
  /** Estilo ya resuelto, también cuando lo elige el texto. */
  style: string;
  /** Palabras del texto exterior: más palabras, más anillos y trazos. */
  words: number;
  /** Letras en total: deciden las puntas de la figura. */
  letters: number;
  node: string;
  center: string;
}

const PINCELES = ['clasico', 'caligrafico', 'sangriento', 'quebrado'];

// Palabras que llaman a un símbolo. Se comparan por el principio: «llama» vale para «llamas».
const LLAMADAS: [raices: string, elemento: string][] = [
  ['fuego llama arde arda ardi brasa quem hoguera incend dragon', 'fuego'],
  ['agua mar marea rio lluvia ola lago oceano', 'agua'],
  ['hielo helad congel frio nieve escarcha invierno glaciar', 'hielo'],
  ['rayo relampago trueno tormenta electric chispa', 'rayo'],
  ['viento aire brisa vuel vola soplo aliento', 'viento'],
  ['magma lava volcan ceniza infern', 'magma'],
  ['tierra piedra roca montan barro arena', 'tierra'],
  ['naturaleza bosque hoja arbol raiz raic flor planta seta vida', 'naturaleza'],
  ['luz sol amanecer alba sagrad dorad ilumin', 'luz'],
  ['sombra oscur tiniebla noche muert hueso tumba eclipse sangre', 'sombra'],
  ['celest cielo estrella luna astro cometa angel destino', 'celestial'],
  ['mistic magia magic mago hechiz arcan secreto ojo vision sueno', 'mistico'],
  ['neutral equilibri vacio calma silencio', 'neutral'],
];
// Las raíces cortas solo valen como palabra entera («sal» no es «salir»).
const llama = (w: string) => {
  const f = LLAMADAS.find(([raices]) =>
    raices.split(' ').some((r) => w === r || w === r + 's' || (r.length > 3 && w.startsWith(r))),
  );
  return f && idElemento(f[1]);
};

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
  const style = pick(PINCELES),
    propio = Object.hasOwn(POR_IDIOMA, alfabeto(e.lang).group) ? 'idioma' : style,
    real = e.style === 'texto' ? propio : e.style,
    a = R() > 0.5 && real !== 'clasico' ? 'letra' : pick(ELEMENTOS),
    b = pick(ELEMENTOS);
  const called = [...new Set(words.map(llama).filter((s) => s !== undefined))];
  return {
    seed,
    style: real,
    words: outer.split(' ').filter(Boolean).length,
    letters: words.join('').length,
    center: e.auto ? (called[0] ?? a) : e.center,
    node: e.auto ? (called[1] ?? b) : e.node,
  };
}
