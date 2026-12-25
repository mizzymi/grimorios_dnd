export type Punto = [x: number, y: number];
/** Matriz afín en el orden de SVG y PDF: a b c d e f. */
export type Matriz = [number, number, number, number, number, number];
export type Orden = [orden: string, valores: number[]];
export type Azar = () => number;
/** Convierte el nombre de una tinta en un color según el papel. */
export type Tinta = (color: string) => string;

export interface Letra {
  w: number;
  d: string;
}
export interface Alfabeto {
  name: string;
  group: string;
  /** Alfabeto de fantasía: se puede leer en español y entra en la clave del PDF. */
  magic?: boolean;
  /** Ancho del espacio, en milésimas. */
  s: number;
}
/** Los dibujos de un alfabeto. Cada letra: ancho y trazado, en milésimas del tamaño. */
export type Trazos = Record<string, [ancho: number, trazado: string]>;
export interface Simbolo {
  name: string;
  group: string;
  /** Dirección del dibujo en color. */
  img: string;
  /** El mismo dibujo en pequeño, para los botones. */
  mini: string;
  w: number;
  h: number;
}
/** Símbolo dibujado como imagen; tint es un color #rrggbb u «original». */
export interface CapaImagen {
  sym: string;
  tint: string;
  w: number;
  h: number;
  m: Matriz;
}
export interface Capa {
  img?: CapaImagen;
  d: string;
  fill?: string;
  stroke?: string;
  lw?: number;
  /** Opacidad, de 0 a 1. */
  op?: number;
  /** Se funde con lo de debajo, como un rotulador. */
  mul?: boolean;
}
export interface Dibujo {
  layers: Capa[];
  w: number;
  h: number;
}

export interface Caja {
  x: number;
  y: number;
  w: number;
  rot: number;
}
interface Base extends Caja {
  id: string;
  color: string;
  /** Opacidad, de 0.05 a 1. */
  op?: number;
  /** Tinta gastada por los años: faltan trozos y se ve el papel. */
  viejo?: Marca;
  /** Cuánta tinta falta, de 0.1 a 0.9. */
  gasto?: number;
}
/** Trozo del texto marcado con rotulador, raya, recuadro o círculo; b no entra. */
export interface Marcado {
  a: number;
  b: number;
  k: 'fluor' | 'sub' | 'caja' | 'circulo';
  color: string;
}
/** Casillas guardadas como 0 o 1. */
type Marca = number;
export interface ElTexto extends Base {
  t: 'text';
  text: string;
  lang: string;
  size: number;
  lh: number;
  align: string;
  /** 0 sin iniciales grandes, 1 solo la primera, 2 en cada párrafo. */
  cap: number;
  /** Color de las iniciales grandes. */
  capColor: string;
  ulColor: string;
  /** Color de la traducción; «igual» sigue al de la letra. */
  trColor: string;
  ul: Marca;
  wob: Marca;
  tr: Marca;
  vert: Marca;
  marcas?: Marcado[];
}
export interface ElSimbolo extends Base {
  t: 'sym';
  sym: string;
  lw: number;
}
export interface ElCirculo extends Base {
  t: 'circle';
  /** El texto decide la figura, los anillos y los símbolos. */
  auto: Marca;
  /** Los símbolos conservan sus colores en vez de ir a una tinta. */
  full: Marca;
  outer: string;
  inner: string;
  lang: string;
  node: string;
  center: string;
  color2: string;
  lw: number;
  seed: number;
}
export interface ElClave extends Base {
  t: 'key';
  lang: string;
  /** Color de la equivalencia en letras normales. */
  color2: string;
}
export interface ElImagen extends Base {
  t: 'img';
  h: number;
  src: string;
  mul: Marca;
}
export type Elemento = ElTexto | ElSimbolo | ElCirculo | ElClave | ElImagen;

export interface Pagina {
  id: string;
  paper: string;
  border: string;
  /** Colores del marco y de sus remates; «marco» es el propio de cada marco. */
  bcolor: string;
  bcolor2: string;
  bphrase: string;
  blang: string;
  els: Elemento[];
}
export interface Grimorio {
  id: string;
  /** Versión del formato; upgrade() pone al día las anteriores. */
  v: number;
  title: string;
  /** Alfabeto con el que se escribe lo nuevo. */
  lang: string;
  /** Página en la que se dejó. */
  pag: number;
  /** Mesa sobre la que se trabaja. */
  mesa?: string;
  pages: Pagina[];
  imgs: Record<string, string>;
  at: number;
}
/** Rectángulo sobre la página: izquierda, arriba, derecha y abajo. */
export type Marco4 = [number, number, number, number];
