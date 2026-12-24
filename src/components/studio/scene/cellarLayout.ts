import { clearWidth } from './cellarWidth';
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
  brand?: string;
  expression?: string;
  story?: string;
  character?: string;
  source?: string;
  appellation?: string;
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

export function bottleStyle({ name, style, category, vintage }: Bottle) {
  // The source field also holds distillation and bottling dates, which are not ages.
  const age = upright.includes(category) && /^\d+(?:[–-]\d+)? years?$/i.test(vintage ?? '');
  const wine = category === 'Wine' || category === 'Sparkling';
  const detail = vintage && (wine || age) && !name.includes(vintage) ? vintage : null;
  return [style, category === style ? null : category, detail].filter(Boolean).join(' · ');
}

export const spirits: Bottle[] = displayed.filter((b) => upright.includes(b.category));
export const chilled: Bottle[] = displayed.filter((b) => !upright.includes(b.category));
export function dimensions(b: Bottle) {
  const { w, h } = profile(b);
  return [w / 2000, h / 1000] as const;
}

export const spiritLevels = [0.82, 1.268, 1.728, 2.2185] as const;
export const riserHeight = 0.038;
export const trayCenter = [-0.22, spiritLevels[0], 0.035] as const;
export const trayWidth = 0.139;

// Measured atlas ID -> level, lateral offset and depth in mm. Back-row
// plinths put tall bottles above the shoulders of their front neighbours.
const places: Record<number, [number, number, number]> = {
  2: [0, -97, 60],
  11: [0, 2, -14],
  9: [0, 85, 50],
  10: [0, 164, -12],
  8: [0, 223, 78],
  6: [1, -215, 57],
  3: [1, -134, -3],
  0: [1, -48, 61],
  5: [1, 37, -5],
  14: [1, 123, 57],
  15: [1, 221, -5],
  1: [2, -214, 56],
  12: [2, -131, -6],
  7: [2, -47, 58],
  4: [2, 37, -4],
  13: [2, 121, 57],
  16: [2, 221, -4],
};

export const wineLevels = [0.701, 0.529, 0.357] as const;
// Make one wooden cradle per bottle. Distribute the remaining width across
// clear gaps, so the wider sparkling bottles never inherit a Bordeaux pitch.
const wineSlots = wineLevels.flatMap((y, row) => {
  const first = [0, 7, 13][row];
  const radii = chilled.slice(first, first + (row === 0 ? 7 : 6)).map((b) => dimensions(b)[0]);
  const gap = (clearWidth - radii.reduce((sum, r) => sum + 2 * r, 0)) / (radii.length + 1);
  let edge = -clearWidth / 2;
  return radii.map((r) => {
    edge += gap + 2 * r;
    return [edge - r, y, -0.152] as const;
  });
});

export function slot(i: number, cold: boolean) {
  if (cold) return wineSlots[i];
  const [level, x, z] = places[profile(spirits[i]).index];
  return [x / 1000, spiritLevels[level] + (z <= 0 ? riserHeight : 0), z / 1000] as const;
}
