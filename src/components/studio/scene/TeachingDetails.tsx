import './organicDecoder';
import { useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { Box3, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Material } from 'three';
import { ROOM } from './config';

export function AnatomyModel() {
  const { scene } = useGLTF('/models/spine.glb');
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.name = 'Anatomical spine specimen';
    const cloneMaterial = (original: Material) => {
      const material = original.clone();
      if (material instanceof MeshStandardMaterial) material.roughness = 0.74;
      return material;
    };
    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.material = Array.isArray(node.material)
        ? node.material.map(cloneMaterial) : cloneMaterial(node.material);
    });
    const bounds = new Box3().setFromObject(clone);
    const center = bounds.getCenter(new Vector3());
    const scale = ROOM.spine.height / Math.max(bounds.max.y - bounds.min.y, 0.001);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    return clone;
  }, [scene]);
  useEffect(() => () => {
    model.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => material.dispose());
    });
  }, [model]);
  return <primitive object={model} />;
}

const PLUSH_LENGTH = 0.36;

export function PigPlush() {
  const { scene } = useGLTF('/models/workshop/plush-pig-packed.glb?v=20260925');
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.name = 'Reference pale-pink plush pig';
    clone.rotation.y = Math.PI / 2;
    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    const bounds = new Box3().setFromObject(clone);
    const size = bounds.getSize(new Vector3());
    const center = bounds.getCenter(new Vector3());
    const scale = PLUSH_LENGTH / Math.max(size.x, size.z);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    return clone;
  }, [scene]);

  return <primitive object={model} dispose={null} />;
}

export function BiportalEndoscope() {
  const { scene } = useGLTF('/models/workshop/biportal-endoscope.glb');
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.name = 'Reference biportal scope and working sheath';
    clone.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    return clone;
  }, [scene]);

  return <primitive object={model} position={[0, 0.0126, 0]} rotation={[0.05, 0, 0]} dispose={null} />;
}

const MODEL_URL = '/models/mx-master-4/mouse.glb?v=20260907-thumbwheel-2' as const;

export function MxMasterMouse() {
  const { scene } = useGLTF(MODEL_URL);
  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return clone;
  }, [scene]);

  return <primitive object={model} dispose={null} />;
}
