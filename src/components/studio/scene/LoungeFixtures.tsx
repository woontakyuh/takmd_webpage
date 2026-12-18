import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import type { Group, MeshStandardMaterial } from 'three';
import { doorAngle, hinge } from './vitrineMotion';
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
      <mesh geometry={shape}><meshBasicMaterial color="#c2d2d5" transparent opacity={.44} depthWrite={false} /></mesh>
      {[.004,.114].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
        <torusGeometry args={[y < .01 ? .024 : .021, .00145, 6, 24]} /><meshStandardMaterial {...steel} />
      </mesh>)}
    </group>)}
  </group>;
}

export type VitrineMotion = { update: (open: number, power: number) => void };

export function Vitrine({ motion }: { motion: Ref<VitrineMotion> }) {
  const pivot = useRef<Group>(null);
  const diffuser = useRef<MeshStandardMaterial>(null);
  const strips = useRef<(MeshStandardMaterial | null)[]>([]);
  useImperativeHandle(motion, () => ({
    update(open, power) {
      if (pivot.current) pivot.current.rotation.y = doorAngle * open;
      if (diffuser.current) diffuser.current.emissiveIntensity = power * 2.7 + open * .46;
      for (const strip of strips.current) if (strip) strip.emissiveIntensity = power * 1.05 + open * .28;
    },
  }), []);
  return <group name="Chrome vitrine">
    {sides.map(s => <group key={s}>
      {sides.map(t => <group key={t} position={[s * .191, 0, t * .186]}>
        <mesh position-y={.85} castShadow><boxGeometry args={[.018, 1.70, .018]} /><meshStandardMaterial {...steel} /></mesh>
        <mesh position-y={.028}><cylinderGeometry args={[.011,.011,.056,12]} /><meshStandardMaterial {...steel} /></mesh>
      </group>)}
      <mesh position={[s * .191,.883,0]} raycast={ignore}>
        <boxGeometry args={[.005,1.57,.357]} /><meshStandardMaterial {...glass} />
      </mesh>
    </group>)}
    <mesh position={[0,.883,-.186]} raycast={ignore}>
      <boxGeometry args={[.366,1.57,.005]} /><meshStandardMaterial {...glass} opacity={.34} />
    </mesh>
    <group name="Vitrine hinge" position={hinge} ref={pivot}>
      <mesh position={[.183,.883,0]}>
        <boxGeometry args={[.366,1.57,.005]} /><meshStandardMaterial {...glass} opacity={.068} />
      </mesh>
      <mesh position={[.365,.883,0]} raycast={ignore}>
        <boxGeometry args={[.002,1.57,.006]} /><meshStandardMaterial {...glass} opacity={.48} />
      </mesh>
      <mesh position={[.340,.904,.010]}><boxGeometry args={[.009,.166,.014]} /><meshStandardMaterial {...steel} /></mesh>
      {[.23,1.525].map(y => <mesh key={y} position-y={y}>
        <cylinderGeometry args={[.005,.005,.054,10]} /><meshStandardMaterial {...steel} />
      </mesh>)}
    </group>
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
    <mesh position={[0,1.657,.024]} name="Cabinet diffuser">
      <boxGeometry args={[.334,.012,.25]} />
      <meshStandardMaterial color="#d2b693" emissive="#ffcb83" ref={diffuser} />
    </mesh>
    {sides.map(s => <mesh key={s} position={[s*.176,.88,-.171]}>
      <boxGeometry args={[.006,1.56,.007]} />
      <meshStandardMaterial color="#a0815b" emissive="#ffc47b" ref={m => { strips.current[s + 1] = m; }} />
    </mesh>)}
  </group>;
}
