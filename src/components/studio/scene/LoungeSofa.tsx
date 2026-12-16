import { finishOption } from './officeFinishes';
import { ROOM } from './config';
import { useEffect, useMemo } from 'react';
import { leatherMaps, projectFabric, saddle } from './sofaFinish';
import { type BufferGeometry } from 'three';
import { useDisposeGeometry, block, cushion, join, seam } from './SeatingGeometry';

export function sofaGeometry() {
  const leather: BufferGeometry[] = [block([1.6, .135, .889], [0, .2525, 0], .017),
    block([1.414, .486, .095], [0, .551, -.397], .018)];
  const seams: BufferGeometry[] = [], frame: BufferGeometry[] = [], feet: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * .353;
    leather.push(block([.094, .396, .889], [side * .753, .399, 0], .017),
      cushion(.701, .683, .14, 3, 2).translate(x, .375, .098),
      cushion(.701, .394, .15, 3, 2).rotateX(1.33).translate(x, .575, -.27));
    seams.push(seam(.701, .683).translate(x, .375, .098),
      seam(.701, .394).rotateX(1.33).translate(x, .575, -.27),
      seam(.094, .889).translate(side * .753, .56, 0));
    frame.push(block([1.6, .022, .02], [0, .186, side * .434]),
      block([.02, .022, .848], [side * .79, .186, 0]));
    for (const z of [-.434, .434]) {
      frame.push(block([.02, .172, .02], [side * .79, .09, z]));
      feet.push(block([.018, .004, .018], [side * .79, .002, z]));
    }
  }
  const fabric = join(leather);
  projectFabric(fabric);
  return { leather: fabric, seams: join(seams), frame: join(frame), feet: join(feet) };
}

const covers = {
  A: { color: '#966347', seam: '#754933', roughness: .48 },
  B: { color: '#89583f', seam: '#644531', roughness: .53 },
  C: { ...saddle, color: '#a27151', seam: '#885c41' },
};

export function sofaVariant(id: keyof typeof covers) {
  if (id === 'C') return sofaGeometry();
  const wood = id === 'B';
  const arm = wood ? .096 : .068, width = .8 - arm - .006;
  const height = wood ? .776 : .752;
  const leather: BufferGeometry[] = [block([1.6, .124, .889], [0, .241, 0], .028),
    block([1.6, height - .27, .108], [0, (height + .27) / 2, -.390], .038)];
  const seams: BufferGeometry[] = [], feet: BufferGeometry[] = [];
  const frame = [block([1.55, wood ? .06 : .026, .838], [0, wood ? .15 : .166, 0], .006)];
  for (const side of [-1, 1]) {
    const x = (width + .006) * .5 * side;
    const armX = (.8 - arm / 2) * side;
    const armHeight = wood ? .555 : .601;
    leather.push(block([arm, armHeight - .26, .802], [armX, (armHeight + .26) / 2, .031], arm * .42),
      cushion(width, .682, .161).translate(x, .382, .096),
      cushion(width, .351, .16).rotateX(1.357).translate(x, height - .18, -.238));
    seams.push(seam(width, .682, .0016).translate(x, .382, .096),
      seam(width, .351, .0016).rotateX(1.357).translate(x, height - .18, -.238),
      seam(arm, .802, .0015).translate(armX, armHeight - arm * .42, .031));
    for (const z of [-.347, .347]) {
      const px = side * .705;
      frame.push(block([.042, wood ? .13 : .16, .042], [0, 0, 0], .006)
        .rotateZ(wood ? side * .16 : 0).translate(px, wood ? .069 : .084, z));
      feet.push(block([.036, .008, .036], [px + (wood ? .01 * side : 0), .004, z]));
    }
  }
  const fabric = join(leather);
  projectFabric(fabric);
  return { leather: fabric, seams: join(seams), frame: join(frame), feet: join(feet) };
}

export function LoungeSofa() {
  const id = finishOption('sofa', covers, 'B');
  const cover = covers[id];
  const model = useMemo(() => sofaVariant(id), [id]);
  useDisposeGeometry(model);
  const maps = useMemo(leatherMaps, []);
  useEffect(() => () => { maps.map.dispose(); maps.normalMap.dispose(); }, [maps]);
  return <group name="Florence Knoll Relaxed two-seater" position={[...ROOM.sofa.position]} scale={[1, .91, 1]}>
    <mesh geometry={model.leather} castShadow receiveShadow>
      <meshStandardMaterial {...maps} color={cover.color} vertexColors={id === 'C'} roughness={cover.roughness} />
    </mesh>
    <mesh geometry={model.seams} castShadow receiveShadow><meshStandardMaterial color={cover.seam} roughness={.9} /></mesh>
    <mesh geometry={model.frame} castShadow receiveShadow><meshStandardMaterial color={id === 'B' ? '#70503d' : id === 'A' ? '#494541' : '#dedee0'} metalness={id === 'B' ? 0 : 1} roughness={id === 'B' ? .48 : .22} /></mesh>
    <mesh geometry={model.feet} castShadow receiveShadow><meshStandardMaterial color="#34332e" roughness={.86} /></mesh>
  </group>;
}
