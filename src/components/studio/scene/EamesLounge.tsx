import { useGLTF } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { DoubleSide, type Group, Mesh, MeshStandardMaterial } from 'three';
import { splitMount } from './eamesMount';
import { loungeLeather } from './officeFinishes';
import { chocolate, leatherRim } from './sofaFinish';

const chairUrl = '/studio/lounge/eames-lounge.glb';
export function preloadEames() {
  useGLTF.preload(chairUrl, false);
}

function eamesFinish(leather: MeshStandardMaterial) {
  // Isolate the UV transforms while sharing the sofa's two texture sources.
  const maps = { map: leather.map!.clone(), normalMap: leather.normalMap!.clone() };
  for (const map of Object.values(maps)) map.repeat.setScalar(24);
  const cushion = new MeshStandardMaterial({ ...maps, ...chocolate, ...loungeLeather.B, side: DoubleSide, emissiveIntensity: 0 });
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

export function EamesLounge({ night, leather }: { night: boolean; leather: MeshStandardMaterial }) {
  const { scene } = useGLTF(chairUrl, false);
  const { shell, base, mount, finish } = useMemo(() => {
    const shell = scene.clone(true);
    const finish = eamesFinish(leather);
    shell.traverse(child => {
      if (!(child instanceof Mesh)) return;
      finish.apply(child);
      child.castShadow = child.receiveShadow = true;
    });
    const base = shell.getObjectByName('Lounge_five-star_base') as Group;
    base.removeFromParent();
    const mount = splitMount(base);
    shell.add(mount.upper);
    return { shell, base, mount, finish };
  }, [scene, leather]);
  useLayoutEffect(() => {
    finish.cushion.emissiveIntensity = night ? .43 : 0;
  }, [night, finish]);
  useEffect(() => () => { mount.dispose(); finish.dispose(); }, [finish, mount]);

  // The column is forward of the GLB origin. Only the upper assembly swivels.
  return <>
    <group position-z={-.076}><primitive object={base} dispose={null} /></group>
    <group name="Eames swivel" userData={{ batchRoot: true }}>
      <primitive object={shell} position-z={-.076} dispose={null} />
    </group>
  </>;
}
