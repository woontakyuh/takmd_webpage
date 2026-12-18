import type { ShadePosition } from '../types';
import { ROOM } from './config';

const { leftX, farZ, window: opening } = ROOM.architecture;
export const bladeWidth = .089;
export const inset = .128;
export const bottom = opening.bottom + .051;
export const head = opening.top - .076;
export const height = head - bottom;
export const shadeStops = { stacked: 1, open: .5, closed: 0 } as const satisfies Record<ShadePosition, number>;
// Diffuse skylight reaching the room, independent of the carrier position.
export const shadeTransmission = { stacked: 1, open: .5, closed: 0 } as const satisfies Record<ShadePosition, number>;
const pitch = .08;
const wallGap = .054;

// Local X points along each window. The two runs park at opposite ends,
// both away from the glass corner. The 89 mm vanes overlap when closed.
function run(rear: boolean) {
  const span = rear ? -2 * leftX : opening.width;
  const length = span - wallGap - inset;
  const count = Math.ceil(length / pitch);
  const step = length / count;
  return { rear, span, count, step, direction: rear ? 1 : -1, end: span / 2 - wallGap };
}

export const runs = [run(false), run(true)];
export const bladeCount = runs[0].count + runs[1].count;

// One continuous path permits reversing mid-travel. Spread first, then rotate.
export function travel(lift: number) {
  const stack = Math.max(0, lift * 2 - 1);
  const degrees = lift <= .5 ? lift * 150 : 75 + 15 * stack;
  return { degrees, pack: 1 - .90 * stack };
}

export function placement(row: typeof runs[number], index: number, pack: number) {
  const along = row.direction * ((index + .5) * row.step * pack - row.end);
  return row.rear ? { x: along, z: -farZ + inset, yaw: 0 }
    : { x: -leftX - inset, z: along, yaw: -Math.PI / 2 };
}
