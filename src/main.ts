import './fuentes.css';
import './estilo.css';
import { ALFABETOS, HABLANTES, alLlegar, cargar, completo } from './alfabetos';
import { alinear, distribuir, iman, union, type Eje, type Referencia, type Sitio } from './alinear';
import { clean, store, upgrade, type Sitio as Guardado } from './almacen';
import { FIG, SYM } from './art';
import { destino } from './destino';
import {
  DEL_SIMBOLO,
  ELEMENTOS,
  ORIGINAL,
  PALETA,
  claveImagen,
  getPixels,
  idElemento,
  imageUrl,
  type Pixeles,
} from './elementos';
import { FALL, alfabeto, variante } from './letras';
import { HUECO, apertura, esTapa, lados, nombre, vecina } from './libro';
import { CUERO, TIPOS, getPaper, inkFor, oscuro, tono, type Fondo } from './papel';
import type { ImagenPDF, PaginaPDF } from './pdf';
import {
  BORDERS,
  C,
  PAGES,
  S,
  STYLES,
  T,
  GRANATE,
  bound,
  keyEl,
  newCover,
  newPage,
  page,
  sample,
  uid,
} from './plantillas';
import { H, MARCO, W, border, el, matrix } from './render';
import type { Capa, ElImagen, Elemento, Grimorio, Marco4, Matriz, Pagina, Punto } from './tipos';

type Vista = 'add' | 'edit' | 'page' | 'books';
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
    toast('Aquí no se puede guardar. Usa «Guardar copia» en Libros antes de cerrar.');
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
const refresh = () => {
  if (!$('inicio').hidden) void covers();
  if (!G) return;
  draw();
  strip();
};
const paths = (ls: Capa[]) =>
  ls
    .map((l) =>
      l.img
        ? `<image href="${imageUrl(l.img, refresh)}" width="${l.img.w}" height="${l.img.h}" transform="matrix(${l.img.m.join(' ')})"/>`
        : l.d
          ? `<path d="${l.d}" fill="${l.fill || 'none'}"${l.stroke ? ` stroke="${l.stroke}" stroke-width="${l.lw}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`
          : '',
    )
    .join('');
const P = () => G.pages[cur]!,
  /** Lo seleccionado, en el orden de la página. */
  SEL = () => P().els.filter((e) => sels.includes(e.id)),
  /** El elemento que se está editando: solo cuando hay uno. */
  E = () => (sels.length === 1 ? SEL()[0] : undefined);
// Imágenes del libro que se está pintando; en el menú se pintan tapas de otros.
let ajenas: Record<string, string> | null = null;
const body = (e: Elemento, p: Pagina, r: boolean) => {
  const o = el(e, inkFor(p.paper), r),
    im =
      e.t === 'img'
        ? `<image href="${(ajenas ?? G.imgs)[e.src] || ''}" width="${e.w}" height="${e.h}" preserveAspectRatio="none"${e.mul ? ' style="mix-blend-mode:multiply"' : ''}/>`
        : '';
  return { o, h: `<rect width="${o.w}" height="${o.h}" fill="transparent"/>${im}${paths(o.layers)}` };
};
const back = (p: Pagina): string =>
  (papers[p.paper]
    ? `<image href="${papers[p.paper]!.url}" width="${W}" height="${H}" preserveAspectRatio="none"/>`
    : (void loadPaper(p.paper), `<rect width="${W}" height="${H}" fill="${tono(p.paper)}"/>`)) +
  paths(border(p, inkFor(p.paper), read && alfabeto(p.blang).magic ? 'libro' : p.blang));
const loadPaper = (id: string) =>
  getPaper(id).then((x) => {
    if (!papers[id]) {
      papers[id] = x;
      refresh();
    }
  });
const group = (e: Elemento, p: Pagina, id: boolean) => {
  const b = body(e, p, read && id);
  return `<g ${id ? `class="el" data-id="${e.id}"` : ''} transform="matrix(${matrix(e, b.o.h).join(' ')})">${b.h}</g>`;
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
/** Pinta una página en un lado del libro, o en una cara de la hoja que se está pasando. */
function side(c: HTMLElement, i: number | null, live: boolean) {
  const p = i === null ? null : i === HUECO ? page([], { paper: G.pages.at(-2)!.paper }) : G.pages[i]!;
  c.classList.toggle('nada', !p);
  c.classList.toggle('hueco', i === HUECO);
  c.classList.toggle('tapa', i !== null && i !== HUECO && esTapa(G.pages, i));
  if (!p) return;
  const h = c.querySelector('.hoja')!;
  h.setAttribute('aria-label', i === HUECO ? 'Hoja en blanco' : nombre(G.pages, i!));
  h.querySelector('.g-back')!.innerHTML = back(p);
  h.querySelector('.g-els')!.innerHTML = p.els.map((e) => group(e, p, live)).join('');
}
function draw(): void {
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
    if (paso?.quieto !== k) side(c, v[k]!, true);
  });
  // El canto crece con las hojas que quedan a cada lado.
  const b = $('libro'),
    a = apertura(n, cur),
    canto = (k: number, s: 1 | -1) =>
      Array.from(
        { length: Math.min(6, k) },
        (_, i) => `${s * (i + 1) * 1.5}px ${i + 1}px 0 ${i % 2 ? '#d9bd80' : '#8a683a'}`,
      );
  b.dataset['v'] = v[0] === null ? 'portada' : v[1] === null ? 'contra' : 'abierto';
  b.style.setProperty('--tapa0', tono(G.pages[0]!.paper));
  b.style.setProperty('--tapa1', tono(G.pages[n - 1]!.paper));
  b.style.setProperty('--canto0', [...canto(v[1] === null ? n - 2 : a, -1), '0 0 0 transparent'].join());
  b.style.setProperty(
    '--canto1',
    [...canto(v[0] === null ? n - 2 : Math.ceil((n - 2) / 2) - a + 1, 1), '0 0 0 transparent'].join(),
  );
  $b('ant').disabled = vecina(n, cur, -1) === null;
  $b('sig').disabled = vecina(n, cur, 1) === null;
  focusSide();
}
/** Pasa el trabajo al lado donde está la página actual. */
function focusSide(): void {
  const k = Math.max(0, vista().indexOf(cur));
  if (svg !== hojas[k]) for (const g of ['sel', 'guias']) capa(g).innerHTML = '';
  svg = hojas[k]!;
  caras.forEach((c, i) => c.classList.toggle('activa', i === k));
  marks();
}
/** Hace girar una hoja del libro. antes: lo que se veía; hay que llamarla con «cur» ya cambiado. */
function flip(dir: 1 | -1): void {
  const from = dir > 0 ? 1 : 0,
    hoja = document.createElement('div'),
    old = caras[from]!.cloneNode(true) as HTMLElement,
    next = caras[1 - from]!.cloneNode(true) as HTMLElement;
  old.querySelector('.g-sel')!.innerHTML = '';
  side(next, vista()[1 - from]!, false);
  hoja.className = 'girando ' + (dir > 0 ? 'der' : 'izq');
  for (const c of [old, next]) {
    c.classList.remove('activa');
    c.insertAdjacentHTML('beforeend', '<i class="sombra"></i>');
    hoja.append(c);
  }
  next.classList.add('dorso');
  $('libro').append(hoja);
  if (zoom <= 1) $('stage').classList.add('pasando');
  const t = { duration: 850, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' as const },
    a = hoja.animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${dir * -180}deg)` }], t);
  for (const x of hoja.querySelectorAll('.sombra')) x.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], t);
  const acabar = () => {
    if (paso?.acabar !== acabar) return;
    paso = null;
    a.cancel();
    hoja.remove();
    $('stage').classList.remove('pasando');
    draw();
  };
  paso = { quieto: 1 - from, acabar };
  a.onfinish = acabar;
}
// Redibuja solo un elemento mientras se edita.
function touch(e: Elemento): void {
  const g = capa('els').querySelector(`[data-id="${e.id}"]`);
  if (!g) return draw();
  const b = body(e, P(), read);
  g.setAttribute('transform', `matrix(${matrix(e, b.o.h).join(' ')})`);
  g.innerHTML = b.h;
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
  const o = el(e, inkFor(P().paper), read),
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
  `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${back(p)}${p.els.map((e) => group(e, p, false)).join('')}</svg>`;
let st = 0,
  arrastrando = false; // con una miniatura en el aire no se rehace la tira
const strip = (now = false) => {
  clearTimeout(st);
  st = window.setTimeout(
    () => {
      if (arrastrando) return strip();
      $('strip').innerHTML =
        G.pages
          .map(
            (p, i) =>
              `<button data-p="${i}"${!esTapa(G.pages, i) && i % 2 && i < G.pages.length - 2 ? ' class="par"' : ''} aria-label="${nombre(G.pages, i)}" title="${nombre(G.pages, i)}"${i === cur ? ' aria-current="page"' : ''}>${mini(p)}</button>`,
          )
          .join('') + '<button class="plus" id="padd" aria-label="Añadir página" title="Añadir página">+</button>';
      $('strip').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    now ? 0 : 350,
  );
};
function size() {
  if (!svg) return;
  const s = $('stage'),
    cs = getComputedStyle(s),
    aw = s.clientWidth - 2 * parseFloat(cs.paddingLeft),
    ah = s.clientHeight - 2 * parseFloat(cs.paddingTop),
    w = Math.max(90, Math.min(aw / 2, (ah * W) / H)) * zoom;
  for (const h of hojas) {
    h.setAttribute('width', String(w));
    h.setAttribute('height', String((w * H) / W));
  }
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
  for (const [k, s] of Object.entries(SYM)) (g[s.group] ??= {})[k] = s.name;
  return Object.entries(g)
    .map(([n, o]) => `<optgroup label="${esc(n)}">${opts(o, v)}</optgroup>`)
    .join('');
};
const RUEDA = 'conic-gradient(#c8432b,#e2a13a,#7f9a4b,#3f8f88,#6a62a8,#c8432b)';
const ESPECIALES = new Set([ORIGINAL, DEL_SIMBOLO, 'igual', 'marco', '']);
const TINTEROS: Record<string, string> = {
  tinta: 'Tinta',
  sangre: 'Sangre',
  lapis: 'Lapislázuli',
  oro: 'Oro',
  verde: 'Verde',
  sepia: 'Sepia',
};
const nombreColor = (c: string) => {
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
  const i = inkFor(P().paper),
    cuero = k === 'p.cuero',
    show = (c: string) => special[c] ?? (cuero ? c : c === ORIGINAL || c === DEL_SIMBOLO ? RUEDA : i(c)),
    own = v !== '' && !(v in n),
    boton = (c: string, name: string, id = '') =>
      `<button type="button"${id && ` id="${id}"`} data-col="${k}" data-v="${c}" style="--c:${show(c)}" aria-label="${name}" title="${name}" aria-pressed="${c === v}"></button>`;
  const mano = cuero
    ? [G.pages[0]!, G.pages[G.pages.length - 1]!]
        .filter((p) => p.paper.startsWith(CUERO))
        .map((p) => p.paper.slice(CUERO.length))
    : coloresAMano();
  // Los valores propios de este campo, como «Colores originales», van delante
  const fila = [...new Set([...Object.keys(n).filter((c) => ESPECIALES.has(c)), ...mano])],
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
    )}</div><label class="own">Otro color<input type="color" id="f-${k}" data-k="${k}" value="${/^#/.test(show(v)) ? show(v) : '#7a3b2e'}"${own ? ' data-on' : ''}></label></details></div>`;
};
const CUEROS: Record<string, string> = {
  '#5c1a27': 'Granate',
  '#1f4030': 'Verde bosque',
  '#1d2f5c': 'Azul noche',
  '#56331b': 'Castaño',
  '#1f1a1e': 'Negro',
  '#472654': 'Violeta',
  '#d8c49a': 'Vitela',
  ...Object.fromEntries(ELEMENTOS.map((id) => [PALETA[id]![0], SYM[id]!.name])),
};
// El cuero enseña su color tal cual, sin el ajuste que llevan las tintas.
const ASIS = Object.fromEntries(Object.keys(CUEROS).map((c) => [c, c]));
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
        ...TINTEROS,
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
      oro: 'Oro',
    }),
};
const symIcon = (id: string) => `<img src="${SYM[id]!.mini}" alt="" loading="lazy" decoding="async">`;
const circIcon = (k: string) => {
  const o = el(
    C(0, 0, 200, k, {
      id: 'icono',
      outer: 'fuego y ceniza',
      inner: 'dragon',
      lang: G.lang,
      lw: 1.6,
    }),
    (c) => `light-dark(${inkFor('blanco')(c)}, ${inkFor('noche')(c)})`,
  );
  return `<svg viewBox="${{ texto: '-12 -12 224 224', caligrafico: '-10 0 220 260', quebrado: '-14 -14 228 228' }[k] ?? '0 0 200 200'}" aria-hidden="true">${paths(o.layers)}</svg>`;
};
const icons: Record<string, string> = {};
/** Cada botón de escritura enseña un trozo de lo que añade. */
const MUESTRAS: Record<string, () => Elemento> = {
  texto: () => T(0, 0, 900, 40, G.lang, 'conjuro', { cap: 1 }),
  runas: () => T(0, 0, 900, 40, variante(G.lang), 'rey', { color: 'sangre' }),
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
  if (sello === G.title && $('sello').innerHTML) return;
  sello = G.title;
  const o = el(
    C(0, 0, 600, 'clasico', {
      id: 'sello',
      outer: G.title || 'grimorio',
      inner: G.title || 'grimorio',
      center: '',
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
  for (const [k, s] of Object.entries(SYM)) if (n(s.name + ' ' + s.group).includes(f)) (g[s.group] ??= []).push(k);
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
        ? 'Círculo: ' + (e.outer || STYLES[e.style]!)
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
const pickBox = () =>
  `<h2>Seleccionar varios</h2><div class="two"><button data-act="varios" aria-pressed="${varios}">Elegir tocando</button><button data-act="todo"${P().els.length ? '' : ' disabled'}>Seleccionar todo</button></div><p class="note">${varios ? 'Toca cada elemento para añadirlo o quitarlo.' : 'Con ratón: Mayús y clic, o arrastra un recuadro desde un hueco vacío.'}</p>`;
/** La página sin el margen que ocupan los marcos. */
const HOJA: Marco4 = [64, 64, W - 64, H - 64];
function align(a: string): void {
  const [k, eje, s] = a.split(':'),
    x = +eje! as Eje,
    es = SEL(),
    cajas = es.map(bounds),
    r = es.length > 1 ? ref : 'pagina',
    d = k === 'd' ? distribuir(cajas, x, r, HOJA) : alinear(cajas, x, +s! as Sitio, r, HOJA);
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
      <h2>Círculos mágicos</h2><div class="circ propio"><button data-circ="texto">${(icons['texto' + G.lang] ??= circIcon('texto'))}Círculo ${esc(alfabeto(G.lang).group.toLowerCase())}</button></div><p class="note">Cada idioma tiene su propia forma, y lo que escribas en el círculo cambia los detalles.</p>
      <h2>Otras formas de círculo</h2><div class="circ">${Object.entries(STYLES)
        .filter(([k]) => k !== 'texto')
        .map(([k, n]) => `<button data-circ="${k}">${(icons[k + G.lang] ??= circIcon(k))}${n}</button>`)
        .join('')}</div>
      <h2>Símbolos</h2><input id="buscar" type="search" placeholder="Buscar: fuego, rayo, sombra…" aria-label="Buscar símbolo" value="${esc(q)}"><div id="symgrid">${symGrid()}</div>
      <h2>Tus dibujos</h2><button data-act="img">Subir una imagen</button><p class="note">Los dibujos con fondo blanco se funden con el pergamino.</p>`,
  edit: () => {
    const e = E(),
      n = SEL().length;
    if (n > 1)
      return (
        `<h2>${n} elementos seleccionados</h2>${colorDeVarios()}${alignBox(n)}<p class="note">Arrastra uno y se mueven todos.</p>` +
        `<div class="two"><button data-act="up">Traer delante</button><button data-act="down">Llevar detrás</button><button data-act="dup">Duplicar</button><button data-act="del">Eliminar</button></div>${pickBox()}`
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
    let h = `<h2>${NAMES[e.t]}</h2>`;
    if (e.t === 'text')
      h +=
        `<label>Escribe en español<textarea id="f-text" data-k="text">${esc(e.text)}</textarea></label>` +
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
          ? F.col('trColor', 'Color de la traducción', e.trColor, [
              'igual',
              'Como la letra',
              inkFor(P().paper)(e.color),
            ])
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
    if (e.t === 'sym')
      h +=
        F.sel('sym', 'Símbolo', symOpts(e.sym)) +
        F.range('w', 'Tamaño', Math.round(e.w), 12, 290) +
        F.col('color', 'Color', e.color, [ORIGINAL, 'Colores originales', RUEDA]);
    if (e.t === 'circle')
      h +=
        F.sel('style', 'Estilo', opts(STYLES, e.style)) +
        F.txt('outer', 'Texto exterior', e.outer) +
        F.txt('inner', 'Texto interior', e.inner) +
        F.chk('auto', 'El texto decide el dibujo', e.auto) +
        (e.auto
          ? '<p class="note">Cada texto da un círculo distinto, y el mismo texto da siempre el mismo. Palabras como fuego, tormenta o sombra ponen su elemento.</p>'
          : '') +
        (e.auto || e.style !== 'clasico'
          ? '<button data-act="seed" style="width:100%;margin-bottom:12px">Otra versión con el mismo texto</button>'
          : '') +
        F.lang('lang', 'Idioma', e.lang) +
        (e.style === 'clasico' && !e.auto
          ? F.sel('fig', 'Figura', opts(Object.fromEntries(Object.entries(FIG).map(([k, f]) => [k, f[0]])), e.fig))
          : '') +
        (!e.auto && ['texto', 'clasico', 'quebrado'].includes(e.style)
          ? F.sel(
              'node',
              e.style === 'clasico' ? 'Símbolo en las puntas' : 'Símbolo alrededor',
              opts({ '': 'Ninguno' }, e.node) + symOpts(e.node),
            )
          : '') +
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
      F.range('rot', 'Giro', Math.round(e.rot), -180, 180, 1, '°') +
      alignBox(1) +
      `<div class="two"><button data-act="up">Traer delante</button><button data-act="down">Llevar detrás</button><button data-act="dup">Duplicar</button><button data-act="del">Eliminar</button></div>` +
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
            inkFor(p.paper)(MARCO[p.border]![0]),
          ]) +
          F.col('p.bcolor2', 'Color de los remates', p.bcolor2, [
            'marco',
            'El propio del marco',
            inkFor(p.paper)(MARCO[p.border]![1]),
          ])
        : '') +
      (p.border === 'runas'
        ? F.txt('p.bphrase', 'Frase del marco', p.bphrase) + F.lang('p.blang', 'Idioma del marco', p.blang)
        : '') +
      (tapa
        ? `<button data-act="tapas" style="width:100%">Igualar ${cur ? 'la portada' : 'la contraportada'} a esta</button><p class="note">Copia el material, el marco y sus colores. Los textos y dibujos no cambian.</p>`
        : `<div class="two"><button data-act="pleft"${cur > 1 ? '' : ' disabled'}>Mover atrás</button><button data-act="pright"${cur < G.pages.length - 2 ? '' : ' disabled'}>Mover adelante</button><button data-act="pdup">Duplicar</button><button data-act="pdel"${G.pages.length > 3 ? '' : ' disabled'}>Eliminar página</button></div>`) +
      `<h2>Añadir página</h2><div class="two">${Object.entries(PAGES)
        .map(([k, [n]]) => `<button data-page="${k}">${n}</button>`)
        .join('')}</div>`
    );
  },
  books: () =>
    `<h2>Tus grimorios</h2><div id="list"></div><button data-act="menu" style="width:100%">Volver al menú</button><h2>Copias</h2><div class="two"><button data-act="exp">Guardar copia</button><button data-act="imp">Abrir copia</button></div><p class="note">Todos tus grimorios se guardan solos. Guarda una copia para llevarlos a otro dispositivo.</p><h2>Créditos</h2><p class="note">Alfabetos de fantasía: Pixel Sagas (Neale Davidson), Infernal de Tenka Digi, para uso personal no comercial; gigante, Ny Stormning de Cannot Into Space Fonts. Letras legibles: Caveat, Pirata One e IM Fell English. Proyecto de aficionados, sin relación con Wizards of the Coast.</p>`,
};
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
  for (const k of ['add', 'edit', 'page', 'books'] as const)
    $('tab-' + k).setAttribute('aria-selected', String(k === tab));
  const keep = document.activeElement?.id,
    y = $('panel').scrollTop,
    same = $('panel').dataset['v'] === tab + sels;
  $('panel').innerHTML = VIEWS[tab]();
  $('panel').dataset['v'] = tab + sels;
  $('panel').scrollTop = same ? y : 0;
  if (same && keep)
    $('panel')
      .querySelector<HTMLElement>('#' + CSS.escape(keep))
      ?.focus();
  fit();
  if (tab === 'books') void list();
}
async function list() {
  if (timer) await flush();
  const all = await store.all(),
    box = document.getElementById('list');
  if (!box) return;
  box.innerHTML = '';
  for (const g of all.sort((a, b) => b.at - a.at)) {
    const d = document.createElement('div');
    d.className = 'book';
    if (g.id === G.id) d.dataset['on'] = '1';
    const a = document.createElement('button'),
      b = document.createElement('button');
    a.textContent = g.title || 'Sin título';
    a.dataset['open'] = g.id;
    b.textContent = 'Borrar';
    b.dataset['kill'] = g.id;
    d.append(a, b);
    box.append(d);
  }
}
function open(g: Grimorio) {
  paso?.acabar();
  G = upgrade(g);
  abierta = 1;
  cur = 1;
  sels = [];
  varios = false;
  undo = [];
  redo = [];
  last = snap();
  $i('titulo').value = G.title;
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
  if (antes !== abierta && !matchMedia('(prefers-reduced-motion: reduce)').matches) flip(abierta > antes ? 1 : -1);
  draw();
  strip(true);
  panel();
}
const turn = (d: 1 | -1) => {
  const i = vecina(G.pages.length, cur, d);
  if (i !== null) go(i);
};
/** Donde entra una página nueva: detrás de la actual, pero siempre entre las tapas. */
const slot = () => Math.min(cur + 1, G.pages.length - 1);
/** Llena el hueco del final con una página en blanco del mismo papel que la de al lado. */
function blankPage() {
  const at = G.pages.length - 1;
  G.pages.splice(at, 0, page([], { paper: G.pages[at - 1]!.paper, blang: G.lang }));
  go(at);
  commit();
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
  const pg = full.startsWith('p.'),
    k = pg ? full.slice(2) : full,
    e = pg ? undefined : E();
  if (!pg && !e) return;
  const v = f.type === 'checkbox' ? +f.checked : f.type === 'range' || k === 'cap' ? +f.value : f.value;
  if (k === 'cuero') return; // el cuero se rehace al soltar el selector
  if (pg && k === 'paper') {
    P().paper = v === 'cuero' ? CUERO + '#5c1a27' : String(v);
    return draw();
  }
  // Los nombres de campo del panel coinciden con las propiedades del elemento o de la página.
  Object.assign(e ?? P(), { [k]: v });
  if (e?.t === 'text' && e.vert) e.w = e.size * 1.25 * e.text.split('\n').length;
  else if (e?.t === 'text' && k === 'vert') e.w = 300;
  if (f.type === 'range') $('o-' + full).textContent = +(+v).toFixed(2) + (f.dataset['u'] ?? '');
  if (e) touch(e);
  else draw();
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
  if (k === 'p.cuero') {
    P().paper = CUERO + f.value;
    draw();
  }
  commit();
  if (
    f.type === 'color' ||
    ['style', 'auto', 'vert', 'sym', 'cap', 'ul', 'tr', 'ref', 'p.border', 'p.paper'].includes(k)
  )
    panel();
});
$('panel').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  const d = b.dataset,
    cx = (w: number) => (W - w) / 2 + (Math.random() - 0.5) * 40,
    cy = 300 + (Math.random() - 0.5) * 60;
  if (d['add']) {
    const m: Record<string, () => Elemento> = {
      texto: () => T(cx(320), cy, 320, 26, G.lang, 'Escribe aquí tu conjuro', { lh: 1.5 }),
      runas: () => T(cx(420), cy, 420, 56, variante(G.lang), 'Poder', { align: 'center', color: 'sangre' }),
      col: () => T(cx(30), 160, 27.5, 22, variante(G.lang), 'Escribe aquí', { vert: 1, cap: 1 }),
      titulo: () => T(cx(400), 90, 400, 48, 'gotica', 'Título', { wob: 0, cap: 1, align: 'center' }),
      nota: () => T(cx(220), cy, 220, 17, 'mano', 'Una nota al margen'),
      key: () => keyEl(cx(360), 200, 360, G.lang),
    };
    return add(m[d['add']]!(), d['add'] !== 'key');
  }
  if (d['circ']) return add(C(cx(340), 200, 340, d['circ'], { lang: G.lang }));
  if (d['sym']) {
    return add(S(cx(80), cy, 80, d['sym']));
  }
  if (d['lang']) return pickLang(d['lang']);
  if (d['col'] === 'varios') {
    tintar(d['v']!);
    commit();
    return panel();
  }
  if (d['col']) {
    const pg = d['col'].startsWith('p.'),
      e = pg ? undefined : E();
    if (!pg && !e) return;
    if (d['col'] === 'p.cuero') P().paper = CUERO + d['v'];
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
    G.pages.splice(at, 0, newPage(d['page'], G.lang));
    go(at);
    return commit();
  }
  if (d['open']) {
    if (d['open'] !== G.id) void swap(d['open']);
    return;
  }
  if (d['kill']) {
    if (!d['sure']) {
      d['sure'] = '1';
      b.textContent = '¿Seguro?';
      return;
    }
    void kill(d['kill']);
    return;
  }
  if (d['act']) act(d['act']);
});
async function swap(id: string) {
  await flush();
  const g = (await store.all()).find((x) => x.id === id);
  if (g) await enter(clone(g));
}
async function kill(id: string) {
  if (id === G.id) {
    clearTimeout(timer);
    timer = 0;
  }
  await store.remove(id);
  if (id === G.id) return showMenu();
  panel();
}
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
  if (a === 'todo') return pickAll(L.map((x) => x.id));
  if (a === 'del' && es.length) {
    p.els = rest;
    sels = [];
    draw();
    panel();
  } else if (a === 'dup' && es.length) {
    const n = es.map((x) => ({ ...clone(x), id: uid(), x: x.x + 16, y: x.y + 16 }));
    L.push(...n);
    draw();
    pickAll(n.map((x) => x.id));
  } else if (a === 'up' && es.length) {
    p.els = [...rest, ...es];
    draw();
  } else if (a === 'down' && es.length) {
    p.els = [...es, ...rest];
    draw();
  } else if (a === 'seed' && e?.t === 'circle') {
    e.seed++;
    touch(e);
  } else if (a === 'pdup') {
    G.pages.splice(cur + 1, 0, { ...clone(p), id: uid(), els: p.els.map((x) => ({ ...clone(x), id: uid() })) });
    go(cur + 1);
  } else if (a === 'pdel') {
    G.pages.splice(cur, 1);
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
  } else if (a === 'menu') return void showMenu();
  else if (a === 'exp') return void deliver(new Blob([JSON.stringify(G)], { type: 'application/json' }), file('json'));
  else if (a === 'imp') return importar();
  else if (a === 'img') return pick('image/*', image);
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
        HOJA,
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
for (const k of ['add', 'edit', 'page', 'books'] as const) $('tab-' + k).onclick = () => panel(k);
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

/* ---------- Descargas ---------- */
// Dentro de claude.ai las descargas pasan por su propia API; en cualquier otra web se usa un enlace normal.
const caps = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
const file = (x: string) =>
  (
    G.title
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
      ink = inkFor(bg ? p.paper : 'blanco'),
      marco = await completo(() => border(p, ink, p.blang)),
      items: PaginaPDF['items'] = [{ m: [1, 0, 0, 1, 0, 0], layers: marco, img: null }];
    for (const e of p.els) {
      const o = await completo(() => el(e, ink, false));
      for (const l of o.layers) if (l.img) symbols.set(claveImagen(l.img), await getPixels(l.img));
      items.push({ m: matrix(e, o.h), layers: o.layers, img: e.t === 'img' && G.imgs[e.src] ? await pix(e) : null });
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
    // Al cambiar de idioma el círculo toma la forma del nuevo
    if (e.t === 'circle') e.style = 'texto';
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
    n = [
      'oro',
      'tinta',
      'sangre',
      'lapis',
      'verde',
      'sepia',
      ...['fuego', 'magma', 'agua', 'rayo', 'naturaleza', 'mistico'].map((id) => PALETA[idElemento(id)]![1]),
    ];
  return `<div class="campo"><span>${l}</span><div class="cols">${n
    .map(
      (c) =>
        `<button type="button" id="n-${campo}-${c.replace('#', '')}" data-tinta="${campo}" data-v="${c}" style="--c:${i(c)}" aria-label="${nombreColor(c)}" title="${nombreColor(c)}" aria-pressed="${c === v}"></button>`,
    )
    .join(
      '',
    )}<input type="color" id="n-${campo}" data-tinta="${campo}" value="${i(v)}" aria-label="${l}: otro color" title="Otro color"${n.includes(v) ? '' : ' data-on'}></div></div>`;
};
const cover = (g: Pick<Grimorio, 'pages' | 'imgs'>) => {
  ajenas = g.imgs;
  const h = mini(g.pages[0]!);
  ajenas = null;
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
function paintMenu() {
  const [u, ...otros] = libros,
    foco = document.activeElement?.id;
  if (nuevo) {
    const cuero = nuevo.paper.slice(CUERO.length);
    $('menu-in').innerHTML =
      `<h1>Un libro nuevo</h1><div class="crear"><div class="tomo" id="previa"></div><form id="crear"><label>Título<input id="n-t" maxlength="80" placeholder="Mi grimorio" value="${esc(nuevo.title)}"></label>${F.lang('n', 'Idioma', nuevo.lang)}<div class="campo"><span>Color del cuero</span><div class="cols">${Object.entries(
        CUEROS,
      )
        .slice(0, 7)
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
    $('menu-in').innerHTML = `<h1>Taller de grimorios</h1><div class="mesa">${
      u
        ? `<button class="carta" data-m="seguir"><span class="tomo" data-tapa="${u.id}"></span><b>Seguir con el último</b><span>${esc(u.title || 'Sin título')}</span><small>${cuando(u.at)}</small></button>`
        : ''
    }<button class="carta" data-m="nuevo"><span class="tomo vacio">+</span><b>Nuevo libro</b><span>Elige título, idioma y colores</span></button></div>${
      otros.length
        ? `<h2>Tus otros grimorios (${otros.length})</h2><div class="balda">${otros.map((g) => `<div><button class="carta" data-abre="${g.id}"><span class="tomo" data-tapa="${g.id}"></span><span>${esc(g.title || 'Sin título')}</span></button><button class="quita" data-quita="${g.id}">Borrar</button></div>`).join('')}</div>`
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
    nada: 'Aquí no se puede guardar: los libros se perderán al cerrar la página. Dentro de cada uno, en «Libros», puedes guardar una copia.',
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
      open(clone(g));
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
let entrando: Grimorio | null = null;
/** Entra en un libro: aparece cerrado y se abre por donde se dejó. */
async function enter(g: Grimorio, estrena = false) {
  entrando = g;
  $('inicio').setAttribute('aria-busy', 'true');
  try {
    await cargar(alfabetosDe(g));
  } catch (e) {
    console.error(e);
    if (entrando === g) toast('No se han podido descargar las letras. Revisa la conexión y vuelve a intentarlo.');
    return;
  } finally {
    if (entrando === g) $('inicio').removeAttribute('aria-busy');
  }
  if (entrando !== g) return;
  const pag = Math.max(1, marcapaginas(g.id) ?? g.pag ?? 1);
  $('inicio').hidden = true;
  document.querySelector('header')!.inert = document.querySelector('main')!.inert = false;
  open(g);
  if (estrena) save();
  panel('add');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return go(pag);
  cur = 0;
  abierta = 0;
  draw();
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
  void enter(bound(title, dentro, lang, paper, { letra, adorno }), true);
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
    nuevo = { title: '', lang: 'pluma', paper: GRANATE, letra: 'oro', adorno: 'oro' };
    paintMenu();
    if (matchMedia('(hover:hover)').matches) $('n-t').focus();
  } else if (m === 'lista') {
    nuevo = null;
    paintMenu();
  } else if (m === 'ejemplo') void enter(sample(), true);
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
  else if (d['quita']) {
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
const ocioso = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
void showMenu().then(() =>
  ocioso(
    () => void cargar(libros[0] ? alfabetosDe(libros[0]) : ['pluma', 'tallado', 'gotica', 'mano']).catch(() => {}),
  ),
);
