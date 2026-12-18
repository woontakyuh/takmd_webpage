import type { Part } from './shelfLayout';

// In library coordinates the room is on the -Z side. Keep the diffuser
// single-sided and facing the backing, even when seen from below a shelf.
export const shelfWarm = '#ffab68'; // 2700 K
export const recess = .025;
export const lipHeight = .016;

export function shelfLighting() {
  const strips: Part[] = [], washes: Part[] = [], trim: Part[] = [];

  function channel(x: number, width: number, underside: number, front: number, finish: string, height: number, up = false) {
    const sign = up ? 1 : -1;
    const z = front + recess;
    const y = underside + sign * height / 2;
    // Fold the trim into the existing opaque hardware batch. The opal
    // plane sits on the rear opening of the U-profile, clear of the metal.
    trim.push(
      { position:[x, underside + sign * lipHeight / 2, front + .004], size:[width + .016, lipHeight, .008], color:finish },
      { position:[x, y, z - .005], size:[width + .004, height, .009], color:'#837f78' },
      { position:[x, underside + sign * (height + .00075), z - .001], size:[width + .004, .0015, .017], color:'#837f78' },
    );
    strips.push({ position:[x,y,z], size:[width,height,1], color:'#fff9f2' });
  }

  // Soft reflected light on the actual wall / cabinet back and the shelf
  // below. Leave an air gap to avoid depth fighting with the receiving face.
  function pool(x: number, width: number, bottom: number, top: number, back: number, depth: number) {
    const height = Math.min(top - bottom, .68);
    washes.push({ position:[x,top-height/2,back-.001], size:[width,height,1], color:'#ffffff' });
    // The open modular shelves stop short of the wall. Keep every decal
    // on the supporting board, including the shallower certificate slots.
    const edge = Math.min(back, 3.08 + depth / 2);
    const span = depth - .05;
    washes.push({ position:[x,bottom+.0007,edge-span/2], size:[width,span,1], color:'#b5a799', tilt:Math.PI/2 });
  }

  return { strips, washes, trim, channel, pool };
}
