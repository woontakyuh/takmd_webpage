import { bookBar } from './officeFinishes';
import { useRenderTier } from './Device';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { AdditiveBlending, BackSide, Color, DataTexture, LinearFilter, Object3D } from 'three';
import type { InstancedMesh, Texture } from 'three';
import { shelfWarm } from './shelfLighting';
import { librarySample } from './officeFinishes';
import { modularParts } from './modularParts';
import { niche, shelfParts } from './shelfLayout';
import type { Part } from './shelfLayout';

const sample = librarySample === 'S0' ? null : modularParts();
const parts = sample ?? shelfParts();
const panels = [...parts.panels, ...parts.trim];

function Batch({ name, items, children, shadow = true, decal = false }: {
  name: string; items: readonly Part[]; children: ReactNode; shadow?: boolean; decal?: boolean;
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
    castShadow={shadow} receiveShadow={shadow} {...(decal && { raycast: () => undefined })}>{children}</instancedMesh>;
}

function backlight() {
  const width = 96, height = 96;
  const data = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const drop = 1 - (row + .5) / height;
    const spread = .58 + drop * .42;
    const falloff = (1 - Math.exp(-drop * 28)) * Math.exp(-drop * 3.8) * (1 - drop ** 4);
    for (let col = 0; col < width; col++) {
      const x = Math.abs(2 * (col + .5) / width - 1);
      const edge = (1 - x ** 6) * Math.exp(-((x / spread) ** 4) * .43);
      data.set([255, 255, 255, Math.round(255 * falloff * edge)], 4 * (row * width + col));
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
      {(bookBar ? [-1] : [-1,1]).map(side => <mesh key={side} name="Sliding display glass" raycast={() => undefined}
        position={[niche.center + side * niche.glassWidth / 2, 1.148, 2.861]} rotation={[0,Math.PI,0]}>
        <planeGeometry args={[niche.glassWidth,.63]} />
        <meshStandardMaterial transparent opacity={.13} depthWrite={false} color="#afd2d3" metalness={.48} roughness={.13} />
      </mesh>)}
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
    <Batch name="Shelf indirect wash" items={parts.washes} shadow={false} decal>
      <planeGeometry />
      <meshBasicMaterial map={wash} side={BackSide} color={shelfWarm} transparent depthWrite={false}
        blending={AdditiveBlending} opacity={lamp * .42} toneMapped={false} />
    </Batch>
  </group>;
}
