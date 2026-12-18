import { CellarDoor } from './CellarDoor';
import { useEffect, useMemo } from 'react';
import { tumbler } from './loungeCabinet';

const steel = { color: '#a1a4a6', metalness: 1, roughness: .18, envMapIntensity: .88 };
const glass = { color: '#6e8581', transparent: true, opacity: .13, depthWrite: false, metalness: .36, roughness: .15 };
const sides = [-1, 1];
const levels = [.098, .496, .894, 1.292];
const ignore = () => undefined;

export function CrystalPair() {
  const shape = useMemo(tumbler, []);
  useEffect(() => () => shape.dispose(), [shape]);
  return <group name="Glencairn pair">
    {sides.map(s => <group key={s} position={[.087 + s * .042, levels[3], s * .039]}>
      <mesh geometry={shape}><meshBasicMaterial color="#c2d2d5" transparent opacity={.34} depthWrite={false} /></mesh>
      {[.004,.114].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
        <torusGeometry args={[y < .01 ? .024 : .021, .00145, 6, 24]} /><meshStandardMaterial {...steel} />
      </mesh>)}
    </group>)}
  </group>;
}

export function Vitrine({ power, open, reducedMotion }: { power: number; open: boolean; reducedMotion: boolean }) {
  return <group name="Chrome vitrine">
    {sides.map(s => <group key={s}>
      {sides.map(t => <group key={t} position={[s * .191, 0, t * .186]}>
        <mesh position-y={.85} castShadow><boxGeometry args={[.018, 1.70, .018]} /><meshStandardMaterial {...steel} /></mesh>
        <mesh position-y={.028}><cylinderGeometry args={[.011,.011,.056,12]} /><meshStandardMaterial {...steel} /></mesh>
      </group>)}
      <mesh position={[s * .191,.883,0]} raycast={ignore}>
        <boxGeometry args={[.005,1.57,.357]} /><meshStandardMaterial {...glass} />
      </mesh>
      {s < 0 && <mesh position={[0,.883,-.186]} raycast={ignore}>
        <boxGeometry args={[.366,1.57,.005]} /><meshStandardMaterial {...glass} opacity={.34} />
      </mesh>}
    </group>)}
    {[.078,1.682].map(y => <mesh key={y} position-y={y} castShadow receiveShadow>
      <boxGeometry args={[.40,.036,.39]} /><meshStandardMaterial {...steel} />
    </mesh>)}
    {levels.map(y => <group key={y}>
      <mesh position-y={y-.005} raycast={ignore}>
        <boxGeometry args={[.367,.01,.361]} /><meshStandardMaterial {...glass} opacity={.29} />
      </mesh>
      {sides.map(s => <mesh key={s} position={[0,y-.008,s*.182]}>
        <boxGeometry args={[.38,.012,.009]} /><meshStandardMaterial {...steel} />
      </mesh>)}
    </group>)}
    <CellarDoor bar open={open} reducedMotion={reducedMotion} position={[-.183,.883,.186]} angle={-1.73}>
      <mesh position-x={.183}>
        <boxGeometry args={[.366,1.57,.005]} /><meshStandardMaterial {...glass} opacity={.068} />
      </mesh>
      <mesh position={[.34,.021,.01]}><boxGeometry args={[.009,.166,.014]} /><meshStandardMaterial {...steel} /></mesh>
    </CellarDoor>
    <mesh position={[0,1.657,.024]} name="Cabinet diffuser">
      <boxGeometry args={[.334,.012,.25]} />
      <meshStandardMaterial color="#d2b693" emissive="#ffcb83" emissiveIntensity={power * 2.7} />
    </mesh>
    {sides.map(s => <mesh key={s} position={[s*.176,.88,-.171]}>
      <boxGeometry args={[.006,1.56,.007]} />
      <meshStandardMaterial color="#a0815b" emissive="#ffc47b" emissiveIntensity={power * 1.05} />
    </mesh>)}
  </group>;
}
