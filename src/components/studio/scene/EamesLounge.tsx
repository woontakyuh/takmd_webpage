import { ROOM } from './config';
import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { Mesh } from 'three';

const EAMES_MODELS = ['/studio/lounge/eames-lounge.glb', '/studio/lounge/eames-ottoman.glb'];
export function preloadEames() {
  useGLTF.preload(EAMES_MODELS, false);
}

const YAW = Math.PI - .64;

export function EamesLounge() {
  const [lounge, ottoman] = useGLTF(EAMES_MODELS, false);
  const models = useMemo(() => [lounge.scene, ottoman.scene].map(scene => {
    const model = scene.clone(true);
    model.traverse(object => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return model;
  }), [lounge.scene, ottoman.scene]);

  const [x, y, z] = ROOM.lounge.position;
  return <>
    <group name="Eames lounge chair" position={[x, y, z]} rotation={[0, YAW, 0]}>
      <primitive object={models[0]} dispose={null} />
    </group>
    <group name="Eames ottoman" position={[x + Math.sin(YAW), y, z + Math.cos(YAW)]} rotation={[0, YAW, 0]}>
      <primitive object={models[1]} dispose={null} />
    </group>
  </>;
}
