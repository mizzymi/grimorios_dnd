// De qué elemento habla un texto. Cada palabra suma puntos a un elemento y gana el que más junta:
// «magia de la natura» es naturaleza porque «magia», sola, pesa muy poco.
import { idElemento } from './elementos';

// Con guion final vale el principio de la palabra: «quem-» reconoce «quemar» y «quemadura».
// Sin guion, solo la palabra entera y su plural.
const PALABRAS: Record<string, string> = {
  fuego:
    'fuego fueguito llama- llamarada arder arde ardo arden arda ardan ardi- ardor quem- hoguera fogat- incend- inciner- igne- igni- brasa ascua fenix dragon- piro- pira antorcha chispazo calor calido caliente candente abras- horno infiern- infernal demonio diablo diabl- tiflin balrog salamandra ifrit efreet achicharr- calcin- rescoldo tizon explos- explot- detona- polvora fire fireball flame burn- blaze inferno ember dragonfire',
  agua: 'agua aguas acua- acuo- mar mares marea mareas marino marina maritim- rio rios lluvia lluvios- llov- llueve lago laguna oceano ocean- ola olas oleaje arroyo cascada catarata fuente manantial pozo charco gota gotas gote- mojad- mojar humed- hidro- sirena triton kraken naufrag- nadar nado barco navio navega- ahog- inund- diluvio espuma coral perla rocio lagrima llanto lluv- pantano cienaga pez peces ballena water sea ocean rain river wave tide flood',
  hielo:
    'hielo hielos helad- helar hela congel- frio fria frios frias frigid- gelid- nieve nevar nevad- nevas- escarcha invierno invern- glaciar glacial glacia- carambano ventisca iceberg artico polar tundra granizo criog- yeti wendigo ice frost cold snow winter freeze frozen blizzard',
  rayo: 'rayo rayos relampag- trueno truenos tronar atronad- tormenta tormentas tempestad tempest- electri- chispa chispas voltio voltaje descarga centella fulmin- fulgur- zeus thor tronante lightning thunder storm spark shock',
  viento:
    'viento vientos ventos- ventol- aire aires aereo aerea brisa vendaval huracan tornado ciclon torbellino remolino rafaga soplo soplar sopla- vuelo volar vuela vuelan vola- volador aliento respir- pluma ala alas alado alada pajaro ave aguila halcon grifo pegaso silfo silfide nube nubes flot- levita- susurr- cefiro eolo airoso wind air breeze gale fly feather hurricane',
  magma:
    'magma magmat- lava lavas volcan volcanes volcanic- erupci- ceniza cenizas cenicient- fundid- fundir derret- obsidiana basalto azufre crater caldera forja fragua metal acero hierro herrer- yunque magmaforjad- volcano ash ashes molten forge',
  tierra:
    'tierra tierras terre- terra terremoto temblor sismo sism- piedra piedras petre- petrif- pedr- roca rocas rocos- monte montan- cordillera colina barro arcilla lodo fango arena arenas arenos- desierto duna polvo gema gemas gemologo cristal cristales diamante mineral mina minas mineria cueva cuevas caverna gruta suelo golem gargola enano enanos muralla muro ladrillo cantera earth stone rock mountain sand dust quake cave',
  naturaleza:
    'natura naturaleza natural naturales bosque bosques bosc- selva jungla hoja hojas arbol arboles arbore- raiz raices enraiz- flor flores flore- floral planta plantas vegeta- semilla brote brot- rama ramas ramaje tronco musgo hiedra enredadera espina espinas zarza zarzas seta setas hongo hongos espora esporas druid- drui- driada ninfa ent treant hada hadas feerico silvan- sauce roble savia hierba hierbas herbal- jardin prado pradera campo cosecha primavera otono verdor vida vital- sanar sana sanac- curar cura curac- curativ- veneno venen- ponzo- toxic- bestia bestias animal animales lobo lobos oso osos ciervo serpiente arana aranas nature forest wood leaf tree root plant vine life heal poison beast',
  luz: 'luz luces lumin- ilumin- alumbr- brill- resplan- resplandor destell- fulgor sol soles solar solead- amanec- alba aurora albor dia dorado dorada sagrad- santo santa santos bendi- bendit- divin- purific- pureza radiant- radian- claridad faro farol vela velas candil lampara esperanza gloria paladin clerigo milagro unicornio light sun holy bright radiant dawn sacred bless',
  sombra:
    'sombra sombras sombri- ensombr- oscur- obscur- tiniebla tinieblas tenebr- tenebros- penumbra noche noches nocturn- medianoche anochec- negro negra negrura muerte muertes muert- mort- morir matar hueso huesos esquelet- calavera craneo cadaver tumba tumbas cripta sepulcr- sepultur- cementerio mausoleo necro- nigrom- necrot- lich vampir- zombi zombis zombie espectr- fantasma fantasmas espiritu anima animas alma almas maldi- maldit- malvad- maleficio maligno mal sangre sangrient- sangrar dolor sufrimiento tortura miedo terror horror pavor pesadilla- olvido abismo abismal abisal eclipse cuervo murcielago asesin- sigilo robo ladron veng- traicion corrup- podrid- putref- drow shadow dark darkness night death dead bone blood curse soul necromancy fear grave',
  celestial:
    'celeste celestes celestia- cielo cielos estrell- estelar constel- astro astros astral astrolog- astronom- luna lunas lunar lunatic- plenilunio cometa cometas meteor- galax- galact- cosmos cosmic- universo planeta planetas orbita nebulosa zodiac- horoscop- angel angeles angelic- arcangel serafin querubin aasimar firmamento destino sideral espacio supernova star stars moon sky heaven cosmic angel comet',
  mistico:
    'mistic- misteri- arcano arcanos arcana arcanas esoteric- ocult- secreto secretos enigma runa runas runico runica profecia profet- oraculo vision visiones viden- vidente adivin- clarivid- sueno suenos ilusion ilusiones ilusori- mente mental psiqui- psiqu- telepat- telequin- hipno- bruja brujas brujo brujos brujer- mago magos maga magas portal portales dimension dimensio- teletrans- teleport- tiempo eterno eternidad contempla- mistra sabiduria ojo ojos polimorf- metamorf- mystic arcane rune dream mind secret portal time illusion',
  neutral:
    'neutral neutrales neutro neutra neutr- equilibr- balance vacio vacia nada calma sereno serena serenid- silencio silencios- quietud paz corriente cero gris armonia estable estabilid- escudo proteg- protec- barrera armadura defen- simple neutral balance void silence calm shield',
};
/** Expresiones que juntas quieren decir otra cosa que cada palabra por su lado. */
const FRASES: [patron: RegExp, elemento: string][] = [
  [/\b(fuego|roca|piedra|metal) (liquid|fundid)\w*/g, 'magma'],
  [/\brios? de (fuego|lava)\b/g, 'magma'],
  [/\brayos? de (escarcha|hielo|frio)\b/g, 'hielo'],
  [/\b(rayos?|luz) del? (sol|dia|alba|amanecer)\b/g, 'luz'],
  [/\b(luz|rayo|claro) de (la )?luna\b/g, 'celestial'],
  [/\b(noche|cielo|manto) estrellad\w+/g, 'celestial'],
  [/\blluvia de (estrellas|meteoros|meteoritos)\b/g, 'celestial'],
  [/\b(aliento|sangre|escamas?|furia|corazon) del? dragon(es)?\b/g, 'fuego'],
  [/\b(magia|artes?) (negras?|oscuras?|prohibidas?|de sangre)\b/g, 'sombra'],
  [/\b(magia|artes?) blancas?\b/g, 'luz'],
  [/\bmagia (salvaje|antigua|ancestral|pura|arcana)\b/g, 'mistico'],
  [/\bbrujul\w+|\bagua bendita\b/g, 'luz'],
  [/\bno muert\w+/g, 'sombra'],
  [/\bsin (luz|sol|vida|alma|esperanza)\b/g, 'sombra'],
  [/\bsin (magia|color|elemento|elementos|poder)\b/g, 'neutral'],
  [/\b(madre|pacha) ?(tierra|mama)\b/g, 'naturaleza'],
  [/\b(ojo|centro) de la tormenta\b/g, 'rayo'],
  [/\btormenta de (nieve|hielo)\b/g, 'hielo'],
  [/\btormenta de arena\b/g, 'tierra'],
  [/\bbola de fuego\b|\bmuro de fuego\b/g, 'fuego'],
  [/\b(manos?|toque) helad\w+/g, 'hielo'],
];
// Los colores dan una pista, menos fuerte que nombrar el elemento.
const COLORES: Record<string, string> = {
  fuego: 'rojo roja rojos rojas escarlata carmesi',
  magma: 'naranja anaranjad-',
  luz: 'amarill- blanco blanca blancos blancas',
  naturaleza: 'verde verdes esmeralda',
  agua: 'azul azules turquesa',
  mistico: 'morad- violeta purpura lila',
  tierra: 'marron marrones ocre',
};
// Dicen cómo es la magia más que de qué está hecha: «poción de fuego» es fuego.
const GENERICAS: Record<string, string> = {
  neutral:
    'basico basica basicos basicas simple simples sencill- comun comunes normal normales corriente ordinari- generic- puro pura inicial iniciacion aprendiz principiante elemental base basic plain',
  mistico:
    'encant- hechic- grimorio pergamino ritual rituales pocion pociones elixir alquimi- invoca- transform- conocimiento',
};
/** Palabras que solo deciden si no hay nada mejor. */
const FLOJAS = 'magia magic- hechizo hechizos hechizar conjuro conjuros conjurar sortilegio poder- magic spell wizard';
/** Se parecen a otras de la lista, pero no quieren decir nada de ningún elemento. */
const AJENAS = new Set('fuerte fuertes puente puentes cuerda cuerdas tiempos hombre hombres nombre nombres'.split(' '));

type Regla = [raiz: string, entera: boolean, elemento: string, peso: number];
const REGLAS: Regla[] = [];
const apuntar = (lista: string, elemento: string, peso: number) => {
  for (const w of lista.split(' '))
    REGLAS.push(w.endsWith('-') ? [w.slice(0, -1), false, elemento, peso] : [w, true, elemento, peso]);
};
for (const [e, l] of Object.entries(PALABRAS)) apuntar(l, e, 3);
for (const [e, l] of Object.entries(COLORES)) apuntar(l, e, 1.5);
for (const [e, l] of Object.entries(GENERICAS)) apuntar(l, e, 1);
apuntar(FLOJAS, 'mistico', 0.5);

/** Una letra cambiada, de más, de menos o bailada con la siguiente. */
function casi(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i),
    y = b.slice(i);
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}
function regla(w: string): Regla | undefined {
  let mejor: Regla | undefined;
  for (const r of REGLAS) {
    const [raiz, entera] = r;
    if (entera ? w === raiz || w === raiz + 's' || w === raiz + 'es' : w.startsWith(raiz))
      // Manda la raíz más larga: «abisal» antes que «abis…»
      if (!mejor || raiz.length > mejor[0].length) mejor = r;
  }
  if (mejor || w.length < 6 || AJENAS.has(w)) return mejor;
  // Faltas de ortografía: la primera letra tiene que coincidir
  const [raiz, , e, p] =
    REGLAS.find(([r, entera]) => r.length > 5 && r[0] === w[0] && casi(entera ? w : w.slice(0, r.length), r)) ?? [];
  return raiz ? [raiz, true, e!, p! / 2] : undefined;
}

/** Elementos de los que habla el texto, del más al menos claro. Espera el texto en minúsculas y sin tildes. */
export function elementosDe(texto: string): string[] {
  const puntos = new Map<string, { n: number; en: number }>();
  let flojo = false;
  const suma = (e: string, n: number, en: number) => {
    const p = puntos.get(e);
    if (p) p.n += n;
    else puntos.set(e, { n, en });
  };
  let t = texto;
  for (const [patron, e] of FRASES)
    t = t.replace(patron, (m: string, ...r: unknown[]) => {
      suma(e, 4, r.find((v) => typeof v === 'number') as number);
      return ' '.repeat(m.length);
    });
  // «sin fuego» no llama al fuego
  t = t.replace(/\b(sin|ni) \w+/g, (m) => ' '.repeat(m.length));
  for (const m of t.matchAll(/[a-z0-9]+/g)) {
    const r = regla(m[0]);
    if (!r) continue;
    if (r[3] === 0.5) flojo = true;
    else suma(r[2], r[3], m.index);
  }
  const claros = [...puntos].sort(([, a], [, b]) => b.n - a.n || a.en - b.en).map(([e]) => idElemento(e));
  return claros.length || !flojo ? claros : [idElemento('mistico')];
}
