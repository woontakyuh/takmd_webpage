import { ROOM } from './config';
import type { Point } from './config';

export const SHELF_LEVELS = [1.302, 1.7, 2, 2.4] as const;
export const AMP_BAY = { x: 1.696, width: .652, height: .47, floor: .0185, front: 2.877 } as const;
export const GUITAR_OFFSET = .386;
export const AMP_LOCAL = [
  ROOM.music.position[0] + GUITAR_OFFSET - AMP_BAY.x,
  AMP_BAY.floor - ROOM.music.position[1],
  ROOM.music.position[2] - (AMP_BAY.front + .009 + .1579),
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
      const edge = width / 2 + .01;
      door(amp - edge, amp + edge, opening);
      door(amp + edge, x + .525, .396);
      panel([amp, floor + height / 2, 3.246], [width, height, .015]);
      for (const side of [-1, 1]) {
        const sx = amp + side * (width / 2 + .005);
        panel([sx, floor + height / 2, center], [.01, height, .38]);
        rod([sx, floor + height / 2, front], .004, height);
      }
    } else {
      door(x - .525, x, .396);
      door(x, x + .525, .396);
    }
    for (const sx of x > 0 ? [x + .47] : [x - .47, x + .47]) for (const z of [2.925, 3.22]) {
      rod([sx, .217, z], .009, .358);
      rod([sx, .035, z], .012, .016);
      rod([sx, .024, z], .018, .011, undefined, '#252525');
    }
  }
  return { panels, rods, joints, strips, backs };
}
