// Ficha de cada alfabeto. Los dibujos de las letras van aparte, en su .json, y se descargan al usarlos.
// Este archivo no importa nada en ejecución: también lo lee vite.config.ts para escribir la lista de idiomas en la página.
import type { Alfabeto } from '../tipos';

/** El orden es el del selector de idiomas. */
export const ALFABETOS: Record<string, Alfabeto> = {
  pluma: { name: 'Dracónico a pluma', group: 'Dracónico', magic: true, s: 542 },
  tallado: { name: 'Dracónico tallado', group: 'Dracónico', magic: true, s: 390 },
  rellanic: { name: 'Élfico a pluma', group: 'Élfico', magic: true, s: 392 },
  espruar: { name: 'Élfico fino', group: 'Élfico', magic: true, s: 387 },
  davek: { name: 'Enano', group: 'Enano', magic: true, s: 480 },
  dethek: { name: 'Enano antiguo', group: 'Enano', magic: true, s: 320 },
  gnomo: { name: 'Gnomo', group: 'Gnomo', magic: true, s: 260 },
  mediano: { name: 'Mediano', group: 'Mediano', magic: true, s: 400 },
  gigante: { name: 'Gigante', group: 'Gigante', magic: true, s: 260 },
  orco: { name: 'Orco', group: 'Orco', magic: true, s: 413 },
  goblin: { name: 'Goblin', group: 'Goblin', magic: true, s: 480 },
  infernal: { name: 'Infernal', group: 'Infernal', magic: true, s: 260 },
  abisal: { name: 'Abisal', group: 'Abisal', magic: true, s: 480 },
  celestial: { name: 'Celestial', group: 'Celestial', magic: true, s: 431 },
  silvano: { name: 'Silvano', group: 'Silvano', magic: true, s: 398 },
  primordial: { name: 'Primordial', group: 'Primordial', magic: true, s: 480 },
  infracomun: { name: 'Infracomún', group: 'Infracomún', magic: true, s: 299 },
  profunda: { name: 'Habla profunda', group: 'Habla profunda', magic: true, s: 480 },
  comun: { name: 'Común de los Reinos', group: 'Común de los Reinos', magic: true, s: 480 },
  mano: { name: 'Común a mano', group: 'Común (legible)', s: 278 },
  gotica: { name: 'Común gótica', group: 'Común (legible)', s: 260 },
  libro: { name: 'Común de imprenta', group: 'Común (legible)', s: 260 },
};

/** Quién habla cada idioma. Sale en el selector y también sirve para buscar. */
export const HABLANTES: Record<string, string> = {
  Dracónico: 'Dragones, dracónidos y kobolds',
  Élfico: 'Elfos y semielfos',
  Enano: 'Enanos y duergar',
  Gnomo: 'Gnomos e inventores',
  Mediano: 'Medianos',
  Gigante: 'Gigantes, ogros y goliats',
  Orco: 'Orcos y semiorcos',
  Goblin: 'Goblins, osgos y hobgoblins',
  Infernal: 'Diablos y tiflins',
  Abisal: 'Demonios',
  Celestial: 'Ángeles y aasimars',
  Silvano: 'Hadas y sátiros',
  Primordial: 'Elementales y genios',
  Infracomún: 'Drows y mercaderes de la Infraoscuridad',
  'Habla profunda': 'Azotamentes y contempladores',
  'Común de los Reinos': 'Casi todo el mundo en los Reinos Olvidados',
};
