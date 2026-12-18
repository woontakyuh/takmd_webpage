import catalog from '../../../data/cellar-public.json';
import measured from './loungeBottles.json';

export type Bottle = {
  name: string;
  category: string;
  style: string;
  country: string;
  abv?: number;
  volume?: number;
  status?: string;
  producer?: string;
  region?: string;
  vintage?: string;
  ingredients?: string;
  serving?: string;
  note?: string;
};

export const isPinned = (b: Bottle) => b.name === 'The Glendronach 18 Year Old';
const upright = ['Whisky', 'Brandy', 'Baijiu'];
// The first three share the top shelf with the two tumblers. Stagger the rear
// row in the gaps between shoulders so each neck can be picked separately.
const order = [
  'Hibiki',
  'Glenfarclas',
  'Lark',
  'Lagavulin',
  'The Glendronach',
  'Castarède',
  'Yamazaki',
  'The Balvenie',
  'Kinmen',
  'Diaoyutai',
  'Royal Weskill',
  'Redbreast',
  'Bowmore',
];
const rank = (b: Bottle) => {
  const i = order.findIndex((name) => b.name.startsWith(name));
  return i < 0 ? order.length : i;
};
export const spirits: Bottle[] = catalog
  .filter((b) => upright.includes(b.category))
  .sort((a, b) => rank(a) - rank(b));
const styles = ['Red', 'White', 'Sparkling', 'Junmai Daiginjo'];
export const chilled: Bottle[] = catalog
  .filter((b) => !upright.includes(b.category))
  .sort((a, b) => styles.indexOf(a.style) - styles.indexOf(b.style));

export function profile(b: Bottle) {
  if (isPinned(b)) return 'glen';
  if (b.style === 'Armagnac') return 'armagnac';
  if (b.category === 'Baijiu') return b.style === 'Sauce aroma' ? 'porcelain' : 'square';
  if (b.category === 'Whisky') return /Hibiki|Booker|Ballantine/.test(b.name) ? 'decanter' : 'malt';
  if (b.category === 'Sparkling') return 'champagne';
  if (b.category === 'Sake') return 'sake';
  if (b.country === 'Germany') return 'flute';
  return /Shiraz|Syrah|Nebbiolo|Cheongsoo/.test(b.ingredients ?? '') ? 'burgundy' : 'bordeaux';
}

export type Profile = ReturnType<typeof profile>;
export const existing = { glen: measured[5], armagnac: measured[6] };
export function slot(i: number, cold: boolean) {
  if (cold) return [((i % 10) - 4.5) * 0.112, i < 10 ? 0.619 : 0.405, -0.152] as const;
  if (i < 3) return [[-0.055, -0.127, -0.016][i], 1.292, i ? -0.112 : 0.052] as const;
  const level = Math.floor((i - 3) / 5);
  const index = (i - 3) % 5;
  return [[-0.119, 0, 0.119, -0.099, 0.02][index], 0.894 - level * 0.398, index < 3 ? 0.078 : -0.073] as const;
}

export function dimensions(b: Bottle) {
  const shape = profile(b);
  const scale = Math.cbrt((b.volume ?? 700) / 700);
  if (shape === 'glen' || shape === 'armagnac') return [existing[shape].radius, existing[shape].height];
  const [r, h] = {
    porcelain: [0.045, 0.26],
    square: [0.042, 0.29],
    decanter: [0.044, 0.266],
    malt: [0.042, 0.312],
    champagne: [0.045, 0.308],
    sake: [0.04, 0.281],
    flute: [0.035, 0.326],
    burgundy: [0.043, 0.294],
    bordeaux: [0.038, 0.295],
  }[shape];
  return [r * scale, h * scale];
}
