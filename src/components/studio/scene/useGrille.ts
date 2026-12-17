import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Float32BufferAttribute, Frustum, Matrix4, MeshLambertMaterial, MeshStandardMaterial,
  PlaneGeometry, Vector2, Vector3, type Mesh, type Texture } from 'three';
import { AR3A } from './AR3aLayout';
import { useRenderTier } from './Device';
import { animationCadence } from './riverCadence';
import { followBass } from './speakerBass';

export type ReadBass = (channel: number) => number | null;

// Bake a clamped membrane profile in the lower half of each grille. Zero
// slope and displacement at the perimeter keep the cloth taut at the rails.
function cloth(channel: number) {
  const plane = new PlaneGeometry(AR3A.width - .063, AR3A.height - .063, 16, 32);
  const p = plane.attributes.position;
  const weights = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i) + .13) / .14;
    weights[i * 2 + channel] = Math.max(0, 1 - r * r) ** 2;
  }
  plane.setAttribute('woofer', new Float32BufferAttribute(weights, 2));
  plane.computeBoundingBox();
  return plane;
}

function grilleMaterial(map: Texture, low: boolean, excursion: Vector2) {
  const material = low
    ? new MeshLambertMaterial({ map, color: 0xf5f2ed })
    : new MeshStandardMaterial({ map, roughness: .96, bumpMap: map, bumpScale: .00025 });
  material.customProgramCacheKey = () => 'ar3a-cloth';
  material.onBeforeCompile = shader => {
    shader.uniforms.uExcursion = { value: excursion };
    shader.vertexShader = `attribute vec2 woofer;
      uniform vec2 uExcursion;
      varying float ripple;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        ripple = dot(woofer, uExcursion);
        vec3 transformed = position + normal * ripple;
      `);
    shader.fragmentShader = 'varying float ripple;\n' + shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb *= 1.0 + ripple * 30.0;');
  };
  return material;
}

export function useGrille(map: Texture, read: ReadBass | undefined) {
  const low = useRenderTier() === 'low';
  const invalidate = useThree(state => state.invalidate);
  const cadence = useMemo(() => animationCadence(low ? 30 : 60, invalidate, window), [low, invalidate]);
  const pair = useMemo(() => ({
    geometry: [cloth(0), cloth(1)], meshes: [] as (Mesh | null)[], excursion: new Vector2(),
    frustum: new Frustum(), matrix: new Matrix4(), bounds: new Box3(), eye: new Vector3(),
    last: [0, 0], next: 0,
  }), []);
  const material = useMemo(() => grilleMaterial(map, low, pair.excursion), [map, low, pair]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => pair.geometry.forEach(geometry => geometry.dispose()), [pair]);
  useEffect(() => {
    if (!read) return;
    const wake = () => document.hidden ? cadence.stop() : invalidate();
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('volumechange', wake, true);
    wake();
    return () => {
      cadence.stop();
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('volumechange', wake, true);
      invalidate();
    };
  }, [cadence, invalidate, read]);
  useFrame(({ camera }) => {
    const { excursion, frustum, matrix, bounds, eye, meshes, last } = pair;
    if (!read || document.hidden) {
      if (last[0] || last[1]) {
        last[0] = last[1] = 0;
        excursion.set(0, 0);
        cadence.stop();
      }
      return;
    }
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let mask = 0;
    for (let i = 0; i < 2; i++) {
      const mesh = meshes[i];
      if (mesh && mesh.visible && mesh.worldToLocal(eye.copy(camera.position)).z > 0 &&
          frustum.intersectsBox(bounds.copy(pair.geometry[i].boundingBox!).applyMatrix4(mesh.matrixWorld))) {
        mask |= 1 << i;
      } else last[i] = 0;
    }
    // One spectrum read per frame total. When both grilles are in shot,
    // alternate channels and integrate each using its own actual interval.
    const channel = mask === 3 ? pair.next : mask === 1 ? 0 : 1;
    const sample = mask ? read(channel) : null;
    if (sample === null) {
      if (excursion.x || excursion.y) excursion.set(0, 0);
      last[0] = last[1] = 0;
      cadence.stop();
      return;
    }
    const now = performance.now();
    const dt = last[channel] ? (now - last[channel]) / 1000 : 1 / 60;
    const level = followBass(excursion.getComponent(channel), sample, dt);
    last[channel] = now;
    pair.next = 1 - channel;
    excursion.set(channel === 0 ? level : last[0] ? excursion.x : 0, channel === 1 ? level : last[1] ? excursion.y : 0);
    cadence.schedule(true);
  }, .6);
  return { geometry: pair.geometry, meshes: pair.meshes, material };
}
