import type { BufferGeometry } from 'three';
import { block, cushion, seam } from './SeatingGeometry';

export function knollPads(x = 0) {
  return {
    leather: [cushion(.701, .683, .14, 3, 2).translate(x, .375, .098),
      cushion(.701, .394, .15, 3, 2).rotateX(1.33).translate(x, .575, -.27)],
    seams: [seam(.696, .678, .0016).translate(x, .375, .098),
      seam(.696, .389, .0016).rotateX(1.33).translate(x, .575, -.27)],
  };
}

// Both sizes retain the same 94 mm arms and 20 mm chrome flat stock.
export function knollShell(width: number, depth: number, seamInset: number) {
  const half = width / 2, end = depth / 2 - .0105;
  const leather: BufferGeometry[] = [block([width, .135, depth], [0, .2525, 0], .017),
    block([width - .186, .486, .095], [0, .551, -depth / 2 + .0475], .018)];
  const seams: BufferGeometry[] = [], frame: BufferGeometry[] = [], feet: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const arm = side * (half - .047), leg = side * (half - .01);
    leather.push(block([.094, .396, depth], [arm, .399, 0], .017));
    seams.push(seam(.094 - seamInset, depth - seamInset).translate(arm, .56, 0));
    frame.push(block([width, .019, .018], [0, .186, side * end]),
      block([.018, .019, depth - .041], [leg, .186, 0]));
    for (const z of [-end, end]) {
      frame.push(block([.018, .174, .018], [leg, .091, z]));
      feet.push(block([.018, .004, .018], [leg, .002, z]));
    }
  }
  return { leather, seams, frame, feet };
}
