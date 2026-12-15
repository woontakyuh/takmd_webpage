import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { Color, DataTexture, LinearFilter, Object3D } from 'three';
import type { InstancedMesh } from 'three';
import { SHELF_LEVELS, shelfParts } from './shelfLayout';
import type { Part } from './shelfLayout';

const parts = shelfParts();

function Batch({ name, items, children, shadow = true }: {
  name: string; items: readonly Part[]; children: ReactNode; shadow?: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const transform = new Object3D(), color = new Color();
    items.forEach(({ position, size, color: tint, axis }, i) => {
      transform.position.set(...position);
      transform.scale.set(...size);
      transform.rotation.set(axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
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
    const y = .82 + 1.58 * (row + .5) / height;
    const drop = (SHELF_LEVELS.find(level => level >= y) ?? 2.4) - y;
    for (let col = 0; col < width; col++) {
      const fade = Math.min(1, (col + 1) / 5, (width - col) / 5);
      const intensity = Math.round(255 * fade * Math.exp(-drop * 7));
      data.set([intensity, intensity, intensity, 255], 4 * (row * width + col));
    }
  }
  const map = new DataTexture(data, width, height);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function DisplayShelving({ lamp }: { readonly lamp: number }) {
  const wash = useMemo(backlight, []);
  useEffect(() => () => wash.dispose(), [wash]);
  const chrome = <meshStandardMaterial metalness={1} roughness={.18} envMapIntensity={.65} />;
  return <group name="Custom chrome and white display shelves">
    <Batch name="White cabinet doors and folded shelves" items={parts.panels}>
      <boxGeometry />
      <meshStandardMaterial metalness={.1} roughness={.55} />
    </Batch>
    <Batch name="Warm gray backs" items={parts.backs}>
      <boxGeometry />
      <meshStandardMaterial roughness={.72} emissiveMap={wash} emissive="#ffb46b" emissiveIntensity={lamp * .33} />
    </Batch>
    <Batch name="Chrome uprights, edging and hardware" items={parts.rods}>
      <cylinderGeometry args={[1, 1, 1, 20]} />{chrome}
    </Batch>
    <Batch name="Chrome shelf ball joints" items={parts.joints}>
      <sphereGeometry args={[1, 18, 12]} />{chrome}
    </Batch>
    <Batch name="3000 K shelf strips" items={parts.strips} shadow={false}>
      <boxGeometry />
      <meshStandardMaterial color="#d6d4ce" emissive="#ffb46b" emissiveIntensity={lamp * 3} roughness={.65} />
    </Batch>
  </group>;
}
