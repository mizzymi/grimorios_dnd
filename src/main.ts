import './estilo.css';
import { ALFABETOS } from './alfabetos';
import { clean, store } from './almacen';
import { FIG, SYM } from './art';
import { ORIGINAL, claveImagen, getPixels, imageUrl, type Pixeles } from './elementos';
import { alfabeto } from './letras';
import { TIPOS, getPaper, inkFor, type Fondo } from './papel';
import { makePDF, type ImagenPDF, type PaginaPDF } from './pdf';
import { BORDERS, C, PAGES, S, STYLES, T, book, keyEl, newPage, page, sample, uid } from './plantillas';
import { H, W, border, el, matrix } from './render';
import type { Capa, ElImagen, Elemento, Grimorio, Pagina, Punto } from './tipos';

type Vista = 'add' | 'edit' | 'page' | 'books';
interface Arrastre {
  k: string;
  p: Punto;
  e: Elemento;
  h: number;
  id: number;
}
declare global {
  interface Window {
    claude?: {
      use(name: 'downloads'): Promise<{ save(r: { filename: string; data: Blob }): Promise<unknown> } | null>;
    };
  }
}

const $ = (id: string) => document.getElementById(id)!;
const $i = (id: string) => $(id) as HTMLInputElement;
const $b = (id: string) => $(id) as HTMLButtonElement;
const dlg = $('exp') as HTMLDialogElement;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const clone = <O>(o: O): O => JSON.parse(JSON.stringify(o)) as O;
const papers: Partial<Record<string, Fondo>> = {}; // fondos ya generados
let G: Grimorio;
let cur = 0,
  sel: string | null = null,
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
  if (!(await store.put(clone(G))) && !warned) {
    warned = true;
    toast('Este navegador no deja guardar. Usa «Guardar copia» en Libros.');
  }
};
const save = () => {
  clearTimeout(timer);
  timer = window.setTimeout(flush, 500);
};
addEventListener('pagehide', () => {
  if (timer) void flush();
});

/* ---------- Dibujo ---------- */
// Cuando termina de prepararse un símbolo a una tinta, se repinta.
const refresh = () => {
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
  E = () => P().els.find((e) => e.id === sel);
const body = (e: Elemento, p: Pagina, r: boolean) => {
  const o = el(e, inkFor(p.paper), r),
    im =
      e.t === 'img'
        ? `<image href="${G.imgs[e.src] || ''}" width="${e.w}" height="${e.h}" preserveAspectRatio="none"${e.mul ? ' style="mix-blend-mode:multiply"' : ''}/>`
        : '';
  return { o, h: `<rect width="${o.w}" height="${o.h}" fill="transparent"/>${im}${paths(o.layers)}` };
};
const back = (p: Pagina): string =>
  (papers[p.paper]
    ? `<image href="${papers[p.paper]!.url}" width="${W}" height="${H}" preserveAspectRatio="none"/>`
    : (void loadPaper(p.paper), '')) +
  paths(border(p.border, inkFor(p.paper), read && alfabeto(p.blang).magic ? 'libro' : p.blang, p.bphrase));
const loadPaper = (id: string) =>
  getPaper(id).then((x) => {
    if (!papers[id]) {
      papers[id] = x;
      draw();
      strip();
    }
  });
const group = (e: Elemento, p: Pagina, id: boolean) => {
  const b = body(e, p, read && id);
  return `<g ${id ? `class="el" data-id="${e.id}"` : ''} transform="matrix(${matrix(e, b.o.h).join(' ')})">${b.h}</g>`;
};
let svg: SVGSVGElement;
function draw(): void {
  if (!svg) {
    $('stage').innerHTML =
      `<svg id="page" viewBox="0 0 ${W} ${H}" role="group" aria-label="Página del grimorio"><g id="g-back"></g><g id="g-els" style="isolation:auto"></g><g id="g-sel"></g></svg>`;
    svg = document.querySelector<SVGSVGElement>('#page')!;
    wire();
    size();
  }
  $('g-back').innerHTML = back(P());
  $('g-els').innerHTML = P()
    .els.map((e) => group(e, P(), true))
    .join('');
  marks();
}
// Redibuja solo un elemento mientras se edita.
function touch(e: Elemento): void {
  const g = $('g-els').querySelector(`[data-id="${e.id}"]`);
  if (!g) return draw();
  const b = body(e, P(), read);
  g.setAttribute('transform', `matrix(${matrix(e, b.o.h).join(' ')})`);
  g.innerHTML = b.h;
  marks();
}
function marks(): void {
  const e = E();
  if (!e) {
    $('g-sel').innerHTML = '';
    return;
  }
  const o = el(e, inkFor(P().paper), read),
    u = W / svg.getBoundingClientRect().width,
    r = 7 * u,
    big = 20 * u,
    a = '#2f6bff',
    h = o.h,
    w = o.w;
  const dot = (k: string, x: number, y: number, c: string) =>
    `<g class="h" data-h="${k}" style="cursor:${c}"><circle cx="${x}" cy="${y}" r="${big}" fill="transparent"/><circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${a}" stroke-width="${2 * u}"/></g>`;
  const top = e.y > 40 ? -26 * u : h + 26 * u;
  $('g-sel').innerHTML =
    `<g transform="matrix(${matrix(e, h).join(' ')})"><rect width="${w}" height="${h}" fill="none" stroke="${a}" stroke-width="${1.5 * u}" stroke-dasharray="${5 * u} ${4 * u}" pointer-events="none"/><path d="M${w / 2} ${top < 0 ? 0 : h}L${w / 2} ${top}" stroke="${a}" stroke-width="${1.5 * u}"/>${dot('rot', w / 2, top, 'grab')}${e.t === 'text' && !e.vert ? dot('w', w, h / 2, 'ew-resize') : ''}${dot('s', w, h, 'nwse-resize')}</g>`;
}
const mini = (p: Pagina) =>
  `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${back(p)}${p.els.map((e) => group(e, p, false)).join('')}</svg>`;
let st = 0;
const strip = (now = false) => {
  clearTimeout(st);
  st = window.setTimeout(
    () => {
      $('strip').innerHTML =
        G.pages
          .map(
            (p, i) =>
              `<button data-p="${i}" aria-label="Página ${i + 1}"${i === cur ? ' aria-current="page"' : ''}>${mini(p)}</button>`,
          )
          .join('') + '<button class="plus" id="padd" aria-label="Añadir página" title="Añadir página">+</button>';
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
    w = Math.max(120, Math.min(aw, (ah * W) / H)) * zoom;
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String((w * H) / W));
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
  cur = Math.min(cur, G.pages.length - 1);
  if (!E()) sel = null;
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
const langs = (v: string) => {
  const g: Grupos = {};
  for (const [k, a] of Object.entries(ALFABETOS)) (g[a.group] ??= {})[k] = a.name;
  return Object.entries(g)
    .map(([n, o]) => `<optgroup label="${esc(n)}">${opts(o, v)}</optgroup>`)
    .join('');
};
const symOpts = (v: string) => {
  const g: Grupos = {};
  for (const [k, s] of Object.entries(SYM))
    if (!s.old || k === v) (g[s.old ? 'De versiones anteriores' : s.group] ??= {})[k] = s.name;
  return Object.entries(g)
    .map(([n, o]) => `<optgroup label="${esc(n)}">${opts(o, v)}</optgroup>`)
    .join('');
};
const F = {
  range: (k: string, l: string, v: number, a: number, b: number, s = 1, u = '') =>
    `<label>${l}<output id="o-${k}">${+(+v).toFixed(2)}${u}</output><input type="range" id="f-${k}" data-k="${k}" data-u="${u}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`,
  sel: (k: string, l: string, h: string) => `<label>${l}<select id="f-${k}" data-k="${k}">${h}</select></label>`,
  txt: (k: string, l: string, v: string) => `<label>${l}<input id="f-${k}" data-k="${k}" value="${esc(v)}"></label>`,
  chk: (k: string, l: string, v: number) =>
    `<label class="chk"><input type="checkbox" id="f-${k}" data-k="${k}"${v ? ' checked' : ''}>${l}</label>`,
  col: (k: string, l: string, v: string, original = false) => {
    const i = inkFor(P().paper),
      n: Record<string, string> = {
        ...(original && { [ORIGINAL]: 'Colores originales' }),
        tinta: 'Tinta',
        sangre: 'Sangre',
        lapis: 'Lapislázuli',
        oro: 'Oro',
        verde: 'Verde',
        sepia: 'Sepia',
      };
    return `<h3>${l}</h3><div class="cols">${Object.keys(n)
      .map(
        (c) =>
          `<button data-col="${k}" data-v="${c}" style="--c:${c === ORIGINAL ? 'conic-gradient(#c8432b,#e2a13a,#7f9a4b,#3f8f88,#6a62a8,#c8432b)' : i(c)}" aria-label="${n[c]}" title="${n[c]}" aria-pressed="${c === v}"></button>`,
      )
      .join('')}</div>`;
  },
};
const symIcon = (id: string) => {
  const s = SYM[id]!;
  if (s.img) return `<img src="${s.img}" alt="">`;
  return `<svg viewBox="-4 ${(s.h - s.w) / 2 - 4} ${s.w + 8} ${s.w + 8}" aria-hidden="true"><path d="${s.s || 'M0 0'}" fill="none" stroke="currentColor" stroke-width="${s.w / 24}" stroke-linecap="round" stroke-linejoin="round"/>${s.f ? `<path d="${s.f}" fill="currentColor"/>` : ''}</svg>`;
};
const circIcon = (k: string) => {
  const o = el(
    C(0, 0, 200, k, {
      id: 'icono',
      outer: 'fuego y ceniza',
      inner: 'dragon',
      lw: 1.6,
    }),
    (c) => (c === 'sangre' ? 'var(--acc)' : 'currentColor'),
  );
  return `<svg viewBox="${{ caligrafico: '-10 0 220 260', quebrado: '-14 -14 228 228' }[k] ?? '0 0 200 200'}" aria-hidden="true">${paths(o.layers)}</svg>`;
};
const icons: Record<string, string> = {};
const symGrid = () => {
  const g: Record<string, string[]> = {},
    n = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase(),
    f = n(q);
  for (const [k, s] of Object.entries(SYM))
    if (!s.old && n(s.name + ' ' + s.group).includes(f)) (g[s.group] ??= []).push(k);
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

const VIEWS: Record<Vista, () => string> = {
  add: () => `<h2>Escritura</h2><div class="two">${[
    ['pluma', 'Dracónico a pluma'],
    ['tallado', 'Dracónico tallado'],
    ['col', 'Columna vertical'],
    ['titulo', 'Título gótico'],
    ['nota', 'Nota a mano'],
    ['key', 'Tabla del alfabeto'],
  ]
    .map(([k, n]) => `<button data-add="${k}">${n}</button>`)
    .join('')}</div>
      <h2>Círculos mágicos</h2><div class="circ">${Object.entries(STYLES)
        .filter(([k]) => k !== 'texto')
        .map(([k, n]) => `<button data-circ="${k}">${(icons[k] ??= circIcon(k))}${n}</button>`)
        .join(
          '',
        )}</div><button data-circ="texto" style="width:100%;margin-top:8px">Que el texto elija el estilo</button><p class="note">El dibujo nace de lo que escribas en el círculo.</p>
      <h2>Símbolos</h2><input id="buscar" type="search" placeholder="Buscar: fuego, rayo, sombra…" aria-label="Buscar símbolo" value="${esc(q)}"><div id="symgrid">${symGrid()}</div>
      <h2>Tus dibujos</h2><button data-act="img">Subir una imagen</button><p class="note">Los dibujos con fondo blanco se funden con el pergamino.</p>`,
  edit: () => {
    const e = E();
    if (!e)
      return `<h2>Elementos de la página</h2>${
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
        F.sel('lang', 'Alfabeto', langs(e.lang)) +
        F.range('size', 'Tamaño', e.size, 8, 110) +
        F.col('color', 'Color', e.color) +
        F.sel(
          'cap',
          'Iniciales grandes',
          opts({ 0: 'Ninguna', 1: 'Solo la primera', 2: 'En cada párrafo' }, e.cap || 0),
        ) +
        (e.vert
          ? ''
          : F.sel('align', 'Alineación', opts({ left: 'Izquierda', center: 'Centro', right: 'Derecha' }, e.align))) +
        F.range('lh', 'Interlineado', e.lh, 0.9, 2.6, 0.05) +
        F.chk('vert', 'En columna vertical', e.vert) +
        (e.vert
          ? ''
          : F.chk('tr', 'Traducción pequeña debajo', e.tr) +
            F.chk('ul', 'Subrayado en rojo', e.ul) +
            F.chk('wob', 'Pulso de escribano', e.wob));
    if (e.t === 'sym')
      h +=
        F.sel('sym', 'Símbolo', symOpts(e.sym)) +
        F.range('w', 'Tamaño', Math.round(e.w), 12, SYM[e.sym]!.img ? 290 : 560) +
        (SYM[e.sym]!.img ? '' : F.range('lw', 'Grosor', e.lw, 0.5, 8, 0.1)) +
        F.col('color', 'Color', e.color, !!SYM[e.sym]!.img);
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
        F.sel('lang', 'Alfabeto', langs(e.lang)) +
        (e.style === 'clasico' && !e.auto
          ? F.sel('fig', 'Figura', opts(Object.fromEntries(Object.entries(FIG).map(([k, f]) => [k, f[0]])), e.fig))
          : '') +
        (!e.auto && (e.style === 'clasico' || e.style === 'quebrado')
          ? F.sel(
              'node',
              e.style === 'clasico' ? 'Símbolo en las puntas' : 'Símbolo en los sectores',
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
        F.col('color', 'Color principal', e.color) +
        F.col('color2', 'Color secundario', e.color2);
    if (e.t === 'key')
      h +=
        F.sel('lang', 'Alfabeto', langs(e.lang)) +
        F.range('w', 'Tamaño', Math.round(e.w), 150, 540) +
        F.col('color', 'Color', e.color);
    if (e.t === 'img') h += F.chk('mul', 'Fundir con el papel', e.mul);
    return (
      h +
      F.range('rot', 'Giro', Math.round(e.rot), -180, 180, 1, '°') +
      `<div class="two"><button data-act="up">Traer delante</button><button data-act="down">Llevar detrás</button><button data-act="dup">Duplicar</button><button data-act="del">Eliminar</button></div>`
    );
  },
  page: () => {
    const p = P();
    return (
      `<h2>Página ${cur + 1} de ${G.pages.length}</h2>` +
      F.sel('p.paper', 'Papel', opts(Object.fromEntries(Object.entries(TIPOS).map(([k, t]) => [k, t.name])), p.paper)) +
      F.sel('p.border', 'Marco', opts(BORDERS, p.border)) +
      (p.border === 'runas'
        ? F.txt('p.bphrase', 'Frase del marco', p.bphrase) + F.sel('p.blang', 'Alfabeto del marco', langs(p.blang))
        : '') +
      `<div class="two"><button data-act="pleft"${cur ? '' : ' disabled'}>Mover atrás</button><button data-act="pright"${cur < G.pages.length - 1 ? '' : ' disabled'}>Mover adelante</button><button data-act="pdup">Duplicar</button><button data-act="pdel"${G.pages.length > 1 ? '' : ' disabled'}>Eliminar página</button></div><h2>Añadir página</h2><div class="two">${Object.entries(
        PAGES,
      )
        .map(([k, [n]]) => `<button data-page="${k}">${n}</button>`)
        .join('')}</div>`
    );
  },
  books: () =>
    `<h2>Tus grimorios</h2><div id="list"></div><button data-act="new" style="width:100%">Empezar un grimorio nuevo</button><button data-act="demo" style="width:100%;margin-top:6px">Abrir el libro de ejemplo</button><h2>Copias</h2><div class="two"><button data-act="exp">Guardar copia</button><button data-act="imp">Abrir copia</button></div><p class="note">Los grimorios se guardan solos en este navegador. Guarda una copia para llevarlos a otro dispositivo.</p><h2>Créditos</h2><p class="note">Dracónico a pluma: tipografía Iokharic de Pixel Sagas (Neale Davidson), para uso personal no comercial. Letras legibles: Caveat, Pirata One e IM Fell English. Proyecto de aficionados, sin relación con Wizards of the Coast.</p>`,
};
function panel(t?: Vista): void {
  if (t) tab = t;
  for (const k of ['add', 'edit', 'page', 'books'] as const)
    $('tab-' + k).setAttribute('aria-selected', String(k === tab));
  const keep = document.activeElement?.id,
    y = $('panel').scrollTop,
    same = $('panel').dataset['v'] === tab + sel;
  $('panel').innerHTML = VIEWS[tab]();
  $('panel').dataset['v'] = tab + sel;
  $('panel').scrollTop = same ? y : 0;
  if (same && keep)
    $('panel')
      .querySelector<HTMLElement>('#' + CSS.escape(keep))
      ?.focus();
  if (tab === 'books') void list();
}
async function list() {
  if (timer) await flush();
  const all = (await store.all()) ?? [G],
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
  G = g;
  // Los círculos de versiones anteriores no tenían estas opciones.
  for (const e of G.pages.flatMap((p) => p.els))
    if (e.t === 'circle' && e.full === undefined)
      Object.assign(e, { full: 1 }, e.auto === undefined && { auto: 1, seed: 0 });
  cur = 0;
  sel = null;
  undo = [];
  redo = [];
  last = snap();
  $i('titulo').value = G.title;
  draw();
  strip(true);
  hist();
  save();
}
function select(id: string | null) {
  const ch = sel !== id;
  sel = id;
  marks();
  if (id && (ch || tab !== 'edit')) panel('edit');
  else if (ch && tab === 'edit') panel();
}
function add(e: Elemento, focus = false) {
  P().els.push(e);
  sel = null;
  draw();
  select(e.id);
  commit();
  if (focus && matchMedia('(hover:hover)').matches) document.querySelector<HTMLTextAreaElement>('#f-text')?.select();
}
function go(i: number) {
  cur = Math.max(0, Math.min(G.pages.length - 1, i));
  sel = null;
  draw();
  strip(true);
  panel();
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
  const pg = full.startsWith('p.'),
    k = pg ? full.slice(2) : full,
    e = pg ? undefined : E();
  if (!pg && !e) return;
  const v = f.type === 'checkbox' ? +f.checked : f.type === 'range' || k === 'cap' ? +f.value : f.value;
  // Los nombres de campo del panel coinciden con las propiedades del elemento o de la página.
  Object.assign(e ?? P(), { [k]: v });
  if (e?.t === 'text' && e.vert) e.w = e.size * 1.25 * e.text.split('\n').length;
  else if (e?.t === 'text' && k === 'vert') e.w = 300;
  if (f.type === 'range') $('o-' + full).textContent = +(+v).toFixed(2) + (f.dataset['u'] ?? '');
  if (e) touch(e);
  else draw();
});
$('panel').addEventListener('change', (ev) => {
  const k = (ev.target as HTMLElement).dataset['k'];
  if (!k) return;
  commit();
  if (['style', 'auto', 'vert', 'sym', 'p.border', 'p.paper'].includes(k)) panel();
});
$('panel').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  const d = b.dataset,
    cx = (w: number) => (W - w) / 2 + (Math.random() - 0.5) * 40,
    cy = 300 + (Math.random() - 0.5) * 60;
  if (d['add']) {
    const m: Record<string, () => Elemento> = {
      pluma: () => T(cx(320), cy, 320, 26, 'pluma', 'Escribe aquí tu conjuro', { lh: 1.5 }),
      tallado: () => T(cx(320), cy, 320, 26, 'tallado', 'Escribe aquí tu conjuro', { lh: 1.5 }),
      col: () => T(cx(30), 160, 27.5, 22, 'tallado', 'Escribe aquí', { vert: 1, cap: 1 }),
      titulo: () => T(cx(400), 90, 400, 48, 'gotica', 'Título', { wob: 0, cap: 1, align: 'center' }),
      nota: () => T(cx(220), cy, 220, 17, 'mano', 'Una nota al margen'),
      key: () => keyEl(cx(360), 200, 360, 'pluma'),
    };
    return add(m[d['add']]!(), d['add'] !== 'key');
  }
  if (d['circ'])
    return add(
      C(cx(340), 200, 340, d['circ'], {
        color: d['circ'] === 'quebrado' ? 'sangre' : 'tinta',
      }),
    );
  if (d['sym']) {
    return add(S(cx(80), cy, 80, d['sym']));
  }
  if (d['col']) {
    const e = E();
    if (!e) return;
    Object.assign(e, { [d['col']]: d['v'] });
    touch(e);
    commit();
    return panel();
  }
  if (d['pick']) return select(d['pick']);
  if (d['page']) {
    G.pages.splice(cur + 1, 0, newPage(d['page']));
    go(cur + 1);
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
  const g = await store.get(id);
  if (g) {
    open(g);
    panel();
  }
}
async function kill(id: string) {
  if (id === G.id) {
    clearTimeout(timer);
    timer = 0;
  }
  await store.remove(id);
  if (id === G.id) open((await store.all())?.[0] ?? blankBook());
  panel();
}
const blankBook = () => book('Mi grimorio', [newPage('portada')]);
function act(a: string): void {
  const e = E(),
    L = P().els,
    i = e ? L.indexOf(e) : -1,
    p = P();
  if (a === 'del' && e) {
    L.splice(i, 1);
    sel = null;
    draw();
    panel();
  } else if (a === 'dup' && e) {
    const n = { ...clone(e), id: uid(), x: e.x + 16, y: e.y + 16 };
    L.push(n);
    draw();
    select(n.id);
  } else if (a === 'up' && e) {
    L.splice(i, 1);
    L.push(e);
    draw();
  } else if (a === 'down' && e) {
    L.splice(i, 1);
    L.unshift(e);
    draw();
  } else if (a === 'seed' && e?.t === 'circle') {
    e.seed++;
    touch(e);
  } else if (a === 'pdup') {
    G.pages.splice(cur + 1, 0, { ...clone(p), id: uid(), els: p.els.map((x) => ({ ...clone(x), id: uid() })) });
    go(cur + 1);
  } else if (a === 'pdel') {
    G.pages.splice(cur, 1);
    go(cur);
    toast('Página eliminada. Puedes deshacerlo.');
  } else if (a === 'pleft' || a === 'pright') {
    const j = cur + (a === 'pleft' ? -1 : 1);
    G.pages.splice(cur, 1);
    G.pages.splice(j, 0, p);
    go(j);
  } else if (a === 'demo') {
    void flush().then(() => {
      open(sample());
      panel();
    });
    return;
  } else if (a === 'new') {
    void flush().then(() => {
      open(blankBook());
      panel('add');
    });
    return;
  } else if (a === 'exp')
    return void deliver(new Blob([JSON.stringify(G)], { type: 'application/json' }), file('json'));
  else if (a === 'imp')
    return pick('.json,application/json', async (f) => {
      try {
        const g = clean(JSON.parse(await f.text()));
        await flush();
        open(g);
        panel();
        toast('Copia abierta.');
      } catch {
        toast('Ese archivo no es una copia de un grimorio.');
      }
    });
  else if (a === 'img') return pick('image/*', image);
  commit();
}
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
      mul: P().paper === 'noche' ? 0 : 1,
      rot: 0,
    });
  } catch {
    toast('No he podido abrir esa imagen. Prueba con un PNG o JPG.');
  }
}

/* ---------- Ratón, dedo y teclado ---------- */
function wire() {
  let g: Arrastre | null = null;
  const pt = (ev: PointerEvent): Punto => {
    const r = svg.getBoundingClientRect();
    return [((ev.clientX - r.left) * W) / r.width, ((ev.clientY - r.top) * H) / r.height];
  };
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button) return;
    const at = ev.target as Element,
      h = at.closest<SVGGElement>('.h'),
      t = at.closest<SVGGElement>('.el');
    if (!h && !t) return select(null);
    ev.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (t && !h) select(t.dataset['id']!);
    const e = E();
    if (!e) return;
    const o = el(e, (c) => c, read);
    g = { k: h ? h.dataset['h']! : 'move', p: pt(ev), e: { ...e }, h: o.h, id: ev.pointerId };
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', (ev) => {
    if (!g || ev.pointerId !== g.id) return;
    const e = E(),
      p = pt(ev),
      dx = p[0] - g.p[0],
      dy = p[1] - g.p[1],
      o = g.e;
    if (!e) return;
    if (g.k === 'move') {
      e.x = o.x + dx;
      e.y = o.y + dy;
      const mid = e.x + e.w / 2;
      if (Math.abs(mid - W / 2) < 4) e.x = W / 2 - e.w / 2;
      $('g-els')
        .querySelector(`[data-id="${e.id}"]`)
        ?.setAttribute('transform', `matrix(${matrix(e, g.h).join(' ')})`);
      return marks();
    }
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
    const moved = g.k !== 'move';
    g = null;
    const b = snap() !== last;
    commit();
    if (b && moved) panel();
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('dblclick', () => document.getElementById('f-text')?.focus());
}
$('strip').addEventListener('click', (ev) => {
  const b = (ev.target as Element).closest('button');
  if (!b) return;
  if (b.id === 'padd') {
    panel('page');
    $('panel').querySelector('[data-page]')?.scrollIntoView({ block: 'center' });
  } else go(+(b.dataset['p'] ?? 0));
});
for (const k of ['add', 'edit', 'page', 'books'] as const) $('tab-' + k).onclick = () => panel(k);
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('titulo').oninput = () => {
  G.title = $i('titulo').value;
};
$('titulo').onchange = commit;
$('leer').onclick = () => {
  read = !read;
  $('leer').setAttribute('aria-pressed', String(read));
  draw();
};
$('zin').onclick = () => {
  zoom = Math.min(4, zoom * 1.3);
  size();
};
$('zout').onclick = () => {
  zoom = Math.max(0.5, zoom / 1.3);
  size();
};
$('zfit').onclick = () => {
  zoom = 1;
  size();
};
addEventListener('keydown', (ev) => {
  if (dlg.open) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? ''),
    c = ev.ctrlKey || ev.metaKey,
    k = ev.key.toLowerCase();
  if (c && k === 's') {
    ev.preventDefault();
    void flush().then(() => {
      if (!warned) toast('Guardado en este navegador.');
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
  const e = E();
  if (!e) return;
  if (k === 'delete' || k === 'backspace') {
    ev.preventDefault();
    act('del');
  } else if (c && k === 'd') {
    ev.preventDefault();
    act('dup');
  } else if (k === 'escape') select(null);
  else if (k.startsWith('arrow') && !document.activeElement?.closest?.('aside,header,nav')) {
    ev.preventDefault();
    const s = ev.shiftKey ? 10 : 1;
    e.x += k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0;
    e.y += k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0;
    touch(e);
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
      items: PaginaPDF['items'] = [
        { m: [1, 0, 0, 1, 0, 0], layers: border(p.border, ink, p.blang, p.bphrase), img: null },
      ];
    for (const e of p.els) {
      const o = el(e, ink, false);
      for (const l of o.layers) if (l.img) symbols.set(claveImagen(l.img), await getPixels(l.img));
      items.push({ m: matrix(e, o.h), layers: o.layers, img: e.t === 'img' && G.imgs[e.src] ? await pix(e) : null });
    }
    out.push({ bg: b, items });
  }
  return makePDF({ symbols, title: G.title || 'Grimorio', width: W, height: H, scale, pages: out });
}
$('pdf').onclick = () => dlg.showModal();
$('exp-go').onclick = async () => {
  const b = $b('exp-go');
  b.disabled = true;
  b.textContent = 'Preparando…';
  try {
    const pages = $i('exp-pages').value === 'one' ? [P()] : [...G.pages];
    if ($i('exp-key').checked) {
      const used = new Set<string>();
      for (const p of pages) {
        if (p.border === 'runas') used.add(p.blang);
        for (const e of p.els) if ('lang' in e) used.add(e.lang);
      }
      for (const l of used)
        if (alfabeto(l).magic)
          pages.push(
            page(
              [T(80, 70, 435, 34, 'gotica', alfabeto(l).name, { align: 'center', wob: 0 }), keyEl(87, 140, 420, l)],
              { paper: P().paper },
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

/* ---------- Arranque ---------- */
void (async () => {
  const all = await store.all();
  open(all?.length ? all.sort((a, b) => b.at - a.at)[0]! : sample());
  panel();
})();
