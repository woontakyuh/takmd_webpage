import { finishOption, loungeLeather } from './officeFinishes';
import { useSceneInspection } from './SceneInspection';
import { windowChair } from './OfficeSeat';
import { ROOM } from './config';
import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { DoubleSide, Mesh, MeshStandardMaterial } from 'three';
import { chocolate, leatherMaps, leatherRim } from './sofaFinish';

const EAMES_MODELS = ['/studio/lounge/eames-lounge.glb', '/studio/lounge/eames-ottoman.glb'];
export function preloadEames() {
  useGLTF.preload(EAMES_MODELS, false);
}

export function eamesFinish(ottoman: boolean) {
  const maps = leatherMaps();
  const repeatsFor16cmTile = ottoman ? 36.6 : 24;
  for (const map of Object.values(maps)) map.repeat.setScalar(repeatsFor16cmTile);
  const cushion = new MeshStandardMaterial({ ...maps, ...chocolate, ...loungeLeather[finishOption('leather', loungeLeather, 'B')], side: DoubleSide, emissiveIntensity: 0 });
  cushion.onBeforeCompile = leatherRim;
  const veneer = new MeshStandardMaterial({ color: '#765f59', roughness: .44, side: DoubleSide });
  return {
    cushion,
    apply(mesh: Mesh) {
      const source = mesh.material;
      if (!(source instanceof MeshStandardMaterial)) return;
      if (source.name === 'Warm beige woven fabric') mesh.material = cushion;
      if (source.name === 'Pale oak veneer') {
        veneer.map = source.map;
        mesh.material = veneer;
      }
    },
    dispose() {
      cushion.dispose();
      veneer.dispose();
      maps.map.dispose();
      maps.normalMap.dispose();
    },
  };
}

export function EamesLounge({ night }: { readonly night: boolean }) {
  const { inspection } = useSceneInspection();
  const swivel = inspection?.seat === 'eames' ? windowChair() : null;
  const [lounge, ottoman] = useGLTF(EAMES_MODELS, false);
  const models = useMemo(() => [lounge.scene, ottoman.scene].map((scene, index) => {
    const model = scene.clone(true);
    const finish = eamesFinish(index === 1);
    model.traverse(object => {
      if (!(object instanceof Mesh)) return;
      finish.apply(object);
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return { model, finish };
  }), [lounge.scene, ottoman.scene]);
  useLayoutEffect(() => {
    for (const { finish } of models) finish.cushion.emissiveIntensity = night ? .43 : 0;
  }, [models, night]);
  useEffect(() => () => models.forEach(({ finish }) => finish.dispose()), [models]);

  return <>
    <group name="Eames lounge chair" position={[...ROOM.lounge.position]} rotation={[0, swivel?.yaw ?? ROOM.lounge.rotation, 0]}>
      <primitive object={models[0].model} dispose={null} />
    </group>
    <group name="Eames ottoman" position={[...(swivel?.footrest ?? ROOM.ottoman.position)]} rotation={[0, swivel?.yaw ?? ROOM.lounge.rotation, 0]}>
      <primitive object={models[1].model} dispose={null} />
    </group>
  </>;
}
