import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, type Group } from 'three';
import { chocolate, leatherRim } from './sofaFinish';
import { useDisposeGeometry, block, cushion, join, rail, seam, starBase } from './SeatingGeometry';

export function officeChairGeometry() {
  const { chrome, rubber } = starBase(5, .286, .43, true);
  const pads = [cushion(.48, .531, .091).rotateX(.109).translate(0, .481, -.051),
    seam(.48, .531, .003).rotateX(.109).translate(0, .481, -.051)];
  rubber.push(block([.19, .065, .187], [0, .406, .024], .012),
    new CylinderGeometry(.042, .032, .12, 12).translate(0, .214, 0));
  for (const [y, z, rake] of [[.68, .187, .19], [.84, .233, .32], [1, .265, .09]]) {
    pads.push(cushion(.452, .159, .079).rotateX(rake - Math.PI / 2).translate(0, y, z),
      seam(.452, .159, .003).rotateX(rake - Math.PI / 2).translate(0, y, z),
      block([.464, .17, .017], [0, 0, .041], .008).rotateX(rake).translate(0, y, z));
  }
  for (const side of [-1, 1]) {
    const x = .229 * side, arm = .268 * side;
    chrome.push(rail([[x, .497, -.308], [x, .463, -.091], [x, .442, .168], [x, .48, .214],
      [x, .657, .223], [x, .913, .295], [x, 1.052, .31]], .011),
    rail([[x, .458, -.046], [arm, .49, -.092], [arm, .651, -.106], [arm, .679, -.073],
      [arm, .675, .143], [arm, .643, .184], [arm, .491, .173], [x, .455, .129]], .012));
  }
  chrome.push(rail([[-.23, .84, .276], [-.203, .828, .319], [.203, .828, .319], [.23, .84, .276]], .012),
    rail([[0, .394, .04], [.16, .379, .047], [.20, .368, .047]], .006));
  rubber.push(block([.061, .017, .028], [.21, .368, .047], .007));
  return { pads: join(pads), chrome: join(chrome), rubber: join(rubber) };
}

export function OfficeChair({ reducedMotion, night }: { readonly night: boolean; readonly reducedMotion: boolean }) {
  const swivel = useRef<Group>(null);
  const elapsed = useRef(2);
  useFrame((_, delta) => {
    if (!swivel.current) return;
    elapsed.current = Math.min(2, elapsed.current + delta);
    const t = elapsed.current;
    swivel.current.rotation.y = reducedMotion || t >= 2 ? 0 : Math.sin(t * 8) * Math.exp(-t * 3) * 0.105;
  });
  const model = useMemo(officeChairGeometry, []);
  useDisposeGeometry(model);
  return (
    <group ref={swivel} name="Desk chair" onPointerOver={() => { if (!reducedMotion && elapsed.current >= 1.5) elapsed.current = 0; }}>
      <group name="Eames Soft Pad Executive chair">
        <mesh geometry={model.pads} castShadow receiveShadow><meshStandardMaterial {...chocolate} onBeforeCompile={leatherRim} emissiveIntensity={night ? .43 : 0} /></mesh>
        <mesh geometry={model.chrome} castShadow receiveShadow><meshStandardMaterial color="#eaecef" metalness={1} roughness={.18} /></mesh>
        <mesh geometry={model.rubber} castShadow receiveShadow><meshStandardMaterial color="#1d1f22" roughness={.58} /></mesh>
      </group>
    </group>
  );
}
