// Things that last a known time, to measure the blocked time with
// ("as long as 450 × «Bohemian Rhapsody»"). Each one: id, seconds, whether
// the figure is approximate, and the phrase in es / en / ca. The duration
// shown next to it is computed from `s`; `note` replaces it when the number
// alone would read oddly.
//
// Figures checked Nov 2026 (album versions for songs, theatrical cuts for
// films). The ones that vary or are averages are marked approx.
import type { Lang } from './i18n';

export interface BlockedRef {
  id: string;
  s: number;
  approx?: boolean;
  text: Readonly<Record<Lang, string>>;
  note?: Readonly<Record<Lang, string>>;
}

const MIN = 60;
const H = 3600;
const D = 86_400;
const Y = 365.25 * D;

type Row = [id: string, s: number, es: string, en: string, ca: string, extra?: { approx?: boolean; note?: [string, string, string] }];

const ROWS: Row[] = [
  // ---- the originals
  ['independence', 8, 'la independencia de Catalunya', 'Catalan independence', 'la independència de Catalunya', { note: ['declarada y suspendida en 8 s', 'declared and suspended in 8 s', 'declarada i suspesa en 8 s'] }],
  ['porros', 186, '«Los Porros No» de El Jincho', '“Los Porros No” by El Jincho', '«Los Porros No» d’El Jincho'],
  ['lol', 30 * MIN, 'una partida de League of Legends', 'a game of League of Legends', 'una partida de League of Legends', { approx: true }],
  ['kun', 166 * MIN, 'todos los minutos del Kun Agüero en el Barça', 'all of Kun Agüero’s minutes for Barça', 'tots els minuts del Kun Agüero al Barça'],
  ['vibecode', 8.5 * H, 'lo que tardé en vibecodear esta app', 'the time it took to vibecode this app', 'el que vaig trigar a vibecodejar aquesta app', { approx: true }],
  ['oscars', 534 * MIN, 'todas las pelis españolas con Óscar, seguidas', 'every Oscar-winning Spanish film back to back', 'totes les pel·lis espanyoles amb Oscar, seguides'],
  ['roman', 503 * Y, 'el Imperio romano de Occidente', 'the Western Roman Empire', 'l’Imperi romà d’Occident'],

  // ---- songs
  ['bohemian', 355, '«Bohemian Rhapsody» de Queen', '“Bohemian Rhapsody” by Queen', '«Bohemian Rhapsody» de Queen'],
  ['stairway', 482, '«Stairway to Heaven» de Led Zeppelin', '“Stairway to Heaven” by Led Zeppelin', '«Stairway to Heaven» de Led Zeppelin'],
  ['heyjude', 431, '«Hey Jude» de los Beatles', '“Hey Jude” by the Beatles', '«Hey Jude» dels Beatles'],
  ['novrain', 537, '«November Rain» de Guns N’ Roses', '“November Rain” by Guns N’ Roses', '«November Rain» de Guns N’ Roses'],
  ['thriller', 822, 'el videoclip entero de «Thriller»', 'the full “Thriller” music video', 'el videoclip sencer de «Thriller»'],
  ['cage', 273, '«4′33″» de John Cage, que es silencio', 'John Cage’s “4′33″”, which is silence', '«4′33″» de John Cage, que és silenci'],
  ['despacito', 228, '«Despacito»', '“Despacito”', '«Despacito»', { approx: true }],
  ['gangnam', 219, '«Gangnam Style»', '“Gangnam Style”', '«Gangnam Style»'],
  ['rickroll', 213, 'un rickroll completo', 'a full rickroll', 'un rickroll sencer', { approx: true }],
  ['shakira', 218, 'la BZRP Session de Shakira', 'Shakira’s BZRP Session', 'la BZRP Session de la Shakira', { approx: true }],
  ['quevedo', 198, '«Quédate» de Quevedo', '“Quédate” by Quevedo', '«Quédate» de Quevedo', { approx: true }],
  ['babyshark', 81, '«Baby Shark»', '“Baby Shark”', '«Baby Shark»'],
  ['smells', 301, '«Smells Like Teen Spirit»', '“Smells Like Teen Spirit”', '«Smells Like Teen Spirit»'],
  ['wonderwall', 258, '«Wonderwall» de Oasis', '“Wonderwall” by Oasis', '«Wonderwall» dels Oasis'],
  ['africa', 295, '«Africa» de Toto', '“Africa” by Toto', '«Africa» de Toto'],
  ['brightside', 222, '«Mr. Brightside»', '“Mr. Brightside”', '«Mr. Brightside»'],
  ['blinding', 200, '«Blinding Lights» de The Weeknd', '“Blinding Lights” by The Weeknd', '«Blinding Lights» de The Weeknd'],
  ['dancingqueen', 231, '«Dancing Queen» de ABBA', '“Dancing Queen” by ABBA', '«Dancing Queen» d’ABBA', { approx: true }],
  ['loseyourself', 326, '«Lose Yourself» de Eminem', '“Lose Yourself” by Eminem', '«Lose Yourself» d’Eminem'],
  ['sweetchild', 356, '«Sweet Child O’ Mine»', '“Sweet Child O’ Mine”', '«Sweet Child O’ Mine»'],
  ['imagine', 183, '«Imagine» de John Lennon', '“Imagine” by John Lennon', '«Imagine» de John Lennon', { approx: true }],
  ['hotelcal', 390, '«Hotel California»', '“Hotel California”', '«Hotel California»'],
  ['gadda', 1025, '«In-A-Gadda-Da-Vida» de Iron Butterfly', '“In-A-Gadda-Da-Vida” by Iron Butterfly', '«In-A-Gadda-Da-Vida» d’Iron Butterfly'],
  ['echoes', 1411, '«Echoes» de Pink Floyd', '“Echoes” by Pink Floyd', '«Echoes» de Pink Floyd'],
  ['dragostea', 215, '«Dragostea Din Tei»', '“Dragostea Din Tei”', '«Dragostea Din Tei»', { approx: true }],
  ['gasolina', 192, '«Gasolina» de Daddy Yankee', '“Gasolina” by Daddy Yankee', '«Gasolina» de Daddy Yankee', { approx: true }],
  ['shapeofyou', 233, '«Shape of You»', '“Shape of You”', '«Shape of You»'],
  ['billiejean', 294, '«Billie Jean»', '“Billie Jean”', '«Billie Jean»'],
  ['freebird', 548, '«Free Bird», solo incluido', '“Free Bird”, solo included', '«Free Bird», solo inclòs', { approx: true }],
  ['alltoowell', 613, '«All Too Well», la versión de 10 minutos', '“All Too Well (10 Minute Version)”', '«All Too Well», la versió de 10 minuts'],
  ['rapgod', 364, '«Rap God»', '“Rap God”', '«Rap God»'],
  ['countdown', 310, '«The Final Countdown»', '“The Final Countdown”', '«The Final Countdown»', { approx: true }],
  ['eurovision', 3 * MIN, 'una canción de Eurovisión, como mucho', 'a Eurovision song, at most', 'una cançó d’Eurovisió, com a màxim'],
  ['ramones', 2 * MIN, 'una canción de los Ramones', 'a Ramones song', 'una cançó dels Ramones', { approx: true }],
  ['win95', 3.25, 'el sonido de arranque de Windows 95', 'the Windows 95 startup sound', 'el so d’arrencada de Windows 95'],

  // ---- films and series
  ['lotr', 682 * MIN, 'El Señor de los Anillos entero, versión extendida', 'the whole extended Lord of the Rings', 'El Senyor dels Anells sencer, versió estesa', { approx: true }],
  ['titanic', 195 * MIN, '«Titanic»', '“Titanic”', '«Titanic»'],
  ['avatar', 162 * MIN, '«Avatar»', '“Avatar”', '«Avatar»'],
  ['oppenheimer', 180 * MIN, '«Oppenheimer»', '“Oppenheimer”', '«Oppenheimer»'],
  ['torrente', 97 * MIN, '«Torrente, el brazo tonto de la ley»', '“Torrente, the Dumb Arm of the Law”', '«Torrente, el brazo tonto de la ley»', { approx: true }],
  ['apellidos', 98 * MIN, '«Ocho apellidos vascos»', '“Spanish Affair”', '«Ocho apellidos vascos»', { approx: true }],
  ['fauno', 118 * MIN, '«El laberinto del fauno»', '“Pan’s Labyrinth”', '«El laberint del faune»', { approx: true }],
  ['padrino', 175 * MIN, '«El Padrino»', '“The Godfather”', '«El Padrí»'],
  ['shrek', 90 * MIN, '«Shrek»', '“Shrek”', '«Shrek»'],
  ['interstellar', 169 * MIN, '«Interstellar»', '“Interstellar”', '«Interstellar»'],
  ['barbie', 114 * MIN, '«Barbie»', '“Barbie”', '«Barbie»'],
  ['toystory', 81 * MIN, '«Toy Story»', '“Toy Story”', '«Toy Story»'],
  ['lionking', 88 * MIN, '«El Rey León», la de 1994', '“The Lion King” (1994)', '«El Rei Lleó», la del 1994'],
  ['homealone', 103 * MIN, '«Solo en casa»', '“Home Alone”', '«Sol a casa»'],
  ['starwars', 1226 * MIN, 'las nueve pelis de la saga Skywalker', 'all nine Skywalker saga films', 'les nou pel·lis de la saga Skywalker', { approx: true }],
  ['potter', 1179 * MIN, 'las ocho pelis de Harry Potter', 'all eight Harry Potter films', 'les vuit pel·lis de Harry Potter'],
  ['marvel', 50 * H, 'la saga del Infinito de Marvel (23 pelis)', 'Marvel’s Infinity Saga (23 films)', 'la saga de l’Infinit de Marvel (23 pel·lis)', { approx: true }],
  ['friends', 86 * H, '«Friends» de principio a fin', '“Friends” from start to finish', '«Friends» de cap a peus', { approx: true }],
  ['got', 70 * H, '«Juego de Tronos» entero', 'the whole of “Game of Thrones”', '«Joc de Trons» sencer', { approx: true }],
  ['simpsons', 22 * MIN, 'un capítulo de «Los Simpson»', 'an episode of “The Simpsons”', 'un capítol d’«Els Simpson»', { approx: true }],
  ['bluey', 7 * MIN, 'un capítulo de «Bluey»', 'an episode of “Bluey”', 'un capítol de «Bluey»', { approx: true }],
  ['up', 260, 'el principio de «Up», el que te hace llorar', 'the opening of “Up”, the one that makes you cry', 'el començament d’«Up», el que et fa plorar', { approx: true }],

  // ---- sport
  ['bolt', 9.58, 'el récord de Usain Bolt en los 100 m', 'Usain Bolt’s 100 m world record', 'el rècord d’Usain Bolt als 100 m'],
  ['kipchoge', 7180, 'el maratón de Kipchoge por debajo de las 2 h', 'Kipchoge’s sub-2-hour marathon', 'la marató de Kipchoge per sota de les 2 h'],
  ['iniesta', 116 * MIN, 'lo que tardó Iniesta en marcar en la final del Mundial', 'the time Iniesta took to score in the World Cup final', 'el que va trigar l’Iniesta a marcar a la final del Mundial', { note: ['minuto 116', 'minute 116', 'minut 116'] }],
  ['ramos', 92 * MIN + 48, 'lo que tardó Ramos en empatar en Lisboa', 'the time Ramos took to equalise in Lisbon', 'el que va trigar en Ramos a empatar a Lisboa', { note: ['minuto 92:48', 'minute 92:48', 'minut 92:48'] }],
  ['spain2010', 660 * MIN, 'todo el Mundial 2010 de España, prórroga incluida', 'Spain’s whole 2010 World Cup, extra time included', 'tot el Mundial 2010 d’Espanya, pròrroga inclosa', { approx: true }],
  ['isner', 11 * H + 5 * MIN, 'el Isner–Mahut de 2010, el partido de tenis más largo', 'Isner v Mahut (2010), the longest tennis match', 'l’Isner–Mahut del 2010, el partit de tennis més llarg'],
  ['wimbledon08', 4 * H + 48 * MIN, 'la final de Wimbledon 2008, Nadal–Federer', 'the 2008 Wimbledon final, Nadal v Federer', 'la final de Wimbledon 2008, Nadal–Federer'],
  ['ao12', 5 * H + 53 * MIN, 'la final del Open de Australia 2012, Djokovic–Nadal', 'the 2012 Australian Open final, Djokovic v Nadal', 'la final de l’Open d’Austràlia 2012, Djokovic–Nadal'],
  ['football', 90 * MIN, 'un partido de fútbol', 'a football match', 'un partit de futbol'],
  ['nba', 48 * MIN, 'un partido de la NBA, sin contar parones', 'an NBA game, not counting stoppages', 'un partit de l’NBA, sense comptar aturades'],
  ['boxing', 3 * MIN, 'un asalto de boxeo', 'a boxing round', 'un assalt de boxa'],
  ['pitstop', 1.8, 'el pit stop más rápido de la F1', 'the fastest pit stop in F1', 'el pit stop més ràpid de la F1'],
  ['rubik', 3.1, 'el récord del mundo del cubo de Rubik', 'the Rubik’s cube world record', 'el rècord del món del cub de Rubik', { approx: true }],
  ['tour24', 83 * H + 39 * MIN, 'el Tour de Francia 2024 de Pogačar', 'Pogačar’s 2024 Tour de France', 'el Tour de França 2024 de Pogačar'],
  ['vuelta', 21 * D, 'una Vuelta a España', 'a Vuelta a España', 'una Volta a Espanya'],
  ['mourinho', 3 * Y, 'la etapa de Mourinho en el Madrid', 'Mourinho’s spell at Real Madrid', 'l’etapa de Mourinho al Madrid'],
  ['atleti', 18 * Y, 'lo que tardó el Atleti en volver a ganar la Liga', 'the wait for Atleti’s next league title', 'el que va trigar l’Atlètic a tornar a guanyar la Lliga', { note: ['1996–2014', '1996–2014', '1996–2014'] }],
  ['seleccion', 44 * Y, 'la sequía de títulos de la selección española', 'Spain’s trophy drought', 'la sequera de títols de la selecció espanyola', { note: ['1964–2008', '1964–2008', '1964–2008'] }],

  // ---- history
  ['zanzibar', 38 * MIN, 'la guerra anglo-zanzibariana, la más corta de la historia', 'the Anglo-Zanzibar War, the shortest in history', 'la guerra anglozanzibaresa, la més curta de la història'],
  ['truss', 49 * D, 'Liz Truss de primera ministra', 'Liz Truss as prime minister', 'la Liz Truss de primera ministra'],
  ['jp1', 33 * D, 'el papado de Juan Pablo I', 'the papacy of John Paul I', 'el papat de Joan Pau I'],
  ['firstrepublic', 687 * D, 'la Primera República española', 'Spain’s First Republic', 'la Primera República espanyola', { approx: true }],
  ['hundredyears', 116 * Y, 'la guerra de los Cien Años', 'the Hundred Years’ War', 'la guerra dels Cent Anys'],
  ['reconquista', 781 * Y, 'la Reconquista', 'the Reconquista', 'la Reconquesta'],
  ['moonwalk', 2 * H + 31 * MIN, 'el paseo de Armstrong por la Luna', 'Armstrong’s walk on the Moon', 'el passeig d’Armstrong per la Lluna'],
  ['wright', 12, 'el primer vuelo de los hermanos Wright', 'the Wright brothers’ first flight', 'el primer vol dels germans Wright'],
  ['gagarin', 108 * MIN, 'la vuelta a la Tierra de Gagarin', 'Gagarin’s orbit of the Earth', 'la volta a la Terra de Gagarin'],
  ['sagrada', 144 * Y, 'las obras de la Sagrada Família', 'the building of the Sagrada Família', 'les obres de la Sagrada Família', { note: ['desde 1882 y sumando', 'since 1882 and counting', 'des del 1882 i sumant'] }],
  ['belgium', 541 * D, 'Bélgica sin gobierno', 'Belgium without a government', 'Bèlgica sense govern', { note: ['541 días, 2010–2011', '541 days, 2010–2011', '541 dies, 2010–2011'] }],
  ['spain2016', 314 * D, 'España con un gobierno en funciones', 'Spain with a caretaker government', 'Espanya amb un govern en funcions', { note: ['314 días, 2015–2016', '314 days, 2015–2016', '314 dies, 2015–2016'] }],
  ['berlin', 28 * Y, 'el muro de Berlín en pie', 'the Berlin Wall standing', 'el mur de Berlín dempeus'],
  ['napoleon', 111 * D, 'los Cien Días de Napoleón', 'Napoleon’s Hundred Days', 'els Cent Dies de Napoleó'],
  ['elcano', 1082 * D, 'la primera vuelta al mundo, de Magallanes y Elcano', 'Magellan and Elcano’s first trip around the world', 'la primera volta al món, de Magalhães i Elcano', { approx: true }],
  ['colon', 70 * D, 'el primer viaje de Colón, de Palos a América', 'Columbus’s first voyage, from Palos to America', 'el primer viatge de Colom, de Palos a Amèrica'],
  ['fogg', 80 * D, 'la vuelta al mundo de Phileas Fogg', 'Phileas Fogg’s trip around the world', 'la volta al món de Phileas Fogg'],
  ['solitude', 100 * Y, 'cien años de soledad', 'one hundred years of solitude', 'cent anys de solitud'],
  ['thirtyyears', 30 * Y, 'la guerra de los Treinta Años', 'the Thirty Years’ War', 'la guerra dels Trenta Anys'],
  ['brexit', 1317 * D, 'el Brexit, del referéndum a la salida', 'Brexit, from the referendum to leaving', 'el Brexit, del referèndum a la sortida'],
  ['lockdown', 98 * D, 'el estado de alarma de 2020', 'Spain’s 2020 state of alarm', 'l’estat d’alarma del 2020'],
  ['pluto', 76 * Y, 'Plutón siendo planeta', 'Pluto being a planet', 'Plutó sent planeta', { note: ['1930–2006', '1930–2006', '1930–2006'] }],
  ['sistine', 4 * Y, 'Miguel Ángel pintando la Capilla Sixtina', 'Michelangelo painting the Sistine Chapel', 'Miquel Àngel pintant la Capella Sixtina'],
  ['fidel', 4 * H + 29 * MIN, 'el discurso de Fidel Castro en la ONU', 'Fidel Castro’s speech at the UN', 'el discurs de Fidel Castro a l’ONU'],
  ['dream', 17 * MIN, 'el discurso «I Have a Dream»', 'the “I Have a Dream” speech', 'el discurs «I Have a Dream»', { approx: true }],

  // ---- science and everyday life
  ['sunlight', 499, 'lo que tarda la luz del Sol en llegar a la Tierra', 'the time sunlight takes to reach Earth', 'el que triga la llum del Sol a arribar a la Terra'],
  ['moonlight', 1.28, 'lo que tarda la luz de la Luna en llegar a la Tierra', 'the time moonlight takes to reach Earth', 'el que triga la llum de la Lluna a arribar a la Terra'],
  ['venusday', 243 * D, 'un día en Venus', 'a day on Venus', 'un dia a Venus'],
  ['mercuryyear', 88 * D, 'un año en Mercurio', 'a year on Mercury', 'un any a Mercuri'],
  ['iss', 92 * MIN, 'una vuelta a la Tierra de la Estación Espacial', 'one orbit of the Space Station', 'una volta a la Terra de l’Estació Espacial', { approx: true }],
  ['egg', 3 * MIN, 'un huevo pasado por agua', 'a soft-boiled egg', 'un ou passat per aigua', { approx: true }],
  ['paella', 18 * MIN, 'el arroz de una paella', 'the rice in a paella', 'l’arròs d’una paella', { approx: true }],
  ['spaghetti', 9 * MIN, 'unos espaguetis al dente', 'spaghetti al dente', 'uns espaguetis al dente', { approx: true }],
  ['nasanap', 26 * MIN, 'la siesta perfecta según la NASA', 'the perfect nap according to NASA', 'la migdiada perfecta segons la NASA'],
  ['sleep', 8 * H, 'una noche de ocho horas', 'a full night’s sleep', 'una nit de vuit hores'],
  ['pregnancy', 280 * D, 'un embarazo', 'a pregnancy', 'un embaràs'],
  ['elephant', 660 * D, 'el embarazo de una elefanta', 'an elephant’s pregnancy', 'l’embaràs d’una elefanta', { approx: true }],
  ['goldfish', 3, 'la memoria de un pez, según el mito', 'a goldfish’s memory, according to the myth', 'la memòria d’un peix, segons el mite'],
  ['fly', 28 * D, 'la vida de una mosca', 'the life of a housefly', 'la vida d’una mosca', { approx: true }],
  ['camino', 30 * D, 'el Camino de Santiago francés a pie', 'the Camino de Santiago (French Way) on foot', 'el Camí de Sant Jaume francès a peu', { approx: true }],
  ['ave', 2.5 * H, 'un AVE Madrid–Barcelona', 'a Madrid–Barcelona high-speed train', 'un AVE Madrid–Barcelona', { approx: true }],
  ['selectividad', 90 * MIN, 'un examen de selectividad', 'a university entrance exam', 'un examen de selectivitat'],
  ['theory', 30 * MIN, 'el examen teórico del carnet de conducir', 'the driving theory test', 'l’examen teòric del carnet de conduir'],
  ['silence', 60, 'un minuto de silencio', 'a minute’s silence', 'un minut de silenci'],
  ['bells', 33, 'las campanadas de Nochevieja', 'the New Year’s Eve chimes', 'les campanades de Cap d’Any', { approx: true }],
  ['king', 13 * MIN, 'el discurso de Nochebuena del Rey', 'the King’s Christmas Eve speech', 'el discurs de Nadal del Rei', { approx: true }],
  ['lottery', 4 * H, 'el sorteo de la Lotería de Navidad', 'the Spanish Christmas Lottery draw', 'el sorteig de la Loteria de Nadal', { approx: true }],
  ['workweek', 40 * H, 'una semana laboral de 40 horas', 'a 40-hour working week', 'una setmana laboral de 40 hores'],
  ['ted', 18 * MIN, 'una charla TED, como mucho', 'a TED talk, at most', 'una xerrada TED, com a màxim'],
  ['meeting', 1 * H, 'la reunión que podría haber sido un email', 'the meeting that could have been an email', 'la reunió que podria haver estat un correu', { approx: true }],
  ['monopoly', 3 * H, 'una partida de Monopoly sin que nadie se enfade', 'a game of Monopoly without anyone falling out', 'una partida de Monopoly sense que ningú s’enfadi', { approx: true }],

  // ---- internet and games
  ['mario', 295, 'el speedrun récord de Super Mario Bros.', 'the Super Mario Bros. speedrun record', 'el millor speedrun de Super Mario Bros.', { approx: true }],
  ['minecraft', 20 * MIN, 'un día en Minecraft', 'a day in Minecraft', 'un dia a Minecraft'],
  ['fortnite', 20 * MIN, 'una partida de Fortnite', 'a game of Fortnite', 'una partida de Fortnite', { approx: true }],
  ['vine', 6, 'un Vine', 'a Vine', 'un Vine'],
  ['zoo', 19, '«Me at the zoo», el primer vídeo de YouTube', '“Me at the zoo”, the first YouTube video', '«Me at the zoo», el primer vídeo de YouTube'],
  ['charlie', 56, '«Charlie bit my finger»', '“Charlie bit my finger”', '«Charlie bit my finger»'],
  ['adskip', 5, 'lo que tardas en poder saltarte un anuncio', 'the wait before you can skip an ad', 'el que trigues a poder saltar-te un anunci'],
  ['short', 3 * MIN, 'un Short de YouTube, como mucho', 'a YouTube Short, at most', 'un Short de YouTube, com a màxim'],
];

export const BLOCKED_REFS: readonly BlockedRef[] = ROWS.map(([id, s, es, en, ca, extra]) => ({
  id,
  s,
  ...(extra?.approx ? { approx: true } : {}),
  text: { es, en, ca },
  ...(extra?.note ? { note: { es: extra.note[0], en: extra.note[1], ca: extra.note[2] } } : {}),
}));

const UNITS: Readonly<Record<Lang, { days: string; years: string }>> = {
  es: { days: 'días', years: 'años' },
  en: { days: 'days', years: 'years' },
  ca: { days: 'dies', years: 'anys' },
};

/** How long the reference lasts: "9,58 s", "3:06", "90 min", "1:59:40", "11 h 5 min", "49 días", "503 años". */
export function refDuration(ref: BlockedRef, lang: Lang, locale: string): string {
  if (ref.note) return ref.note[lang];
  const s = ref.s;
  const num = (n: number, digits: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
  const two = (n: number) => String(n).padStart(2, '0');
  let out: string;
  if (s < 60) out = `${num(s, 2)} s`;
  else if (s < 3 * 3600) {
    const whole = Math.round(s);
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const sec = whole % 60;
    if (!sec) out = `${h * 60 + m} min`;
    else out = h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
  } else if (s < 3 * D) {
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    out = m ? `${h} h ${m} min` : `${h} h`;
  } else if (s < 2 * Y) out = `${num(Math.round(s / D), 0)} ${UNITS[lang].days}`;
  else {
    const years = s / Y;
    out = `${num(years, years < 10 ? 1 : 0)} ${UNITS[lang].years}`;
  }
  return ref.approx ? `~${out}` : out;
}

/** "450 veces" / "1 vez" / "el 36 % de"; contracted with the phrase ("del", "dels", "d’"). */
export function refLead(kind: 'times' | 'percent', text: string, ratioIsOne: boolean, phrase: string, lang: Lang): { lead: string; phrase: string } {
  if (kind === 'times') {
    const times = { es: ratioIsOne ? 'vez' : 'veces', en: ratioIsOne ? 'time' : 'times', ca: ratioIsOne ? 'vegada' : 'vegades' }[lang];
    return { lead: `${text} ${times}`, phrase };
  }
  if (lang === 'en') return { lead: `${text} of`, phrase };
  const article = 'el';
  if (lang === 'es' && /^el /.test(phrase)) return { lead: `${article} ${text}`, phrase: `del ${phrase.slice(3)}` };
  if (lang === 'ca') {
    if (/^el /.test(phrase)) return { lead: `${article} ${text}`, phrase: `del ${phrase.slice(3)}` };
    if (/^els /.test(phrase)) return { lead: `${article} ${text}`, phrase: `dels ${phrase.slice(4)}` };
    if (/^(h?[aeiouàèéíòóú])/i.test(phrase)) return { lead: `${article} ${text}`, phrase: `d’${phrase}` };
  }
  return { lead: `${article} ${text}`, phrase: `de ${phrase}` };
}
