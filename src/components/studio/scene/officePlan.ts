import type { CameraPose, Point } from './config';

// Keep the cabinets behind the front of the console so they cannot mask
// the receiver from the door. A wider baseline moves the listening point back.
export const speakerHalfSpan = 1.485;
export const speakerZ = 3.04;
export const sofaCenter = speakerZ - Math.sqrt(3) * speakerHalfSpan;
export const seatFront = .098 + .683 / 2;
export const coffeeGap = .425;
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
export const switchLabels = { room: 'Room lights', shades: 'Roller blinds' } as const;
// The gi shoulders span 550 mm. Leave 23 mm between the sleeve and the back panel.
export const railDepth = 2.976;

export const libraryFinish = '#ede7dc';
export const wallFinish = '#d8d3ca';
export const entry = { hinge: 3.24, width: .90, height: 2.28, casing: .042 } as const;
export const switchZ = entry.hinge - entry.width - entry.casing - .112;
export const guitarYaw = -Math.PI + .84;
export const guitarPosition = [2.315, .0185, 2.30] as const;
export const ampPosition = [2.32, .0185, 2.90] as const;
