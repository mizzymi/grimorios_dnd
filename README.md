# Grimorios Reimii

Web para crear grimorios de fantasía: páginas de pergamino con textos en dracónico, círculos mágicos y símbolos, que se descargan en PDF. Está hecha en TypeScript, sin servidor y sin dependencias en el navegador.

## Empezar

```sh
npm install
npm run dev      # desarrollo
npm run build    # comprueba los tipos y genera dist/
```

`dist/` es una web estática: se puede subir a cualquier alojamiento.

## Cómo está organizado

| Archivo                 | Qué hace                                                   |
| ----------------------- | ---------------------------------------------------------- |
| `src/alinear.ts`        | Alinear, repartir y el imán de las guías                   |
| `src/libro.ts`          | Portada, contraportada y qué dos páginas se ven juntas     |
| `src/nube.ts`           | Copia de los libros en la cuenta, solo dentro de claude.ai |
| `src/main.ts`           | Editor: panel, arrastre, historial y descargas             |
| `src/plantillas.ts`     | Elementos nuevos y páginas ya montadas                     |
| `src/render.ts`         | Convierte textos, círculos y marcos en trazados            |
| `src/circulos.ts`       | Trazos de los círculos y el círculo del dracónico          |
| `src/circulosIdioma.ts` | La forma de círculo propia de cada idioma                  |
| `src/destino.ts`        | Lo que el texto de un círculo decide: semilla y símbolos   |
| `src/sentido.ts`        | De qué elemento habla un texto                             |
| `src/desgaste.ts`       | Recorte de la tinta gastada                                |
| `src/mesas.ts`          | Las mesas de fondo                                         |
| `src/art.ts`            | Geometría y figuras                                        |
| `src/elementos.ts`      | Los símbolos (los 13 elementos) y su versión a una tinta   |
| `src/ejemplo.json`      | El libro de ejemplo, como sale de «Guardar copia»          |
| `src/simbolos/`         | Una imagen `.webp` por símbolo, y el sello arcano          |
| `src/papel.ts`          | Fondos de papel, tintas y metales                          |
| `src/pdf.ts`            | Escritor de PDF vectorial                                  |
| `src/almacen.ts`        | Guardado en el navegador y copias                          |
| `src/alfabetos/`        | Un `.json` por alfabeto                                    |

## Añadir un idioma

1. Crea `src/alfabetos/<idioma>.json` con el tipo `Alfabeto` de `src/tipos.ts`. Cada letra es `[ancho, trazado]` en milésimas del tamaño, con la `y` hacia abajo, la línea base en 0 y solo órdenes `M L Q C Z` absolutas.
2. Pon `"magic": true` y apúntalo en `src/alfabetos/index.ts`.

Con eso ya aparece en el selector. En `HABLANTES`, en el mismo archivo, se dice quién lo habla.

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
- Caveat, Pirata One e IM Fell English: SIL Open Font License.

Proyecto de aficionados, sin relación con Wizards of the Coast.
