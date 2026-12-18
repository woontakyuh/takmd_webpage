import { bookBar } from './officeFinishes';
import { divisions } from './shelfLayout';
import { plan, ampPosition, guitarPosition, lampX, lampZ, speakerHalfSpan, speakerZ } from './officePlan';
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
  const { sofa, table, chair, desk } = ROOM;
  {
    const [x, z, r] = planters.olive;
    shade(x, z, r * 1.25, r * 1.25, 9, .69);
  }
  shade(sofa.position[0], sofa.position[2], plan.main.width - .07, plan.main.depth - .05, 22, .38);
  {
    const { center: [x, , z], width } = plan.guest;
    shade(x, z, plan.guest.depth - .06, width - .06, 19, .38);
  }
  shade(table.position[0], table.position[2], .85, .64, 28, .25);
  if (!bookBar) shade(plan.barCenter[0], plan.barCenter[2], plan.size[0], plan.size[2], 13, .46);
  shade(chair.position[0], chair.position[2], .58, .58, 26, .24);
  const z = desk.position[2] - DESKER.centerZ;
  shade(desk.position[0], z, desk.width, desk.depth, 46, .13);
  shade(-2.49, (divisions[1]+divisions[6])/2, .46, divisions[6]-divisions[1], 18, .46);
  shade(0, 3.05, 2.22, .38, 18, .38);
  for (const side of [-1, 1]) {
    shade(side * lampX, lampZ, .33, .33, 10, .52);
    shade(side * speakerHalfSpan, speakerZ, .32, .27, 16, .35);
    shade(desk.position[0] + side * DESKER.legX, z, DESKER.footWidth, DESKER.footDepth, 6, .45);
    for (const end of [-1, 1]) {
      shade(sofa.position[0] + side * .79, sofa.position[2] + end * .434, .065, .065, 5, .58);
    }
  }
  shade(ampPosition[0], ampPosition[2], .31, .54, 13, .52);
  shade(guitarPosition[0], guitarPosition[2], .37, .34, 10, .45);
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
