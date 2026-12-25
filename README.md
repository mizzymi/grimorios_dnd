# Grimorios Reimii

Web para crear grimorios de fantasía: páginas de pergamino con textos en dracónico, círculos mágicos y símbolos, que se descargan en PDF. Está hecha en TypeScript, sin servidor y sin dependencias en el navegador: todo lo que necesita, también las letras de la interfaz, va en la propia web.

## Empezar

```sh
npm install
npm run dev      # desarrollo
npm run build    # comprueba los tipos y genera dist/
npm run build:unico  # toda la web en un solo archivo, dist-unico/index.html
```

`dist/` es una web estática: se puede subir a cualquier alojamiento.

### Al publicarla

Indica la dirección pública al compilar, para que los buscadores y las redes la enlacen bien:

```sh
SITIO=https://ejemplo.com/grimorios/ npm run build
```

Con ella se escriben la dirección canónica, las imágenes para compartir (`public/og-image.jpg` y `public/twitter-image.jpg`), `sitemap.xml` y `robots.txt`. Este último solo cuenta si la web está en la raíz del dominio; si está en una carpeta, da de alta el mapa del sitio en Google Search Console.

## Qué se descarga y cuándo

- El menú llega ya escrito en `index.html` y se ve antes de que arranque el código. `paintMenu`, en `src/main.ts`, lo rehace con los libros guardados: si cambias uno, cambia el otro.
- Cada alfabeto se descarga la primera vez que hace falta. Si un dibujo se pide antes de que lleguen sus letras, sale vacío y se repinta solo.
- Los botones de los símbolos usan versiones pequeñas que se generan al compilar.
- Los fondos de papel se pintan en un hilo aparte.
- El libro de ejemplo (`src/ejemplo.json`) se descarga aparte del código inicial.
- Las miniaturas se dibujan de una en una, desde la página actual, para que un libro largo no congele la web al abrirlo.

## Cómo está organizado

| Archivo                 | Qué hace                                                        |
| ----------------------- | --------------------------------------------------------------- |
| `src/alinear.ts`        | Alinear, repartir y el imán de las guías                        |
| `src/libro.ts`          | Portada, contraportada y qué dos páginas se ven juntas          |
| `src/nube.ts`           | Copia de los libros en la cuenta, solo dentro de claude.ai      |
| `src/main.ts`           | Editor: panel, arrastre, historial y descargas                  |
| `src/plantillas.ts`     | Elementos nuevos y páginas ya montadas                          |
| `src/render.ts`         | Convierte textos, círculos y marcos en trazados                 |
| `src/circulos.ts`       | Trazos de los círculos y el círculo del dracónico               |
| `src/circulosIdioma.ts` | La forma de círculo propia de cada idioma                       |
| `src/destino.ts`        | Lo que el texto de un círculo decide: semilla y símbolos        |
| `src/sentido.ts`        | De qué elemento habla un texto                                  |
| `src/desgaste.ts`       | Recorte de la tinta gastada                                     |
| `src/mesas.ts`          | Las mesas de fondo                                              |
| `src/art.ts`            | Geometría y figuras                                             |
| `src/elementos.ts`      | Los símbolos (los 13 elementos) y su versión a una tinta        |
| `src/ejemplo.json`      | El libro de ejemplo, como sale de «Guardar copia»               |
| `src/simbolos/`         | Una imagen `.webp` por símbolo, y el sello arcano               |
| `src/papel.ts`          | Fondos de papel, tintas y metales                               |
| `src/pdf.ts`            | Escritor de PDF vectorial                                       |
| `src/almacen.ts`        | Guardado en el navegador y copias                               |
| `src/pergamino.ts`      | Dibujo de los fondos, en un hilo aparte                         |
| `src/alfabetos/`        | Un `.json` por alfabeto, con sus letras, y sus fichas           |
| `vite.config.ts`        | Compilación, datos para buscadores y versión de un solo archivo |

## Añadir un idioma

1. Crea `src/alfabetos/<idioma>.json` con la forma `{ "g": { … } }` (tipo `Trazos` de `src/tipos.ts`). Cada letra es `[ancho, trazado]` en milésimas del tamaño, con la `y` hacia abajo, la línea base en 0 y solo órdenes `M L Q C Z` absolutas.
2. Apúntalo en `ALFABETOS`, en `src/alfabetos/fichas.ts`, con su nombre, su idioma, el ancho del espacio y `magic: true`.

Con eso ya aparece en el selector y en la lista de la portada. En `HABLANTES`, en el mismo archivo, se dice quién lo habla. El número de idiomas también se cita en los textos de `index.html`.

Para darle su propio círculo mágico, añade una función en `src/circulosIdioma.ts` y apúntala en `POR_IDIOMA`; si no, usa el del común.

Los textos se transcriben letra a letra; no se traducen a un vocabulario inventado.

## Añadir un símbolo

1. Guarda la imagen, con fondo transparente y recortada al dibujo, en `src/simbolos/<nombre>.webp` (unos 860 px de alto).
2. Apúntala en `LISTA`, en `src/elementos.ts`, con su nombre, su tamaño y sus dos colores principales (los usan los círculos).
3. Si quieres que los círculos la usen al leer ciertas palabras, añade esas palabras en `PALABRAS`, en `src/sentido.ts`.

## Créditos y licencias

- Dracónico a pluma (Iokharic), élfico (Rellanic y Espruar), enano (Davek y Dethek), gnomo (Qijomi), mediano (Reanaarian), orco (Kargi), goblin (Mara's Eye), abisal (Barazhad), celestial (Celestial), silvano (Olde Espruar), primordial (Mage Script), infracomún (High Drowic), habla profunda (Ophidian) y común de los Reinos (Thorass): tipografías de [Pixel Sagas](http://www.pixelsagas.com) (Neale Davidson). Uso personal y no comercial; un uso comercial necesita su licencia.
- Infernal: Tenka Digi. Uso personal y no comercial.
- Gigante: Ny Stormning, de Cannot Into Space Fonts. SIL Open Font License.
- Dracónico tallado: vectorizado de la tabla de referencia del proyecto. Las cifras son de Iokharic.
- Dibujos de los elementos: aportados por mizzymi.
- Caveat, Pirata One, IM Fell English, Alegreya Sans y Grenze Gotisch: SIL Open Font License.

Proyecto de aficionados, sin relación con Wizards of the Coast.
