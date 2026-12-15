import { useEffect, useMemo } from 'react';
import { CanvasTexture } from 'three';
import { ROOM } from './config';
import { planters } from './interiorTone';
import { DESKER } from './motionDeskLayout';
import { Block } from './Primitives';
import { createMineralSurface } from './mineralSurface';

function floorOcclusion() {
  const canvas = document.createElement('canvas');
  const [width, , depth] = ROOM.platform.size;
  canvas.width = 556;
  canvas.height = 676;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ctx.shadowColor = 'black';
  ctx.shadowOffsetX = 1024;
  function shade(x: number, z: number, w: number, d: number, blur: number, strength: number) {
    ctx.shadowBlur = blur;
    ctx.globalAlpha = strength;
    ctx.fillRect((width / 2 - .02 + x - w / 2) * 100 - 1024, (depth / 2 - .02 + z - d / 2) * 100, w * 100, d * 100);
  }
  const { sofa, table, lounge, chair, desk, credenza, stereo } = ROOM;
  for (const [x, z, r] of Object.values(planters)) {
    shade(x, z, r * 1.25, r * 1.25, 9, .69);
  }
  shade(sofa.position[0], sofa.position[2], .84, 1.53, 22, .38);
  shade(table.position[0], table.position[2], .64, .85, 28, .25);
  shade(lounge.position[0], lounge.position[2], .62, .62, 26, .34);
  shade(lounge.position[0] + .597, lounge.position[2] - .802, .49, .43, 22, .31);
  shade(chair.position[0], chair.position[2], .58, .58, 26, .24);
  const z = desk.position[2] - DESKER.centerZ;
  shade(desk.position[0], z, desk.width, desk.depth, 46, .13);
  shade(credenza.position[0], credenza.position[2], credenza.depth, credenza.width, 18, .36);
  shade(stereo.position[0], stereo.position[2], 1.43, .45, 18, .38);
  for (const side of [-1, 1]) {
    shade(side * 1.875, 3.07, 1.05, .38, 24, .28);
    shade(side * 1.035, 3.04, .32, .27, 16, .35);
    shade(desk.position[0] + side * DESKER.legX, z, DESKER.footWidth, DESKER.footDepth, 6, .45);
    for (const end of [-1, 1]) {
      shade(sofa.position[0] + side * .434, sofa.position[2] + end * .79, .065, .065, 5, .58);
    }
  }
  return new CanvasTexture(canvas);
}

export function MicrocementFloor() {
  const surface = useMemo(() => createMineralSurface('microcement'), []);
  const aoMap = useMemo(floorOcclusion, []);
  useEffect(() => () => aoMap.dispose(), [aoMap]);
  const color = '#d3c7bb';
  useEffect(() => () => Object.values(surface).forEach(texture => texture.dispose()), [surface]);
  const [width, , depth] = ROOM.platform.size;
  return <group name="Seamless warm greige microcement floor">
    <Block {...ROOM.platform} color={color} roughness={0.9} />
    <Block size={[width - 0.04, 0.025, depth - 0.04]} position={[0, 0.006, ROOM.platform.position[2]]} radius={0.006}
      color={color} roughness={0.92}
      material={{ ...surface, aoMap, bumpScale: 0.0025 }} />
  </group>;
}
