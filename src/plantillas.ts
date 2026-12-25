// Elementos nuevos y páginas ya montadas.
import { DEL_SIMBOLO, ORIGINAL } from './elementos';
import { alfabeto, variante } from './letras';
import type { ElCirculo, ElClave, ElSimbolo, ElTexto, Elemento, Grimorio, Pagina } from './tipos';

export const uid = () => Math.random().toString(36).slice(2, 9);

export const STYLES: Record<string, string> = {
  texto: 'El de su idioma',
  clasico: 'Clásico',
  caligrafico: 'Caligráfico',
  sangriento: 'Sangriento',
  quebrado: 'Quebrado',
};
export const BORDERS: Record<string, string> = {
  nada: 'Sin marco',
  filete: 'Filete doble',
  trenza: 'Trenza celta',
  runas: 'Escritura alrededor',
  esquinas: 'Esquinas ornamentales',
};
export const T = (
  x: number,
  y: number,
  w: number,
  size: number,
  lang: string,
  text: string,
  o: Partial<ElTexto> = {},
): ElTexto => ({
  id: uid(),
  t: 'text',
  x,
  y,
  w,
  size,
  lang,
  text,
  color: 'tinta',
  align: 'left',
  lh: 1.35,
  rot: 0,
  cap: 0,
  capColor: 'sangre',
  ulColor: 'sangre',
  trColor: 'igual',
  ul: 0,
  tr: 0,
  vert: 0,
  wob: 1,
  ...o,
});
export const S = (x: number, y: number, w: number, sym: string, o: Partial<ElSimbolo> = {}): ElSimbolo => ({
  id: uid(),
  t: 'sym',
  x,
  y,
  w,
  sym,
  color: ORIGINAL,
  lw: 2,
  rot: 0,
  ...o,
});
export const C = (x: number, y: number, w: number, style: string, o: Partial<ElCirculo> = {}): ElCirculo => ({
  id: uid(),
  t: 'circle',
  auto: 1,
  full: 1,
  x,
  y,
  w,
  style,
  outer: 'que arda el aire',
  inner: 'fuego antiguo',
  lang: 'pluma',
  fig: 'hexagrama',
  node: 'el-magma',
  center: 'el-fuego',
  color: DEL_SIMBOLO,
  color2: DEL_SIMBOLO,
  lw: 1.2,
  seed: 0,
  rot: 0,
  ...o,
});
export const page = (els: Elemento[] = [], o: Partial<Pagina> = {}): Pagina => ({
  id: uid(),
  paper: 'pergamino',
  border: 'nada',
  bcolor: 'marco',
  bcolor2: 'marco',
  bphrase: 'aqui duermen los dragones',
  blang: 'pluma',
  els,
  ...o,
});
export const keyEl = (x: number, y: number, w: number, lang: string): ElClave => ({
  id: uid(),
  t: 'key',
  x,
  y,
  w,
  lang,
  color: 'tinta',
  color2: 'sangre',
  rot: 0,
});
const TITULO_CLAVE = 'Alfabeto dracónico';
export const PAGES: Record<string, [nombre: string, crea: () => Pagina]> = {
  conjuro: [
    'Conjuro',
    () =>
      page(
        [
          T(92, 40, 250, 25, 'gotica', 'El terrible', { wob: 0 }),
          T(92, 62, 290, 47, 'gotica', 'Aliento de dragón', { cap: 1, wob: 0, lh: 1.05 }),
          T(94, 205, 260, 18, 'mano', 'Evocación de nivel 3'),
          T(
            92,
            240,
            262,
            18,
            'pluma',
            'Una llama nace en la garganta y crece hasta llenar la sala. Quien la invoca no debe respirar hasta que se apague.',
            { lh: 1.75, cap: 1 },
          ),
          C(352, 48, 212, 'clasico', { outer: 'que arda el aire' }),
          T(404, 282, 160, 17, 'mano', 'Tiempo: 1 acción', { ul: 1 }),
          T(404, 318, 160, 17, 'mano', 'Alcance: 20 pasos', { ul: 1 }),
          T(404, 354, 160, 17, 'mano', 'Componentes: una escama roja y azufre', { ul: 1 }),
          S(438, 418, 62, 'el-fuego'),
          T(400, 622, 172, 13, 'mano', 'Aprender primero el gesto. ¡Nunca bajo techo!', { color: 'lapis', rot: -4 }),
          T(92, 470, 285, 18, 'tallado', 'Todo lo que toca se vuelve ceniza', { lh: 1.7, color: 'sangre', tr: 1 }),
          S(110, 592, 50, 'el-magma'),
          S(196, 592, 50, 'el-luz'),
          S(288, 592, 38, 'el-tierra'),
          T(92, 746, 290, 15, 'mano', 'Combina bien con magma, luz y tierra', { align: 'center' }),
        ],
        { border: 'trenza' },
      ),
  ],
  circulo: [
    'Círculo',
    () =>
      page(
        [
          C(92, 150, 410, 'sangriento', {
            outer: 'el gran ojo ve lo que duerme bajo la montaña',
            inner: 'nombre verdadero',
            center: 'letra',
          }),
          T(34, 70, 60, 17, 'tallado', 'Oye el eco del foso\nDi su nombre', { vert: 1, cap: 2 }),
          T(500, 70, 60, 17, 'tallado', 'Guarda silencio\nNo mires', { vert: 1, cap: 2 }),
          T(60, 650, 475, 25, 'tallado', 'Que nadie rompa este sello antes del alba', {
            cap: 1,
            align: 'center',
            lh: 1.6,
          }),
        ],
        { paper: 'marfil' },
      ),
  ],
  sello: [
    'Sello caligráfico',
    () =>
      page([C(97, 120, 400, 'caligrafico', { outer: 'sangre de mi sangre', inner: 'vuelve a mi', center: 'letra' })], {
        paper: 'marfil',
        border: 'esquinas',
      }),
  ],
  portada: [
    'Portadilla',
    () =>
      page(
        [
          T(80, 130, 435, 58, 'gotica', 'Mi grimorio', { align: 'center', wob: 0 }),
          C(127, 250, 340, 'clasico', {
            outer: 'solo el que sabe leer puede abrir',
          }),
          T(100, 640, 395, 24, 'pluma', 'Propiedad de un mago', { align: 'center' }),
        ],
        { paper: 'antiguo', border: 'runas' },
      ),
  ],
  clave: [
    'Clave del alfabeto',
    () => page([T(80, 70, 435, 38, 'gotica', TITULO_CLAVE, { align: 'center', wob: 0 }), keyEl(87, 140, 420, 'pluma')]),
  ],
  blanca: ['En blanco', () => page()],
};
export const GRANATE = 'cuero:#5c1a27';
/** Tintas de las tapas: las letras por un lado; el círculo, el símbolo y el marco por otro. */
export interface TintasTapa {
  letra: string;
  adorno: string;
}
const DORADO: TintasTapa = { letra: 'oro', adorno: 'oro' };
const enLetra = ({ letra }: TintasTapa) => ({ color: letra, capColor: letra });
const enMarco = ({ adorno }: TintasTapa) => ({ border: 'esquinas', bcolor: adorno, bcolor2: adorno });
export const newCover = (title: string, lang = 'pluma', paper = GRANATE, tintas = DORADO): Pagina =>
  vestir(
    page(
      [
        T(60, 96, 475, title.length > 16 ? 50 : 66, 'gotica', title, {
          align: 'center',
          wob: 0,
          lh: 1.05,
          ...enLetra(tintas),
        }),
        C(117, 262, 361, 'clasico', {
          outer: title,
          inner: 'solo el que sabe leer puede abrir',
          color: tintas.adorno,
          color2: tintas.adorno,
          full: 0,
        }),
        T(80, 680, 435, 24, 'pluma', 'Propiedad de un mago', { align: 'center', ...enLetra(tintas) }),
      ],
      { ...enMarco(tintas), paper },
    ),
    lang,
  );
export const newBack = (lang = 'pluma', paper = GRANATE, tintas = DORADO): Pagina =>
  vestir(
    page(
      [
        S(257, 270, 80, 'el-fuego', { color: tintas.adorno }),
        T(90, 560, 415, 20, 'tallado', 'Aquí acaba el saber y empieza el fuego', {
          align: 'center',
          lh: 1.7,
          ...enLetra(tintas),
        }),
      ],
      { ...enMarco(tintas), paper },
    ),
    lang,
  );
/** Pasa a otro idioma una plantilla escrita en dracónico: «pluma» es el alfabeto principal y «tallado», el segundo. */
function vestir(p: Pagina, lang: string): Pagina {
  const de = (l: string) => (l === 'pluma' ? lang : l === 'tallado' ? variante(lang) : l);
  p.blang = de(p.blang);
  for (const e of p.els) {
    if ('lang' in e) e.lang = de(e.lang);
    // Fuera del dracónico, el círculo de la plantilla toma la forma del idioma
    if (e.t === 'circle' && alfabeto(e.lang).group !== alfabeto('pluma').group) e.style = 'texto';
    if (e.t === 'text' && e.text === TITULO_CLAVE) e.text = `Alfabeto ${alfabeto(lang).group.toLowerCase()}`;
  }
  return p;
}
export const newPage = (k: string, lang = 'pluma'): Pagina => vestir((PAGES[k] ?? PAGES['blanca']!)[1](), lang);
export const book = (title: string, pages: Pagina[]): Grimorio => ({
  id: uid() + uid(),
  v: 3,
  title,
  lang: 'pluma',
  pag: 1,
  pages,
  imgs: {},
  at: Date.now(),
});
/** Un grimorio con sus dos tapas alrededor de las páginas. */
export const bound = (title: string, inside: Pagina[], lang = 'pluma', paper = GRANATE, tintas = DORADO): Grimorio => ({
  ...book(title, [newCover(title, lang, paper, tintas), ...inside, newBack(lang, paper, tintas)]),
  lang,
});
export const sample = () =>
  bound('Libro de las escamas', [newPage('conjuro'), newPage('circulo'), newPage('sello'), newPage('clave')]);
