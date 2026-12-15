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

export function LoungeSofa() {
  const model = useMemo(sofaGeometry, []);
  useDisposeGeometry(model);
  const maps = useMemo(leatherMaps, []);
  useEffect(() => () => { maps.map.dispose(); maps.normalMap.dispose(); }, [maps]);
  return <group name="Florence Knoll Relaxed two-seater" position={[...ROOM.sofa.position]} rotation={[0, -Math.PI / 2, 0]}>
    <mesh geometry={model.leather} castShadow receiveShadow>
      <meshStandardMaterial {...maps} color={saddle.color} vertexColors roughness={saddle.roughness} />
    </mesh>
    <mesh geometry={model.seams} castShadow receiveShadow><meshStandardMaterial color={saddle.seam} roughness={.9} /></mesh>
    <mesh geometry={model.frame} castShadow receiveShadow><meshStandardMaterial color="#dedee0" metalness={1} roughness={.16} /></mesh>
    <mesh geometry={model.feet} castShadow receiveShadow><meshStandardMaterial color="#34332e" roughness={.86} /></mesh>
  </group>;
}
