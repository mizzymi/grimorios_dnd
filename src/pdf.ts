// Escritor de PDF mínimo: trazados vectoriales, imágenes y opacidad. Sin dependencias.
import { parse } from './art';
import { claveImagen, type Pixeles } from './elementos';
import type { Capa, Matriz } from './tipos';

type Bytes = Uint8Array<ArrayBuffer>;
export interface ImagenPDF {
  key: string;
  data: Uint8ClampedArray;
  w: number;
  h: number;
  dw: number;
  dh: number;
  mul: boolean;
}
export interface PaginaPDF {
  bg: { jpg: Bytes; w: number; h: number } | null;
  items: { m: Matriz; layers: Capa[]; img: ImagenPDF | null }[];
}
interface Opciones {
  /** Píxeles de los símbolos con imagen que usan las capas, por claveImagen. */
  symbols: Map<string, Pixeles>;
  title: string;
  width: number;
  height: number;
  scale: number;
  pages: PaginaPDF[];
}

export async function makePDF({ symbols, title, width, height, scale, pages }: Opciones): Promise<Blob> {
  const enc = new TextEncoder(),
    parts: Bytes[] = [],
    off = [0];
  let pos = 0,
    count = 0;
  const put = (x: string | Bytes) => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    parts.push(b);
    pos += b.length;
  };
  const ref = () => ++count;
  const obj = (id: number, body: string, data?: Bytes) => {
    off[id] = pos;
    put(`${id} 0 obj\n`);
    if (data) {
      put(body.replace(/>>$/, `/Length ${data.length}>>`) + '\nstream\n');
      put(data);
      put('\nendstream');
    } else put(body);
    put('\nendobj\n');
  };
  const deflate = async (b: Bytes): Promise<[Bytes, string]> => {
    if (!window.CompressionStream) return [b, ''];
    return [
      new Uint8Array(
        await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer(),
      ),
      '/Filter/FlateDecode',
    ];
  };
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  const rgb = (h: string) => [1, 3, 5].map((i) => n(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
  const ops = (d: string) => {
    let o = '',
      x = 0,
      y = 0;
    for (const [k, a] of parse(d)) {
      if (k === 'Z') {
        o += 'h\n';
        continue;
      }
      if (k === 'Q')
        o +=
          [
            x + (2 / 3) * (a[0]! - x),
            y + (2 / 3) * (a[1]! - y),
            a[2]! + (2 / 3) * (a[0]! - a[2]!),
            a[3]! + (2 / 3) * (a[1]! - a[3]!),
            a[2]!,
            a[3]!,
          ]
            .map(n)
            .join(' ') + ' c\n';
      else if (k === 'L') for (let i = 0; i < a.length; i += 2) o += n(a[i]!) + ' ' + n(a[i + 1]!) + ' l\n';
      else if (k === 'M') {
        o += n(a[0]!) + ' ' + n(a[1]!) + ' m\n';
        for (let i = 2; i < a.length; i += 2) o += n(a[i]!) + ' ' + n(a[i + 1]!) + ' l\n';
      } else o += a.map(n).join(' ') + ' c\n';
      x = a[a.length - 2]!;
      y = a[a.length - 1]!;
    }
    return o;
  };
  put('%PDF-1.5\n%');
  put(new Uint8Array([226, 227, 207, 211, 10]));
  const cat = ref(),
    tree = ref(),
    info = ref(),
    gsMul = ref(),
    kids: number[] = [],
    imgs = new Map<string | Bytes, number>();
  obj(gsMul, '<</Type/ExtGState/BM/Multiply>>');
  const jpegObj = (key: Bytes, w: number, h: number): number => {
    if (!imgs.has(key)) {
      const id = ref();
      obj(
        id,
        `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode>>`,
        key,
      );
      imgs.set(key, id);
    }
    return imgs.get(key)!;
  };
  // Dibujos en color: JPEG para el color y la transparencia aparte, que ocupa mucho menos.
  const photoObj = async (key: string, { data, w, h }: Pixeles): Promise<number> => {
    if (!imgs.has(key)) {
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h }),
        a = new Uint8Array(w * h),
        flat = new ImageData(w, h),
        mean = [0, 0, 0];
      let sum = 0;
      for (let i = 0; i < a.length; i++) {
        a[i] = data[i * 4 + 3]!;
        if (a[i]! > 128) {
          sum++;
          for (const k of [0, 1, 2]) mean[k]! += data[i * 4 + k]!;
        }
      }
      for (let i = 0; i < a.length; i++) {
        for (const k of [0, 1, 2]) flat.data[i * 4 + k] = a[i]! > 8 ? data[i * 4 + k]! : mean[k]! / (sum || 1);
        flat.data[i * 4 + 3] = 255;
      }
      c.getContext('2d')!.putImageData(flat, 0, 0);
      const jpg = new Uint8Array(
        await (
          await new Promise<Blob>((ok, no) =>
            c.toBlob((b) => (b ? ok(b) : no(new Error('Sin memoria para el símbolo'))), 'image/jpeg', 0.92),
          )
        ).arrayBuffer(),
      );
      const m = ref(),
        id = ref(),
        [ad, af] = await deflate(a),
        base = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/BitsPerComponent 8`;
      obj(m, `<<${base}/ColorSpace/DeviceGray${af}>>`, ad);
      obj(id, `<<${base}/ColorSpace/DeviceRGB/SMask ${m} 0 R/Filter/DCTDecode>>`, jpg);
      imgs.set(key, id);
    }
    return imgs.get(key)!;
  };
  const rgbaObj = async ({ key, data, w, h }: ImagenPDF): Promise<number> => {
    if (!imgs.has(key)) {
      const c = new Uint8Array(w * h * 3),
        a = new Uint8Array(w * h);
      for (let i = 0; i < a.length; i++) {
        c[i * 3] = data[i * 4]!;
        c[i * 3 + 1] = data[i * 4 + 1]!;
        c[i * 3 + 2] = data[i * 4 + 2]!;
        a[i] = data[i * 4 + 3]!;
      }
      const m = ref(),
        id = ref(),
        [ad, af] = await deflate(a),
        [cd, cf] = await deflate(c),
        base = `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/BitsPerComponent 8`;
      obj(m, `<<${base}/ColorSpace/DeviceGray${af}>>`, ad);
      obj(id, `<<${base}/ColorSpace/DeviceRGB/SMask ${m} 0 R${cf}>>`, cd);
      imgs.set(key, id);
    }
    return imgs.get(key)!;
  };
  for (const p of pages) {
    const x = new Set<number>();
    let s = `${n(scale)} 0 0 ${n(-scale)} 0 ${n(height * scale)} cm\n1 J 1 j\n`;
    const draw = (id: number, w: number, h: number) => {
      x.add(id);
      s += `${n(w)} 0 0 ${n(-h)} 0 ${n(h)} cm /I${id} Do `;
    };
    if (p.bg) {
      s += 'q ';
      draw(jpegObj(p.bg.jpg, p.bg.w, p.bg.h), width, height);
      s += 'Q\n';
    }
    for (const it of p.items) {
      s += `q ${it.m.map((v) => String(Math.round(v * 1e5) / 1e5)).join(' ')} cm\n`;
      if (it.img) {
        if (it.img.mul) s += '/GM gs ';
        draw(await rgbaObj(it.img), it.img.dw, it.img.dh);
      }
      for (const l of it.layers) {
        if (l.img) {
          const key = claveImagen(l.img),
            px = symbols.get(key);
          if (px) {
            s += `q ${l.img.m.map((v) => String(Math.round(v * 1e5) / 1e5)).join(' ')} cm `;
            draw(await photoObj(key, px), l.img.w, l.img.h);
            s += 'Q\n';
          }
        }
        if (!l.d) continue;
        if (l.fill) s += rgb(l.fill) + ' rg\n' + ops(l.d) + 'f\n';
        if (l.stroke) s += rgb(l.stroke) + ' RG ' + n(l.lw ?? 1) + ' w\n' + ops(l.d) + 'S\n';
      }
      s += 'Q\n';
    }
    const c = ref(),
      id = ref(),
      [data, f] = await deflate(enc.encode(s));
    obj(c, `<<${f}>>`, data);
    obj(
      id,
      `<</Type/Page/Parent ${tree} 0 R/MediaBox[0 0 ${n(width * scale)} ${n(height * scale)}]/Contents ${c} 0 R/Resources<</ExtGState<</GM ${gsMul} 0 R>>/XObject<<${[...x].map((i) => `/I${i} ${i} 0 R`).join('')}>>>>>>`,
    );
    kids.push(id);
  }
  const hex = [...title]
    .flatMap((ch) => (ch.length > 1 ? [ch.charCodeAt(0), ch.charCodeAt(1)] : [ch.charCodeAt(0)]))
    .map((c) => c.toString(16).padStart(4, '0'))
    .join('');
  obj(info, `<</Title<FEFF${hex}>>>`);
  obj(tree, `<</Type/Pages/Count ${kids.length}/Kids[${kids.map((k) => k + ' 0 R').join(' ')}]>>`);
  obj(cat, `<</Type/Catalog/Pages ${tree} 0 R/Lang(es)/ViewerPreferences<</DisplayDocTitle true>>>>`);
  const at = pos;
  put(
    `xref\n0 ${count + 1}\n0000000000 65535 f \n` +
      off
        .slice(1)
        .map((o) => String(o).padStart(10, '0') + ' 00000 n \n')
        .join(''),
  );
  put(`trailer\n<</Size ${count + 1}/Root ${cat} 0 R/Info ${info} 0 R>>\nstartxref\n${at}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
