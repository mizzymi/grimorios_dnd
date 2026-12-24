// Alfabetos disponibles. Para añadir un idioma: crea su .json con el tipo Alfabeto y apúntalo aquí.
import type { Alfabeto } from '../tipos';
import abisal from './abisal.json';
import celestial from './celestial.json';
import comun from './comun.json';
import davek from './davek.json';
import dethek from './dethek.json';
import espruar from './espruar.json';
import gigante from './gigante.json';
import gnomo from './gnomo.json';
import goblin from './goblin.json';
import gotica from './gotica.json';
import infernal from './infernal.json';
import infracomun from './infracomun.json';
import libro from './libro.json';
import mano from './mano.json';
import mediano from './mediano.json';
import orco from './orco.json';
import pluma from './pluma.json';
import primordial from './primordial.json';
import profunda from './profunda.json';
import rellanic from './rellanic.json';
import silvano from './silvano.json';
import tallado from './tallado.json';

// El orden es el del selector de idiomas.
export const ALFABETOS = {
  pluma,
  tallado,
  rellanic,
  espruar,
  davek,
  dethek,
  gnomo,
  mediano,
  gigante,
  orco,
  goblin,
  infernal,
  abisal,
  celestial,
  silvano,
  primordial,
  infracomun,
  profunda,
  comun,
  mano,
  gotica,
  libro,
} as unknown as Record<string, Alfabeto>;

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
