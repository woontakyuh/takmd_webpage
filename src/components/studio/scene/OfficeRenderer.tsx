import { outsideSample } from './officeFinishes';
import { deskTravelPass } from './deskTravelPass';
import { folioReadingPose } from './folioFocus';
import { deskLift } from './motionDeskLayout';
import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Frustum, Matrix4, Mesh, MeshPhysicalMaterial, PerspectiveCamera, SpotLight, Vector3, Vector4 } from 'three';
import type { BufferGeometry } from 'three';
import type { StudioSceneProps } from '../types';
import { FOCUS, focusFov, MOBILE_TOUR, ROOM, TOUR } from './config';
import { useRoomReady } from './DeferredAssets';
import { DistantGlass } from './DistantGlass';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { usePhone, useRenderTier } from './Device';
import { cameraMoving } from './motionIdle';
import { diffusePass } from './diffusePass';
import { shadowCasterCount, updateSpotShadow } from './roomShadows';

type ShadowSnapshot = {
  readonly matrix: Matrix4;
  geometry: BufferGeometry;
  frame: number;
};

export function OfficeRenderer({ lighting, environmentIntensity, software }: Pick<StudioSceneProps, 'lighting'> & { readonly environmentIntensity: number; readonly software: boolean }) {
  const tier = useRenderTier();
  const ready = useRoomReady();
  const low = tier === 'low';
  const phone = usePhone();
  const diffuse = useMemo(diffusePass, []);
  useLayoutEffect(() => () => diffuse.dispose(), [diffuse]);
  const gl = useThree(state => state.gl);
  const scene = useThree(state => state.scene);
  const travel = useMemo(() => software && low ? deskTravelPass(gl) : null, [software, low, gl]);
  useLayoutEffect(() => () => travel?.dispose(), [travel]);
  useLayoutEffect(() => { travel?.invalidate(); });
  useLayoutEffect(() => { scene.environmentIntensity = environmentIntensity; }, [scene, environmentIntensity]);
  const snapshots = useRef(new WeakMap<Mesh, ShadowSnapshot>());
  const previousCount = useRef(0);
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
    // Displays hands over the first frame only after its GPU fence signals.
    // Do not queue another copy under the loading poster in the meantime.
    if (software && !ready && compiled.current) return;
    const warm = low && !compiled.current ? new Array<Mesh>() : null;
    // The entrance hides the table. Include it only in the off-screen
    // warm pass, otherwise its glass first hits the rasterizer during a drag.
    const table = warm && software ? scene.getObjectByName('Noguchi coffee table') : null;
    const wasVisible = table?.visible;
    if (table) table.visible = true;
    const motion = cameraMoving() || deskLift(scene).moving;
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
    // A software cutaway changes draw visibility, not the location of the
    // light or furniture. Preserve the baked room shadow across that change.
    // Actual lighting updates and geometry invalidations still dirty the map.
    if (!software && count !== previousCount.current) gl.shadowMap.needsUpdate = true;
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
      if (warm && software && camera instanceof PerspectiveCamera) {
        // SwiftShader builds pixel routines only when a triangle reaches the rasterizer.
        // Cover the opposite wall and side furniture before handing over the controls.
        const probe = camera.clone();
        const viewport = gl.getViewport(new Vector4());
        const river = scene.getObjectByName('Banpo diorama');
        const visible = river?.visible;
        const rear = scene.getObjectByName('Rear window cutaway');
        const rearVisible = rear?.visible;
        const tower = outsideSample === 'tower' ? scene.getObjectByName('Tower section') : undefined;
        const towerVisible = tower?.visible;
        try {
          // Cover the monitor face and bookshelf seen from the window-side orbit.
          gl.setViewport(0, 0, 384, 240);
          if (rear) rear.visible = false;
          // Leaving the rear wall can expose a sliver of the adjacent floors
          // on the first drag. Prime that instanced shader under the poster.
          if (tower) tower.visible = true;
          probe.position.set(.82, 1.86, -ROOM.architecture.farZ - 2.05);
          probe.lookAt(ROOM.desk.position[0], 1.31, ROOM.sofa.position[2]);
          probe.fov = 62;
          probe.updateProjectionMatrix();
          probe.updateMatrixWorld();
          gl.render(scene, probe);
          if (tower && towerVisible !== undefined) tower.visible = towerVisible;
          // The two oblique views expose different sides of the room.
          // The software driver also specializes clipped triangles at first use.
          for (const side of [-1, 1]) {
            probe.position.set(side * 2.18, side < 0 ? 1.24 : 2, -ROOM.architecture.farZ - .45);
            probe.lookAt(ROOM.desk.position[0], 1.33, ROOM.sofa.position[2]);
            probe.updateMatrixWorld();
            gl.render(scene, probe);
          }
          if (rear && rearVisible !== undefined) rear.visible = rearVisible;
          // The broad pass uploads the room. Restore normal culling before
          // priming the edge of the desk, instrument corner and TV wall.
          for (const mesh of warm) mesh.frustumCulled = true;
          warm.length = 0;
          const entry = (phone ? MOBILE_TOUR : TOUR)[1], tv = FOCUS.education;
          let endFov = focusFov('education', phone, size.width, size.height);
          const target = new Vector3();
          const eye = new Vector3(...tv.position), screen = new Vector3(...tv.target);
          gl.setViewport(0, 0, 416, 260);
          // Warm the interior-only pass before the same corner with glass
          // scissoring active. A single pass leaves one of those paths cold.
          const turn = (t: number) => {
            probe.position.fromArray(entry.position).lerp(eye, t);
            probe.lookAt(target.fromArray(entry.target).lerp(screen, t));
            probe.fov = camera.fov + (endFov - camera.fov) * t;
            probe.updateProjectionMatrix();
            probe.updateMatrixWorld();
            gl.render(scene, probe);
          };
          const deskEdge = .59, instrumentCorner = .74, tvWall = .85;
          if (river) river.visible = false;
          turn(deskEdge);
          turn(instrumentCorner);
          turn(tvWall);
          if (river && visible) {
            river.visible = true;
            turn(deskEdge);
            turn(instrumentCorner);
            // The monitor approach passes the side window and the back of
            // the desk at a different angle than the top-down folio view.
            eye.fromArray(FOCUS.ai.position);
            screen.fromArray(FOCUS.ai.target);
            endFov = focusFov('ai', phone, size.width, size.height);
            turn(.50);
            // Crossing the sofa while looking down exposes the back of the
            // arm, the desktop and the shallow angle of the folio together.
            const folio = folioReadingPose(size.width,size.height);
            probe.position.fromArray(entry.position).lerp(eye.fromArray(folio.position), .60);
            probe.lookAt(target.fromArray(entry.target).lerp(screen.fromArray(folio.target), .60));
            probe.fov = camera.fov;
            probe.updateProjectionMatrix();
            probe.updateMatrixWorld();
            gl.render(scene,probe);
          }
          if (travel) {
            gl.setViewport(0, 0, Math.ceil(size.width * .4), Math.ceil(size.height * .4));
            probe.position.set(ROOM.desk.position[0], ROOM.desk.height - .12, ROOM.chair.position[2]);
            probe.lookAt(ROOM.desk.position[0], ROOM.desk.height, ROOM.desk.position[2]);
            probe.updateMatrixWorld();
            travel.render(scene, probe, true);
            travel.render(scene, probe, true);
            travel.invalidate();
          }
        } finally {
          if (tower && towerVisible !== undefined) tower.visible = towerVisible;
          if (table && wasVisible !== undefined) table.visible = wasVisible;
          if (rear && rearVisible !== undefined) rear.visible = rearVisible;
          if (river && visible !== undefined) river.visible = visible;
          gl.setViewport(viewport);
        }
      }
      if (!travel?.render(scene, camera, deskLift(scene).moving)) gl.render(scene, camera);
    }
    finally {
      scene.matrixWorldAutoUpdate = autoUpdate;
      if (low) diffuse.restore();
      if (warm) for (const mesh of warm) mesh.frustumCulled = true;
    }
  }, 1);
  return null;
}
