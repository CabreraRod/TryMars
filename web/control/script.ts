// What Mission Control says, and when. Pure: no DOM and no speech here, so
// the tests can read the whole script. Every line exists in both languages
// and is said at most once per match.

import { CREW_LANDING_TICK, CREW2_TICK, DUST_START, HABITAT_O2_KG, HABITAT_WATER_KG } from '../../engine/constants.ts';
import { FACTIONS } from '../../engine/factions.ts';
import type { Game, SiteVerdict } from '../../engine/game.ts';

export type Lang = 'en' | 'es';
export interface Line {
  id: string;
  text: Record<Lang, string>;
  /** Said before anything that is waiting. */
  urgent?: boolean;
}
interface Cue extends Line {
  /** True while the moment for the line has come. */
  when: (g: Game) => boolean;
}

/** Said over the landing, before the player has control. */
export const LANDING_LINES: Line[] = [
  { id: 'intro-1', text: { en: 'Mission Control here. After seven months of travel, our rover is about to touch down on the red planet.', es: 'Aquí centro de control. Después de siete meses de viaje, nuestro rover está por tocar suelo en el planeta rojo.' } },
  { id: 'intro-2', text: { en: 'Parachute open. Nobody has ever lived down there. If we do this right, in ten days somebody will.', es: 'Paracaídas abierto. Nadie vivió jamás ahí abajo. Si lo hacemos bien, en diez días alguien lo va a hacer.' } },
  { id: 'intro-3', text: { en: 'Touchdown confirmed. Rover, you are our eyes now.', es: 'Aterrizaje confirmado. Rover, ahora sos nuestros ojos.' } },
];

const VERDICTS: Record<SiteVerdict, Record<Lang, string>> = {
  good: { en: 'is a good one: flat, firm and close to the mountain. The ship can land here.', es: 'es apto: plano, firme y cerca de la montaña. La nave puede aterrizar acá.' },
  uneven: { en: 'is no good. The ground is far too uneven for the ship. Let us try another.', es: 'no sirve. El suelo es demasiado irregular para la nave. Probemos con otro.' },
  burrow: { en: 'is a no. There is some kind of burrow close by, and it is not natural. Keep away from it.', es: 'queda descartado. Hay una especie de madriguera cerca, y no es natural. Mejor mantener distancia.' },
  far: { en: 'is too far from the mountain. We need its shelter and its iron.', es: 'está demasiado lejos de la montaña. Necesitamos su reparo y su hierro.' },
};

const built = (g: Game, kind: string) => g.state.buildings.some((b) => b.kind === kind && b.built);
const landed = (g: Game) => g.state.act >= 1;

/** Cues in the order they are checked; several may fall due at once. */
export const CUES: Cue[] = [
  // ---- The rover ----
  { id: 'sites', when: (g) => g.inPrologue(), text: { en: 'From orbit we have marked a few places that could hold a base. They show as beams of light. Drive there and tell us which ones are fit to land on.', es: 'Desde órbita marcamos algunos lugares donde podría ir la base. Los vas a ver como haces de luz. Andá hasta ahí y decinos cuáles sirven para aterrizar.' } },
  { id: 'drive', when: (g) => g.inPrologue(), text: { en: 'Steer with the arrow keys, or click where you want to go. Press V to change the view.', es: 'Manejá con las flechas, o hacé clic donde quieras ir. Con la tecla V cambiás la vista.' } },
  { id: 'mountain', when: (g) => g.inPrologue() && g.state.mountainFound, text: { en: 'We can see the mountain. If there is iron, it will be along its foot, and shelter for the crew. That is the side we want.', es: 'Ya vemos la montaña. Si hay hierro, va a estar a sus pies, y reparo para la tripulación. De ese lado queremos estar.' } },
  { id: 'sign', when: (g) => g.state.prospects.some((p) => p.seen), text: { en: 'See that mark on the ground? It could be ice or iron, or nothing at all. Only a soil sample will tell. Take a core, and the ship will analyse it.', es: '¿Ves esa marca en el suelo? Puede ser hielo o hierro, o no ser nada. Solo lo dice una muestra. Sacá un testigo, y la nave lo analiza.' } },
  { id: 'empty', when: (g) => g.state.prospects.some((p) => p.status === 'done' && p.deposit < 0), text: { en: 'Nothing in that sample. It happens more often than not. Try the next one.', es: 'En esa muestra no hay nada. Pasa seguido. Probemos con la siguiente.' } },
  { id: 'ice-proved', when: (g) => landed(g) && g.state.iceFound.length > 0, text: { en: 'Water. That is real water ice. Now we can stay.', es: 'Agua. Eso es hielo de agua de verdad. Ahora sí nos podemos quedar.' } },
  { id: 'ready', when: (g) => g.inPrologue() && g.state.descent === 0 && g.state.candidates.some((c) => c.verdict === 'good'), text: { en: 'We have a place to land. Bring the ship down here, or keep looking for something better. You decide.', es: 'Ya tenemos dónde aterrizar. Podés bajar la nave acá, o seguir buscando algo mejor. Vos decidís.' } },
  { id: 'hurry', when: (g) => g.inPrologue() && g.state.descent === 0 && g.state.tick > -500, urgent: true, text: { en: 'The ship cannot stay in orbit much longer. Choose a site soon, or it will choose for itself.', es: 'La nave no puede seguir mucho más en órbita. Elegí un sitio pronto, o va a elegir sola.' } },
  { id: 'descent', when: (g) => g.state.descent > 0, urgent: true, text: { en: 'Site confirmed. The cargo ship is coming down. Keep clear.', es: 'Sitio confirmado. La nave de carga está bajando. Mantené distancia.' } },
  // ---- Act 1 ----
  { id: 'touchdown', when: landed, text: { en: 'The ship is down, with four robots aboard. They know how to build a base, and they will tell you why they do each thing. The crew lands in ten sols. Your job is to point them in the right direction.', es: 'La nave aterrizó, con cuatro robots a bordo. Saben construir una base, y te van a decir por qué hacen cada cosa. La tripulación llega en diez soles. Tu trabajo es marcarles el rumbo.' } },
  { id: 'stone', when: (g) => landed(g) && g.state.objectivesDone.includes('power'), text: { en: 'We have power. If you disagree with something the robots want, tell them no. You can also build whatever you like yourself.', es: 'Tenemos energía. Si no estás de acuerdo con algo que quieren hacer los robots, deciles que no. También podés construir vos lo que quieras.' } },
  { id: 'chain', when: (g) => landed(g) && g.state.oreFound.length > 0 && g.state.iceFound.length > 0, text: { en: 'Proven ice and proven iron. With both we can make metal, and from metal, everything else.', es: 'Hielo comprobado y hierro comprobado. Con los dos podemos hacer metal, y con metal, todo lo demás.' } },
  { id: 'metal', when: (g) => landed(g) && g.state.stats.metalMade > 0, text: { en: 'First iron made on Mars. Remember this day. With a printer, the colony can grow on its own.', es: 'El primer hierro hecho en Marte. Recordá este día. Con una impresora, la colonia puede crecer sola.' } },
  { id: 'burrow', when: (g) => landed(g) && g.state.nests.some((n) => n.discovered), text: { en: 'We do not know what that structure is. It was built, not dug, and the readings are strongest there. Keep your distance for now.', es: 'No sabemos qué es esa estructura. Está construida, no excavada, y las lecturas son más fuertes ahí. Por ahora, mantené distancia.' } },
  { id: 'watcher', when: (g) => landed(g) && g.state.stats.observersSeen > 0, text: { en: 'Something is watching the colony from a distance. It does no harm. Leave it be.', es: 'Algo observa la colonia desde lejos. No hace daño. Dejalo tranquilo.' } },
  ...(['signal', 'stones', 'filaments'] as const).flatMap((kind): Cue[] => {
    const a = (g: Game) => g.state.anomalies.find((x) => x.kind === kind);
    const seen: Record<typeof kind, Record<Lang, string>> = {
      signal: { en: 'We are picking up a pulse from under the ground. It is probably an echo from our own equipment. Take the rover over and rule it out.', es: 'Recibimos un pulso desde abajo del suelo. Seguramente es un eco de nuestros propios equipos. Acercá el rover y descartalo.' },
      stones: { en: 'Those stones form a circle. Nature does that sometimes. Not often. Have a look.', es: 'Esas piedras forman un círculo. La naturaleza a veces hace esas cosas. No muy seguido. Andá a mirar.' },
      filaments: { en: 'Something is glowing in the soil. Go slowly, and do not touch it.', es: 'Algo brilla en el suelo. Acercate despacio, y no lo toques.' },
    };
    const known: Record<typeof kind, Record<Lang, string>> = {
      signal: { en: 'It is not an echo. The pulse comes once a day. A Martian day. We are checking the numbers again.', es: 'No es un eco. El pulso llega una vez por día. Por día marciano. Estamos revisando los números otra vez.' },
      stones: { en: 'The stones are warm from below. Nobody here has an explanation, and we have asked everybody.', es: 'Las piedras están tibias desde abajo. Acá nadie tiene una explicación, y ya le preguntamos a todo el mundo.' },
      filaments: { en: 'They are alive. You have just found life on Mars. Give us a minute here.', es: 'Están vivos. Acabás de encontrar vida en Marte. Danos un minuto.' },
    };
    return [
      { id: `${kind}-seen`, when: (g) => landed(g) && !!a(g)?.seen && !a(g)!.done, text: seen[kind] },
      { id: `${kind}-known`, when: (g) => landed(g) && !!a(g)?.done, text: known[kind] },
    ];
  }),
  { id: 'meddled', when: (g) => landed(g) && g.state.stats.meddled > 0, text: { en: 'That machine has no fault. It stopped because something told it to, and it was not us. Let it be: it should come back.', es: 'Esa máquina no tiene ninguna falla. Se detuvo porque algo se lo ordenó, y no fuimos nosotros. Dejala: debería volver sola.' } },
  { id: 'meddled-again', when: (g) => landed(g) && g.state.stats.meddled > 2, text: { en: 'It keeps happening, and always near where we build or dig. As if something did not want us there.', es: 'Sigue pasando, y siempre cerca de donde construimos o cavamos. Como si algo no nos quisiera ahí.' } },
  { id: 'missing', when: (g) => landed(g) && !!g.state.missing, urgent: true, text: { en: 'We have lost a robot. No fault, no warning: it just stopped answering. There are marks on the ground where it was. Follow them.', es: 'Perdimos un robot. Sin fallas, sin aviso: simplemente dejó de responder. Hay marcas en el suelo donde estaba. Seguilas.' } },
  { id: 'found', when: (g) => landed(g) && g.state.robots.some((r) => r.held), urgent: true, text: { en: 'There it is. It was not destroyed. Somebody took it apart, carefully, to see what it was. Bring it home.', es: 'Ahí está. No lo destruyeron. Alguien lo desarmó con cuidado, para ver qué era. Traelo a casa.' } },
  { id: 'freed', when: (g) => landed(g) && g.state.stats.robotsFreed > 0, text: { en: 'The robot is working again. Its memory has six hours of that same pulse. We have to ask it out loud: what if there was already somebody here?', es: 'El robot volvió a funcionar. Su memoria tiene seis horas de ese mismo pulso. Hay que decirlo en voz alta: ¿y si acá ya había alguien?' } },
  { id: 'stray', when: (g) => landed(g) && g.state.stats.strays > 0, text: { en: 'The robot we got back just walked off. Nobody sent it. It stacked three stones out there and stood still, facing them. Then it came back to work, as if nothing had happened.', es: 'El robot que recuperamos se fue caminando solo. Nadie lo mandó. Apiló tres piedras allá afuera y se quedó quieto, mirando hacia ellos. Después volvió a trabajar como si nada.' } },
  { id: 'turned', when: (g) => landed(g) && g.state.stats.robotsTurned > 0, urgent: true, text: { en: 'That is one of ours out there, with them. They did not destroy it: they rewrote it. Bring it down without destroying it, and carry it home. We can write it back.', es: 'Ese que está con ellos es uno de los nuestros. No lo destruyeron: lo reescribieron. Derribalo y traelo a casa. Lo podemos volver a escribir.' } },
  { id: 'reclaimed', when: (g) => landed(g) && g.state.stats.robotsReclaimed > 0, text: { en: 'It is ours again. Whoever rewrote it learned our code in days. Keep the fallen away from the burrows.', es: 'Volvió a ser nuestro. Quien lo reescribió aprendió nuestro código en días. No dejes a los caídos cerca de las madrigueras.' } },
  { id: 'raid', when: (g) => landed(g) && g.state.stats.raids > 0, urgent: true, text: { en: 'They are coming. Keep the turrets powered. If a robot falls, another one can bring it back.', es: 'Están viniendo. Mantené las torretas con energía. Si un robot cae, otro lo puede traer de vuelta.' } },
  { id: 'habitat', when: (g) => landed(g) && !g.state.crewLanded && g.state.tick > 2500 && !built(g, 'habitat'), text: { en: 'Do not forget the habitat. Without it, the crew cannot land.', es: 'No te olvides del hábitat. Sin él, la tripulación no puede aterrizar.' } },
  { id: 'storm', when: (g) => landed(g) && !g.state.crewLanded && g.state.tick >= DUST_START - 300 && g.state.tick < DUST_START + 1600, urgent: true, text: { en: 'A dust storm is closing in. The panels will give very little. Charge the batteries, and switch off whatever can wait.', es: 'Se acerca una tormenta de polvo. Los paneles van a rendir muy poco. Cargá las baterías y apagá lo que pueda esperar.' } },
  { id: 'defend', when: (g) => landed(g) && !g.state.crewLanded && g.state.tick >= CREW_LANDING_TICK - 3500 && (g.state.stats.robotsTaken > 0 || g.state.nests.some((n) => n.discovered)), urgent: true, text: { en: 'The robots are engineers. They do not think like something out there might. Turn them to defence now, before we land people. We hope you never need those turrets.', es: 'Los robots son ingenieros: no piensan en lo que pueda haber ahí afuera. Poné el rumbo en defensa ahora, antes de bajar gente. Ojalá no necesites nunca esas torretas.' } },
  { id: 'stock', when: (g) => landed(g) && !g.state.crewLanded && g.state.tick >= CREW_LANDING_TICK - 2000 && !g.habitatStatus().ok, urgent: true, text: { en: `Two sols to the landing. The habitat still needs its ${HABITAT_WATER_KG} kilos of water, ${HABITAT_O2_KG} of oxygen, and power.`, es: `Faltan dos soles para el aterrizaje. Al hábitat todavía le faltan sus ${HABITAT_WATER_KG} kilos de agua, ${HABITAT_O2_KG} de oxígeno, o energía.` } },
  { id: 'crew', when: (g) => g.state.crewLanded, urgent: true, text: { en: 'The crew is down. Four people are breathing on Mars, thanks to you. But every burrow has woken, and this time they are coming out. The crew brings weapon modules. Get ready.', es: 'La tripulación está en tierra. Cuatro personas respiran en Marte gracias a vos. Pero despertaron todas las madrigueras, y esta vez están saliendo. La tripulación trae módulos de armas. Preparate.' } },
  // ---- Act 2 ----
  { id: 'act2', when: (g) => g.state.act >= 2, text: { en: 'You held. Now they have to live here: food from a greenhouse, and fuel for the second ship, which lands on sol twenty.', es: 'Aguantaste. Ahora tienen que vivir acá: comida de un invernadero, y combustible para la segunda nave, que llega en el sol veinte.' } },
  { id: 'people', when: (g) => !!g.state.people.offer, urgent: true, text: { en: 'It is not only robots any more. The people up there want different things, and you cannot give it to all of them. Choose who to back: silence is the worst answer.', es: 'Ya no son solo robots. La gente de allá quiere cosas distintas, y no podés dárselas a todos. Elegí a quién apoyar: el silencio es la peor respuesta.' } },
  { id: 'refusal', when: (g) => FACTIONS.some((f) => g.refuses(f)), urgent: true, text: { en: 'Part of the colony has stopped working with you. Look at what they are refusing, and give them a reason to come back.', es: 'Una parte de la colonia dejó de trabajar con vos. Fijate a qué se niegan, y dales un motivo para volver.' } },
  { id: 'broken', when: (g) => g.state.stats.projectsFailed > 0, text: { en: 'That did not go as they promised, or as you did. People make mistakes. Mars does not forgive many.', es: 'Eso no salió como prometieron, o como prometiste vos. La gente se equivoca. Marte no perdona muchas.' } },
  { id: 'learned-turrets', when: (g) => g.state.act >= 2 && g.state.learned.habit === 'turrets', urgent: true, text: { en: 'They have worked out your turrets. The next ones will look for the side you left open. Cover it, or send armed robots.', es: 'Ya entendieron tus torretas. Los próximos van a buscar el lado que dejaste abierto. Cubrilo, o mandá robots armados.' } },
  { id: 'learned-arms', when: (g) => g.state.act >= 2 && g.state.learned.habit === 'arms', urgent: true, text: { en: 'They know your armed robots by now. Expect more of the big ones. Let the turrets take those.', es: 'Ya conocen a tus robots armados. Esperá más de los grandes. Dejáselos a las torretas.' } },
  { id: 'learned-mining', when: (g) => g.state.act >= 2 && g.state.learned.habit === 'mining', urgent: true, text: { en: 'They have seen where we dig. They will go for the miners and the plants. It is their ground we are digging in.', es: 'Vieron dónde cavamos. Van a ir por los mineros y las plantas. Es en su suelo donde estamos cavando.' } },
  { id: 'learned-power', when: (g) => g.state.act >= 2 && g.state.learned.habit === 'power', urgent: true, text: { en: 'They know what the panels are for. The next ones will go for the power. Do not let them get close.', es: 'Saben para qué sirven los paneles. Los próximos van a ir por la energía. No los dejes acercarse.' } },
  { id: 'sabotage', when: (g) => landed(g) && g.state.stats.sabotaged > 0, urgent: true, text: { en: 'A turned robot is inside the base, switching the factories off one by one. It still remembers our controls. Bring it down.', es: 'Hay un robot convertido dentro de la base, apagando las fábricas una por una. Todavía recuerda nuestros controles. Derribalo.' } },
  { id: 'tremors', when: (g) => g.state.mouths.length > 0, urgent: true, text: { en: 'We are reading tremors. Something is digging toward the colony, where your turrets do not reach. Keep stone at hand to fill the tunnel.', es: 'Registramos temblores. Algo está cavando hacia la colonia, donde tus torretas no llegan. Tené piedra a mano para tapar el túnel.' } },
  { id: 'outpost', when: (g) => built(g, 'outpost'), text: { en: 'The outpost is running. It lives on what the robots bring, so guard the road as well as the base.', es: 'El puesto avanzado funciona. Vive de lo que le llevan los robots, así que cuidá el camino tanto como la base.' } },
  { id: 'ship2-soon', when: (g) => g.state.act >= 2 && !g.state.ship2Landed && g.state.tick >= CREW2_TICK - 2500 && !g.ship2Status().ok, text: { en: 'The second ship is close. Check that there is room for everyone, and enough methane and oxygen in the depots.', es: 'La segunda nave está cerca. Revisá que haya lugar para todos, y suficiente metano y oxígeno en los depósitos.' } },
  { id: 'ship2', when: (g) => g.state.ship2Landed, urgent: true, text: { en: 'The second crew is down. The burrows felt it too. One more fight.', es: 'Aterrizó la segunda tripulación. Las madrigueras también lo sintieron. Una pelea más.' } },
  { id: 'act3', when: (g) => g.state.act >= 3, urgent: true, text: { en: 'The ground has opened. We can hear it from orbit: the same pulse as that first signal, and faster. Get somebody close enough to listen.', es: 'Se abrió el suelo. Lo escuchamos desde la órbita: es el mismo pulso de aquella primera señal, pero más rápido. Mandá a alguien a escuchar de cerca.' } },
  { id: 'truth', when: (g) => g.state.truth.openings.some((o) => o.heard), text: { en: 'It is not a machine, or not one of ours. It goes under the whole planet. We have been building on top of it all this time.', es: 'No es una máquina, o no como las nuestras. Pasa por debajo de todo el planeta. Todo este tiempo estuvimos construyendo encima.' } },
  { id: 'choose', when: (g) => g.state.act === 3 && !g.state.truth.path && g.state.truth.openings.every((o) => o.heard), urgent: true, text: { en: 'They were never invading. They were taking care of it, and we did not know. We cannot decide this from Earth. You are there: what do we do?', es: 'Nunca nos invadieron. Lo estaban cuidando, y no lo sabíamos. Esto no se puede decidir desde la Tierra. Vos estás ahí: ¿qué hacemos?' } },
  { id: 'path-coexistence', when: (g) => g.state.truth.path === 'coexistence', urgent: true, text: { en: 'Then we give back what we took. Keep the water flowing to the openings, and keep everyone off their ground.', es: 'Entonces devolvemos lo que sacamos. Que no pare de llegar agua a las aberturas, y que nadie pise su suelo.' } },
  { id: 'path-conquest', when: (g) => g.state.truth.path === 'conquest', urgent: true, text: { en: 'Understood. They will know what we are doing. Get the charges in place, and keep the turrets powered.', es: 'Entendido. Van a saber lo que estamos haciendo. Poné las cargas, y que no les falte energía a las torretas.' } },
  { id: 'path-awakening', when: (g) => g.state.truth.path === 'awakening', urgent: true, text: { en: 'You want to be there when it opens its eyes. All right. Join the three openings before it wakes without us.', es: 'Querés estar ahí cuando abra los ojos. Está bien. Uní las tres aberturas antes de que despierte sin nosotros.' } },
  { id: 'hold', when: (g) => g.state.truth.hold > 0, urgent: true, text: { en: 'That was the last one. One more sol. Hold on.', es: 'Esa era la última. Un sol más. Aguanten.' } },
  { id: 'end-coexistence', when: (g) => g.state.outcome === 'won' && g.state.ending === 'coexistence', urgent: true, text: { en: 'It is quiet again. You went to find a home, and found that it already had someone in it. And they let you stay.', es: 'Volvió el silencio. Fuiste a buscar un hogar, y descubriste que ya había alguien viviendo ahí. Y te dejaron quedarte.' } },
  { id: 'end-conquest', when: (g) => g.state.outcome === 'won' && g.state.ending === 'conquest', urgent: true, text: { en: 'There is nothing left on the instruments. Mars is ours. Nobody here is celebrating.', es: 'Los instrumentos no marcan nada. Marte es nuestro. Acá nadie está festejando.' } },
  { id: 'end-awakening', when: (g) => g.state.outcome === 'won' && g.state.ending === 'awakening', urgent: true, text: { en: 'We are receiving something. It is not from you, and it is not from them. It is asking a question.', es: 'Estamos recibiendo algo. No es de ustedes, ni de ellos. Está haciendo una pregunta.' } },
  { id: 'woke-alone', when: (g) => g.state.outcome === 'lost' && g.state.ending === 'awakening', urgent: true, text: { en: 'Colony, come in. The whole planet is answering, except you.', es: 'Colonia, respondan. Está contestando el planeta entero, menos ustedes.' } },
  { id: 'lost', when: (g) => g.state.outcome === 'lost' && g.state.ending !== 'awakening', urgent: true, text: { en: 'We have lost the mission. We know what went wrong, and we can try again.', es: 'Perdimos la misión. Sabemos qué salió mal, y podemos volver a intentarlo.' } },
];

/** Lines whose moment has come and that are not in `said`, in script order. */
export function dueLines(g: Game, said: ReadonlySet<string>): Line[] {
  const out: Line[] = [];
  for (const c of g.state.candidates) {
    const id = `site-${c.name}`;
    if (!c.verdict || said.has(id) || !g.inPrologue()) continue;
    const v = VERDICTS[c.verdict];
    out.push({ id, urgent: true, text: { en: `Site ${c.name} ${v.en}`, es: `El sitio ${c.name} ${v.es}` } });
  }
  for (const c of CUES) if (!said.has(c.id) && c.when(g)) out.push(c);
  return out;
}

/** Ids of everything already past in this match: a loaded game does not start by retelling it. */
export function pastLines(g: Game): string[] {
  return [...LANDING_LINES.map((l) => l.id), ...dueLines(g, new Set()).map((l) => l.id)];
}
