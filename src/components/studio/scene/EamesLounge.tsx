import { useMemo } from 'react';
import { type BufferGeometry } from 'three';
import { useDisposeGeometry, block, cushion, ivory, join, rail, seam, starBase } from './SeatingGeometry';

const YAW = Math.PI - .32;

// Bend the veneer and upholstery towards the sitter at the outer edges.
function shell(width: number, depth: number, rise: number) {
  const panel = cushion(width, depth, .024);
  const positions = panel.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, positions.getY(i) + rise * (positions.getX(i) * 2 / width) ** 4);
  }
  panel.computeVertexNormals();
  return panel;
}

export function loungeGeometry(ottoman: boolean) {
  const { chrome, rubber } = starBase(ottoman ? 4 : 5, ottoman ? .25 : .318, ottoman ? .26 : .206);
  const pads: BufferGeometry[] = [], veneer: BufferGeometry[] = [];
  if (ottoman) {
    pads.push(cushion(.644, .54, .178, 2, 1).translate(0, .351, 0), seam(.644, .54).translate(0, .351, 0));
    veneer.push(shell(.66, .516, .094).translate(0, .264, 0));
    for (const part of [...chrome, ...rubber]) part.rotateY(Math.PI / 4).scale(1.1, 1, .93);
  } else {
    for (const part of [...chrome, ...rubber]) part.translate(0, 0, .064);
    pads.push(cushion(.626, .54, .16, 2, 1).rotateX(-.253).translate(0, .245, .173),
      seam(.626, .54).rotateX(-.253).translate(0, .245, .173));
    veneer.push(shell(.66, .526, .12).rotateX(-.253).translate(0, .187, .188));
    for (const [y, z, angle, width, height] of [[.346, -.181, 1.02, .613, .299], [.675, -.348, 1.29, .583, .318]]) {
      pads.push(cushion(width, height, .12, 2, 1).rotateX(angle).translate(0, y, z),
        seam(width, height).rotateX(angle).translate(0, y, z));
      veneer.push(shell(width + .036, height, .066).translate(0, -.057, 0).rotateX(angle).translate(0, y, z));
    }
    for (const side of [-1, 1]) {
      const x = side * .344;
      pads.push(cushion(.156, .38, .089).rotateX(-.093).translate(x, .419, .058),
        block([.069, .129, .314], [x, .349, .049], .03).rotateX(-.04));
      chrome.push(rail([[side * .109, .29, -.224], [side * .109, .48, -.329], [side * .109, .646, -.419]], .013));
    }
  }
  return { pads: join(pads), veneer: join(veneer), chrome: join(chrome), rubber: join(rubber) };
}

function Upholstery({ ottoman = false }: { readonly ottoman?: boolean }) {
  const model = useMemo(() => loungeGeometry(ottoman), [ottoman]);
  useDisposeGeometry(model);
  return <>
    <mesh geometry={model.pads} castShadow receiveShadow><meshStandardMaterial color={ivory} vertexColors roughness={.88} /></mesh>
    <mesh geometry={model.veneer} castShadow receiveShadow><meshStandardMaterial color="#bd9666" roughness={.42} /></mesh>
    <mesh geometry={model.chrome} castShadow receiveShadow><meshStandardMaterial color="#dbdddb" metalness={.95} roughness={.24} /></mesh>
    <mesh geometry={model.rubber} castShadow receiveShadow><meshStandardMaterial color="#222423" roughness={.61} /></mesh>
  </>;
}

export function EamesLounge() {
  return <>
    <group name="Eames lounge chair" position={[-.9, .0185, 2.12]} rotation={[0, YAW, 0]}>
      <Upholstery />
    </group>
    <group name="Eames ottoman" position={[-.58, .0185, 1.15]} rotation={[0, YAW, 0]}>
      <Upholstery ottoman />
    </group>
  </>;
}
