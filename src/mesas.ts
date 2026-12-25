// Mesas sobre las que descansa el libro, pintadas en el navegador (sin imágenes externas).
import { rng } from './art';
import type { Azar } from './tipos';

type Lienzo = CanvasRenderingContext2D;
const W = 1500,
  H = 940;

/** Nubes suaves: una rejilla pequeña de grises estirada a todo el lienzo. */
function nubes(
  x: Lienzo,
  R: Azar,
  nx: number,
  ny: number,
  alfa: number,
  modo: GlobalCompositeOperation = 'soft-light',
) {
  const c = Object.assign(document.createElement('canvas'), { width: nx, height: ny }),
    q = c.getContext('2d')!,
    d = q.createImageData(nx, ny);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = R() * 255;
    d.data.set([v, v, v, 255], i);
  }
  q.putImageData(d, 0, 0);
  x.save();
  x.globalAlpha = alfa;
  x.globalCompositeOperation = modo;
  x.imageSmoothingQuality = 'high';
  x.drawImage(c, 0, 0, W, H);
  x.restore();
}
/** Luz de vela en un punto y penumbra en los bordes. */
function luz(x: Lienzo, cx: number, cy: number, color: string, fuerza: number, borde = 0.62) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, W * 0.6);
  g.addColorStop(0, color);
  g.addColorStop(1, 'transparent');
  x.save();
  x.globalCompositeOperation = 'soft-light';
  x.globalAlpha = fuerza;
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.restore();
  const v = x.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.45, W * 0.68);
  v.addColorStop(0, 'transparent');
  v.addColorStop(1, `rgba(8,3,2,${borde})`);
  x.fillStyle = v;
  x.fillRect(0, 0, W, H);
}
/** Una tabla con su veta, sus nudos y el canto oscuro. */
function tabla(x: Lienzo, R: Azar, x0: number, y0: number, w: number, h: number, [a, b, c]: [number, number, number]) {
  const k = 0.82 + R() * 0.36,
    tono = (m: number, al = 1) => `rgba(${[a, b, c].map((v) => Math.round(Math.min(255, v * k * m))).join()},${al})`;
  x.save();
  x.beginPath();
  x.rect(x0, y0, w, h);
  x.clip();
  x.fillStyle = tono(1);
  x.fillRect(x0, y0, w, h);
  const nudos = Array.from({ length: R() > 0.45 ? 1 + Math.floor(R() * 2) : 0 }, () => ({
    x: x0 + R() * w,
    y: y0 + h * (0.25 + R() * 0.5),
    r: 7 + R() * 12,
  }));
  const f1 = R() * 9,
    f2 = R() * 9;
  for (let i = 0; i < h * 1.1; i++) {
    const y = y0 - 10 + R() * (h + 20),
      osc = R() > 0.42;
    x.strokeStyle = osc ? tono(0.45, 0.1 + R() * 0.24) : tono(1.45, 0.08 + R() * 0.14);
    x.lineWidth = 0.5 + R() * R() * 2.6;
    x.beginPath();
    for (let s = -10; s <= w + 10; s += 22) {
      const px = x0 + s;
      let py = y + Math.sin(px / 170 + f1 + y / 60) * 5 + Math.sin(px / 61 + f2) * 1.6;
      // La veta rodea los nudos
      for (const n of nudos) {
        const dx = (px - n.x) / (n.r * 4.5),
          dy = py - n.y;
        py += Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / (n.r * 2.2)) * n.r * 1.25 * (dy < 0 ? -1 : 1);
      }
      if (s < 0) x.moveTo(px, py);
      else x.lineTo(px, py);
    }
    x.stroke();
  }
  for (const n of nudos)
    for (let r = n.r; r > 1; r -= 2.2) {
      x.strokeStyle = tono(r < n.r * 0.5 ? 0.28 : 0.5, 0.55);
      x.lineWidth = 1.7;
      x.beginPath();
      x.ellipse(n.x, n.y, r * 1.5, r * 0.8, 0, 0, 7);
      x.stroke();
    }
  x.fillStyle = '#ffffff1c';
  x.fillRect(x0, y0 + 2, w, 1.6);
  x.fillStyle = '#000000a6';
  x.fillRect(x0, y0 + h - 3, w, 3);
  x.restore();
}
function tablas(x: Lienzo, R: Azar, n: number, color: [number, number, number], junta: boolean) {
  const h = H / n;
  for (let i = 0; i < n; i++) {
    const corte = junta ? W * (0.15 + R() * 0.7) : W;
    tabla(x, R, 0, i * h, corte, h, color);
    if (!junta) continue;
    tabla(x, R, corte, i * h, W - corte, h, color);
    x.fillStyle = '#000000a0';
    x.fillRect(corte - 1, i * h, 2.5, h);
    for (const [dx, dy] of [
      [-14, 0.22],
      [-14, 0.78],
      [14, 0.22],
      [14, 0.78],
    ] as const) {
      x.fillStyle = '#120a06';
      x.beginPath();
      x.arc(corte + dx, (i + dy) * h, 3.6, 0, 7);
      x.fill();
      x.fillStyle = '#ffffff30';
      x.beginPath();
      x.arc(corte + dx - 1, (i + dy) * h - 1, 1.3, 0, 7);
      x.fill();
    }
  }
}
const PINTAR: Record<string, (x: Lienzo, R: Azar) => void> = {
  madera(x, R) {
    tablas(x, R, 6, [142, 88, 48], true);
    nubes(x, R, 7, 5, 0.35);
    luz(x, W * 0.5, H * 0.3, '#ffdf9e', 0.7);
  },
  taberna(x, R) {
    tablas(x, R, 4, [92, 46, 24], false);
    nubes(x, R, 9, 4, 0.5);
    // Cercos de jarra y salpicaduras de cerveza
    for (let i = 0; i < 9; i++) {
      const cx = R() * W,
        cy = R() * H,
        r = 44 + R() * 16,
        a0 = R() * 6;
      for (let j = 0; j < 3; j++) {
        x.strokeStyle = `rgba(20,7,2,${0.22 + R() * 0.2})`;
        x.lineWidth = 1.5 + R() * 5;
        x.beginPath();
        x.arc(cx + R() * 2, cy + R() * 2, r - j * 2, a0 + R(), a0 + 3.4 + R() * 2.8);
        x.stroke();
      }
      x.fillStyle = 'rgba(20,7,2,.28)';
      for (let j = 0; j < 5; j++) {
        x.beginPath();
        x.arc(cx + (R() - 0.5) * r * 4, cy + (R() - 0.5) * r * 4, 1 + R() * 5, 0, 7);
        x.fill();
      }
    }
    // Tajos de cuchillo
    for (let i = 0; i < 16; i++) {
      const a = R() * W,
        b = R() * H,
        g = R() * 3,
        l = 18 + R() * 70;
      for (const [o, c] of [
        [0, '#0d0402b0'],
        [1.6, '#ffd9a02e'],
      ] as const) {
        x.strokeStyle = c;
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(a, b + o);
        x.lineTo(a + l * Math.cos(g), b + o + l * Math.sin(g));
        x.stroke();
      }
    }
    // Barniz: el reflejo de los faroles
    for (const cx of [W * 0.16, W * 0.5, W * 0.86]) {
      const g = x.createRadialGradient(cx, 0, 0, cx, 0, 300);
      g.addColorStop(0, 'rgba(255,190,100,.42)');
      g.addColorStop(1, 'transparent');
      x.fillStyle = g;
      x.fillRect(0, 0, W, 300);
    }
    luz(x, W * 0.5, 0, '#ffb45a', 0.9, 0.7);
  },
  tapete(x, R) {
    x.fillStyle = '#1f6a43';
    x.fillRect(0, 0, W, H);
    nubes(x, R, 420, 260, 0.3);
    nubes(x, R, W / 2, H / 2, 0.34);
    nubes(x, R, 6, 4, 0.3);
    x.lineWidth = 1;
    for (let i = 0; i < 5200; i++) {
      const a = R() * W,
        b = R() * H,
        g = R() * 7;
      x.strokeStyle = R() > 0.5 ? '#0a2f1c30' : '#9fe0b526';
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a + 6 * Math.cos(g), b + 6 * Math.sin(g));
      x.stroke();
    }
    luz(x, W * 0.5, H * 0.35, '#f4ffd0', 0.6, 0.5);
  },
  piedra(x, R) {
    x.fillStyle = '#17161a';
    x.fillRect(0, 0, W, H);
    const filas = 5,
      h = H / filas;
    for (let i = 0; i < filas; i++)
      for (let a = -R() * 180; a < W;) {
        const w = 170 + R() * 190,
          t = 74 + R() * 34,
          j = () => (R() - 0.5) * 12,
          P = [
            [a + 5 + j() / 3, i * h + 5],
            [a + w / 2, i * h + 5 + j() / 2],
            [a + w - 5, i * h + 5 + j() / 3],
            [a + w - 5 + j() / 3, (i + 0.5) * h],
            [a + w - 5, (i + 1) * h - 5],
            [a + w / 2, (i + 1) * h - 5 + j() / 2],
            [a + 5, (i + 1) * h - 5],
            [a + 5 + j() / 3, (i + 0.5) * h],
          ] as const,
          losa = () => {
            x.beginPath();
            P.forEach(([u, v], k) => {
              const [p, q] = P[(k + 1) % P.length]!;
              if (!k) x.moveTo((u + P[7][0]) / 2, (v + P[7][1]) / 2);
              x.quadraticCurveTo(u, v, (u + p) / 2, (v + q) / 2);
            });
            x.closePath();
          };
        losa();
        x.fillStyle = `rgb(${t} ${t * 0.98} ${t * 1.03})`;
        x.fill();
        x.save();
        x.clip();
        x.lineWidth = 5;
        x.strokeStyle = '#ffffff2b';
        x.translate(3, 3);
        losa();
        x.stroke();
        x.translate(-6, -6);
        x.strokeStyle = '#00000070';
        losa();
        x.stroke();
        x.restore();
        // Grietas
        if (R() > 0.5) {
          let u = a + R() * w,
            v = i * h + 8;
          x.strokeStyle = '#0c0b0ea0';
          x.lineWidth = 1.4;
          x.beginPath();
          x.moveTo(u, v);
          for (let k = 0; k < 5; k++) x.lineTo((u += (R() - 0.5) * 34), (v += 8 + R() * 16));
          x.stroke();
        }
        a += w;
      }
    nubes(x, R, 260, 160, 0.5);
    nubes(x, R, 750, 470, 0.55);
    nubes(x, R, 12, 8, 0.5);
    luz(x, W * 0.5, H * 0.3, '#ffc98a', 0.75, 0.66);
  },
  astral(x, R) {
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1a1640');
    g.addColorStop(0.5, '#2b2260');
    g.addColorStop(1, '#12183c');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    nubes(x, R, 7, 5, 0.7);
    nubes(x, R, 26, 16, 0.4);
    nubes(x, R, W / 2, H / 2, 0.22);
    for (let i = 0; i < 520; i++) {
      x.fillStyle = `rgba(255,${235 + R() * 20},${200 + R() * 55},${0.15 + R() * 0.75})`;
      x.beginPath();
      x.arc(R() * W, R() * H, 0.4 + R() ** 4 * 2.2, 0, 7);
      x.fill();
    }
    // Constelaciones bordadas en oro
    for (let i = 0; i < 9; i++) {
      let u = ((i % 3) + 0.2 + R() * 0.5) * (W / 3),
        v = (Math.floor(i / 3) + 0.2 + R() * 0.5) * (H / 3);
      const P: [number, number][] = [[u, v]];
      for (let k = 0; k < 4 + R() * 3; k++) P.push([(u += (R() - 0.35) * 110), (v += (R() - 0.5) * 100)]);
      x.strokeStyle = '#e6bb6866';
      x.lineWidth = 1.2;
      x.beginPath();
      for (const [a, b] of P) x.lineTo(a, b);
      x.stroke();
      x.fillStyle = '#ffe3a0';
      for (const [a, b] of P) {
        const r = 3 + R() * 4;
        x.beginPath();
        for (let k = 0; k < 8; k++) {
          const z = (k * Math.PI) / 4,
            q = k % 2 ? r * 0.28 : r;
          x.lineTo(a + q * Math.cos(z), b + q * Math.sin(z));
        }
        x.fill();
      }
    }
    luz(x, W * 0.5, H * 0.4, '#b9a8ff', 0.5, 0.55);
  },
};
/** «cuero» es la de siempre y la pinta la hoja de estilos. */
export const MESAS: Record<string, string> = {
  cuero: 'Cuero granate',
  madera: 'Madera',
  taberna: 'Barra de taberna',
  tapete: 'Tapete verde',
  piedra: 'Piedra de mazmorra',
  astral: 'Paño de estrellas',
};
const hechas: Record<string, Promise<string>> = {};
/** Dirección de la imagen de una mesa; vacía para la de cuero. */
export const pintarMesa = (id: string): Promise<string> =>
  (hechas[id] ??= new Promise((ok) => {
    const f = PINTAR[id];
    if (!f) return ok('');
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    f(c.getContext('2d')!, rng(77));
    c.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/jpeg', 0.86);
  }));
