import { useRenderTier } from './Device';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Color, DataTexture, LinearFilter, Object3D } from 'three';
import type { InstancedMesh, Texture } from 'three';
import { librarySample } from './officeFinishes';
import { modularParts } from './modularParts';
import { niche, shelfParts } from './shelfLayout';
import type { Part } from './shelfLayout';

const sample = librarySample === 'S0' ? null : modularParts();
const parts = sample ?? shelfParts();

function Batch({ name, items, children, shadow = true }: {
  name: string; items: readonly Part[]; children: ReactNode; shadow?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const transform = new Object3D(), color = new Color();
    items.forEach(({ position, size, color: tint, axis, tilt }, i) => {
      transform.position.set(...position);
      transform.scale.set(...size);
      transform.rotation.set(axis === 'z' ? Math.PI / 2 : tilt ?? 0, 0, axis === 'x' ? Math.PI / 2 : 0);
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

function backlight() {
  const width = 32, height = 128;
  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    // Each open compartment has its own backing in the same instance batch.
    const drop = 1 - (row + .5) / height;
    for (let col = 0; col < width; col++) {
      const fade = Math.min(1, (col + 1) / 5, (width - col) / 5);
      const intensity = Math.round(255 * fade * Math.exp(-drop * 3.5));
      data.set([intensity, intensity, intensity, 255], 4 * (row * width + col));
    }
  }
  const map = new DataTexture(data, width, height);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function DisplayShelving({ lamp, wood }: { readonly lamp: number; readonly wood: Texture }) {
  const low = useRenderTier() === 'low';
  const wash = useMemo(backlight, []);
  useEffect(() => () => wash.dispose(), [wash]);
  const chrome = <meshStandardMaterial metalness={1} roughness={.18} envMapIntensity={sample ? .94 : .65} />;
  return <group name="Custom chrome and white display shelves">
    {sample && <>
      <Batch name="Light walnut shelf modules" items={sample.timber}>
        <boxGeometry /><meshStandardMaterial map={wood} roughness={.49} />
      </Batch>
      {[-1,1].map(side => <mesh key={side} name="Sliding display glass" raycast={() => undefined}
        position={[niche.center - .19 + side * .613, 1.148, 2.861 + side * .005]} rotation={[0,Math.PI,0]}>
        <planeGeometry args={[1.248 + side * .38,.63]} />
        <meshStandardMaterial transparent opacity={.13} depthWrite={false} color="#afd2d3" metalness={.48} roughness={.13} />
      </mesh>)}
    </>}
    <Batch name="White cabinet doors and folded shelves" items={parts.panels}>
      <boxGeometry />
      <meshStandardMaterial metalness={.1} roughness={.55} />
    </Batch>
    <Batch name="Warm gray backs" items={parts.backs}>
      <boxGeometry />
      <meshStandardMaterial roughness={.72} emissiveMap={wash} emissive={!sample ? '#ffd29b' : '#ffb46b'} emissiveIntensity={!sample ? .038 + lamp * .37 : lamp * .33} />
    </Batch>
    <Batch name="Chrome uprights, edging and hardware" items={parts.rods}>
      <cylinderGeometry args={[1, 1, 1, low ? 12 : 20]} />{chrome}
    </Batch>
    <Batch name="Chrome shelf ball joints" items={parts.joints}>
      <sphereGeometry args={low ? [1, 10, 7] : [1, 18, 12]} />{chrome}
    </Batch>
    <Batch name="3000 K shelf strips" items={parts.strips} shadow={false}>
      <boxGeometry />
      <meshStandardMaterial color="#d6d4ce" emissive="#ffb46b" emissiveIntensity={lamp * 3} roughness={.65} />
    </Batch>
  </group>;
}
