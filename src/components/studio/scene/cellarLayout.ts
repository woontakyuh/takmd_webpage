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

export const spiritLevels = [1.105, 1.635, 2.2185] as const;
export const riserHeight = 0.048;
export const trayCenter = [-0.46, spiritLevels[0], 0.047] as const;

// Atlas indices are permanent, unlike catalogue positions after a bottle is finished.
// Shelf, lateral offset and depth (mm). Positive depth is towards the visitor.
const places: Record<number, [0 | 1, number, number]> = {
  // Scotch: Glenfarclas, Bowmore, Lagavulin, Glendronach, Balvenie.
  1: [1, -429, 60],
  12: [1, -345, -2],
  3: [1, -259, 54],
  4: [1, -174, -9],
  7: [1, -89, 57],
  // Yamazaki, Hibiki, Ki One, Lark.
  6: [1, 115, -3],
  0: [1, 208, 62],
  13: [1, 300, 0],
  2: [1, 410, 49],
  // Redbreast, Booker's, Ballantine's 30 and Limited.
  11: [0, -280, 57],
  16: [0, -180, -7],
  14: [0, -82, 55],
  15: [0, 16, -4],
  // Diaoyutai, Castarède, Royal Weskill, Kinmen.
  9: [0, 165, 52],
  5: [0, 245, -6],
  10: [0, 341, 0],
  8: [0, 462, 60],
};

export function slot(i: number, cold: boolean) {
  if (cold) return [((i % 10) - 4.5) * 0.112, i < 10 ? 0.619 : 0.405, -0.152] as const;
  const [shelf, x, z] = places[profile(spirits[i]).index];
  return [x / 1000, spiritLevels[shelf] + (z <= 0 ? riserHeight : 0), z / 1000] as const;
}
