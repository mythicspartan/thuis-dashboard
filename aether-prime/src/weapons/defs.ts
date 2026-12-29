export type WeaponId = 'axe' | 'blaster' | 'shotgun' | 'hammer';
export type GadgetId = 'disco' | 'spiders';
export type ItemId = WeaponId | GadgetId;

export const MAX_LEVEL = 5;
export const XP_LEVELS = [0, 160, 520, 1200, 2300];

export interface ItemDef {
  name: string;
  icon: string;
  key: string;
  color: string;
  price: number; // 0 = startuitrusting
  blurb: string;
  levels: [string, string, string, string, string];
}

export const ITEMS: Record<ItemId, ItemDef> = {
  axe: {
    name: 'Leviathan-X', icon: '🪓', key: '1', color: '#57e8ff', price: 0,
    blurb: 'Kosmische strijdbijl. Links: combo. Rechts: gooien en terugroepen.',
    levels: ['Gloeiende combo en bijlworp', 'Plasma-schokgolf bij terugkeer', 'Blikseminslag op de derde slag', 'Magnetische aantrekking', 'Titanenkracht: groter en sterker'],
  },
  blaster: {
    name: 'Pyro-Blaster', icon: '🔥', key: '2', color: '#ff8a2a', price: 0,
    blurb: 'Betrouwbaar vuurwapen dat uitgroeit tot een kanon vol zwarte gaten.',
    levels: ['Vuurbollen', 'Vijanden vliegen in brand', 'Doelzoekende mini-raketten', 'Supernova-Kanon: mini-zwarte gaten', 'Sterkere, grotere singulariteiten'],
  },
  shotgun: {
    name: 'Rift-Shotgun', icon: '💥', key: '3', color: '#b46bff', price: 280,
    blurb: 'Brede energie-hagel, verwoestend van dichtbij.',
    levels: ['Brede energie-hagel', 'Enorme knockback', 'Kogels stuiteren tegen muren', 'Meer hagels, twee keer stuiteren', 'Riftstorm: maximale hagel'],
  },
  hammer: {
    name: 'Zwaartekracht-Hamer', icon: '🔨', key: '4', color: '#8dff5a', price: 420,
    blurb: 'Zware slagen. Rechtermuisknop: sprongslag.',
    levels: ['Zware slagen', 'Schokgolf over de grond', 'Lanceert vijanden de lucht in', 'Grotere schokgolf', 'Zwaartekrachtbeving'],
  },
  disco: {
    name: 'Disco-Drone', icon: '🪩', key: 'Q', color: '#ff4fd8', price: 0,
    blurb: 'Bolt gooit een discobol: vijanden moeten dansen.',
    levels: ['Vijanden dansen', 'Extra schade + lasers', 'Snellere lasers', 'Groter bereik, langer feest', 'Ultieme dansvloer'],
  },
  spiders: {
    name: 'Mini-Bot Zwerm', icon: '🕷️', key: 'F', color: '#ffd23a', price: 220,
    blurb: 'Robotspinnen rennen naar vijanden en ontploffen.',
    levels: ['4 spinnen', '5 spinnen', '6 spinnen, grotere knal', '7 spinnen', '9 spinnen, mega-knal'],
  },
};
