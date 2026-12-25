import { imagetools } from 'vite-imagetools';
import { defineConfig, type Plugin } from 'vite';
import { ALFABETOS, HABLANTES } from './src/alfabetos/fichas.ts';

/**
 * Lo que necesitan los buscadores. La dirección pública se da al compilar:
 * SITIO=https://ejemplo.com/grimorios/ npm run build
 * Sin ella no se escriben la dirección canónica, el mapa del sitio ni las imágenes para compartir, que deben ser absolutas.
 */
function buscadores(): Plugin {
  const sitio = process.env['SITIO'] ? new URL(process.env['SITIO'].replace(/\/*$/, '/')).href : null,
    idiomas = [...new Set(Object.values(ALFABETOS).flatMap((a) => (a.magic ? [a.group] : [])))],
    datos = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Grimorios Reimii',
      description:
        'Editor para crear grimorios de fantasía en idiomas de D&D, con círculos mágicos y símbolos, y descargarlos en PDF.',
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Cualquiera con navegador',
      inLanguage: 'es',
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' },
      featureList: [...idiomas.map((i) => `Escritura en ${i}`), 'Círculos mágicos', 'Descarga en PDF'],
      ...(sitio && { url: sitio, image: sitio + 'og-image.jpg' }),
    };
  return {
    name: 'buscadores',
    transformIndexHtml: (html) =>
      html.replace('<!--idiomas-->', idiomas.map((i) => `<li><b>${i}</b>${HABLANTES[i] ?? ''}</li>`).join('')).replace(
        '<!--sitio-->',
        (sitio
          ? `<link rel="canonical" href="${sitio}" />
    <meta property="og:url" content="${sitio}" />
    <meta property="og:image" content="${sitio}og-image.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Grimorios Reimii: un libro de hechizos morado y dorado en una biblioteca mágica" />
    <meta name="twitter:image" content="${sitio}twitter-image.jpg" />
    `
          : '') + `<script type="application/ld+json">${JSON.stringify(datos).replace(/</g, '\\u003c')}</script>`,
      ),
    generateBundle() {
      if (!sitio) return;
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\n\nSitemap: ${sitio}sitemap.xml\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${sitio}</loc></url></urlset>\n`,
      });
    },
  };
}

/** Con «npm run build:unico», toda la web en un solo index.html, sin archivos al lado. */
function unico(): Plugin {
  return {
    name: 'unico',
    enforce: 'post',
    transformIndexHtml: {
      order: 'pre',
      // Sin archivos al lado no hay nada que precargar ni iconos que enlazar.
      handler: (html) => html.replace(/ *<link\s[^>]*rel="(preload|manifest|icon|apple-touch-icon)"[^>]*>\n/g, ''),
    },
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let s = String(html.source);
      for (const [k, f] of Object.entries(bundle)) {
        if (f === html) continue;
        const n = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Con función, para que los «$» del código no se tomen como patrones.
        if (f.type === 'chunk') {
          // Vite aún no ha rellenado su lista de precargas, que aquí no hace falta.
          const codigo = f.code.replace(/__VITE_PRELOAD__\w*/g, 'void 0').replace(/<\/script/gi, '<\\/script');
          s = s.replace(new RegExp(` *<script[^>]*src="[^"]*${n}"[^>]*></script>\n`), '');
          s = s.replace('</body>', () => `<script type="module">${codigo}</script>\n</body>`);
        } else
          s = s.replace(new RegExp(`<link[^>]*href="[^"]*${n}"[^>]*>`), () => `<style>${String(f.source)}</style>`);
        delete bundle[k];
      }
      html.source = s;
    },
  };
}

// Rutas relativas: la web funciona en cualquier carpeta del servidor.
export default defineConfig(({ mode }) => {
  const uno = mode === 'unico';
  return {
    base: './',
    plugins: [imagetools({ include: /\.webp\?h=/ }), buscadores(), uno && unico()],
    publicDir: uno ? false : 'public',
    build: uno
      ? {
          outDir: 'dist-unico',
          assetsInlineLimit: Infinity,
          cssCodeSplit: false,
          modulePreload: false,
          rolldownOptions: { output: { codeSplitting: false } },
        }
      : {},
  };
});
