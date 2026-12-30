// Alle spelinhoud per tijdperk. Een nieuw tijdperk = een nieuw blok met eigen
// tegels, materialen en recepten (en bijbehorende modellen in modellen.js).
const TIJDPERKEN = {
  natuur: {
    naam: 'Natuur',
    // loop = hoe zwaar een tegel is om over te lopen
    tegels: {
      weide:   { naam: 'Weide',   kleur: 0x9fcf62, loop: 1,   noot: 0 },
      bos:     { naam: 'Bos',     kleur: 0x6fae52, loop: 1.3, noot: 1 },
      bloemen: { naam: 'Bloemen', kleur: 0xa9d56a, loop: 1.2, noot: 4 },
      water:   { naam: 'Water',   kleur: 0x4fb9cf, loop: 5,   noot: 2 },
      akker:   { naam: 'Akker',   kleur: 0xb98d54, loop: 1.6, noot: 3 },
      berg:    { naam: 'Berg',    kleur: 0x9aa58b, loop: 3,   noot: 5 },
    },
    // bron = op welke tegel bewoners het halen
    materialen: {
      hout:  { naam: 'Hout',  bron: 'bos',   per: 2, duur: 4 },
      steen: { naam: 'Steen', bron: 'berg',  per: 2, duur: 5 },
      graan: { naam: 'Graan', bron: 'akker', per: 2, duur: 3 },
    },
    // Elke combinatie van materialen geeft precies een gebouw.
    recepten: {
      hut:       { naam: 'Hut',       kost: { hout: 6 }, bewoners: 1, tekst: 'Een nieuwe bewoner trekt in.' },
      put:       { naam: 'Waterput',  kost: { steen: 4 }, tekst: 'Bomen dichtbij groeien twee keer zo snel terug.' },
      hooiberg:  { naam: 'Hooiberg',  kost: { graan: 4 }, tekst: 'Lokt schapen naar de wei.' },
      huis:      { naam: 'Huis',      kost: { hout: 6, steen: 4 }, bewoners: 2, tekst: 'Plek voor twee bewoners.' },
      boerderij: { naam: 'Boerderij', kost: { hout: 6, graan: 4 }, bewoners: 1, tekst: 'Een bewoner, en akkers dichtbij rijpen twee keer zo snel.' },
      oven:      { naam: 'Broodoven', kost: { steen: 4, graan: 2 }, tekst: 'Vers brood: iedereen loopt wat vlotter.' },
      molen:     { naam: 'Molen',     kost: { hout: 6, steen: 6, graan: 4 }, tekst: 'Elke oogst levert meer graan op.' },
    },
    ontdekkingen: {
      hert:      ['Herten', 'Een bostegel met minstens vier bossen eromheen.'],
      eend:      ['Eenden', 'Een watertegel met minstens drie keer water ernaast.'],
      sneeuw:    ['Sneeuwtop', 'Een berg met minstens drie bergen ernaast.'],
      waterval:  ['Waterval', 'Een berg direct aan het water.'],
      korf:      ['Bijenkorf', 'Een bloementegel met minstens twee keer bloemen ernaast.'],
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
    voorraad: { hout: 6, steen: 0, graan: 0 },
    // Startwereld: [q, r, tegel, gebouw?]
    start: [
      [0,0,'weide','kamp'],[1,0,'weide'],[-1,0,'weide'],[0,1,'weide'],[-1,1,'weide','hut'],[1,-1,'weide'],[2,-2,'weide'],
      [0,-1,'bos'],[-1,-1,'bos'],[-1,-2,'bos'],[-2,0,'bos'],[-2,1,'bos'],[-3,1,'bos'],
      [0,-2,'berg'],[1,-2,'berg'],[1,-3,'berg'],[2,-1,'water'],[3,-2,'water'],[2,0,'water'],
      [1,1,'bloemen'],[0,2,'akker'],[-1,2,'akker'],[-2,2,'weide'],[1,2,'weide'],[2,1,'weide'],[-2,3,'weide'],
    ],
  },
};
