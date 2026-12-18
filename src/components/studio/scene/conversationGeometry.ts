import { Float32BufferAttribute, type BufferGeometry } from 'three';
import { knollPads, knollShell } from './LoungeSofa';
import { join } from './SeatingGeometry';
import { projectFabric } from './sofaFinish';
import { plan } from './officePlan';

// Dye the welting and the recessed edges in the same leather draw.
function leather(parts: BufferGeometry[], piping: BufferGeometry[]) {
  for (const part of piping) {
    part.setAttribute('color', new Float32BufferAttribute(new Float32Array(part.attributes.position.count * 3).fill(.46), 3));
  }
  const surface = join([...parts, ...piping]);
  projectFabric(surface);
  return surface;
}

export function conversationGeometry() {
  const pads = knollPads();
  const { main, guest } = plan;
  return {
    main: knoll(main.width, main.depth, main.seat / guest.seat),
    chair: knoll(guest.width, guest.depth, 1),
    pads: leather(pads.leather, pads.seams),
  };
}

function knoll(width: number, depth: number, heightScale: number) {
  const shell = knollShell(width, depth, .004);
  return {
    body: leather(shell.leather, [...shell.seams, ...shell.feet]).scale(1, heightScale, 1),
    metal: join(shell.frame).scale(1, heightScale, 1),
  };
}
