import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Frustum, Matrix4, Mesh, MeshPhysicalMaterial, SpotLight, Vector3, Vector4 } from 'three';
import type { BufferGeometry } from 'three';
import type { StudioSceneProps } from '../types';
import { DistantGlass } from './DistantGlass';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { usePhone, useRenderTier } from './Device';
import { cameraMoving } from './motionIdle';
import { useRoomReady } from './DeferredAssets';
import { diffusePass } from './diffusePass';
import { shadowCasterCount, updateSpotShadow } from './roomShadows';

type ShadowSnapshot = {
  readonly matrix: Matrix4;
  geometry: BufferGeometry;
  frame: number;
};

const interiorDepths = [1, 2.4, 3.6, 4.5, 5.3, 5.65];

export function OfficeRenderer({ lighting, environmentIntensity, software }: Pick<StudioSceneProps, 'lighting'> & { readonly environmentIntensity: number; readonly software: boolean }) {
  const tier = useRenderTier();
  const low = tier === 'low';
  const phone = usePhone();
  const diffuse = useMemo(diffusePass, []);
  useLayoutEffect(() => () => diffuse.dispose(), [diffuse]);
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  useLayoutEffect(() => { scene.environmentIntensity = environmentIntensity; }, [scene, environmentIntensity]);
  const snapshots = useRef(new WeakMap<Mesh, ShadowSnapshot>());
  const previousCount = useRef(0);
  const ready = useRoomReady();
  const invalidateScene = useThree(state => state.invalidate);
  const warmStep = useRef(-1);
  useLayoutEffect(() => {
    if (!software || !ready || warmStep.current !== -1) return;
    const timer = window.setTimeout(() => {
      warmStep.current = 0;
      invalidateScene();
    }, 300);
    return () => clearTimeout(timer);
  }, [ready, software, invalidateScene]);
  const compiled = useRef(false);
  const shadowScan = useRef(0);
  const pendingShadow = useRef(false);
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
    gl.shadowMap.needsUpdate = true;
  }, [gl, lighting.position, tier]);

  // Run after controls and all object animation callbacks, then render once.
  useFrame(({ scene, camera, size, invalidate }) => {
    const warm = low && !previousCount.current ? new Array<Mesh>() : null;
    const motion = cameraMoving();
    let count = 0;
    scene.updateMatrixWorld();
    // A fleeting close-up can compile a second set of shaders for the entire
    // transmission pass. Let the demand loop's stationary tail restore refraction.
    const moving = motion || lastPose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001);
    lastPose.copy(camera.matrixWorld);
    const scanShadows = !low && (!moving || !previousCount.current);
    if (scanShadows) shadowScan.current++;
    const currentFrame = shadowScan.current;
    if (!low && !moving) frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    glass.beginFrame();
    scene.traverseVisible(object => {
      if (object.userData.animating === true) invalidate();
      if (object instanceof SpotLight && object.castShadow && updateSpotShadow(object)) gl.shadowMap.needsUpdate = true;
      if (!(object instanceof Mesh)) return;
      if (warm && object.frustumCulled) {
        object.frustumCulled = false;
        warm.push(object);
      }
      if (low || moving) {
        if (!low) {
          if (Array.isArray(object.material)) object.material.forEach(prepareAreaLightMaterial);
          else prepareAreaLightMaterial(object.material);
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
            const pixels = glassCenter.z - radius < 0 && frustum.intersectsObject(object)
              ? radius * camera.projectionMatrix.elements[5] * size.height / Math.max(0.001, -glassCenter.z - radius) : 0;
            materials.forEach(material => {
              if (!(material instanceof MeshPhysicalMaterial)) return;
              glass.observe(material, pixels);
            });
          }
        }
      }
      if (!object.castShadow) return;
      count += shadowCasterCount(object);
      if (!scanShadows) return;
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
    pendingShadow.current ||= gl.shadowMap.needsUpdate;
    gl.shadowMap.needsUpdate = pendingShadow.current && (!previousCount.current || !moving);
    if (gl.shadowMap.needsUpdate) pendingShadow.current = false;
    else if (pendingShadow.current && !motion) invalidate();
    previousCount.current = count;
    glass.update(true);
    if (low) scene.traverseVisible(object => {
      if (object instanceof Mesh) diffuse.apply(object);
    });
    const glassPixels = glass.detailedPixels * gl.getPixelRatio();
    gl.transmissionResolutionScale = !phone && tier === 'high'
      && glassPixels > (gl.transmissionResolutionScale === 1 ? 96 : 112) ? 1 : .5;
    const autoUpdate = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    try {
      if (!compiled.current) {
        compiled.current = true;
        void gl.compileAsync(scene, camera);
      }
      if (low && ready && !moving && warmStep.current >= 0 && warmStep.current < interiorDepths.length) {
        const probe = camera.clone();
        const river = scene.getObjectByName('Banpo diorama');
        const warmRiver = warmStep.current === 0 && river && !river.visible;
        probe.translateZ(-interiorDepths[warmStep.current++]);
        probe.updateMatrixWorld();
        const dpr = gl.getPixelRatio();
        const { width, height } = size;
        const scale = Math.min(1, Math.sqrt(112_000 / (width * height)));
        const viewport = gl.getViewport(new Vector4());
        try {
          if (warmRiver) {
            const region = gl.getScissor(new Vector4());
            const enabled = gl.getScissorTest();
            try {
              river.visible = true;
              probe.position.set(0, 1.5, 2);
              probe.lookAt(0, 1.5, -3.36);
              probe.updateMatrixWorld();
              gl.setScissorTest(true);
              gl.setScissor(0, 0, 64, 64);
              gl.setViewport(0, 0, 64, 64);
              gl.render(river, probe);
            } finally {
              river.visible = false;
              gl.setScissor(region);
              gl.setScissorTest(enabled);
            }
          } else {
            gl.setViewport(0, 0, Math.floor(width * scale) / dpr, Math.floor(height * scale) / dpr);
            gl.render(scene, probe);
          }
        } finally {
          gl.setViewport(viewport);
        }
        invalidate();
      }
      gl.render(scene, camera);
    }
    finally {
      scene.matrixWorldAutoUpdate = autoUpdate;
      if (low) diffuse.restore();
      if (warm) for (const mesh of warm) mesh.frustumCulled = true;
    }
  }, 1);
  return null;
}
