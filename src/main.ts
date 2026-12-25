import './fuentes.css';
import './estilo.css';
import { ALFABETOS, HABLANTES, alLlegar, cargar, completo } from './alfabetos';
import { alinear, distribuir, iman, union, type Eje, type Referencia, type Sitio } from './alinear';
import { clean, store, upgrade, type Sitio as Guardado } from './almacen';
import { SYM } from './art';
import { desgaste } from './desgaste';
import { destino } from './destino';
import { elementosDe } from './sentido';
import {
  DEL_SIMBOLO,
  ELEMENTOS,
  ORIGINAL,
  PALETA,
  SELLO,
  claveImagen,
  getPixels,
  imageUrl,
  type Pixeles,
} from './elementos';
import { FALL, alfabeto, variante } from './letras';
import { HUECO, apertura, esTapa, lados, nombre, vecina } from './libro';
import logo from './logo.webp';
import { MESAS, pintarMesa } from './mesas';
import { BRILLOS, CUERO, CUERO0, LIBRO, METALES, TIPOS, getPaper, inkFor, oscuro, tono, type Fondo } from './papel';
import type { ImagenPDF, PaginaPDF } from './pdf';
import { BORDERS, C, PAGES, S, T, CUERO_NUEVO, PAPEL, bound, keyEl, newCover, newPage, page, uid } from './plantillas';
import { H, MARCO, W, bisagra, border, el, matrix, util, type Tapa } from './render';
import type {
  Capa,
  ElCirculo,
  ElImagen,
  Elemento,
  ElTexto,
  Grimorio,
  Marcado,
  Marco4,
  Matriz,
  Pagina,
  Punto,
} from './tipos';

type Vista = 'add' | 'edit' | 'page' | 'mesa';
/** Cambiar el tamaño o girar un elemento. */
interface Tirador {
  k: string;
  p: Punto;
  e: Elemento;
  h: number;
}
/** Mover todo lo seleccionado, con las líneas a las que se pega. */
interface Mover {
  k: 'mover';
  p: Punto;
  es: { e: Elemento; x: number; y: number; h: number; g: Element | null }[];
  caja: Marco4;
  lineas: [number[], number[]];
  tocado: string;
  moved: boolean;
}
/** Recuadro que selecciona lo que queda dentro. */
interface Recuadro {
  k: 'recuadro';
  p: Punto;
  antes: string[];
  cajas: [string, Marco4][];
}
type Gesto = Tirador | Mover | Recuadro;

const $ = (id: string) => document.getElementById(id)!;
const $i = (id: string) => $(id) as HTMLInputElement;
const $b = (id: string) => $(id) as HTMLButtonElement;
const dlg = $('exp') as HTMLDialogElement;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const clone = <O>(o: O): O => JSON.parse(JSON.stringify(o)) as O;
const papers: Partial<Record<string, Fondo>> = {}; // fondos ya generados
let G: Grimorio;
let cur = 1,
  sels: string[] = [], // elementos seleccionados
  varios = false, // cada toque añade o quita de la selección
  ref: Referencia = 'sel',
  tab: Vista = 'add',
  read = false,
  zoom = 1,
  undo: string[] = [],
  redo: string[] = [],
  last = '',
  q = '';

/* ---------- Guardado en este navegador ---------- */
let timer = 0,
  warned = false;
const flush = async () => {
  clearTimeout(timer);
  timer = 0;
  G.at = Date.now();
  G.pag = cur;
  if ((await store.put(clone(G))) === 'nada' && !warned) {
    warned = true;
    toast('Aquí no se puede guardar. Vuelve al menú y usa «Guardar copia» antes de cerrar.');
  }
};
const save = () => {
  clearTimeout(timer);
  timer = window.setTimeout(flush, 500);
};
addEventListener('pagehide', () => {
  if (timer && G) void flush();
});

/* ---------- Dibujo ---------- */
// Cuando termina de prepararse un símbolo a una tinta, se repinta.
let tanda = 0; // sube cuando llega una imagen que faltaba
const refresh = () => {
  tanda++;
  if (!$('inicio').hidden) void covers();
  if (!G) return;
  draw();
  strip();
};
// Los metales de las tapas son degradados que comparten todos los dibujos.
document.body.insertAdjacentHTML(
  'beforeend',
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...BRILLOS.values()]
    .map(
      ({ id, brillo }) =>
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="149" y2="210" spreadMethod="repeat">${[...brillo, brillo[0]!].map((c, i) => `<stop offset="${i / 4}" stop-color="${c}"/>`).join('')}</linearGradient>`,
    )
    .join('')}</defs></svg>`,
);
const pintura = (c: string) => {
  const m = BRILLOS.get(c);
  return m ? `url(#${m.id})` : c;
};
/** El color de una muestra: los metales enseñan su brillo. */
const muestraDe = (c: string) => {
  const m = BRILLOS.get(c);
  return m ? `linear-gradient(135deg,${[...m.brillo, m.brillo[0]].join()})` : c;
};
const paths = (ls: Capa[]) =>
  ls
    .map((l) =>
      l.img
        ? `<image href="${imageUrl(l.img, refresh)}" width="${l.img.w}" height="${l.img.h}" transform="matrix(${l.img.m.join(' ')})"/>`
        : l.d
          ? `<path d="${l.d}" fill="${l.fill ? pintura(l.fill) : 'none'}"${l.stroke ? ` stroke="${pintura(l.stroke)}" stroke-width="${l.lw}" stroke-linecap="round" stroke-linejoin="round"` : ''}${l.op === undefined ? '' : ` opacity="${l.op}"`}${l.mul ? ' style="mix-blend-mode:multiply"' : ''}/>`
          : '',
    )
    .join('');
const P = () => G.pages[cur]!,
  /** Lo seleccionado, en el orden de la página. */
  SEL = () => P().els.filter((e) => sels.includes(e.id)),
  /** El elemento que se está editando: solo cuando hay uno. */
  E = () => (sels.length === 1 ? SEL()[0] : undefined);
// Libro que se está pintando; en el menú se pintan tapas de otros.
type Hojas = Pick<Grimorio, 'pages' | 'imgs'>;
let ajeno: Hojas | null = null;
const libro = (): Hojas => ajeno ?? G;
/** Tintas de una página: los detalles siguen el color del cuero de la portada. */
const tintaDe = (p: Pagina) => {
  const c = libro().pages[0]!.paper;
  return inkFor(p.paper, c.startsWith(CUERO) ? c.slice(CUERO.length) : CUERO0);
};
const tapaDe = (p: Pagina): Tapa => {
  const l = libro().pages;
  return p === l[0] ? 1 : p === l.at(-1) ? -1 : 0;
};
/** Papel de las páginas nuevas: el de la primera del libro. */
const papel = () => (G.pages.length > 2 ? G.pages[1]!.paper : PAPEL);
let recortes = 0;
const body = (e: Elemento, p: Pagina, r: boolean) => {
  const o = el(e, tintaDe(p), r),
    op = e.op ?? 1,
    im =
      e.t === 'img'
        ? `<image href="${libro().imgs[e.src] || ''}" width="${e.w}" height="${e.h}" preserveAspectRatio="none"${e.mul ? ' style="mix-blend-mode:multiply"' : ''} opacity="${op}"/>`
        : '';
  let h = im + paths(o.layers);
  if (op < 1 && !im) h = `<g opacity="${op}">${h}</g>`;
  if (e.viejo) {
    const id = 'gasto' + ++recortes;
    h = `<clipPath id="${id}"><path clip-rule="evenodd" d="${desgaste(e.id, e.w, o.h, e.gasto ?? 0.4)}"/></clipPath><g clip-path="url(#${id})">${h}</g>`;
  }
  return { o, h: `<rect width="${o.w}" height="${o.h}" fill="transparent"/>${h}` };
};
const back = (p: Pagina): string =>
  (papers[p.paper]
    ? `<image href="${papers[p.paper]!.url}" width="${W}" height="${H}" preserveAspectRatio="none"/>`
    : (void loadPaper(p.paper), `<rect width="${W}" height="${H}" fill="${tono(p.paper)}"/>`)) +
  paths(border(p, tintaDe(p), read && alfabeto(p.blang).magic ? 'libro' : p.blang, tapaDe(p)));
const loadPaper = (id: string) =>
  getPaper(id).then((x) => {
    if (!papers[id]) {
      papers[id] = x;
      refresh();
    }
  });
const group = (e: Elemento, p: Pagina) => {
  const b = body(e, p, false);
  return `<g transform="matrix(${matrix(e, b.o.h).join(' ')})">${b.h}</g>`;
};
// Los dos lados del libro. «svg» es la hoja en la que se está trabajando.
let svg: SVGSVGElement;
const caras: HTMLElement[] = [],
  hojas: SVGSVGElement[] = [];
const capa = (k: string) => svg.querySelector<SVGGElement>('.g-' + k)!;
/** Páginas que se ven ahora. */
const vista = () => lados(G.pages.length, apertura(G.pages.length, cur));
/** Paso de hoja en marcha: el lado que aún enseña lo de antes y cómo terminarlo. */
/** Apertura que enseña el libro; al cambiar se pasa la hoja. */
let abierta = 1;
let paso: { quieto: number; acabar: () => void } | null = null;
const LADO = `<svg class="hoja" viewBox="0 0 ${W} ${H}" role="group"><g class="g-back"></g><g class="g-els" style="isolation:auto"></g><g class="g-sel"></g><g class="g-guias" pointer-events="none"></g></svg><i class="pliegue"></i><button class="nueva">Añadir una página aquí</button>`;
/** Lo que tiene pintado cada grupo. Lo que no cambia se deja como está: rehacerlo parpadea. */
const puesto = new WeakMap<Element, string>();
const pinta = (g: Element, h: string) => {
  if (puesto.get(g) === h) return;
  g.innerHTML = h;
  puesto.set(g, h);
};
/** Pasa lo pintado de una cara a otra sin rehacerlo. */
const trasvasar = (de: HTMLElement, a: HTMLElement) => {
  for (const k of ['.g-back', '.g-els']) {
    const x = de.querySelector(k)!,
      y = a.querySelector(k)!;
    y.replaceChildren(...x.childNodes);
    puesto.set(y, puesto.get(x) ?? '');
    puesto.delete(x);
  }
  a.className = de.className;
};
/** Pinta una página en un lado del libro, o en una cara de la hoja que se está pasando. */
function side(c: HTMLElement, i: number | null) {
  const p = i === null ? null : i === HUECO ? page([], { paper: papel() }) : G.pages[i]!;
  c.classList.toggle('nada', !p);
  c.classList.toggle('hueco', i === HUECO);
  c.classList.toggle('tapa', i !== null && i !== HUECO && esTapa(G.pages, i));
  if (!p) return;
  const h = c.querySelector('.hoja')!;
  h.setAttribute('aria-label', i === HUECO ? 'Hoja en blanco' : nombre(G.pages, i!));
  pinta(h.querySelector('.g-back')!, back(p));
  const cont = h.querySelector('.g-els')!,
    hay = new Map([...cont.children].map((g) => [g.getAttribute('data-id'), g]));
  p.els.forEach((e, j) => {
    const b = body(e, p, read),
      m = `matrix(${matrix(e, b.o.h).join(' ')})`;
    let g = hay.get(e.id);
    hay.delete(e.id);
    if (!g) {
      g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'el');
      g.setAttribute('data-id', e.id);
    }
    if (g.getAttribute('transform') !== m) g.setAttribute('transform', m);
    pinta(g, b.h);
    if (cont.children[j] !== g) cont.insertBefore(g, cont.children[j] ?? null);
  });
  for (const g of hay.values()) g.remove();
}
const esSello = (e: Elemento) => e.t === 'sym' && e.sym === SELLO;
/** El sello del libro, si es oficial. */
const lacre = () => G.pages[1]?.els.find(esSello);
/** Hay un solo sello y va en la primera página, aunque las páginas cambien de orden. */
function asentarSello() {
  const [s, ...mas] = G.pages.flatMap((p) => p.els.filter(esSello));
  if (!s || (!mas.length && lacre())) return;
  for (const p of G.pages) if (p.els.some(esSello)) p.els = p.els.filter((e) => !esSello(e));
  G.pages[1]!.els.push(s);
}
const selloBox = () =>
  `<h2>Sello arcano</h2><div class="lacre${lacre() ? ' puesto' : ''}"><img src="${SYM[SELLO]!.mini}" alt=""><div><p>${
    lacre()
      ? '<b>Este libro es oficial.</b> Lleva el sello en la primera página.'
      : 'Séllalo en la primera página para que este libro sea oficial.'
  }</p><button data-act="${lacre() ? 'quitasello' : 'sella'}"${lacre() ? '' : ' class="main"'}>${lacre() ? 'Quitar el sello' : 'Hacer oficial'}</button></div></div>`;
/** Estampa el sello abajo a la derecha de la primera página. */
function estampar() {
  const w = 216;
  G.pages[1]!.els.push(S(W - 66 - w, H - 76 - w, w, SELLO, { rot: -8 }));
  if (cur !== 1) go(1);
  else {
    draw();
    panel();
  }
  const s = lacre()!,
    g = hojas[Math.max(0, vista().indexOf(1))]!.querySelector(`[data-id="${s.id}"]`);
  if (g && !paso && !quieto()) {
    const h = el(s, (c) => c, read).h,
      m = matrix(s, h),
      en = (k: number) => {
        const [x, y] = [(s.w * (1 - k)) / 2, (h * (1 - k)) / 2];
        return `matrix(${[m[0] * k, m[1] * k, m[2] * k, m[3] * k, m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y].join()})`;
      };
    g.animate(
      [
        { transform: en(1.7), opacity: 0 },
        { transform: en(0.95), opacity: 1, offset: 0.7 },
        { transform: en(1), opacity: 1 },
      ],
      { duration: 420, easing: 'ease-in' },
    );
  }
  toast('Sello puesto: tu libro ya es oficial.');
}
function draw(): void {
  asentarSello();
  seal();
  if (!svg) {
    $('stage').innerHTML =
      `<div id="libro"><div class="lado izq">${LADO}</div><div class="lado der">${LADO}</div><button class="pico izq" tabindex="-1" aria-hidden="true"></button><button class="pico der" tabindex="-1" aria-hidden="true"></button></div>`;
    caras.push(...$('libro').querySelectorAll<HTMLElement>('.lado'));
    hojas.push(...$('libro').querySelectorAll<SVGSVGElement>('.hoja'));
    svg = hojas[0]!;
    hojas.forEach(wire);
    for (const b of $('libro').querySelectorAll<HTMLElement>('.nueva')) b.onclick = blankPage;
    $('libro').querySelector<HTMLElement>('.pico.izq')!.onclick = () => turn(-1);
    $('libro').querySelector<HTMLElement>('.pico.der')!.onclick = () => turn(1);
    size();
  }
  const v = vista(),
    n = G.pages.length;
  caras.forEach((c, k) => {
    if (paso?.quieto !== k) side(c, v[k]!);
  });
  // El canto crece con las hojas que quedan a cada lado.
  const b = $('libro'),
    a = apertura(n, cur),
    canto = (k: number, s: 1 | -1) =>
      Array.from(
        { length: Math.min(6, k) },
        (_, i) => `${s * (i + 1) * 1.5}px ${i + 1}px 0 ${i % 2 ? '#d9bd80' : '#8a683a'}`,
      );
  b.dataset['lado'] = v[1] === cur ? 'der' : 'izq';
  b.dataset['v'] = v[0] === null ? 'portada' : v[1] === null ? 'contra' : 'abierto';
  b.style.setProperty('--tapa0', tono(G.pages[0]!.paper));
  b.style.setProperty('--tapa1', tono(G.pages[n - 1]!.paper));
  b.style.setProperty('--canto0', [...canto(v[1] === null ? n - 2 : a, -1), '0 0 0 transparent'].join());
  b.style.setProperty(
    '--canto1',
    [...canto(v[0] === null ? n - 2 : Math.ceil((n - 2) / 2) - a + 1, 1), '0 0 0 transparent'].join(),
  );
  $b('ant').disabled = cur === 0;
  $b('sig').disabled = cur === n - 1;
  focusSide();
}
/** Pasa el trabajo al lado donde está la página actual. */
function focusSide(): void {
  const k = Math.max(0, vista().indexOf(cur));
  if (svg !== hojas[k]) for (const g of ['sel', 'guias']) capa(g).innerHTML = '';
  svg = hojas[k]!;
  $('libro').dataset['lado'] = k ? 'der' : 'izq';
  caras.forEach((c, i) => c.classList.toggle('activa', i === k));
  marks();
}
/**
 * Pasa las hojas de una apertura a otra; si están lejos, se ven pasar varias seguidas.
 * Hay que llamarla con «cur» ya cambiado.
 */
function flip(de: number, a: number): void {
  const dir = a > de ? 1 : -1,
    from = dir > 0 ? 1 : 0,
    lejos = Math.abs(a - de),
    n = Math.min(lejos, 7),
    N = G.pages.length,
    ap = Array.from({ length: n + 1 }, (_, i) => Math.round(de + (dir * lejos * i) / n)),
    dura = n > 1 ? 720 : 850,
    pausa = 130,
    todo = dura + (n - 1) * pausa,
    anims: Animation[] = [],
    giran: HTMLElement[] = [];
  let ultima = caras[1 - from]!;
  for (let j = 0; j < n; j++) {
    const hoja = document.createElement('div'),
      [old, next] = [from, 1 - from].map((k) => {
        const c = document.createElement('div');
        c.className = caras[k]!.className;
        c.innerHTML = LADO;
        for (const x of ['width', 'height']) c.querySelector('.hoja')!.setAttribute(x, hojas[k]!.getAttribute(x)!);
        return c;
      }) as unknown as [HTMLElement, HTMLElement];
    // La hoja que se levanta es la que ya se veía, y no una copia
    if (j) side(old, lados(N, ap[j]!)[from]!);
    else trasvasar(caras[from]!, old);
    side(next, lados(N, ap[j + 1]!)[1 - from]!);
    ultima = next;
    hoja.className = 'girando ' + (dir > 0 ? 'der' : 'izq');
    // Al abrir o cerrar el libro, lo que gira es la tapa con su canto
    hoja.classList.toggle(
      'cubierta',
      [old, next].some((c) => c.classList.contains('tapa')),
    );
    if (j) old.classList.remove('activa');
    next.classList.remove('activa');
    for (const c of [old, next]) {
      c.insertAdjacentHTML('beforeend', '<i class="sombra"></i>');
      hoja.append(c);
    }
    next.classList.add('dorso');
    $('libro').append(hoja);
    giran.push(hoja);
    const t = { duration: dura, delay: j * pausa, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' as const };
    // La primera va encima al salir y debajo al caer
    anims.push(
      hoja.animate(
        [
          { transform: 'rotateY(0deg)', zIndex: 2 + n - j },
          { transform: `rotateY(${dir * -180}deg)`, zIndex: 2 + n + j },
        ],
        t,
      ),
    );
    for (const x of hoja.querySelectorAll('.sombra')) x.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], t);
  }
  $('libro').classList.add('gira');
  $('libro').style.setProperty('--pasa', todo + 'ms');
  if (zoom <= 1) $('stage').classList.add('pasando');
  const acabar = () => {
    if (paso?.acabar !== acabar) return;
    paso = null;
    trasvasar(ultima, caras[1 - from]!);
    caras[1 - from]!.classList.remove('dorso');
    for (const x of anims) x.cancel();
    for (const x of giran) x.remove();
    $('libro').classList.remove('gira');
    $('libro').style.removeProperty('--pasa');
    $('stage').classList.remove('pasando');
    draw();
  };
  paso = { quieto: 1 - from, acabar };
  anims.at(-1)!.onfinish = acabar;
}
// Redibuja solo un elemento mientras se edita.
function touch(e: Elemento): void {
  const g = capa('els').querySelector(`[data-id="${e.id}"]`);
  if (!g) return draw();
  const b = body(e, P(), read);
  g.setAttribute('transform', `matrix(${matrix(e, b.o.h).join(' ')})`);
  pinta(g, b.h);
  marks();
}
const AZUL = '#2f6bff';
/** Unidades de página que ocupa un píxel de pantalla. */
const px = () => W / svg.getBoundingClientRect().width;
const esquinas = (m: Matriz, [x0, y0, x1, y1]: Marco4): Marco4 => {
  const q = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ].map(([x, y]) => [m[0] * x! + m[2] * y! + m[4], m[1] * x! + m[3] * y! + m[5]] as const);
  return union(q.map(([x, y]) => [x, y, x, y]));
};
/** Lo que ocupa a la vista. En los textos cuenta la tinta y no la caja, que suele sobrar por un lado. */
function bounds(e: Elemento): Marco4 {
  const o = el(e, (c) => c, read);
  let b: Marco4 = [0, 0, e.w, o.h];
  if (e.t === 'text') {
    const d = o.layers.map((l) => (l.stroke ? '' : l.d)).join('');
    if (d) {
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      t.setAttribute('d', d);
      capa('guias').append(t);
      const r = t.getBBox();
      t.remove();
      b = [r.x, r.y, r.x + r.width, r.y + r.height];
    }
  }
  return esquinas(matrix(e, o.h), b);
}
const frame = (b: Marco4, u: number, dash = false) =>
  `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="none" stroke="${AZUL}" stroke-width="${1.5 * u}"${dash ? ` stroke-dasharray="${5 * u} ${4 * u}"` : ''} pointer-events="none"/>`;
function marks(): void {
  capa('guias').innerHTML = '';
  const e = E();
  if (!e) {
    const b = SEL().map(bounds),
      u = px();
    capa('sel').innerHTML = b.length ? b.map((r) => frame(r, u)).join('') + frame(union(b), u, true) : '';
    return;
  }
  const o = el(e, tintaDe(P()), read),
    u = px(),
    r = 7 * u,
    big = 20 * u,
    a = AZUL,
    h = o.h,
    w = o.w;
  const dot = (k: string, x: number, y: number, c: string) =>
    `<g class="h" data-h="${k}" style="cursor:${c}"><circle cx="${x}" cy="${y}" r="${big}" fill="transparent"/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${a}" stroke-width="${2 * u}"/></g>`;
  const top = e.y > 40 ? -26 * u : h + 26 * u;
  capa('sel').innerHTML =
    `<g transform="matrix(${matrix(e, h).join(' ')})"><rect width="${w}" height="${h}" fill="none" stroke="${a}" stroke-width="${1.5 * u}" stroke-dasharray="${5 * u} ${4 * u}" pointer-events="none"/><path d="M${w / 2} ${top < 0 ? 0 : h}L${w / 2} ${top}" stroke="${a}" stroke-width="${1.5 * u}"/>${dot('rot', w / 2, top, 'grab')}${e.t === 'text' && !e.vert ? dot('w', w, h / 2, 'ew-resize') : ''}${dot('s', w, h, 'nwse-resize')}</g>`;
}
const mini = (p: Pagina) =>
  `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${back(p)}${p.els.map((e) => group(e, p)).join('')}</svg>`;
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Deja un trabajo para cuando el navegador no tenga nada más urgente. */
const ocioso = (f: () => void) =>
  'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(f, 50);
/** Miniaturas por dibujar. Van de una en una, desde la página actual, para no congelar la web al abrir un libro largo. */
const porDibujar = new Map<HTMLElement, { p: Pagina; clave: string }>();
let dibujando = false;
function miniaturas() {
  if (dibujando || !porDibujar.size) return;
  dibujando = true;
  ocioso(() => {
    dibujando = false;
    if (!porDibujar.size) return;
    const lejos = (b: HTMLElement) => Math.abs(Number(b.dataset['p']) - cur),
      b = [...porDibujar.keys()].reduce((a, c) => (lejos(c) < lejos(a) ? c : a)),
      { p, clave } = porDibujar.get(b)!;
    porDibujar.delete(b);
    b.innerHTML = mini(p);
    puesto.set(b, clave);
    miniaturas();
  });
}
let st = 0,
  arrastrando = false; // con una miniatura en el aire no se rehace la tira
const strip = (now = false) => {
  clearTimeout(st);
  st = window.setTimeout(
    () => {
      if (arrastrando) return strip();
      const t = $('strip'),
        hay = new Map([...t.querySelectorAll<HTMLElement>('[data-p]')].map((b) => [b.dataset['id'], b])),
        fin = t.querySelector('.plus'),
        // Todo lo que decide el dibujo de una miniatura, además de la propia página
        comun = [tanda, G.pages[0]!.paper, read].join();
      porDibujar.clear();
      G.pages.forEach((p, i) => {
        const b = hay.get(p.id) ?? document.createElement('button'),
          n = nombre(G.pages, i);
        hay.delete(p.id);
        b.dataset['p'] = String(i);
        b.dataset['id'] = p.id;
        b.className = !esTapa(G.pages, i) && i % 2 && i < G.pages.length - 2 ? 'par' : '';
        b.title = n;
        b.setAttribute('aria-label', n);
        if (i === cur) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
        const clave = JSON.stringify([comun, tapaDe(p), p]);
        b.style.background = tono(p.paper);
        if (puesto.get(b) !== clave) porDibujar.set(b, { p, clave });
        if (t.children[i] !== b) t.insertBefore(b, t.children[i] ?? null);
      });
      for (const b of hay.values()) b.remove();
      if (!fin)
        t.insertAdjacentHTML(
          'beforeend',
          '<button class="plus" id="padd" aria-label="Añadir página" title="Añadir página">+</button>',
        );
      t.querySelector('[aria-current]')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: quieto() ? 'auto' : 'smooth',
      });
      miniaturas();
    },
    now ? 0 : 350,
  );
};
const estrecho = matchMedia('(max-width: 640px)'),
  movil = () => estrecho.matches;
function size() {
  if (!svg) return;
  const s = $('stage'),
    cs = getComputedStyle(s),
    aw = s.clientWidth - 2 * parseFloat(cs.paddingLeft),
    ah = s.clientHeight - 2 * parseFloat(cs.paddingTop),
    // En píxeles enteros, para que la hoja que gira caiga justo donde estaba
    w = Math.round(Math.max(90, Math.min(movil() ? aw : aw / 2, (ah * W) / H)) * (movil() ? 1 : 0.95) * zoom),
    h = Math.round((w * H) / W);
  s.classList.toggle('cerca', zoom > 1);
  for (const x of hojas) {
    x.setAttribute('width', String(w));
    x.setAttribute('height', String(h));
  }
  $('libro').style.margin = `${(s.clientHeight - h) % 2}px 0 0 ${s.clientWidth % 2}px`;
  marks();
}
new ResizeObserver(size).observe($('stage'));

/* ---------- Historial ---------- */
const snap = () => JSON.stringify([G.pages, G.title]);
function commit() {
  const s = snap();
  if (s === last) return;
  undo.push(last);
  if (undo.length > 80) undo.shift();
  redo = [];
  last = s;
  save();
  strip();
  hist();
}
const hist = () => {
  $b('undo').disabled = !undo.length;
  $b('redo').disabled = !redo.length;
};
function travel(a: string[], b: string[]) {
  if (!a.length) return;
  b.push(last);
  last = a.pop()!;
  [G.pages, G.title] = JSON.parse(last) as [Pagina[], string];
  paso?.acabar();
  cur = Math.min(cur, G.pages.length - 1);
  abierta = apertura(G.pages.length, cur);
  sels = SEL().map((e) => e.id);
  $i('titulo').value = G.title;
  draw();
  strip(true);
  panel();
  save();
  hist();
}

/* ---------- Panel ---------- */
const opts = (o: Record<string, string>, v?: string | number) =>
  Object.entries(o)
    .map(([k, n]) => `<option value="${esc(k)}"${k === String(v ?? '') ? ' selected' : ''}>${esc(n)}</option>`)
    .join('');
type Grupos = Record<string, Record<string, string>>;
const symOpts = (v: string) => {
  const g: Grupos = {};
  for (const k of ELEMENTOS) (g[SYM[k]!.group] ??= {})[k] = SYM[k]!.name;
  return Object.entries(g)
    .map(([n, o]) => `<optgroup label="${esc(n)}">${opts(o, v)}</optgroup>`)
    .join('');
};
const RUEDA = 'conic-gradient(#c8432b,#e2a13a,#7f9a4b,#3f8f88,#6a62a8,#c8432b)';
const ESPECIALES = new Set([ORIGINAL, DEL_SIMBOLO, 'igual', 'marco', '']);
const TINTEROS: Record<string, string> = {
  [LIBRO]: 'El del cuero',
  tinta: 'Tinta',
  sangre: 'Sangre',
  lapis: 'Lapislázuli',
  oro: 'Oro',
  verde: 'Verde',
  sepia: 'Sepia',
};
const nombreColor = (c: string) => {
  if (METALES[c]) return METALES[c].name;
  if (TINTEROS[c]) return TINTEROS[c];
  for (const id of ELEMENTOS) {
    const i = PALETA[id]!.indexOf(c);
    if (i >= 0) return `${SYM[id]!.name}, ${i ? 'secundario' : 'primario'}`;
  }
  return 'Color propio ' + c;
};
/** Colores que se ven en el libro: primero los de las letras, después los de dibujos y marcos. */
function coloresDelLibro(): Set<string> {
  const letras: string[] = [],
    resto: string[] = [];
  for (const p of G.pages) {
    for (const e of p.els) {
      if (e.t === 'img') continue;
      if (e.t === 'text') {
        letras.push(e.color);
        if (e.cap) letras.push(e.capColor);
        if (e.ul && !e.vert) letras.push(e.ulColor);
        if (e.tr && !e.vert) letras.push(e.trColor);
        resto.push(...(e.marcas ?? []).map((m) => m.color));
      } else if (e.t === 'key') letras.push(e.color, e.color2);
      else if (e.t === 'sym') resto.push(...(e.color === ORIGINAL ? (PALETA[e.sym] ?? []) : [e.color]));
      else {
        const D = destino(e),
          propios = PALETA[D.center] ?? PALETA[D.node] ?? [];
        [e.color, e.color2].forEach((c, i) => resto.push(c === DEL_SIMBOLO ? (propios[i] ?? '') : c));
      }
    }
    const m = MARCO[p.border];
    if (m) resto.push(p.bcolor === 'marco' ? m[0] : p.bcolor, p.bcolor2 === 'marco' ? m[1] : p.bcolor2);
  }
  return new Set([...letras, ...resto].filter((c) => !ESPECIALES.has(c)));
}
// Los colores usados guardan su sitio mientras se edita, y los tres últimos que se dejan de usar siguen a mano.
let aMano: string[] = [],
  aManoDe = '';
function coloresAMano(): string[] {
  const usados = coloresDelLibro();
  if (aManoDe !== G.id) {
    aMano = [];
    aManoDe = G.id;
  }
  aMano = [...new Set([...aMano, ...usados])];
  const sueltos = aMano.filter((c) => !usados.has(c)).slice(-3);
  return (aMano = aMano.filter((c) => usados.has(c) || sueltos.includes(c)));
}
// Cada color enseña a la vista los que ya usa el libro; el resto está en una paleta plegable.
let openPalette = '';
const swatches = (k: string, l: string, v: string, n: Record<string, string>, special: Record<string, string> = {}) => {
  const i = tintaDe(P()),
    cuero = k === 'p.cuero',
    tapa = esTapa(G.pages, cur) && k !== 'marca',
    tinta = (c: string) => special[c] ?? (cuero ? c : c === ORIGINAL || c === DEL_SIMBOLO ? RUEDA : i(c)),
    show = (c: string) => muestraDe(tinta(c)),
    own = v !== '' && !(v in n),
    boton = (c: string, name: string, id = '') =>
      `<button type="button"${id && ` id="${id}"`} data-col="${k}" data-v="${c}" style="--c:${show(c)}" aria-label="${name}" title="${name}" aria-pressed="${c === v}"></button>`;
  const mano = cuero
    ? [...Object.keys(CUEROS), v]
    : k === 'marca'
      ? [...Object.keys(n).slice(0, 6), ...coloresAMano().filter((c) => c in n || c.startsWith('#'))]
      : tapa
        ? [...Object.keys(METALES), ...(v && !ESPECIALES.has(v) ? [v] : [])]
        : [LIBRO, ...coloresAMano()];
  // Los valores propios de este campo, como «Colores originales», van delante
  const fila = [
      ...new Set([...Object.keys(n).filter((c) => ESPECIALES.has(c) && (!tapa || c !== 'marco' || c === v)), ...mano]),
    ],
    vistos = new Set<string>(),
    usados = fila.filter((c) => {
      // Dos colores que en este papel se ven iguales ocupan un solo sitio
      const s = ESPECIALES.has(c) ? c : show(c);
      if (c !== v && (vistos.has(s) || (!ESPECIALES.has(c) && !ESPECIALES.has(v) && v && s === show(v)))) return false;
      vistos.add(s);
      return true;
    });
  return `<div class="tinte" role="group" aria-labelledby="t-${k}"><span id="t-${k}">${l}</span><div class="cols">${usados
    .map((c, j) => boton(c, n[c] ?? nombreColor(c), `u-${k}-${j}`))
    .join(
      '',
    )}</div><details class="pal" data-pal="${k}"${openPalette === k ? ' open' : ''}><summary id="pal-${k}">Más colores<i style="--c:${RUEDA}"></i></summary><div class="cols">${Object.entries(
    n,
  )
    .map(([c, name]) => boton(c, name))
    .join(
      '',
    )}</div><label class="own">Otro color<input type="color" id="f-${k}" data-k="${k}" value="${/^#/.test(tinta(v)) ? tinta(v) : '#7a3b2e'}"${own ? ' data-on' : ''}></label></details></div>`;
};
/** Cueros: blanco, negro y los 13 elementos en orden cromático. El gris, que no tiene tono, cierra la fila. */
const CUEROS: Record<string, string> = {
  '#ece6d8': 'Blanco',
  '#1b181c': 'Negro',
  [CUERO0]: 'Fuego',
  '#c8581a': 'Magma',
  '#a0804c': 'Tierra',
  '#e2b563': 'Luz',
  '#61673e': 'Naturaleza',
  '#7f8c74': 'Viento',
  '#2f5b5d': 'Agua',
  '#7d93a6': 'Hielo',
  '#50669f': 'Rayo',
  '#453b7c': 'Celestial',
  '#7b5a92': 'Místico',
  '#765861': 'Sombra',
  '#8a847e': 'Neutral',
};
// El cuero enseña su color tal cual, sin el ajuste que llevan las tintas.
const ASIS = Object.fromEntries(Object.keys(CUEROS).map((c) => [c, c]));
const metalicos = () => Object.fromEntries(Object.entries(METALES).map(([k, m]) => [k, m.name]));
const F = {
  range: (k: string, l: string, v: number, a: number, b: number, s = 1, u = '') =>
    `<label>${l}<output id="o-${k}">${+(+v).toFixed(2)}${u}</output><input type="range" id="f-${k}" data-k="${k}" data-u="${u}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`,
  sel: (k: string, l: string, h: string) => `<label>${l}<select id="f-${k}" data-k="${k}">${h}</select></label>`,
  txt: (k: string, l: string, v: string) => `<label>${l}<input id="f-${k}" data-k="${k}" value="${esc(v)}"></label>`,
  /** Alfabeto en uso, con una muestra; al pulsarlo se abre el selector. */
  lang: (k: string, l: string, v: string) =>
    `<div class="campo"><span id="l-${k}">${l}</span><button type="button" class="idi" id="f-${k}" data-lang="${k}" aria-describedby="l-${k}">${trozo(v, 'conjuro')}<span>${alfabeto(v).name}</span></button></div>`,
  chk: (k: string, l: string, v: number) =>
    `<label class="chk"><input type="checkbox" id="f-${k}" data-k="${k}"${v ? ' checked' : ''}>${l}</label>`,
  /** first: opción especial que va delante, como [valor, nombre, color que enseña]. */
  col: (k: string, l: string, v: string, first?: [string, string, string]) =>
    swatches(
      k,
      l,
      v,
      {
        ...(first && { [first[0]]: first[1] }),
        ...(esTapa(G.pages, cur) ? metalicos() : TINTEROS),
        ...Object.fromEntries(
          ([0, 1] as const).flatMap((i) =>
            ELEMENTOS.map((id) => [PALETA[id]![i], `${SYM[id]!.name}, ${i ? 'secundario' : 'primario'}`]),
          ),
        ),
      },
      first && { [first[0]]: first[2] },
    ),
  /** Colores de los elementos: which 0 da los primarios y 1 los secundarios. */
  elem: (k: string, l: string, v: string, which: 0 | 1) =>
    swatches(k, l, v, {
      [DEL_SIMBOLO]: 'Los de su símbolo',
      ...Object.fromEntries(ELEMENTOS.map((id) => [PALETA[id]![which], SYM[id]!.name])),
      tinta: 'Tinta',
      ...(esTapa(G.pages, cur) ? metalicos() : { [LIBRO]: TINTEROS[LIBRO]!, oro: 'Oro' }),
    }),
};
const symIcon = (id: string) => `<img src="${SYM[id]!.mini}" alt="" loading="lazy" decoding="async">`;
const circIcon = () => {
  const o = el(
    C(0, 0, 200, { id: 'icono', outer: 'fuego y ceniza', inner: 'dragon', lang: G.lang, lw: 1.6 }),
    inkFor('pergamino'),
  );
  return `<svg viewBox="-14 -14 228 228" aria-hidden="true">${paths(o.layers)}</svg>`;
};
const icons: Record<string, string> = {};
/** Cada botón de escritura enseña un trozo de lo que añade. */
const MUESTRAS: Record<string, () => Elemento> = {
  texto: () => T(0, 0, 900, 40, G.lang, 'conjuro', { cap: 1 }),
  runas: () => T(0, 0, 900, 40, variante(G.lang), 'rey', { color: LIBRO }),
  col: () => T(0, 0, 250, 40, variante(G.lang), 'ala\nsol\nrey\nmar\nluz', { vert: 1, cap: 1 }),
  titulo: () => T(0, 0, 900, 40, 'gotica', 'Grimorio', { wob: 0, cap: 1 }),
  nota: () => T(0, 0, 900, 40, 'mano', '¡Ojo al dragón!', { color: 'lapis' }),
  key: () => T(0, 0, 900, 40, G.lang, 'abcd', { tr: 1 }),
};
const svgFit = (e: Elemento) =>
  `<svg data-fit aria-hidden="true">${paths(el({ ...e, id: 'muestra' }, inkFor('pergamino')).layers)}</svg>`;
const muestra = (k: string) => svgFit(MUESTRAS[k]!());
/** Una palabra escrita en un alfabeto. */
const trozo = (lang: string, text: string) =>
  `<span class="trozo" data-l="${lang}" data-t="${esc(text)}">${svgFit(T(0, 0, 4000, 40, lang, text, { wob: 0 }))}</span>`;
let llegada = 0;
// Han llegado letras que faltaban: se rehace lo que se pintó sin ellas. Si llegan varias seguidas, una sola vez.
alLlegar(() => {
  clearTimeout(llegada);
  llegada = window.setTimeout(() => {
    for (const k of Object.keys(icons)) delete icons[k];
    sello = '';
    for (const s of document.querySelectorAll<HTMLElement>('.trozo')) {
      s.outerHTML = trozo(s.dataset['l']!, s.dataset['t']!);
    }
    fit(document.body);
    refresh();
    // Las muestras de «Añadir» también llevan letras; si no han cambiado, panel() no hace nada
    if (G && $('inicio').hidden && tab === 'add') panel();
  }, 30);
});
/** Ajusta cada muestra a lo que ocupa su dibujo. */
const fit = (en: Element = $('panel')) => {
  for (const s of en.querySelectorAll<SVGSVGElement>('[data-fit]')) {
    const b = s.getBBox();
    if (!b.width) continue;
    s.setAttribute('viewBox', `${b.x - 2} ${b.y - 2} ${b.width + 4} ${b.height + 4}`);
  }
};
let sello = '';
/** El círculo dorado de la mesa sale del título del grimorio, como cualquier otro círculo. */
const seal = () => {
  if (sello === G.title + G.lang && $('sello').innerHTML) return;
  sello = G.title + G.lang;
  const o = el(
    C(0, 0, 600, {
      id: 'sello',
      outer: G.title || 'grimorio',
      inner: G.title || 'grimorio',
      lang: G.lang,
      lw: 0.8,
    }),
    () => '#e6bb68',
  );
  $('sello').innerHTML = `<svg viewBox="0 0 600 600">${paths(o.layers.filter((l) => !l.img))}</svg>`;
};
const symGrid = () => {
  const g: Record<string, string[]> = {},
    n = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase(),
    f = n(q);
  for (const k of ELEMENTOS) {
    const s = SYM[k]!;
    if (n(s.name + ' ' + s.group).includes(f)) (g[s.group] ??= []).push(k);
  }
  return (
    Object.entries(g)
      .map(
        ([t, ks]) =>
          `<h3>${t}</h3><div class="syms">${ks.map((k) => `<button data-sym="${k}" title="${SYM[k]!.name}" aria-label="${SYM[k]!.name}">${symIcon(k)}<span>${SYM[k]!.name}</span></button>`).join('')}</div>`,
      )
      .join('') || '<p class="note">Ningún símbolo con ese nombre.</p>'
  );
};
const NAMES: Record<Elemento['t'], string> = {
  text: 'Texto',
  sym: 'Símbolo',
  circle: 'Círculo mágico',
  img: 'Dibujo',
  key: 'Tabla del alfabeto',
};
const label = (e: Elemento) =>
  e.t === 'text'
    ? e.text.replace(/\n/g, ' ') || 'Texto vacío'
    : e.t === 'sym'
      ? SYM[e.sym]!.name
      : e.t === 'circle'
        ? 'Círculo: ' + (e.outer || 'sin texto')
        : NAMES[e.t];

// Cada icono: una línea guía y dos barras. Los verticales son los mismos girados.
const ICONOS: [accion: string, nombre: string, dibujo: string, girado: boolean][] = [
  ['a:0:0', 'Alinear a la izquierda', 'M4 3V21M8 8H20M8 16H15', false],
  ['a:0:0.5', 'Centrar a lo ancho', 'M12 3V21M5 8H19M8 16H16', false],
  ['a:0:1', 'Alinear a la derecha', 'M20 3V21M4 8H16M9 16H16', false],
  ['a:1:0', 'Alinear arriba', 'M4 3V21M8 8H20M8 16H15', true],
  ['a:1:0.5', 'Centrar a lo alto', 'M12 3V21M5 8H19M8 16H16', true],
  ['a:1:1', 'Alinear abajo', 'M20 3V21M4 8H16M9 16H16', true],
];
const alignBox = (n: number) =>
  `<h3>${n > 1 ? 'Alinear' : 'Alinear en la página'}</h3>` +
  (n > 1
    ? F.sel(
        'ref',
        'Respecto a',
        opts({ sel: 'Lo seleccionado', pagina: 'La página, cada uno', conjunto: 'La página, todo junto' }, ref),
      )
    : '') +
  `<div class="ali">${ICONOS.map(
    ([a, t, d, v]) =>
      `<button data-ali="${a}" aria-label="${t}" title="${t}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"${v ? ' transform="matrix(0 1 1 0 0 0)"' : ''}/></svg></button>`,
  ).join('')}</div>` +
  (n > 1
    ? `<h3>Repartir con el mismo hueco</h3><div class="two dis"><button data-ali="d:0"${canSpread(n) ? '' : ' disabled'}>A lo ancho</button><button data-ali="d:1"${canSpread(n) ? '' : ' disabled'}>A lo alto</button></div>` +
      (canSpread(n) ? '' : '<p class="note">Selecciona tres o más para repartirlos.</p>')
    : '');
// Entre dos cosas no hay nada que repartir, salvo que se lleven a los márgenes de la página.
const canSpread = (n: number) => n > 2 || (n === 2 && ref === 'pagina');
/** Lo último que se copió, en el mismo formato que va al portapapeles. */
let porta = '';
const pickBox = () =>
  `<h2>Seleccionar varios</h2><div class="two"><button data-act="varios" aria-pressed="${varios}">Elegir tocando</button><button data-act="todo"${P().els.length ? '' : ' disabled'}>Seleccionar todo</button></div><p class="note">${varios ? 'Toca cada elemento para añadirlo o quitarlo.' : 'Con ratón: Mayús y clic, o arrastra un recuadro desde un hueco vacío.'}</p>${porta ? '<button data-act="pegar">Pegar lo copiado</button>' : ''}`;
/** La página sin el margen que ocupan los marcos. */
const margenes = (): Marco4 => {
  const t = tapaDe(P()),
    [x, w] = util(t),
    m = t ? 48 : 64;
  return [x + m, 64, x + w - m, H - 64];
};
function align(a: string): void {
  const [k, eje, s] = a.split(':'),
    x = +eje! as Eje,
    es = SEL(),
    cajas = es.map(bounds),
    r = es.length > 1 ? ref : 'pagina',
    d = k === 'd' ? distribuir(cajas, x, r, margenes()) : alinear(cajas, x, +s! as Sitio, r, margenes());
  es.forEach((e, i) => {
    e[x ? 'y' : 'x'] += d[i]!;
  });
  draw();
  commit();
}

const VIEWS: Record<Vista, () => string> = {
  add: () => `<h2>Escritura</h2>${F.lang('g.lang', 'Idioma de lo que añadas', G.lang)}<div class="esc">${[
    ['texto', 'Texto'],
    ['runas', 'Runas grandes'],
    ['col', 'Columna vertical'],
    ['titulo', 'Título gótico'],
    ['nota', 'Nota a mano'],
    ['key', 'Tabla del alfabeto'],
  ]
    .map(([k, n]) => `<button data-add="${k}">${muestra(k!)}${n}</button>`)
    .join('')}</div>
      <h2>Círculos mágicos</h2><div class="circ propio"><button data-circ="1">${(icons[G.lang] ??= circIcon())}Círculo ${esc(alfabeto(G.lang).group.toLowerCase())}</button></div><p class="note">Cada idioma tiene su propia forma, y lo que escribas en el círculo cambia los detalles.</p>
      <h2>Símbolos</h2><input id="buscar" type="search" placeholder="Buscar: fuego, rayo, sombra…" aria-label="Buscar símbolo" value="${esc(q)}"><div id="symgrid">${symGrid()}</div>
      ${selloBox()}
      <h2>Tus dibujos</h2><button data-act="img">Subir una imagen</button><p class="note">Los dibujos con fondo blanco se funden con el pergamino.</p>`,
  edit: () => {
    const e = E(),
      n = SEL().length;
    if (n > 1)
      return (
        `<h2>${n} elementos seleccionados</h2>${colorDeVarios()}${tintaBox(SEL()[0]!, 'v.')}${alignBox(n)}<p class="note">Arrastra uno y se mueven todos.</p>` +
        `<div class="two"><button data-act="up">Traer delante</button><button data-act="down">Llevar detrás</button><button data-act="copiar">Copiar</button><button data-act="cortar">Cortar</button><button data-act="dup">Duplicar</button><button data-act="del">Eliminar</button></div>${pickBox()}`
      );
    if (!e)
      return `${pickBox()}<h2>Elementos de la página</h2>${
        P().els.length
          ? `<div class="lay">${[...P().els]
              .reverse()
              .map((x) => `<button data-pick="${x.id}">${esc(label(x).slice(0, 60))}</button>`)
              .join('')}</div>`
          : '<p class="note">Esta página está vacía. Añade un texto, un círculo o un símbolo.</p>'
      }`;
    let h = `<h2>${esSello(e) ? 'Sello arcano' : NAMES[e.t]}</h2>`;
    if (e.t === 'text')
      h +=
        `<label>Escribe en español<textarea id="f-text" data-k="text">${esc(e.text)}</textarea></label>` +
        marcasBox(e) +
        F.col('color', 'Color de la letra', e.color) +
        F.lang('lang', 'Idioma', e.lang) +
        F.range('size', 'Tamaño', e.size, 8, 110) +
        F.sel(
          'cap',
          'Iniciales grandes',
          opts({ 0: 'Ninguna', 1: 'Solo la primera', 2: 'En cada párrafo' }, e.cap || 0),
        ) +
        (e.cap ? F.col('capColor', 'Color de la inicial', e.capColor) : '') +
        (e.ul && !e.vert ? F.col('ulColor', 'Color del subrayado', e.ulColor) : '') +
        (e.tr && !e.vert
          ? F.col('trColor', 'Color de la traducción', e.trColor, ['igual', 'Como la letra', tintaDe(P())(e.color)])
          : '') +
        (e.vert
          ? ''
          : F.sel('align', 'Alineación', opts({ left: 'Izquierda', center: 'Centro', right: 'Derecha' }, e.align))) +
        F.range('lh', 'Interlineado', e.lh, 0.9, 2.6, 0.05) +
        F.chk('vert', 'En columna vertical', e.vert) +
        (e.vert
          ? ''
          : F.chk('tr', 'Traducción pequeña debajo', e.tr) +
            F.chk('ul', 'Subrayado', e.ul) +
            F.chk('wob', 'Pulso de escribano', e.wob));
    if (esSello(e))
      h +=
        '<p class="note">Hace oficial el libro. Va siempre en la primera página, donde puedes moverlo y girarlo.</p>' +
        F.range('w', 'Tamaño', Math.round(e.w), 80, 400);
    else if (e.t === 'sym')
      h +=
        F.sel('sym', 'Símbolo', symOpts(e.sym)) +
        F.range('w', 'Tamaño', Math.round(e.w), 12, 290) +
        F.col('color', 'Color', e.color, [ORIGINAL, 'Colores originales', RUEDA]);
    if (e.t === 'circle')
      h +=
        F.txt('outer', 'Texto exterior', e.outer) +
        F.txt('inner', 'Texto interior', e.inner) +
        F.chk('auto', 'El texto decide el dibujo', e.auto) +
        (e.auto ? `<p class="note" id="dice">${loQueDice(e)}</p>` : '') +
        '<button data-act="seed" style="width:100%;margin-bottom:12px">Otra versión con el mismo texto</button>' +
        F.lang('lang', 'Idioma', e.lang) +
        (e.auto ? '' : F.sel('node', 'Símbolo alrededor', opts({ '': 'Ninguno' }, e.node) + symOpts(e.node))) +
        (e.auto
          ? ''
          : F.sel(
              'center',
              'Centro',
              opts({ '': 'Vacío', letra: 'Primera letra del texto' }, e.center) + symOpts(e.center),
            )) +
        F.chk('full', 'Elementos con sus colores', e.full) +
        F.range('w', 'Tamaño', Math.round(e.w), 80, 590) +
        F.range('lw', 'Grosor', e.lw, 0.4, 4, 0.1) +
        F.elem('color', 'Color primario', e.color, 0) +
        F.elem('color2', 'Color secundario', e.color2, 1);
    if (e.t === 'key')
      h +=
        F.lang('lang', 'Idioma', e.lang) +
        F.range('w', 'Tamaño', Math.round(e.w), 150, 540) +
        F.col('color', 'Color de las runas', e.color) +
        F.col('color2', 'Color de las letras', e.color2);
    if (e.t === 'img') h += F.chk('mul', 'Fundir con el papel', e.mul);
    return (
      h +
      tintaBox(e) +
      F.range('rot', 'Giro', Math.round(e.rot), -180, 180, 1, '°') +
      alignBox(1) +
      `<div class="two"><button data-act="up">Traer delante</button><button data-act="down">Llevar detrás</button>${esSello(e) ? '' : '<button data-act="copiar">Copiar</button><button data-act="cortar">Cortar</button><button data-act="dup">Duplicar</button>'}<button data-act="del">Eliminar</button></div>` +
      pickBox()
    );
  },
  page: () => {
    const p = P(),
      tapa = esTapa(G.pages, cur),
      cuero = p.paper.startsWith(CUERO) ? p.paper.slice(CUERO.length) : '';
    return (
      `<h2>${tapa ? nombre(G.pages, cur) : `Página ${cur} de ${G.pages.length - 2}`}</h2>` +
      F.sel(
        'p.paper',
        tapa ? 'Material' : 'Papel',
        opts(
          { cuero: 'Cuero', ...Object.fromEntries(Object.entries(TIPOS).map(([k, t]) => [k, t.name])) },
          cuero ? 'cuero' : p.paper,
        ),
      ) +
      (cuero ? swatches('p.cuero', 'Color del cuero', cuero, CUEROS, { ...ASIS, [cuero]: cuero }) : '') +
      F.sel('p.border', 'Marco', opts(BORDERS, p.border)) +
      (MARCO[p.border]
        ? F.col('p.bcolor', 'Color del marco', p.bcolor, [
            'marco',
            'El propio del marco',
            tintaDe(p)(MARCO[p.border]![0]),
          ]) +
          F.col('p.bcolor2', 'Color de los remates', p.bcolor2, [
            'marco',
            'El propio del marco',
            tintaDe(p)(MARCO[p.border]![1]),
          ])
        : '') +
      (p.border === 'runas'
        ? F.txt('p.bphrase', 'Frase del marco', p.bphrase) + F.lang('p.blang', 'Idioma del marco', p.blang)
        : '') +
      (tapa
        ? `<button data-act="tapas" style="width:100%">Igualar ${cur ? 'la portada' : 'la contraportada'} a esta</button><p class="note">Copia el material, el marco y sus colores. Los textos y dibujos no cambian.</p>`
        : `<div class="two"><button data-act="pleft"${cur > 1 ? '' : ' disabled'}>Mover atrás</button><button data-act="pright"${cur < G.pages.length - 2 ? '' : ' disabled'}>Mover adelante</button><button data-act="pdup">Duplicar</button><button data-act="pdel"${G.pages.length > 3 ? '' : ' disabled'}>Eliminar página</button></div>`) +
      selloBox() +
      `<h2>Añadir página</h2><div class="two">${Object.entries(PAGES)
        .map(([k, [n]]) => `<button data-page="${k}">${n}</button>`)
        .join('')}</div>`
    );
  },
  mesa: () =>
    `<h2>Mesa</h2><div class="mesas">${Object.entries(MESAS)
      .map(
        ([k, n]) =>
          `<button data-mesa="${k}" aria-pressed="${k === (G.mesa || 'cuero')}"><i class="m-${k}" data-pinta="${k}"></i>${n}</button>`,
      )
      .join('')}</div><p class="note">Cada libro recuerda su mesa.</p>`,
};
/** Opacidad y desgaste, para uno o para todo lo seleccionado. */
const tintaBox = (e: Elemento, pre = '') =>
  F.range(pre + 'op', 'Opacidad', Math.round((e.op ?? 1) * 100), 5, 100, 1, ' %') +
  F.chk(pre + 'viejo', 'Tinta gastada por los años', e.viejo ?? 0) +
  (e.viejo ? F.range(pre + 'gasto', 'Cuánto se ha borrado', Math.round((e.gasto ?? 0.4) * 100), 10, 90, 1, ' %') : '');
/** Cuenta qué elemento ha encontrado un círculo en su texto. */
const loQueDice = (e: ElCirculo) => {
  const [a, b] = elementosDe(llano(e.outer + ' . ' + e.inner));
  return a
    ? `Elemento que veo en el texto: <b>${SYM[a]!.name}</b>${b ? `, con algo de ${SYM[b]!.name.toLowerCase()}` : ''}.`
    : 'No veo ningún elemento en el texto, así que el dibujo sale de sus letras. Prueba con palabras como fuego, naturaleza u oscuridad.';
};

/* Palabras marcadas con rotulador o lápiz */
const FLUOR: Record<string, string> = {
  '#fff04a': 'Amarillo',
  '#9dff6e': 'Verde',
  '#6fe6ff': 'Azul',
  '#ff8ccb': 'Rosa',
  '#ffb84d': 'Naranja',
  '#cfa8ff': 'Lila',
};
const LAPIZ: Record<string, string> = { sangre: 'Rojo', ...TINTEROS };
const TRAZOS: Record<Marcado['k'], string> = {
  fluor: 'Fluorescente',
  sub: 'Raya',
  caja: 'Recuadro',
  circulo: 'Círculo',
};
let trazo: Marcado['k'] = 'fluor',
  elegido = false; // se ha tocado el cuadro de texto, así que el cursor dice algo
/** Trozo elegido en el cuadro de texto; con el cursor suelto, la palabra donde está. */
function trozoElegido(): [number, number] | null {
  const f = document.getElementById('f-text') as HTMLTextAreaElement | null;
  if (!f || !elegido) return null;
  let a = f.selectionStart,
    b = f.selectionEnd;
  if (a === b) {
    while (a > 0 && !/\s/.test(f.value[a - 1]!)) a--;
    while (b < f.value.length && !/\s/.test(f.value[b]!)) b++;
  }
  while (a < b && /\s/.test(f.value[a]!)) a++;
  while (b > a && /\s/.test(f.value[b - 1]!)) b--;
  return a < b ? [a, b] : null;
}
const queMarco = () => {
  const t = trozoElegido(),
    f = document.getElementById('f-text') as HTMLTextAreaElement | null;
  if (!t || !f) return 'Toca una palabra del texto, o selecciona varias, y elige un color.';
  const p = f.value.slice(...t).replace(/\s+/g, ' ');
  return `Se marcará «${esc(p.length > 34 ? p.slice(0, 32) + '…' : p)}».`;
};
const marcasBox = (e: ElTexto) =>
  `<h3>Subrayar palabras</h3><div class="trazos">${Object.entries(TRAZOS)
    .map(
      ([k, n]) => `<button data-trazo="${k}" aria-pressed="${k === trazo}"><span class="t-${k}">${n}</span></button>`,
    )
    .join('')}</div><p class="note" id="que">${queMarco()}</p>` +
  swatches('marca', 'Color para marcar', '', trazo === 'fluor' ? { ...FLUOR, ...LAPIZ } : { ...LAPIZ, ...FLUOR }) +
  (e.marcas?.length
    ? '<div class="two quitar"><button data-act="borra">Quitar de lo elegido</button><button data-act="borratodo">Quitar todo</button></div>'
    : '');
/** Quita un trozo de las marcas; si se dice un trazo, solo de las de ese trazo. */
const sinMarca = (ms: Marcado[], a: number, b: number, k?: Marcado['k']) =>
  ms.flatMap((m) =>
    (k && m.k !== k) || m.b <= a || m.a >= b
      ? [m]
      : [
          { ...m, b: a },
          { ...m, a: b },
        ].filter((x) => x.a < x.b),
  );
function marcar(color: string) {
  const e = E(),
    t = trozoElegido();
  if (e?.t !== 'text') return;
  if (!t) return toast('Primero toca la palabra en el cuadro de texto.');
  e.marcas = [...sinMarca(e.marcas ?? [], ...t, trazo), { a: t[0], b: t[1], k: trazo, color }];
  touch(e);
  commit();
  panel();
}
/** Al escribir, las marcas siguen a sus palabras. */
function correr(e: ElTexto, nuevoTexto: string) {
  if (!e.marcas?.length) return;
  const v = e.text;
  let p = 0,
    f = v.length;
  while (p < v.length && p < nuevoTexto.length && v[p] === nuevoTexto[p]) p++;
  const d = nuevoTexto.length - v.length;
  while (f > p && f + d > p && v[f - 1] === nuevoTexto[f + d - 1]) f--;
  e.marcas = e.marcas
    .map((m) => ({
      ...m,
      a: m.a >= f ? m.a + d : Math.min(m.a, p),
      b: m.b <= p ? m.b : m.b >= f ? m.b + d : p,
    }))
    .filter((m) => m.a < m.b);
}
for (const t of ['focusin', 'select', 'keyup', 'pointerup', 'input'])
  $('panel').addEventListener(t, (ev) => {
    if ((ev.target as Element).id !== 'f-text') return;
    elegido = true;
    requestAnimationFrame(() => {
      const q = document.getElementById('que');
      if (q) q.innerHTML = queMarco();
    });
  });

/* La mesa */
function ponerMesa(id: string | undefined) {
  const k = id && id in MESAS ? id : 'cuero';
  void pintarMesa(k).then((u) => {
    document.body.dataset['mesa'] = k;
    document.body.style.setProperty('--mesa', u ? `url(${u})` : 'none');
  });
}
/** Pinta las muestras de una en una, para no parar la página. */
async function muestrasDeMesa() {
  for (const i of $('panel').querySelectorAll<HTMLElement>('[data-pinta]')) {
    await new Promise((ok) => setTimeout(ok, 20));
    const u = await pintarMesa(i.dataset['pinta']!);
    if (u) i.style.backgroundImage = `url(${u})`;
  }
}
const letras = () => P().els.filter((e) => sels.includes(e.id) && (e.t === 'text' || e.t === 'key'));
/** Con varias cosas elegidas, un solo color para todas sus letras. */
function colorDeVarios(): string {
  const l = letras();
  if (!l.length) return '';
  const c = l[0]!.color;
  return F.col('varios', 'Color de las letras', l.every((e) => e.color === c) ? c : '');
}
function tintar(c: string) {
  for (const e of letras()) {
    e.color = c;
    touch(e);
  }
}
function panel(t?: Vista): void {
  if (t) tab = t;
  for (const k of ['add', 'edit', 'page', 'mesa'] as const)
    $('tab-' + k).setAttribute('aria-selected', String(k === tab));
  const keep = document.activeElement?.id,
    y = $('panel').scrollTop,
    same = $('panel').dataset['v'] === tab + sels;
  const caja = document.getElementById('f-text') as HTMLTextAreaElement | null,
    cursor = same && caja ? ([caja.selectionStart, caja.selectionEnd] as const) : null;
  if (!same) elegido = false;
  const h = VIEWS[tab]();
  // Al pasar de página, «Añadir» y «Mesa» siguen igual
  if (same && (tab === 'add' || tab === 'mesa') && puesto.get($('panel')) === h) return;
  $('panel').innerHTML = h;
  puesto.set($('panel'), h);
  if (cursor) (document.getElementById('f-text') as HTMLTextAreaElement | null)?.setSelectionRange(...cursor);
  $('panel').dataset['v'] = tab + sels;
  if (cursor && elegido) $('que').innerHTML = queMarco();
  $('panel').scrollTop = same ? y : 0;
  if (same && keep)
    $('panel')
      .querySelector<HTMLElement>('#' + CSS.escape(keep))
      ?.focus();
  fit();
  if (tab === 'mesa') void muestrasDeMesa();
}
function open(g: Grimorio, pag: 0 | 1) {
  paso?.acabar();
  G = upgrade(g);
  abierta = cur = pag;
  sels = [];
  varios = false;
  undo = [];
  redo = [];
  last = snap();
  $i('titulo').value = G.title;
  ponerMesa(G.mesa);
  draw();
  strip(true);
  hist();
}
const select = (id: string | null) => pickAll(id ? [id] : []);
function pickAll(ids: string[]) {
  const ch = String(sels) !== String(ids);
  sels = ids;
  marks();
  if (ids.length && (ch || tab !== 'edit')) panel('edit');
  else if (ch && tab === 'edit') panel();
}
const toggle = (id: string) => pickAll(sels.includes(id) ? sels.filter((x) => x !== id) : [...sels, id]);
function add(e: Elemento, focus = false) {
  P().els.push(e);
  sels = [];
  varios = false;
  draw();
  select(e.id);
  commit();
  if (focus && matchMedia('(hover:hover)').matches) document.querySelector<HTMLTextAreaElement>('#f-text')?.select();
}
function go(i: number) {
  paso?.acabar();
  const n = G.pages.length,
    antes = abierta;
  cur = Math.max(0, Math.min(n - 1, i));
  marcapaginas(G.id, cur);
  abierta = apertura(n, cur);
  sels = [];
  varios = false;
  if (antes !== abierta && !quieto() && !(movil() && zoom > 1)) flip(antes, abierta);
  draw();
  strip(true);
  panel();
}
const turn = (d: 1 | -1) => {
  // En el móvil se ve una página cada vez
  const i = movil() ? cur + d : vecina(G.pages.length, cur, d);
  if (i !== null && i >= 0 && i < G.pages.length) go(i);
};
/** Donde entra una página nueva: detrás de la actual, pero siempre entre las tapas. */
const slot = () => Math.min(cur + 1, G.pages.length - 1);
/** Llena el hueco del final con una página en blanco. */
function blankPage() {
  const at = G.pages.length - 1;
  G.pages.splice(at, 0, page([], { paper: papel(), blang: G.lang }));
  go(at);
  commit();
}
/** Cambia el cuero de una tapa. Si las dos eran iguales, lo siguen siendo. */
function encuadernar(color: string) {
  const a = G.pages[0]!,
    z = G.pages.at(-1)!,
    juntas = a.paper === z.paper && a !== z && esTapa(G.pages, cur);
  P().paper = CUERO + color;
  if (juntas) a.paper = z.paper = P().paper;
}
function choosePage() {
  panel('page');
  $('panel').querySelector('[data-page]')?.scrollIntoView({ block: 'center' });
}
let tt = 0;
const toast = (m: string) => {
  $('toast').textContent = m;
  $('toast').classList.add('on');
  clearTimeout(tt);
  tt = window.setTimeout(() => $('toast').classList.remove('on'), 4000);
};

$('panel').addEventListener('input', (ev) => {
  const f = ev.target as HTMLInputElement;
  if (f.id === 'buscar') {
    q = f.value;
    $('symgrid').innerHTML = symGrid();
    return;
  }
  const full = f.dataset['k'];
  if (!full) return;
  if (full === 'ref') {
    ref = f.value as Referencia;
    return;
  }
  if (full === 'varios') return tintar(f.value);
  if (full === 'marca') return;
  if (full === 'op' || full === 'gasto' || full.startsWith('v.')) {
    const c = full.replace('v.', '') as 'op' | 'gasto' | 'viejo',
      v = f.type === 'checkbox' ? +f.checked : +f.value / 100;
    for (const e of SEL()) {
      e[c] = v;
      touch(e);
    }
    if (f.type === 'range') $('o-' + full).textContent = f.value + ' %';
    return;
  }
  const pg = full.startsWith('p.'),
    k = pg ? full.slice(2) : full,
    e = pg ? undefined : E();
  if (!pg && !e) return;
  const v = f.type === 'checkbox' ? +f.checked : f.type === 'range' || k === 'cap' ? +f.value : f.value;
  if (k === 'cuero') return; // el cuero se rehace al soltar el selector
  if (pg && k === 'paper') {
    P().paper = v === 'cuero' ? CUERO_NUEVO : String(v);
    return draw();
  }
  if (e?.t === 'text' && k === 'text') correr(e, String(v));
  // Los nombres de campo del panel coinciden con las propiedades del elemento o de la página.
  Object.assign(e ?? P(), { [k]: v });
  if (e?.t === 'text' && e.vert) e.w = e.size * 1.25 * e.text.split('\n').length;
  else if (e?.t === 'text' && k === 'vert') e.w = 300;
  if (f.type === 'range') $('o-' + full).textContent = +(+v).toFixed(2) + (f.dataset['u'] ?? '');
  if (e) touch(e);
  else draw();
  const dice = document.getElementById('dice');
  if (dice && e?.t === 'circle') dice.innerHTML = loQueDice(e);
});
// «toggle» no sube por el árbol: se escucha en captura. Solo queda abierta una paleta.
$('panel').addEventListener(
  'toggle',
  (ev) => {
    const d = ev.target as HTMLDetailsElement,
      k = d.dataset['pal'];
    if (!k) return;
    if (d.open) {
      openPalette = k;
      for (const o of $('panel').querySelectorAll<HTMLDetailsElement>('.pal[open]')) if (o !== d) o.open = false;
    } else if (openPalette === k) openPalette = '';
  },
  true,
);
$('panel').addEventListener('change', (ev) => {
  const f = ev.target as HTMLInputElement,
    k = f.dataset['k'];
  if (!k) return;
  if (k === 'marca') return marcar(f.value);
  if (k === 'p.cuero') {
    encuadernar(f.value);
    draw();
  }
  commit();
  if (
    f.type === 'color' ||
    ['viejo', 'v.viejo', 'auto', 'vert', 'sym', 'cap', 'ul', 'tr', 'ref', 'p.border', 'p.paper'].includes(k)
  )
    panel();
});
$('panel').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  const d = b.dataset,
    cx = (w: number) => {
      const [x, ancho] = util(tapaDe(P()));
      return x + (ancho - w) / 2 + (Math.random() - 0.5) * 30;
    },
    cy = 300 + (Math.random() - 0.5) * 60;
  if (d['add']) {
    const m: Record<string, () => Elemento> = {
      texto: () => T(cx(320), cy, 320, 26, G.lang, 'Escribe aquí tu conjuro', { lh: 1.5 }),
      runas: () =>
        T(cx(420), cy, 420, 56, variante(G.lang), 'Poder', {
          align: 'center',
          color: esTapa(G.pages, cur) ? 'oro' : LIBRO,
        }),
      col: () => T(cx(30), 160, 27.5, 22, variante(G.lang), 'Escribe aquí', { vert: 1, cap: 1 }),
      titulo: () => T(cx(400), 90, 400, 48, 'gotica', 'Título', { wob: 0, cap: 1, align: 'center' }),
      nota: () => T(cx(220), cy, 220, 17, 'mano', 'Una nota al margen'),
      key: () => keyEl(cx(360), 200, 360, G.lang),
    };
    return add(m[d['add']]!(), d['add'] !== 'key');
  }
  if (d['circ']) return add(C(cx(340), 200, 340, { lang: G.lang, inner: '' }));
  if (d['sym']) {
    return add(S(cx(80), cy, 80, d['sym']));
  }
  if (d['lang']) return pickLang(d['lang']);
  if (d['col'] === 'marca') return marcar(d['v']!);
  if (d['col'] === 'varios') {
    tintar(d['v']!);
    commit();
    return panel();
  }
  if (d['col']) {
    const pg = d['col'].startsWith('p.'),
      e = pg ? undefined : E();
    if (!pg && !e) return;
    if (d['col'] === 'p.cuero') encuadernar(d['v']!);
    else Object.assign(e ?? P(), { [pg ? d['col'].slice(2) : d['col']]: d['v'] });
    if (e) touch(e);
    else draw();
    commit();
    return panel();
  }
  if (d['ali']) return align(d['ali']);
  if (d['pick']) return varios ? toggle(d['pick']) : select(d['pick']);
  if (d['page']) {
    const at = slot();
    G.pages.splice(at, 0, newPage(d['page'], G.lang, papel()));
    go(at);
    return commit();
  }
  if (d['trazo']) {
    trazo = d['trazo'] as Marcado['k'];
    return panel();
  }
  if (d['mesa']) {
    G.mesa = d['mesa'];
    ponerMesa(G.mesa);
    save();
    return panel();
  }
  if (d['act']) act(d['act']);
});
function act(a: string): void {
  const e = E(),
    es = SEL(),
    L = P().els,
    rest = L.filter((x) => !es.includes(x)),
    p = P();
  if (a === 'varios') {
    varios = !varios;
    return panel();
  }
  if (a === 'copiar' || a === 'cortar') return deBoton(a);
  if (a === 'pegar') return void pegar(porta);
  if (a === 'sella') {
    if (!lacre()) estampar();
    return commit();
  }
  if (a === 'quitasello') {
    G.pages[1]!.els = G.pages[1]!.els.filter((x) => !esSello(x));
    sels = SEL().map((x) => x.id);
    draw();
    panel();
    return commit();
  }
  if (a === 'todo') return pickAll(L.map((x) => x.id));
  if (a === 'del' && es.length) {
    p.els = rest;
    sels = [];
    draw();
    panel();
  } else if (a === 'dup' && es.some((x) => !esSello(x))) {
    const n = es.filter((x) => !esSello(x)).map((x) => ({ ...clone(x), id: uid(), x: x.x + 16, y: x.y + 16 }));
    L.push(...n);
    draw();
    pickAll(n.map((x) => x.id));
  } else if (a === 'up' && es.length) {
    p.els = [...rest, ...es];
    draw();
  } else if (a === 'down' && es.length) {
    p.els = [...es, ...rest];
    draw();
  } else if ((a === 'borra' || a === 'borratodo') && e?.t === 'text') {
    const t = a === 'borra' ? trozoElegido() : ([0, e.text.length] as [number, number]);
    if (!t) return toast('Primero toca la palabra en el cuadro de texto.');
    e.marcas = sinMarca(e.marcas ?? [], ...t);
    touch(e);
    panel();
  } else if (a === 'seed' && e?.t === 'circle') {
    e.seed++;
    touch(e);
  } else if (a === 'pdup') {
    G.pages.splice(cur + 1, 0, {
      ...clone(p),
      id: uid(),
      els: p.els.filter((x) => !esSello(x)).map((x) => ({ ...clone(x), id: uid() })),
    });
    go(cur + 1);
  } else if (a === 'pdel') {
    G.pages.splice(cur, 1);
    // Quitar la primera página no le quita el sello al libro
    const s = p.els.find(esSello);
    if (s) G.pages[1]!.els.push(s);
    go(Math.min(cur, G.pages.length - 2));
    toast('Página eliminada. Puedes deshacerlo.');
  } else if (a === 'tapas') {
    const otra = G.pages[cur ? 0 : G.pages.length - 1]!;
    Object.assign(otra, { paper: p.paper, border: p.border, bcolor: p.bcolor, bcolor2: p.bcolor2 });
    draw();
    toast(cur ? 'Portada igualada.' : 'Contraportada igualada.');
  } else if (a === 'pleft' || a === 'pright') {
    const j = cur + (a === 'pleft' ? -1 : 1);
    G.pages.splice(cur, 1);
    G.pages.splice(j, 0, p);
    go(j);
  } else if (a === 'img') return pick('image/*', image);
  commit();
}
const importar = () =>
  pick('.json,application/json', async (f) => {
    try {
      const g = clean(JSON.parse(await f.text()));
      if (G) await flush();
      await enter(g, true);
      if (G === g) toast('Copia abierta.');
    } catch {
      toast('Ese archivo no es una copia de un grimorio.');
    }
  });
const pick = (accept: string, f: (f: File) => void) => {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept });
  i.onchange = () => {
    if (i.files?.[0]) f(i.files[0]);
  };
  i.click();
};
async function image(f: File) {
  try {
    const u = URL.createObjectURL(f),
      im = new Image();
    im.src = u;
    await im.decode();
    const nw = im.naturalWidth || 600,
      nh = im.naturalHeight || 600,
      k = Math.min(1, 1200 / Math.max(nw, nh)),
      c = Object.assign(document.createElement('canvas'), {
        width: Math.max(1, Math.round(nw * k)),
        height: Math.max(1, Math.round(nh * k)),
      });
    c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u);
    const id = uid(),
      w = 240;
    G.imgs[id] = f.type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.88) : c.toDataURL('image/png');
    add({
      id: uid(),
      t: 'img',
      x: (W - w) / 2,
      y: 260,
      w,
      h: (w * c.height) / c.width,
      src: id,
      color: 'tinta',
      mul: oscuro(P().paper) ? 0 : 1,
      rot: 0,
    });
  } catch {
    toast('No he podido abrir esa imagen. Prueba con un PNG o JPG.');
  }
}

/* ---------- Ratón, dedo y teclado ---------- */
function wire(hoja: SVGSVGElement, lado: number) {
  let g: Gesto | null = null,
    finger = -1;
  const pt = (ev: PointerEvent): Punto => {
    const r = svg.getBoundingClientRect();
    return [((ev.clientX - r.left) * W) / r.width, ((ev.clientY - r.top) * H) / r.height];
  };
  hoja.addEventListener('pointerdown', (ev) => {
    if (ev.button) return;
    if (paso) return paso.acabar();
    const mia = vista()[lado]!;
    if (mia === HUECO) return;
    if (mia !== cur) {
      cur = mia;
      sels = [];
      focusSide();
      strip(true);
      panel();
    }
    const at = ev.target as Element,
      h = at.closest<SVGGElement>('.h'),
      t = at.closest<SVGGElement>('.el');
    const add = varios || ev.shiftKey || ev.ctrlKey || ev.metaKey,
      grab = () => {
        finger = ev.pointerId;
        svg.setPointerCapture(finger);
      };
    if (!h && !t) {
      if (!add) select(null);
      // Con el dedo, arrastrar un hueco desplaza la página.
      if (ev.pointerType === 'touch') return;
      ev.preventDefault();
      g = { k: 'recuadro', p: pt(ev), antes: [...sels], cajas: P().els.map((e) => [e.id, bounds(e)]) };
      return grab();
    }
    ev.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (h) {
      const e = E();
      if (!e) return;
      g = { k: h.dataset['h']!, p: pt(ev), e: { ...e }, h: el(e, (c) => c, read).h };
      return grab();
    }
    const id = t!.dataset['id']!;
    if (add) {
      toggle(id);
      if (!sels.includes(id)) return;
    } else if (!sels.includes(id)) select(id);
    const es = SEL(),
      fijos = [
        margenes(),
        ...P()
          .els.filter((e) => !es.includes(e))
          .map(bounds),
      ];
    g = {
      k: 'mover',
      p: pt(ev),
      es: es.map((e) => ({
        e,
        x: e.x,
        y: e.y,
        h: el(e, (c) => c, read).h,
        g: capa('els').querySelector(`[data-id="${e.id}"]`),
      })),
      caja: union(es.map(bounds)),
      lineas: [
        fijos.flatMap((b) => [b[0], (b[0] + b[2]) / 2, b[2]]),
        fijos.flatMap((b) => [b[1], (b[1] + b[3]) / 2, b[3]]),
      ],
      tocado: add ? '' : id,
      moved: false,
    };
    grab();
  });
  const isMove = (x: Gesto): x is Mover => x.k === 'mover',
    isBox = (x: Gesto): x is Recuadro => x.k === 'recuadro';
  const move = (g: Mover, dx: number, dy: number, free: boolean) => {
    const u = px();
    // Un clic con algo de temblor no debe mover nada.
    if (!g.moved && Math.hypot(dx, dy) < 3 * u) return;
    g.moved = true;
    // En las tapas nada se mete en el lomo
    const t = tapaDe(P()),
      [x, w] = util(t);
    if (t && g.caja[2] - g.caja[0] <= w) dx = Math.max(x - g.caja[0], Math.min(x + w - g.caja[2], dx));
    const b: Marco4 = [g.caja[0] + dx, g.caja[1] + dy, g.caja[2] + dx, g.caja[3] + dy],
      sx = free ? null : iman(b, 0, g.lineas[0], 5 * u),
      sy = free ? null : iman(b, 1, g.lineas[1], 5 * u);
    for (const i of g.es) {
      i.e.x = i.x + dx + (sx?.d ?? 0);
      i.e.y = i.y + dy + (sy?.d ?? 0);
      i.g?.setAttribute('transform', `matrix(${matrix(i.e, i.h).join(' ')})`);
    }
    marks();
    capa('guias').innerHTML =
      `<path d="${sx ? `M${sx.en} 0V${H}` : ''}${sy ? `M0 ${sy.en}H${W}` : ''}" stroke="#e0218a" stroke-width="${1.5 * u}"/>`;
  };
  hoja.addEventListener('pointermove', (ev) => {
    if (!g || ev.pointerId !== finger) return;
    const p = pt(ev),
      dx = p[0] - g.p[0],
      dy = p[1] - g.p[1];
    if (isMove(g)) return move(g, dx, dy, ev.altKey);
    if (isBox(g)) {
      const b = union([
          [...g.p, ...g.p],
          [...p, ...p],
        ]),
        { antes, cajas } = g,
        dentro = cajas
          .filter(([, c]) => c[0] >= b[0] && c[1] >= b[1] && c[2] <= b[2] && c[3] <= b[3])
          .map(([id]) => id);
      sels = [...antes, ...dentro.filter((id) => !antes.includes(id))];
      marks();
      capa('guias').innerHTML =
        `<rect x="${b[0]}" y="${b[1]}" width="${b[2] - b[0]}" height="${b[3] - b[1]}" fill="${AZUL}22" stroke="${AZUL}" stroke-width="${px()}"/>`;
      return;
    }
    const e = E(),
      o = g.e;
    if (!e) return;
    const cx = o.x + o.w / 2,
      cy = o.y + g.h / 2;
    if (g.k === 'rot') {
      let a = ((Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(g.p[1] - cy, g.p[0] - cx)) * 180) / Math.PI + o.rot;
      a = ((a + 540) % 360) - 180;
      const s = Math.round(a / 45) * 45;
      e.rot = Math.abs(a - s) < 3 ? s : Math.round(a);
    } else {
      const a = (o.rot * Math.PI) / 180,
        lx = dx * Math.cos(a) + dy * Math.sin(a),
        ly = -dx * Math.sin(a) + dy * Math.cos(a);
      if (g.k === 'w') e.w = Math.max(20, o.w + lx);
      else {
        const k = Math.max(0.1, ((o.w + lx) * o.w + (g.h + ly) * g.h) / (o.w ** 2 + g.h ** 2));
        e.w = Math.max(10, o.w * k);
        const f = e.w / o.w;
        if (e.t === 'text' && o.t === 'text') e.size = o.size * f;
        if (e.t === 'img' && o.t === 'img') e.h = o.h * f;
      }
      // La esquina superior izquierda se queda quieta aunque esté girado
      const nh = el(e, (c) => c, read).h,
        m = matrix({ ...o }, g.h),
        n = matrix({ ...e, x: 0, y: 0 }, nh);
      e.x = m[4] - n[4];
      e.y = m[5] - n[5];
    }
    touch(e);
  });
  const end = () => {
    if (!g) return;
    const was = g;
    g = null;
    capa('guias').innerHTML = '';
    if (isBox(was)) {
      if (String(sels) !== String(was.antes)) panel('edit');
      return;
    }
    // Un clic sin arrastrar sobre uno del grupo se queda solo con ese.
    if (isMove(was) && !was.moved && was.tocado) return select(was.tocado);
    const b = snap() !== last;
    commit();
    if (b && !isMove(was)) panel();
  };
  hoja.addEventListener('pointerup', end);
  hoja.addEventListener('pointercancel', end);
  hoja.addEventListener('dblclick', () => document.getElementById('f-text')?.focus());
}
$('strip').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  if (b.id === 'padd') choosePage();
  else go(+(b.dataset['p'] ?? 0));
});
for (const k of ['add', 'edit', 'page', 'mesa'] as const)
  $('tab-' + k).onclick = () => {
    // En el móvil, tocar la pestaña abierta esconde las herramientas y deja ver la página entera
    const l = document.body.classList;
    l.toggle('plegado', movil() && k === tab && !l.contains('plegado'));
    panel(k);
  };
$('ant').onclick = () => turn(-1);
$('sig').onclick = () => turn(1);
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('titulo').oninput = () => {
  // Si la portada o la portadilla llevan el título del libro, cambian con él.
  for (const e of G.pages.slice(0, 2).flatMap((p) => p.els))
    if (e.t === 'text' && e.text === G.title && G.title) e.text = $i('titulo').value;
  draw();
  G.title = $i('titulo').value;
};
$('titulo').onchange = () => {
  seal();
  commit();
};
$('leer').onclick = () => {
  read = !read;
  $('leer').setAttribute('aria-pressed', String(read));
  draw();
};
const setZoom = (z: number) => {
  zoom = z;
  size();
  if (zoom > 1) svg.scrollIntoView({ block: 'center', inline: 'center' });
};
$('zin').onclick = () => setZoom(Math.min(6, zoom * 1.3));
$('zout').onclick = () => setZoom(zoom > 1 && zoom < 1.35 ? 1 : Math.max(0.5, zoom / 1.3));
$('zfit').onclick = () => setZoom(1);
addEventListener('keydown', (ev) => {
  if (dlg.open || idi.open || !$('inicio').hidden) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? ''),
    c = ev.ctrlKey || ev.metaKey,
    k = ev.key.toLowerCase();
  if (c && k === 's') {
    ev.preventDefault();
    void flush().then(() => {
      if (!warned) toast('Guardado.');
    });
    return;
  }
  if (typing) return;
  if (c && k === 'z') {
    ev.preventDefault();
    return ev.shiftKey ? travel(redo, undo) : travel(undo, redo);
  }
  if (c && k === 'y') {
    ev.preventDefault();
    return travel(redo, undo);
  }
  if (c && k === 'a') {
    ev.preventDefault();
    return act('todo');
  }
  const es = SEL(),
    libre = !document.activeElement?.closest?.('aside,header,nav');
  if (k === 'pagedown' || (!es.length && libre && k === 'arrowright')) {
    ev.preventDefault();
    return turn(1);
  }
  if (k === 'pageup' || (!es.length && libre && k === 'arrowleft')) {
    ev.preventDefault();
    return turn(-1);
  }
  if (!es.length) return;
  if (k === 'delete' || k === 'backspace') {
    ev.preventDefault();
    act('del');
  } else if (c && k === 'd') {
    ev.preventDefault();
    act('dup');
  } else if (k === 'escape') select(null);
  else if (k.startsWith('arrow') && libre) {
    ev.preventDefault();
    const s = ev.shiftKey ? 10 : 1;
    for (const e of es) {
      e.x += k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0;
      e.y += k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
      touch(e);
    }
    commit();
  }
});

/* ---------- Copiar y pegar ---------- */
const MIO = 'application/x-grimorio';
/** Guarda lo seleccionado, con los dibujos que use, y devuelve también sus palabras para otros programas. */
function copiar(): string {
  const es = SEL(),
    imgs: Record<string, string> = {};
  for (const e of es) if (e.t === 'img') imgs[e.src] = G.imgs[e.src]!;
  porta = JSON.stringify({ v: 4, pages: [{ els: es }], imgs });
  return es
    .map((e) => (e.t === 'text' ? e.text : e.t === 'circle' ? [e.outer, e.inner].filter(Boolean).join('\n') : ''))
    .filter(Boolean)
    .join('\n\n');
}
/** Pone lo copiado en la página abierta. Falso si no había nada que se pudiera pegar. */
function pegar(datos: string): boolean {
  let g: Grimorio;
  try {
    g = clean(JSON.parse(datos));
  } catch {
    return false;
  }
  const es = g.pages[0]!.els.filter((e) => !esSello(e)),
    L = P().els;
  if (!es.length) return false;
  Object.assign(G.imgs, g.imgs);
  // En una tapa, nada cae sobre el lomo; y una copia no tapa a su original
  const caja = union(es.map(bounds)),
    [x, w] = util(tapaDe(P())),
    dx = Math.max(x - caja[0], Math.min(0, x + w - caja[2]));
  for (const e of es) {
    e.id = uid();
    e.x += dx;
  }
  while (es.some((e) => L.some((o) => o.t === e.t && Math.abs(o.x - e.x) < 1 && Math.abs(o.y - e.y) < 1)))
    for (const e of es) {
      e.x += 16;
      e.y += 16;
    }
  L.push(...es);
  varios = false;
  draw();
  pickAll(es.map((e) => e.id));
  commit();
  return true;
}
/** Deja elegido solo lo que se puede copiar: el sello es único y se queda en su página. */
function sinSello(): boolean {
  const es = SEL(),
    ok = es.filter((e) => !esSello(e));
  if (es.length && !ok.length) toast('El sello es único: no se puede copiar ni cortar.');
  else if (ok.length < es.length) pickAll(ok.map((e) => e.id));
  return !!ok.length;
}
/** Desde un botón no llega el portapapeles, así que se le pide al navegador que copie. */
function deBoton(a: 'copiar' | 'cortar') {
  if (!sinSello()) return;
  copiar();
  document.execCommand('copy');
  if (a === 'cortar') act('del');
  else panel();
  toast(
    a === 'cortar'
      ? 'Cortado. Ya puedes pegarlo en cualquier página.'
      : 'Copiado. Ya puedes pegarlo en cualquier página.',
  );
}
const ocupado = () => read || dlg.open || idi.open || !$('inicio').hidden;
/** El campo en el que se está escribiendo, si lo hay: ahí mandan el copiar y pegar de siempre. */
const escribiendo = () => {
  const f = document.activeElement;
  return f instanceof HTMLTextAreaElement || (f instanceof HTMLInputElement && /^(text|search|number)$/.test(f.type))
    ? f
    : null;
};
for (const k of ['copy', 'cut'] as const)
  document.addEventListener(k, (ev) => {
    const f = escribiendo();
    if (ocupado() || !ev.clipboardData || !SEL().length) return;
    // Con el cursor en el texto y nada marcado, copiar se refiere al elemento entero
    if (f && (k === 'cut' || f.id !== 'f-text' || f.selectionStart !== f.selectionEnd)) return;
    if (!f && String(getSelection())) return;
    ev.preventDefault();
    if (!sinSello()) return;
    ev.clipboardData.setData('text/plain', copiar());
    ev.clipboardData.setData(MIO, porta);
    if (k === 'cut') act('del');
    else toast('Copiado. Ya puedes pegarlo en cualquier página.');
  });
document.addEventListener('paste', (ev) => {
  const f = escribiendo(),
    d = ev.clipboardData;
  if (ocupado() || !d || (f && f.id !== 'f-text')) return;
  const mio = d.getData(MIO);
  if (mio) {
    if (pegar(mio)) ev.preventDefault();
    return;
  }
  if (f) return;
  const foto = [...d.files].find((x) => x.type.startsWith('image/')),
    t = d.getData('text/plain').trim().slice(0, 4000);
  if (!foto && !t) return;
  ev.preventDefault();
  // Lo escrito manda: muchos programas copian un texto con una foto suya al lado
  if (!t) return void image(foto!);
  const [x, w] = util(tapaDe(P()));
  add(T(x + (w - 320) / 2, 300, 320, 26, G.lang, t, { lh: 1.5 }));
});

/* ---------- Descargas ---------- */
// Dentro de claude.ai las descargas pasan por su propia API; en cualquier otra web se usa un enlace normal.
const caps = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
const file = (x: string, titulo = G.title) =>
  (
    titulo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w -]/g, '')
      .trim() || 'grimorio'
  )
    .replace(/\s+/g, '-')
    .toLowerCase() +
  '.' +
  x;
async function deliver(blob: Blob, filename: string): Promise<boolean> {
  if (caps) {
    const d = await caps;
    if (!d) {
      toast('Esta vista no permite descargas.');
      return false;
    }
    try {
      await d.save({ filename, data: blob });
      return true;
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code !== 'declined')
        toast(
          code === 'rate_limited'
            ? 'Espera un momento y vuelve a intentarlo.'
            : 'No se ha podido descargar aquí. Prueba desde un navegador de ordenador.',
        );
      return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
const pixels: Record<string, Pick<ImagenPDF, 'data' | 'w' | 'h' | 'key'>> = {};
async function pix(e: ElImagen): Promise<ImagenPDF> {
  if (!pixels[e.src]) {
    const im = new Image();
    im.src = G.imgs[e.src]!;
    await im.decode();
    const c = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: im.naturalHeight }),
      x = c.getContext('2d')!;
    x.drawImage(im, 0, 0);
    pixels[e.src] = { data: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, key: e.src };
  }
  return { ...pixels[e.src]!, dw: e.w, dh: e.h, mul: !!e.mul };
}
async function build(pages: Pagina[], scale: number, bg: boolean) {
  const out: PaginaPDF[] = [],
    symbols = new Map<string, Pixeles>();
  for (const p of pages) {
    const b = bg && p.paper !== 'blanco' ? await getPaper(p.paper) : null,
      tapa = tapaDe(p),
      ink = bg ? tintaDe(p) : tintaDe({ ...p, paper: 'blanco' }),
      orla = await completo(() => border(p, ink, p.blang, tapa)),
      items: PaginaPDF['items'] = [
        {
          m: [1, 0, 0, 1, 0, 0],
          layers: [...(b && tapa ? bisagra(tapa) : []), ...orla],
          img: null,
        },
      ];
    for (const e of p.els) {
      const o = await completo(() => el(e, ink, false));
      for (const l of o.layers) if (l.img) symbols.set(claveImagen(l.img), await getPixels(l.img));
      items.push({
        m: matrix(e, o.h),
        layers: o.layers,
        img: e.t === 'img' && G.imgs[e.src] ? await pix(e) : null,
        op: e.op ?? 1,
        ...(e.viejo && { clip: desgaste(e.id, e.w, o.h, e.gasto ?? 0.4) }),
      });
    }
    out.push({ bg: b, items });
  }
  const { makePDF } = await import('./pdf');
  return makePDF({ symbols, title: G.title || 'Grimorio', width: W, height: H, scale, pages: out });
}
$('pdf').onclick = () => dlg.showModal();
$('exp-go').onclick = async () => {
  const b = $b('exp-go');
  b.disabled = true;
  b.textContent = 'Preparando…';
  try {
    const one = $i('exp-pages').value === 'one',
      pages = one ? [P()] : $i('exp-tapas').checked ? [...G.pages] : G.pages.slice(1, -1);
    if ($i('exp-key').checked) {
      const used = new Set<string>();
      for (const p of pages) {
        if (p.border === 'runas') used.add(p.blang);
        for (const e of p.els) if ('lang' in e) used.add(e.lang);
      }
      for (const l of used)
        if (alfabeto(l).magic)
          pages.splice(
            !one && $i('exp-tapas').checked ? -1 : pages.length,
            0,
            page(
              [T(80, 70, 435, 34, 'gotica', alfabeto(l).name, { align: 'center', wob: 0 }), keyEl(87, 140, 420, l)],
              { paper: esTapa(G.pages, cur) ? 'pergamino' : P().paper },
            ),
          );
    }
    const ok = await deliver(await build(pages, +$i('exp-size').value, $i('exp-bg').checked), file('pdf'));
    if (ok) {
      dlg.close();
      toast('PDF listo.');
    }
  } catch (e) {
    console.error(e);
    toast('No se ha podido crear el PDF.');
  }
  b.disabled = false;
  b.textContent = 'Descargar';
};

/* ---------- Selector de idioma ---------- */
const idi = $('idiomas') as HTMLDialogElement;
let elegir: (lang: string) => void = () => {};
const llano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
/** Abre el selector. Cada tarjeta enseña `text` escrito en ese alfabeto. */
function chooseLang(now: string, text: string, usados: string[], normales: boolean, f: (lang: string) => void) {
  elegir = f;
  const t = [...(text.trim().split(/\s+/).slice(0, 2).join(' ') || 'conjuro')].slice(0, 12).join(''),
    ids = Object.keys(ALFABETOS),
    card = (k: string) => {
      const a = alfabeto(k),
        quien = HABLANTES[a.group] ?? '';
      return `<button data-l="${k}" data-q="${esc(llano(`${a.name} ${a.group} ${quien}`))}" aria-pressed="${k === now}">${trozo(k, t)}<b>${a.name}</b>${quien ? `<small>${quien}</small>` : ''}</button>`;
    },
    zona = (n: string, ks: string[]) =>
      ks.length ? `<section><h3>${n}</h3><div class="esc">${ks.map(card).join('')}</div></section>` : '';
  $('idi-l').innerHTML =
    zona('En este grimorio', usados) +
    zona(
      'Idiomas de fantasía',
      ids.filter((k) => alfabeto(k).magic),
    ) +
    (normales
      ? zona(
          'Letras normales',
          ids.filter((k) => !alfabeto(k).magic),
        )
      : '') +
    '<p class="note" id="idi-0" hidden>Ningún idioma con ese nombre.</p>';
  $i('idi-q').value = '';
  idi.showModal();
  fit($('idi-l'));
  $('idi-l').scrollTop = 0;
}
$('idi-q').oninput = () => {
  const f = llano($i('idi-q').value.trim());
  let n = 0;
  for (const z of $('idi-l').querySelectorAll('section')) {
    let v = 0;
    for (const b of z.querySelectorAll<HTMLElement>('button')) {
      b.hidden = !b.dataset['q']!.includes(f);
      v += +!b.hidden;
    }
    z.hidden = !v;
    n += v;
  }
  $('idi-0').hidden = n > 0;
};
$('idi-q').onkeydown = (ev) => {
  if (ev.key !== 'Enter') return;
  ev.preventDefault();
  $('idi-l').querySelector<HTMLElement>('section:not([hidden]) button:not([hidden])')?.click();
};
$('idi-x').onclick = () => idi.close();
$('idi-l').onclick = (ev) => {
  const l = (ev.target as Element).closest('button')?.dataset['l'];
  if (!l) return;
  idi.close();
  elegir(l);
};
/** Idiomas ya usados en el libro, del más al menos frecuente. */
const usados = () => {
  const n: Record<string, number> = {};
  for (const p of G.pages)
    for (const e of p.els) if ('lang' in e && alfabeto(e.lang).magic) n[e.lang] = (n[e.lang] ?? 0) + 1;
  return Object.keys(n)
    .sort((a, b) => n[b]! - n[a]!)
    .slice(0, 4);
};
function pickLang(k: string) {
  const e = E(),
    p = P();
  if (k === 'g.lang')
    return chooseLang(G.lang, 'conjuro', usados(), false, (l) => {
      G.lang = l;
      save();
      panel();
    });
  if (k === 'p.blang')
    return chooseLang(p.blang, p.bphrase, usados(), true, (l) => {
      p.blang = l;
      draw();
      commit();
      panel();
    });
  if (!e || !('lang' in e)) return;
  chooseLang(e.lang, e.t === 'text' ? e.text : e.t === 'circle' ? e.outer : 'abcd', usados(), e.t !== 'key', (l) => {
    e.lang = l;
    touch(e);
    commit();
    panel();
  });
}

/* ---------- Menú de inicio ---------- */
let libros: Grimorio[] = [];
/** Datos del libro nuevo mientras se prepara; null cuando se ve la lista. */
let nuevo: { title: string; lang: string; paper: string; letra: string; adorno: string } | null = null;
const deTapa = (campo: 'letra' | 'adorno', l: string) => {
  const v = nuevo![campo],
    i = inkFor(nuevo!.paper),
    n = Object.keys(METALES);
  return `<div class="campo"><span>${l}</span><div class="cols">${n
    .map(
      (c) =>
        `<button type="button" id="n-${campo}-${c.replace('#', '')}" data-tinta="${campo}" data-v="${c}" style="--c:${muestraDe(i(c))}" aria-label="${nombreColor(c)}" title="${nombreColor(c)}" aria-pressed="${c === v}"></button>`,
    )
    .join(
      '',
    )}<input type="color" id="n-${campo}" data-tinta="${campo}" value="${i(v)}" aria-label="${l}: otro color" title="Otro color"${n.includes(v) ? '' : ' data-on'}></div></div>`;
};
const cover = (g: Hojas) => {
  ajeno = g;
  const h = mini(g.pages[0]!);
  ajeno = null;
  return h;
};
const cuando = (t: number) =>
  new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Repinta las tapas del menú, por ejemplo cuando llega el cuero. */
const covers = () => {
  for (const c of $('inicio').querySelectorAll<HTMLElement>('[data-tapa]')) {
    const g = libros.find((x) => x.id === c.dataset['tapa']);
    if (g) c.innerHTML = cover(g);
  }
  const v = document.getElementById('previa');
  if (v && nuevo)
    v.innerHTML = cover({ pages: [newCover(nuevo.title || 'Mi grimorio', nuevo.lang, nuevo.paper, nuevo)], imgs: {} });
};
const opciones = (g: Grimorio) =>
  `<div class="ops"><button data-copia="${g.id}">Guardar copia</button><button data-quita="${g.id}">Borrar</button></div>`;
function paintMenu() {
  ponerMesa(libros[0]?.mesa);
  const [u, ...otros] = libros,
    foco = document.activeElement?.id;
  if (nuevo) {
    const cuero = nuevo.paper.slice(CUERO.length);
    $('menu-in').innerHTML =
      `<h1>Un libro nuevo</h1><div class="crear"><div class="tomo" id="previa"></div><form id="crear"><label>Título<input id="n-t" maxlength="80" placeholder="Mi grimorio" value="${esc(nuevo.title)}"></label>${F.lang('n', 'Idioma', nuevo.lang)}<div class="campo"><span>Color del cuero</span><div class="cols">${Object.entries(
        CUEROS,
      )
        .map(
          ([c, n]) =>
            `<button type="button" id="n-c-${c.slice(1)}" data-cuero="${c}" style="--c:${c}" aria-label="${n}" title="${n}" aria-pressed="${c === cuero}"></button>`,
        )
        .join(
          '',
        )}</div></div>${deTapa('letra', 'Color de las letras')}${deTapa('adorno', 'Color del círculo y los adornos')}<button class="main">Crear el libro</button><button type="button" data-m="lista">Volver</button></form></div>`;
    fit($('inicio'));
    if (foco) document.getElementById(foco)?.focus();
  } else
    $('menu-in').innerHTML =
      `<h1><img src="${logo}" width="1053" height="183" alt="Grimorios Reimii"></h1><div class="mesa">${
        u
          ? `<div><button class="carta" data-m="seguir"><span class="tomo" data-tapa="${u.id}"></span><b>Seguir con el último</b><span>${esc(u.title || 'Sin título')}</span><small>${cuando(u.at)}</small></button>${opciones(u)}</div>`
          : ''
      }<button class="carta" data-m="nuevo"><span class="tomo vacio">+</span><b>Nuevo libro</b><span>Elige título, idioma y colores</span></button></div>${
        otros.length
          ? `<h2>Tus otros grimorios (${otros.length})</h2><div class="balda">${otros.map((g) => `<div><button class="carta" data-abre="${g.id}"><span class="tomo" data-tapa="${g.id}"></span><span>${esc(g.title || 'Sin título')}</span></button>${opciones(g)}</div>`).join('')}</div>`
          : ''
      }<div class="pie"><button data-m="ejemplo">Ver el libro de ejemplo</button><button data-m="copia">Abrir una copia</button></div><p class="note" id="aviso"></p>`;
  $('sobre').hidden = !!nuevo;
  avisar();
  covers();
}
const leer = async () => {
  libros = (await store.all()).map((g) => upgrade(clone(g))).sort((a, b) => b.at - a.at);
};
let sitio: Guardado | null = null;
const avisar = () => {
  const a = document.getElementById('aviso');
  if (!a || !sitio) return;
  a.textContent = {
    cuenta: 'Todos tus libros se guardan solos con esta página, en tu cuenta de Claude.',
    navegador: 'Todos tus libros se guardan solos en este navegador.',
    nada: 'Aquí no se puede guardar: los libros se perderán al cerrar la página. Guarda una copia de los que quieras conservar.',
  }[sitio];
};
async function showMenu() {
  paso?.acabar();
  if (timer) await flush();
  await leer();
  nuevo = null;
  $('inicio').hidden = false;
  document.querySelector('header')!.inert = document.querySelector('main')!.inert = true;
  paintMenu();
  $('inicio').scrollTop = 0;
  // Los de la cuenta tardan un poco más: se añaden cuando llegan, si el menú sigue a la vista.
  void store.donde().then(async (d) => {
    sitio = d;
    avisar();
    if (!(await store.juntar())) return;
    await leer();
    // Si ya se había abierto uno y en la cuenta hay una versión más nueva, se cambia, salvo que se haya tocado.
    const g = $('inicio').hidden && !undo.length && !timer ? libros.find((x) => x.id === G.id && x.at > G.at) : null;
    if (g) {
      open(clone(g), 1);
      panel();
    }
    if (!$('inicio').hidden && !nuevo) paintMenu();
  });
}
/** Página por la que se dejó cada libro en este navegador. Con página, la apunta. */
function marcapaginas(id: string, pag?: number): number | null {
  try {
    if (pag !== undefined) localStorage.setItem('pagina-' + id, String(pag));
    const v = localStorage.getItem('pagina-' + id);
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
}
/** Alfabetos que hacen falta para enseñar un libro y los botones de escritura. */
const alfabetosDe = (g: Grimorio) => [
  ...['gotica', 'mano', g.lang, variante(g.lang)],
  ...g.pages.flatMap((p) => [
    ...(p.border === 'runas' ? [p.blang] : []),
    ...p.els.flatMap((e) => ('lang' in e ? [e.lang, ...(e.t === 'key' ? [FALL] : [])] : [])),
  ]),
];
/** Último libro que se ha pedido abrir. */
let entrando: object | null = null;
/** El libro de ejemplo, que solo se descarga si hace falta. */
const ejemplo = async () => clean((await import('./ejemplo.json')).default);
/** Entra en un libro: aparece cerrado y se abre por donde se dejó. */
async function enter(libro: Grimorio | (() => Promise<Grimorio>), estrena = false) {
  const turno = (entrando = {});
  let g: Grimorio;
  $('inicio').setAttribute('aria-busy', 'true');
  try {
    g = typeof libro === 'function' ? await libro() : libro;
    await cargar(alfabetosDe(g));
  } catch (e) {
    console.error(e);
    if (entrando === turno) toast('No se ha podido descargar el libro. Revisa la conexión y vuelve a intentarlo.');
    return;
  } finally {
    if (entrando === turno) $('inicio').removeAttribute('aria-busy');
  }
  if (entrando !== turno) return;
  const pag = Math.max(1, marcapaginas(g.id) ?? g.pag ?? 1);
  $('inicio').hidden = true;
  document.querySelector('header')!.inert = document.querySelector('main')!.inert = false;
  document.body.classList.toggle('plegado', movil());
  const directo = quieto();
  // Con animación solo hace falta dibujar la portada, que se abre después
  open(g, directo ? 1 : 0);
  if (estrena) save();
  panel('add');
  if (directo) return go(pag);
  setTimeout(() => {
    if (G === g && cur === 0 && !paso) go(pag);
  }, 650);
}
$('inicio').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (!nuevo) return;
  const { lang, paper, letra, adorno } = nuevo,
    title = nuevo.title.trim() || 'Mi grimorio',
    dentro = [newPage('portada', lang), newPage('blanca', lang)];
  for (const e of dentro[0]!.els) if (e.t === 'text' && e.text === 'Mi grimorio') e.text = title;
  const g = bound(title, dentro, lang, paper, { letra, adorno });
  if (libros[0]?.mesa) g.mesa = libros[0].mesa;
  void enter(g, true);
});
$('inicio').addEventListener('input', (ev) => {
  if (!nuevo) return;
  const f = ev.target as HTMLInputElement,
    tinta = f.dataset['tinta'];
  if (f.id === 'n-t') nuevo.title = f.value;
  else if (tinta === 'letra' || tinta === 'adorno') nuevo[tinta] = f.value;
  covers();
});
$('inicio').addEventListener('change', (ev) => {
  if (nuevo && (ev.target as HTMLElement).dataset['tinta']) paintMenu();
});
$('inicio').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  const d = b.dataset,
    m = d['m'],
    abre = libros.find((g) => g.id === (m === 'seguir' ? libros[0]?.id : d['abre']));
  if (abre) return void enter(clone(abre));
  if (m === 'nuevo') {
    nuevo = { title: '', lang: 'pluma', paper: CUERO_NUEVO, letra: 'oro', adorno: 'oro' };
    paintMenu();
    if (matchMedia('(hover:hover)').matches) $('n-t').focus();
  } else if (m === 'lista') {
    nuevo = null;
    paintMenu();
  } else if (m === 'ejemplo') void enter(ejemplo, true);
  else if (m === 'copia') importar();
  else if (d['cuero'] && nuevo) {
    nuevo.paper = CUERO + d['cuero'];
    paintMenu();
  } else if ((d['tinta'] === 'letra' || d['tinta'] === 'adorno') && nuevo) {
    nuevo[d['tinta']] = d['v']!;
    paintMenu();
  } else if (d['lang'] && nuevo)
    chooseLang(nuevo.lang, nuevo.title || 'Mi grimorio', [], false, (l) => {
      nuevo!.lang = l;
      paintMenu();
    });
  else if (d['copia']) {
    const g = libros.find((x) => x.id === d['copia']);
    if (g)
      void deliver(new Blob([JSON.stringify(g)], { type: 'application/json' }), file('json', g.title)).then((ok) => {
        if (ok) toast('Copia guardada.');
      });
  } else if (d['quita']) {
    if (!d['sure']) {
      d['sure'] = '1';
      b.textContent = '¿Seguro?';
      return;
    }
    if (G?.id === d['quita']) {
      clearTimeout(timer);
      timer = 0;
    }
    void store.remove(d['quita']).then(showMenu);
  }
});
$('menu').onclick = $('menu2').onclick = () => void showMenu();

/* ---------- Mover páginas arrastrando las miniaturas ---------- */
{
  const s = $('strip');
  let g: { i: number; x: number; y: number; id: number; b: HTMLElement; clon: HTMLElement | null; a: number } | null =
      null,
    espera = 0,
    soltado = false;
  const quit = () => {
    clearTimeout(espera);
    g?.clon?.remove();
    g?.b.classList.remove('sale');
    for (const m of s.querySelectorAll('.raya')) m.remove();
    g = null;
    arrastrando = false;
  };
  const lift = () => {
    if (!g) return;
    const r = g.b.getBoundingClientRect();
    g.clon = g.b.cloneNode(true) as HTMLElement;
    g.clon.className = 'vuela';
    g.clon.removeAttribute('data-p');
    g.clon.style.width = r.width + 'px';
    g.clon.style.height = r.height + 'px';
    document.body.append(g.clon);
    g.b.classList.add('sale');
    s.insertAdjacentHTML('beforeend', '<i class="raya"></i>');
    arrastrando = true;
    s.setPointerCapture(g.id);
    move(g.x, g.y);
  };
  const move = (x: number, y: number) => {
    if (!g?.clon) return;
    g.clon.style.translate = `${x}px ${y}px`;
    const box = s.getBoundingClientRect();
    if (x < box.left + 30) s.scrollLeft -= 12;
    else if (x > box.right - 30) s.scrollLeft += 12;
    // Cae antes de la primera miniatura cuyo centro quede a la derecha, siempre entre las tapas.
    const ms = [...s.querySelectorAll<HTMLElement>('[data-p]')],
      k = ms.findIndex((m) => {
        const r = m.getBoundingClientRect();
        return x < r.left + r.width / 2;
      });
    g.a = Math.max(1, Math.min(ms.length - 1, k < 0 ? ms.length : k));
    const r = ms[g.a]!.getBoundingClientRect(),
      q = ms[g.a - 1]!.getBoundingClientRect();
    s.querySelector<HTMLElement>('.raya')!.style.left = `${(r.left + q.right) / 2 - box.left + s.scrollLeft}px`;
  };
  s.addEventListener('pointerdown', (ev) => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-p]'),
      i = +(b?.dataset['p'] ?? 0);
    soltado = false;
    if (ev.button || !b || esTapa(G.pages, i)) return;
    g = { i, x: ev.clientX, y: ev.clientY, id: ev.pointerId, b, clon: null, a: i };
    // Con el dedo hay que mantener pulsado, para no estorbar al deslizar la tira.
    if (ev.pointerType === 'touch') espera = window.setTimeout(lift, 350);
  });
  s.addEventListener('pointermove', (ev) => {
    if (!g || ev.pointerId !== g.id) return;
    if (!g.clon) {
      if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 7) return;
      if (ev.pointerType === 'touch') return quit();
      lift();
    }
    move(ev.clientX, ev.clientY);
  });
  s.addEventListener('pointerup', () => {
    if (!g) return;
    const { i, a, clon } = g;
    quit();
    if (!clon) return;
    soltado = true;
    const j = a > i ? a - 1 : a;
    if (j === i) return;
    const [p] = G.pages.splice(i, 1);
    G.pages.splice(j, 0, p!);
    go(j);
    commit();
  });
  s.addEventListener('pointercancel', quit);
  s.addEventListener('dragstart', (ev) => ev.preventDefault());
  s.addEventListener('contextmenu', (ev) => {
    if (g?.clon) ev.preventDefault();
  });
  s.addEventListener(
    'touchmove',
    (ev) => {
      if (g?.clon) ev.preventDefault();
    },
    { passive: false },
  );
  // El clic que sigue a soltar no debe abrir la página de debajo.
  s.addEventListener(
    'click',
    (ev) => {
      if (soltado) ev.stopImmediatePropagation();
      soltado = false;
    },
    true,
  );
}

/* ---------- Arranque ---------- */
// Con el menú ya a la vista, se adelantan las letras que harán falta al abrir el último libro o empezar uno.
void showMenu().then(() =>
  ocioso(() => {
    const letras = libros[0] ? alfabetosDe(libros[0]) : ['pluma', 'tallado', 'gotica', 'mano'];
    void Promise.all([cargar(letras), !libros[0] && import('./ejemplo.json')]).catch(() => {});
  }),
);
