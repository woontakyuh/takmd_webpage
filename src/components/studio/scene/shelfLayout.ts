import { ROOM } from './config';
import type { Point } from './config';

export const SHELF_LEVELS = [1.302, 1.7, 2, 2.4] as const;
export const AMP_BAY = { x: 1.875, width: 1.02, height: .635, ampZ: 2.926, floor: .0185, front: 2.877 } as const;
export const GUITAR_OFFSET = .386;
export const AMP_LOCAL = [
  ROOM.music.position[0] + GUITAR_OFFSET - AMP_BAY.x,
  AMP_BAY.floor - ROOM.music.position[1],
  ROOM.music.position[2] - AMP_BAY.ampZ,
] as const;

export type Part = { position: Point; size: Point; color: string; axis?: 'x' | 'z' };

export function shelfParts() {
  const panels: Part[] = [], rods: Part[] = [], joints: Part[] = [], strips: Part[] = [], backs: Part[] = [];
  const white = '#e2dacd', chrome = '#c4c8cb';
  const steel = '#dfd7ca';
  const { x: amp, width, height, floor, front } = AMP_BAY;
  const center = 3.071, opening = floor + height;
  function panel(position: Point, size: Point, color = white) {
    panels.push({ position, size, color });
  }
  function rod(position: Point, radius: number, length: number, axis?: Part['axis'], color = chrome) {
    rods.push({ position, size: [radius, length, radius], axis, color });
  }
  function door(a: number, b: number, bottom: number) {
    const w = b - a, x = (a + b) / 2, h = .808 - bottom, y = bottom + h / 2;
    panel([x, y, center], [w, h, .363]);
    panel([x, y, front + .006], [w - .008, h - .01, .01], '#62605c');
    panel([x, y, front], [w - .017, h - .018, .009]);
    for (const edge of [bottom + .005, .814]) rod([x, edge, front], .005, w, 'x');
    for (const edge of [a + .004, b - .004]) rod([edge, y, front], .004, h);
    rod([x, .746, front - .008], .014, .011, 'z');
    rod([x, .746, front - .015], .007, .004, 'z', '#252525');
  }
  for (const x of [-1.875, 1.875]) {
    backs.push({ position: [x, 1.61, 3.255], size: [1.045, 1.58, .012], color: '#c7beb1' });
    panel([x, .814, center], [1.05, .012, .38]);
    for (const sx of [x - .512, x + .512]) for (const z of [2.974, 3.242]) {
      rod([sx, 1.61, z], .005, 1.58);
      for (const y of [.82, ...SHELF_LEVELS]) {
        joints.push({ position: [sx, y - .002, z], size: [.0095, .0095, .0095], color: chrome });
      }
    }
    for (const y of SHELF_LEVELS) {
      panel([x, y - .0015, 3.111], [1.05, .003, .3], steel);
      panel([x, y + .007, 3.244], [1.033, .016, .002], steel);
      strips.push({ position: [x, y - .0075, 2.986], size: [.986, .009, .014], color: white });
    }
    if (x > 0) {
      const half = width / 2;
      const face = (.808 + opening) / 2;
      panel([amp, face, center], [1.05, .808 - opening, .363]);
      panel([amp, face, front + .005], [1.04, .798 - opening, .012], '#706c64');
      panel([amp, face, front], [1.026, .786 - opening, .01]);
      for (const y of [opening + .005, .811]) rod([amp, y, front], .005, 1.05, 'x');
      rod([amp, face, front - .01], .015, .012, 'z');
      rod([amp, face, front - .017], .007, .003, 'z', '#252525');
      for (const side of [-1, 1]) {
        const sx = amp + side * (half + .0075);
        panel([sx, floor + height / 2, center], [.015, height, .38]);
        for (const z of [front, 3.253]) rod([sx, floor + (.814 - floor) / 2, z], .005, .814 - floor);
      }
    } else {
      door(x - .525, x, .396);
      door(x, x + .525, .396);
    }
    if (x < 0) for (const sx of [x - .47, x + .47]) for (const z of [2.925, 3.22]) {
      rod([sx, .217, z], .009, .358);
      rod([sx, .035, z], .012, .016);
      rod([sx, .024, z], .018, .011, undefined, '#252525');
    }
  }
  return { panels, rods, joints, strips, backs };
}
