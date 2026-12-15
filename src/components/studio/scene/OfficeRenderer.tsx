import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { BasicShadowMap, Frustum, Matrix4, Mesh, MeshPhysicalMaterial, PCFShadowMap, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import type { StudioSceneProps } from '../types';
import { DistantGlass } from './DistantGlass';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { useRenderTier } from './Device';
import { orbitGeometry } from './orbitGeometry';
import { diffusePass } from './diffusePass';

type ShadowSnapshot = {
  readonly matrix: Matrix4;
  geometry: BufferGeometry;
  frame: number;
};

export function OfficeRenderer({ lighting, environmentIntensity }: Pick<StudioSceneProps, 'lighting'> & { readonly environmentIntensity: number }) {
  const tier = useRenderTier();
  const low = tier === 'low';
  const diffuse = useMemo(diffusePass, []);
  useLayoutEffect(() => () => diffuse.dispose(), [diffuse]);
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  useLayoutEffect(() => { scene.environmentIntensity = environmentIntensity; }, [scene, environmentIntensity]);
  const snapshots = useRef(new WeakMap<Mesh, ShadowSnapshot>());
  const previousCount = useRef(0);
  const lod = useMemo(() => new Map<BufferGeometry, BufferGeometry>(), []);
  useLayoutEffect(() => () => {
    for (const [source, simplified] of lod) if (source !== simplified) simplified.dispose();
    lod.clear();
    previousCount.current = 0;
  }, [lod, low]);
  const frame = useRef(0);
  const pendingShadow = useRef(false);
  const stillFor = useRef(0);
  const glassCenter = useMemo(() => new Vector3(), []);
  const glass = useMemo(() => new DistantGlass(), []);
  const frustum = useMemo(() => new Frustum(), []);
  const projection = useMemo(() => new Matrix4(), []);
  const lastPose = useMemo(() => new Matrix4(), []);
  useLayoutEffect(() => () => glass.restore(), [glass]);
  useLayoutEffect(() => {
    const autoUpdate = gl.shadowMap.autoUpdate;
    const transmissionScale = gl.transmissionResolutionScale;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = autoUpdate;
      gl.transmissionResolutionScale = transmissionScale;
    };
  }, [gl]);
  useLayoutEffect(() => {
    gl.shadowMap.type = low ? BasicShadowMap : PCFShadowMap;
    gl.shadowMap.needsUpdate = true;
  }, [gl, lighting, tier, low]);

  // Run after controls and all object animation callbacks, then render once.
  useFrame(({ scene, camera, size, invalidate }, delta) => {
    frame.current += 1;
    const currentFrame = frame.current;
    const warm = low && !previousCount.current ? new Array<Mesh>() : null;
    const restore = new Map<Mesh, BufferGeometry>();
    const orbit = low && !warm && gl.getPixelRatio() < .9;
    let count = 0;
    scene.updateMatrixWorld();
    if (!low) frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // A fleeting close-up can compile a second set of shaders for the entire
    // transmission pass. Let the demand loop's stationary tail restore refraction.
    const moving = lastPose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001);
    lastPose.copy(camera.matrixWorld);
    glass.beginFrame();
    scene.traverseVisible(object => {
      if (object.userData.animating === true) invalidate();
      if (!(object instanceof Mesh)) return;
      if (warm && object.frustumCulled) {
        object.frustumCulled = false;
        warm.push(object);
      }
      if (low) {
        if (warm || orbit) {
          const source = object.geometry;
          if (warm && !lod.has(source)) lod.set(source, orbitGeometry(source, object.matrixWorld.getMaxScaleOnAxis()));
          const simplified = lod.get(source);
          if (orbit && simplified && simplified !== source) {
            restore.set(object, source);
            object.geometry = simplified;
          }
        }
        if (object.material instanceof MeshPhysicalMaterial) glass.observe(object.material, 0);
        else if (Array.isArray(object.material)) for (const material of object.material) {
          if (material instanceof MeshPhysicalMaterial) glass.observe(material, 0);
        }
      } else {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(prepareAreaLightMaterial);
        if (materials.some(material => material instanceof MeshPhysicalMaterial && glass.tracks(material))) {
          if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
          const sphere = object.geometry.boundingSphere;
          if (sphere) {
            glassCenter.copy(sphere.center).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
            const radius = sphere.radius * object.matrixWorld.getMaxScaleOnAxis();
            const pixels = !moving && glassCenter.z - radius < 0 && frustum.intersectsObject(object)
              ? radius * camera.projectionMatrix.elements[5] * size.height / Math.max(0.001, -glassCenter.z - radius) : 0;
            materials.forEach(material => {
              if (!(material instanceof MeshPhysicalMaterial)) return;
              glass.observe(material, pixels);
            });
          }
        }
      }
      if (!object.castShadow) return;
      count += 1;
      if (low) return;
      const saved = snapshots.current.get(object);
      if (!saved) {
        snapshots.current.set(object, { matrix: object.matrixWorld.clone(), geometry: object.geometry, frame: currentFrame });
        gl.shadowMap.needsUpdate = true;
        return;
      }
      const moved = saved.matrix.elements.some((value, index) => Math.abs(value - object.matrixWorld.elements[index]) > 0.00001);
      if (saved.frame !== currentFrame - 1 || saved.geometry !== object.geometry || moved) {
        saved.matrix.copy(object.matrixWorld);
        saved.geometry = object.geometry;
        gl.shadowMap.needsUpdate = true;
      }
      saved.frame = currentFrame;
    });
    if (count !== previousCount.current) gl.shadowMap.needsUpdate = true;
    if (low) {
      stillFor.current = moving ? 0 : stillFor.current + delta;
      pendingShadow.current ||= gl.shadowMap.needsUpdate;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = pendingShadow.current && (previousCount.current === 0 || stillFor.current >= .09);
      if (gl.shadowMap.needsUpdate) pendingShadow.current = false;
      else if (pendingShadow.current && !moving) invalidate();
    }
    previousCount.current = count;
    glass.update(true);
    if (low) scene.traverseVisible(object => {
      if (object instanceof Mesh) diffuse.apply(object);
    });
    const glassPixels = glass.detailedPixels * gl.getPixelRatio();
    gl.transmissionResolutionScale = glassPixels > (gl.transmissionResolutionScale === 1 ? 96 : 112) ? 1 : 0.5;
    const autoUpdate = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    try { gl.render(scene, camera); }
    finally {
      scene.matrixWorldAutoUpdate = autoUpdate;
      if (low) diffuse.restore();
      for (const [mesh, source] of restore) mesh.geometry = source;
      if (warm) for (const mesh of warm) mesh.frustumCulled = true;
    }
  }, 1);
  return null;
}
