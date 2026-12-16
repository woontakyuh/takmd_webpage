import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { PerspectiveCamera, type Group } from 'three';
import { ROOM } from './config';
import { outsideSample } from './officeFinishes';
import { TowerSection } from './TowerSection';
import { roofCut, rearCut } from './riverProjection';
import { looksTowardRear } from './WindowRenderRegion';
import type { BlindLift } from '../types';
import { Block } from './Primitives';
import { WindowBay } from './WindowBay';
import { MicrocementFloor } from './MicrocementFloor';
import { createMineralSurface } from './mineralSurface';
import { entry, wallFinish } from './officePlan';

function Cutaway({ ceiling, side, children }: { ceiling?: boolean; side?: boolean; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(({ camera }) => {
    if (!group.current) return;
    if (outsideSample === 'inside') group.current.visible = true;
    else if (side) group.current.visible = camera.position.x < -ROOM.architecture.leftX;
    else group.current.visible = ceiling ? camera.position.y < roofCut
      : camera.position.z > rearCut && (!(camera instanceof PerspectiveCamera) || looksTowardRear(camera));
  }, .5);
  return <group ref={group} userData={{ batchRoot: true }} name={side ? 'Side window cutaway' : ceiling ? 'Ceiling cutaway' : 'Rear window cutaway'}>{children}</group>;
}

export function Architecture({ night, blindLift, power, color }: {
  night: boolean; blindLift: BlindLift; power: number; color: string;
}) {
  const plaster = useMemo(() => createMineralSurface('plaster'), []);
  useEffect(() => () => Object.values(plaster).forEach(texture => texture.dispose()), [plaster]);
  const white = '#eeeae4';
  return <group name="Corner office">
    <MicrocementFloor />
    {outsideSample === 'tower' ? <>
      <TowerSection night={night} />
      <Cutaway side><WindowBay night={night} blindLift={blindLift} /></Cutaway>
    </> : <WindowBay night={night} blindLift={blindLift} />}
    <Cutaway><WindowBay rear night={night} blindLift={blindLift} /></Cutaway>
    <Block radius={0} size={[5.6, 3.2, .08]} position={[0, 1.6, 3.36]} color="#383330" />
    {[-2,-1,0,1,2].map(x => <Block radius={0} key={x} size={[1.101, 3.1, .016]} position={[1.106 * x, 1.604, 3.312]}
      color={wallFinish} material={{ ...plaster, bumpScale: .0013 }} />)}
    <Block radius={0} size={[5.55, .073, .06]} position={[0, .053, 3.283]} color="#45403c" />
    <group name="Library end entrance" position={[-2.76, 0, entry.hinge - entry.width / 2]} rotation={[0, Math.PI / 2, 0]}>
      <Block radius={0} size={[5.70, 3.2, .08]} position={[3.30, 1.6, 0]} color={wallFinish} />
      <Block radius={0} size={[.12, 3.2, .08]} position={[-.51, 1.6, 0]} color={wallFinish} />
      <Block radius={0} size={[.9, .92, .08]} position={[0, 2.74, 0]} color={wallFinish} />
      <Block radius={0} size={[entry.width + 2 * entry.casing, 2.325, .114]} position={[0, 1.164, 0]} color="#796b5e" />
      <Block radius={.003} size={[entry.width, entry.height, .046]} position={[0, 1.157, .043]} color="#c3b5a1" />
      <Block radius={.002} size={[.05, .18, .018]} position={[.378, 1.04, .074]} color="#564b42" />
      <Block radius={.003} size={[.024, .024, .05]} position={[.378, 1.07, .099]} color="#564b42" />
      <Block radius={.003} size={[.14, .022, .022]} position={[.32, 1.07, .123]} color="#564b42" />
    </group>
    <Cutaway ceiling>
      <Block radius={0} size={[5.56, .06, 6.74]} position={[0, 3.18, 0]} color={white} />
      {[-1, 1].map(side => <group key={side}>
        <Block radius={0} size={[.74, .14, 6.73]} position={[side * 2.4, 3.085, 0]} color={white} />
        <Block radius={0} size={[4.08, .14, .78]} position={[0, 3.085, side * 2.97]} color={white} />
        {[-2.28,-.78,.78,2.28].map(z => <mesh key={z} position={[side * 2.32, 3.012, z]}>
          <cylinderGeometry args={[.071, .071, .009, 20]} />
          <meshStandardMaterial color="#867769" emissive={color} emissiveIntensity={power * 4} />
        </mesh>)}
        {[-1.22, 1.22].map(x => <mesh key={x} position={[x, 3.012, side * 2.79]}>
          <cylinderGeometry args={[.068, .068, .009, 20]} />
          <meshStandardMaterial color="#867769" emissive={color} emissiveIntensity={power * 4} />
        </mesh>)}
      </group>)}
      <Block radius={0} size={[1.18, .041, .64]} position={[0, 3.13, -.64]} color="#d0ccc5" />
      {[-1, 1].map(s => <Block radius={0} key={s} size={[1.07, .012, .05]} position={[0, 3.107, -.64 + s * .26]} color="#55524d" />)}
      {Array.from({length: 11}, (_, i) => <Block radius={0} key={i} size={[.83, .008, .014]} position={[0, 3.106, -.64 + (i - 5) * .034]} color="#8c8983" />)}
    </Cutaway>
  </group>;
}
