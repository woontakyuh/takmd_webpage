import type { CameraPose, Point } from './config';

// Keep the cabinets behind the front of the console so they cannot mask
// the receiver from the door. A wider baseline moves the listening point back.
export const speakerHalfSpan = 1.485;
export const speakerZ = 3.04;
export const sofaCenter = speakerZ - Math.sqrt(3) * speakerHalfSpan;
export const coffeeGap = .425;
const cabinetSize = [.45, .61, .64] as const;
const main = { width: 1.60, depth: .889, height: .723, seat: .405 };
const barCenter = [main.width / 2 + .04 + cabinetSize[0] / 2, .0185, sofaCenter + .04] as const;
const side = .819;

export const plan = {
  main, barCenter, size: cabinetSize,
  guest: {
    center: [.63 + coffeeGap + side / 2, .0185, barCenter[2] + cabinetSize[2] / 2 + .10 + side / 2],
    width: side, depth: side, height: .794, seat: .445, arm: .597, yaw: -Math.PI / 2,
  },
} as const;

export function barView(phone: boolean) {
  const [x, , z] = plan.barCenter;
  return {
    position: [x + (phone ? .18 : .42), phone ? 1.22 : 1.32, z - (phone ? 2.55 : 2.18)] as [number, number, number],
    target: [x, .57, z - .46] as [number, number, number],
  };
}
export const seatFront = main.depth / 2;
export const tableCenter = sofaCenter + seatFront + coffeeGap + .45;
export const lampX = 1.79;
export const lampZ = -2.71;
export const library = { position: [.58, 0, 0], rotation: [0, -Math.PI / 2, 0] } as const;

export function onLibrary([x, y, z]: Point): Point {
  return [library.position[0] - z, y, x];
}

export function libraryView(position: Point, target: Point): CameraPose {
  return { position: onLibrary(position), target: onLibrary(target), zoom: 1 };
}

export const floorHeight = .0185;
export const railHeight = floorHeight + 1.70;
export const storageShelf = 2.00;
export const garmentCenter = railHeight - .375;
export const garmentFront = 2.45;
// The garments hang side-on. The rail and both cabinets share these posts.
export const wardrobePosts = [-1.51, -.605] as const;
export const giX = wardrobePosts[0] + .247;
export const coatX = wardrobePosts[1] - .222;
export const switchLabels = { room: 'Room lights', shades: 'Sheer shades' } as const;
// The gi shoulders span 550 mm. Leave 23 mm between the sleeve and the back panel.
export const railDepth = 2.976;

export const libraryFinish = '#ede7dc';
export const wallFinish = '#d8d3ca';
export const entry = { hinge: 3.24, width: .90, height: 2.28, casing: .042 } as const;
export const switchZ = entry.hinge - entry.width - entry.casing - .112;
export const guitarYaw = -Math.PI + .84;
export const guitarPosition = [2.365, .0185, 2.34] as const;
export const ampPosition = [2.32, .0185, 2.90] as const;
