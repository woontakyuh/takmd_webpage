import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import { useRenderTier } from './Device';
import { chilled, dimensions, profile, slot, spirits, type Profile } from './cellarLayout';
import { labelAtlas, vessel } from './cellarPrint';
import { atlasUV } from './printAtlas';
import { useSceneAction } from './useSceneAction';

function batches(cold: boolean) {
  const groups = new Map<Profile, number[]>();
  (cold ? chilled : spirits).forEach((b, i) => {
    const key = profile(b);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  });
  return [...groups];
}
const standing = batches(false),
  horizontal = batches(true);

function Batch({
  shape,
  indices,
  cold,
  power,
  selected,
}: {
  shape: Profile;
  indices: number[];
  cold: boolean;
  power: number;
  selected: number;
}) {
  const low = useRenderTier() === 'low';
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const geometry = useMemo(() => vessel(shape, low), [shape, low]);
  const list = cold ? chilled : spirits;
  const { map, grid } = useMemo(
    () =>
      labelAtlas(
        indices.map((i) => list[i]),
        shape,
      ),
    [indices, list, shape],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => map.dispose(), [map]);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const transform = new Object3D();
    indices.forEach((i, id) => {
      const [x, y, z] = slot(i, cold);
      const [r, h] = dimensions(list[i]);
      const shift = selected !== i ? 0 : cold ? 0.099 : z > 0 ? 0.077 : 0;
      transform.position.set(x, y, z + shift);
      transform.rotation.set(cold ? Math.PI / 2 : 0, cold ? Math.PI : 0.13, 0);
      transform.scale.set(r, h, r);
      transform.updateMatrix();
      mesh.setMatrixAt(id, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [indices, cold, list, selected, invalidate, geometry]);
  const light = (cold ? 0.82 : 0.87) + power * 0.34;
  return (
    <instancedMesh
      ref={ref}
      name={'Cellar ' + shape}
      args={[geometry, undefined, indices.length]}
      userData={{ indices }}
      renderOrder={-2}
    >
      <meshBasicMaterial
        map={map}
        color={[light, light, light]}
        toneMapped={false}
        transparent
        onBeforeCompile={atlasUV}
        userData={{ printGrid: grid }}
      />
    </instancedMesh>
  );
}

export function CellarBottles({
  cold = false,
  power,
  selected,
  open,
  disabled,
  approach,
  choose,
}: {
  cold?: boolean;
  power: number;
  selected: number;
  open: boolean;
  disabled: boolean;
  approach: () => void;
  choose: (i: number) => void;
}) {
  const picked = useRef(-1);
  const bottle = useSceneAction({ disabled, onActivate: () => (open ? choose(picked.current) : approach()) });
  return (
    <group
      name={cold ? 'Wine rack' : 'Spirit bottles'}
      {...bottle.handlers}
      onPointerDown={(event) => {
        picked.current = event.object.userData.indices[event.instanceId!];
        bottle.handlers.onPointerDown(event);
      }}
    >
      {(cold ? horizontal : standing).map(([shape, indices]) => (
        <Batch
          key={shape}
          shape={shape}
          indices={indices}
          cold={cold}
          power={power}
          selected={indices.includes(selected) ? selected : -1}
        />
      ))}
    </group>
  );
}
