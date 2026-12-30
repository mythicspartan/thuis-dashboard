// Alle spelinhoud per tijdperk. Een nieuw tijdperk = een nieuw blok met eigen
// tegels, materialen en recepten (en bijbehorende modellen in modellen.js).
const TIJDPERKEN = {
  natuur: {
    naam: 'Natuur',
    // loop = hoe zwaar een tegel is om over te lopen; zak = hoe vaak hij in de zak zit
    // drie = beloning voor een driehoek; vijf = supertegel bij vijf aan elkaar
    tegels: {
      weide:   { naam: 'Weide',   kleur: 0x9fcf62, loop: 1,   noot: 0, zak: 6, drie: ['konijn', 'konijnen en meer bouwplek'], vijf: 'oeroude eik' },
      bos:     { naam: 'Bos',     kleur: 0x6fae52, loop: 1.3, noot: 1, zak: 4, drie: ['hert', 'herten en meer hout'], vijf: 'boomhut' },
      bloemen: { naam: 'Bloemen', kleur: 0xa9d56a, loop: 1.2, noot: 4, zak: 3, drie: ['korf', 'een bijenkorf'], vijf: 'regenboog' },
      water:   { naam: 'Water',   kleur: 0x4fb9cf, loop: 5,   noot: 2, zak: 3, drie: ['eend', 'eenden'], vijf: 'walvis' },
      rivier:  { naam: 'Rivier',  kleur: 0x9fcf62, loop: 2.5, noot: 3, zak: 3, drie: ['vis', 'springende vissen'], vijf: 'stenen brug' },
      strand:  { naam: 'Strand',  kleur: 0xf0d999, loop: 1.2, noot: 5, zak: 3, drie: ['palm', 'palmbomen'], vijf: 'vuurtoren' },
      akker:   { naam: 'Akker',   kleur: 0xb98d54, loop: 1.6, noot: 3, zak: 3, drie: ['verschrikker', 'een vogelverschrikker en meer graan'], vijf: 'reuzenpompoen' },
      berg:    { naam: 'Berg',    kleur: 0x9aa58b, loop: 3,   noot: 5, zak: 3, drie: ['sneeuw', 'sneeuwtoppen en meer steen'], vijf: 'vulkaan' },
    },
    // Gemengde tegels: hoofdsoort + tweede deel. Ze tellen voor allebei mee.
    mengsels: { weide: ['bos', 'bloemen', 'strand', 'akker', 'water'], bos: ['weide', 'rivier', 'bloemen', 'water'], bloemen: ['bos', 'water', 'rivier'], strand: ['water', 'bos', 'weide'], akker: ['bloemen', 'rivier', 'weide'], berg: ['bos', 'weide', 'water', 'rivier'] },
    mengkans: .5,
    // bron = op welke tegel bewoners het halen
    materialen: {
      hout:  { naam: 'Hout',  bron: 'bos',   per: 2, duur: 4 },
      steen: { naam: 'Steen', bron: 'berg',  per: 2, duur: 5 },
      graan: { naam: 'Graan', bron: 'akker', per: 2, duur: 3 },
    },
    // Elke combinatie van materialen geeft precies een gebouw.
    recepten: {
      hut:       { naam: 'Hut',       kost: { hout: 4 }, bewoners: 1, tekst: 'Een nieuwe bewoner trekt in.' },
      put:       { naam: 'Waterput',  kost: { steen: 3 }, tekst: 'Bomen dichtbij groeien twee keer zo snel terug.' },
      hooiberg:  { naam: 'Hooiberg',  kost: { graan: 3 }, tekst: 'Lokt schapen naar de wei.' },
      huis:      { naam: 'Huis',      kost: { hout: 4, steen: 3 }, bewoners: 2, tekst: 'Plek voor twee bewoners.' },
      boerderij: { naam: 'Boerderij', kost: { hout: 4, graan: 3 }, bewoners: 1, tekst: 'Een bewoner, en akkers dichtbij rijpen twee keer zo snel.' },
      oven:      { naam: 'Broodoven', kost: { steen: 3, graan: 2 }, tekst: 'Vers brood: iedereen loopt wat vlotter.' },
      molen:     { naam: 'Molen',     kost: { hout: 5, steen: 5, graan: 3 }, tekst: 'Elke oogst levert meer graan op.' },
    },
    ontdekkingen: {
      konijn:    ['Konijnen', 'Driehoek van weide.'],
      hert:      ['Herten', 'Driehoek van bos.'],
      korf:      ['Bijenkorf', 'Driehoek van bloemen.'],
      eend:      ['Eenden', 'Driehoek van water.'],
      vis:       ['Springende vissen', 'Driehoek van rivier.'],
      palm:      ['Palmbomen', 'Driehoek van strand.'],
      verschrikker: ['Vogelverschrikker', 'Driehoek van akkers.'],
      sneeuw:    ['Sneeuwtoppen', 'Driehoek van bergen.'],
      s_weide:   ['Oeroude eik', 'Vijf weides aan elkaar.'],
      s_bos:     ['Boomhut', 'Vijf bossen aan elkaar.'],
      s_bloemen: ['Regenboog', 'Vijf bloementegels aan elkaar.'],
      s_water:   ['Walvis', 'Vijf keer water aan elkaar.'],
      s_rivier:  ['Stenen brug', 'Vijf riviertegels aan elkaar.'],
      s_strand:  ['Vuurtoren', 'Vijf stranden aan elkaar.'],
      s_akker:   ['Reuzenpompoen', 'Vijf akkers aan elkaar.'],
      s_berg:    ['Vulkaan', 'Vijf bergen aan elkaar.'],
      ...Object.fromEntries([['weide', 'Kasteel'], ['bos', 'Bostempel'], ['bloemen', 'Botanische kas'], ['water', 'Groot zeilschip'], ['rivier', 'Waterpaleis'], ['strand', 'Reuzenrad'], ['akker', 'Markthal'], ['berg', 'Sterrenwacht']].map(([s, n]) => ['p_' + s, [n, `Prestigeproject voor ${s}.`]])),
      waterval:  ['Waterval', 'Een berg direct aan het water.'],
      brug:      ['Bruggetje', 'Laat bewoners een paar keer over het water gaan.'],
      hut:       ['Hut', 'Alleen hout.'],
      put:       ['Waterput', 'Alleen steen.'],
      hooiberg:  ['Hooiberg', 'Alleen graan.'],
      huis:      ['Huis', 'Hout en steen.'],
      boerderij: ['Boerderij', 'Hout en graan.'],
      oven:      ['Broodoven', 'Steen en graan.'],
      molen:     ['Molen', 'Alle drie de materialen.'],
      dorp:      ['Een echt dorp', 'Tien bewoners in je wereld.'],
    },
    // Prestigeprojecten: te koop met punten van die soort, en drie tegels groot.
    projecten: {
      weide:   ['Kasteel', 'Torens en vlaggen midden in het groen.'],
      bos:     ['Bostempel', 'Een stille tempel tussen de bomen.'],
      bloemen: ['Botanische kas', 'Een glazen koepel vol bloemen.'],
      water:   ['Groot zeilschip', 'Ligt voor anker aan een eigen steiger.'],
      rivier:  ['Waterpaleis', 'Fonteinen gevoed door de rivier.'],
      strand:  ['Reuzenrad', 'Draait langzaam rond boven het zand.'],
      akker:   ['Markthal', 'Kraampjes vol met de oogst.'],
      berg:    ['Sterrenwacht', 'Kijkt \'s nachts naar de hemel.'],
    },
    projectkost: [20, 15], // eerste project, en wat elk volgend project van die soort meer kost
    voorraad: { hout: 6, steen: 0, graan: 0 },
    // Startwereld: [q, r, tegel, gebouwen?]. Bewust zonder driehoeken: die maak je zelf.
    start: [
      [0,0,'weide',['kamp','hut']],[1,0,'weide'],[-1,1,'weide'],[0,1,'akker'],[1,1,'bloemen'],
      [-1,0,'bos'],[-1,-1,'bos'],[0,-1,'berg'],[1,-1,'rivier'],[2,-1,'rivier'],[3,-2,'water'],[2,0,'strand'],[3,-1,'strand'],
    ],
    eerst: ['bos', 'berg+bos', 'strand'], // de eerste tegels van een nieuwe wereld: elk kan meteen een driehoek maken
  },
};
