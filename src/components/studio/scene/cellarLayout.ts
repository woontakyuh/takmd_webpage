import { bookBar } from './officeFinishes';
import catalog from '../../../data/cellar-public.json';
import measured from './cellarProfiles.json';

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
const profiles = new Map(Object.entries(measured));
export const profile = (b: Bottle) => {
  const p = profiles.get(b.name);
  if (!p) throw Error('No verified bottle outline for ' + b.name);
  return p;
};

// A new catalogue entry stays off the shelf until it has its own measured profile.
const displayed = catalog.filter((b) => profiles.has(b.name)).sort((a, b) => profile(a).index - profile(b).index);
const upright = ['Whisky', 'Brandy', 'Baijiu'];
export const spirits: Bottle[] = displayed.filter((b) => upright.includes(b.category));
export const chilled: Bottle[] = displayed.filter((b) => !upright.includes(b.category));
export function dimensions(b: Bottle) {
  const { w, h } = profile(b);
  return [w / 2000, h / 1000] as const;
}

export function slot(i: number, cold: boolean) {
  if (cold) return [((i % 10) - 4.5) * 0.112, i < 10 ? 0.619 : 0.405, -0.152] as const;
  if (bookBar) {
    // Read left to right. Leave the last lower slot for the Glencairn pair.
    const rows = [
      [8, 9, 10, 2, 13],
      [6, 14, 0, 3, 5, 12],
      [1, 7, 4, 11, 15, 16],
    ];
    const row = rows.findIndex((indices) => indices.includes(i));
    const column = rows[row].indexOf(i);
    return [(column - 2.5) * 0.185, [0.82, 1.267, 1.712][row], 0.032] as const;
  }
  if (i < 3) return [[-0.064, -0.127, -0.013][i], 1.292, i ? -0.112 : 0.052] as const;
  const level = Math.floor((i - 3) / 5);
  const index = (i - 3) % 5;
  return [
    [-0.113, 0.003, 0.119, -0.087, 0.033][index],
    0.894 - level * 0.398,
    index < 3 ? 0.078 : -0.073,
  ] as const;
}
