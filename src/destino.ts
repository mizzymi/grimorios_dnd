// Lo que el texto de un círculo decide sobre su dibujo.
// El mismo texto da siempre el mismo círculo; mayúsculas, tildes y espacios de más no cuentan.
import { SYM, hash, rng } from './art';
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
const LLAMADAS: [raices: string, simbolo: string][] = [
  ['fuego llama arde arda ardi brasa ceniza quem hoguera infern', 'llama'],
  ['agua mar marea rio lluvia ola lago', 'agua'],
  ['viento aire tormenta brisa vuel', 'aire'],
  ['tierra piedra roca montan barro', 'tierra'],
  ['dragon escama garra wyrm drac', 'dragon'],
  ['luna noche nocturn plata', 'luna'],
  ['sol dia luz amanecer alba dorad', 'sol'],
  ['estrella cielo astro destino', 'estrella'],
  ['cometa meteor', 'cometa'],
  ['sombra eclipse oscur tiniebla', 'eclipse'],
  ['muert hueso calavera tumba cadaver alma', 'calavera'],
  ['ojo mirar mira ver ve vision', 'ojo'],
  ['espada guerra acero filo batalla', 'espada'],
  ['pocion veneno elixir brebaje', 'pocion'],
  ['llave puerta abre abri secreto cerradura', 'llave'],
  ['cristal gema hielo diamante', 'cristal'],
  ['vela', 'vela'],
  ['bosque hoja arbol natur raiz', 'hoja'],
  ['seta hongo', 'seta'],
  ['serpiente sierpe eterno siempre', 'serpiente'],
  ['mano gesto', 'mano'],
  ['amor corazon encant', 'encantamiento'],
  ['proteg protec escudo guard defen', 'abjuracion'],
  ['oro tesoro riqueza', 'oro'],
  ['mago magia baculo hechiz', 'baculo'],
  ['suerte azar dado', 'dado'],
  ['azufre', 'azufre'],
  ['mercurio', 'mercurio'],
  ['sal', 'sal'],
  ['mentira ilusion enga', 'ilusion'],
];
// Las raíces cortas solo valen como palabra entera («sal» no es «salir»).
const llama = (w: string) =>
  LLAMADAS.find(([raices]) =>
    raices.split(' ').some((r) => w === r || w === r + 's' || (r.length > 3 && w.startsWith(r))),
  )?.[1];

const AZAR = Object.keys(SYM).filter((k) => SYM[k]!.w === 100 && SYM[k]!.group !== 'Adornos');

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
    real = e.style === 'texto' ? style : e.style,
    a = R() > 0.5 && real !== 'clasico' ? 'letra' : pick(AZAR),
    b = pick(AZAR);
  const called = [...new Set(words.map(llama).filter((s) => s !== undefined))];
  return {
    seed,
    style: real,
    words: outer.split(' ').filter(Boolean).length,
    letters: words.join('').length,
    center: e.auto ? (called[0] ?? a) : e.center,
    node: e.auto ? (called[1] ?? (b === (called[0] ?? a) ? 'estrella' : b)) : e.node,
  };
}
