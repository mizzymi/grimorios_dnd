// Alfabetos disponibles. Para añadir un idioma: crea su .json con el tipo Alfabeto y apúntalo aquí.
import type { Alfabeto } from '../tipos';
import gotica from './gotica.json';
import libro from './libro.json';
import mano from './mano.json';
import pluma from './pluma.json';
import tallado from './tallado.json';

export const ALFABETOS = { pluma, tallado, mano, gotica, libro } as unknown as Record<string, Alfabeto>;
