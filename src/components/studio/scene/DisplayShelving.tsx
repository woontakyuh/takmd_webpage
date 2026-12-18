import { useRenderTier } from './Device';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { AdditiveBlending, Color, Object3D } from 'three';
import type { InstancedMesh, Texture } from 'three';
import { shelfWash } from './shelfWash';
import { shelfWarm } from './shelfLighting';
import { librarySample } from './officeFinishes';
import { modularParts } from './modularParts';
import { niche, shelfParts } from './shelfLayout';
import type { Part } from './shelfLayout';

const sample = librarySample === 'S0' ? null : modularParts();
const parts = sample ?? shelfParts();
const panels = [...parts.panels, ...parts.trim];

function Batch({ name, items, children, shadow = true }: {
  name: string; items: readonly Part[]; children: ReactNode; shadow?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const transform = new Object3D(), color = new Color();
    items.forEach(({ position, size, color: tint, axis, tilt, roll }, i) => {
      transform.position.set(...position);
      transform.scale.set(...size);
      transform.rotation.set(axis === 'z' ? Math.PI / 2 : tilt ?? 0, 0, axis === 'x' ? Math.PI / 2 : roll ?? 0);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
      mesh.setColorAt(i, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} name={name} args={[undefined, undefined, items.length]}
    castShadow={shadow} receiveShadow={shadow}>{children}</instancedMesh>;
}

export function DisplayShelving({ lamp, wood }: { readonly lamp: number; readonly wood: Texture }) {
  const low = useRenderTier() === 'low';
  const wash = useMemo(() => shelfWash(parts.washes), []);
  useEffect(() => () => wash.dispose(), [wash]);
  const chrome = <meshStandardMaterial metalness={1} roughness={.18} envMapIntensity={sample ? .94 : .65} />;
  return <group name="Custom chrome and white display shelves">
    {sample && <>
      <Batch name="Light walnut shelf modules" items={sample.timber}>
        <boxGeometry /><meshStandardMaterial map={wood} roughness={.49} />
      </Batch>
      <mesh name="Sliding display glass" raycast={() => undefined}
        position={[niche.center - niche.glassWidth / 2, 1.148, 2.861]} rotation={[0,Math.PI,0]}>
        <planeGeometry args={[niche.glassWidth,.63]} />
        <meshStandardMaterial transparent opacity={.13} depthWrite={false} color="#afd2d3" metalness={.48} roughness={.13} />
      </mesh>
    </>}
    <Batch name="White cabinet doors and folded shelves" items={panels}>
      <boxGeometry />
      <meshStandardMaterial metalness={.1} roughness={.55} />
    </Batch>
    <Batch name="Warm gray backs" items={parts.backs}>
      <boxGeometry />
      <meshStandardMaterial roughness={.72} />
    </Batch>
    <Batch name="Chrome uprights, edging and hardware" items={parts.rods}>
      <cylinderGeometry args={[1, 1, 1, low ? 12 : 20]} />{chrome}
    </Batch>
    <Batch name="Chrome shelf ball joints" items={parts.joints}>
      <sphereGeometry args={low ? [1, 10, 7] : [1, 18, 12]} />{chrome}
    </Batch>
    <Batch name="Recessed opal diffusers" items={parts.strips} shadow={false}>
      <planeGeometry />
      <meshStandardMaterial emissive={shelfWarm} emissiveIntensity={lamp * .65} roughness={.75} />
    </Batch>
    <mesh name="Shelf indirect wash" geometry={wash.geometry} raycast={() => undefined}>
      <meshBasicMaterial map={wash.map} color={shelfWarm} transparent depthWrite={false}
        blending={AdditiveBlending} opacity={lamp * .42} toneMapped={false} />
    </mesh>
  </group>;
}
