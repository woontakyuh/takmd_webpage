import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Float32BufferAttribute, Frustum, Matrix4, MeshLambertMaterial, MeshStandardMaterial,
  PlaneGeometry, Vector2, Vector3, type Mesh, type Texture } from 'three';
import { AR3A } from './AR3aLayout';
import { useRenderTier } from './Device';
import { animationCadence } from './riverCadence';
import { followBass, type SpeakerBands } from './speakerBass';
import { grilleStroke, wooferY } from './grilleMotion';

export type ReadBass = (channel: number) => SpeakerBands | null;

// Bake the two radiating areas into the weave. Zero displacement and slope
// at the outer edges leave the rails, brass badge and enclosure stationary.
function cloth(channel: number) {
  const plane = new PlaneGeometry(AR3A.width - .063, AR3A.height - .063, 16, 32);
  const p = plane.attributes.position;
  const profile = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const r2 = (x * x + (y - wooferY) ** 2) / .14 ** 2;
    const low = Math.max(0, 1 - r2);
    const high = Math.max(0, 1 - ((x - .04) ** 2 + (y - .183) ** 2) / .056 ** 2);
    profile[4*i] = low;
    profile[4*i + 1] = low * low * (1 - 4 * r2);
    profile[4*i + 2] = high * high;
    profile[4*i + 3] = channel;
  }
  plane.setAttribute('clothProfile', new Float32BufferAttribute(profile, 4));
  plane.computeBoundingBox();
  return plane;
}

function motion() {
  return { excursion:new Vector2(), lift:new Vector2(), bass:new Vector2(), treble:new Vector2() };
}

function grilleMaterial(map: Texture, low: boolean, pair: ReturnType<typeof motion>) {
  const material = low
    ? new MeshLambertMaterial({ map, color: 0xf5f2ed })
    : new MeshStandardMaterial({ map, roughness: .96, bumpMap: map, bumpScale: .00025 });
  material.customProgramCacheKey = () => 'ar3a-cloth';
  material.onBeforeCompile = shader => {
    shader.uniforms.uExcursion = { value: pair.excursion };
    shader.uniforms.uClothLift = { value: pair.lift };
    shader.uniforms.uBass = { value: pair.bass };
    shader.uniforms.uTreble = { value: pair.treble };
    shader.vertexShader = `attribute vec4 clothProfile;
      uniform vec2 uExcursion, uClothLift, uBass, uTreble;
      varying vec2 vCloth;
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        vec2 ear = vec2(1. - clothProfile.w, clothProfile.w);
        float stroke = dot(ear, uExcursion);
        float bass = dot(ear, uBass);
        float high = dot(ear, uTreble) * clothProfile.z;
        float weight = clothProfile.x * clothProfile.x;
        vec2 radial = position.xy - vec2(0., ${wooferY});
        objectNormal.xy += radial * (4. / (.14 * .14)) * clothProfile.x * stroke;
        objectNormal.xy += (position.xy - vec2(.04,.183)) * high * .45;
        vCloth = vec2(clothProfile.y * bass * .31 + high * .043, weight * bass + high * .14);
      `).replace('#include <begin_vertex>', `
        vec3 transformed = position + normal * (stroke * weight + high * .00022);
        transformed.y += dot(ear, uClothLift) * weight;
      `);
    // Use the filtered linen sample for the thread normals. At a distance
    // the mip levels average the threads out without a second texture fetch.
    shader.fragmentShader = 'varying vec2 vCloth;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float yarn = (diffuseColor.g - .34) * vCloth.y;
        diffuseColor.rgb *= 1. + vCloth.x;
      `).replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        normal = normalize(normal + vec3(.052, -.037, 0.) * yarn);
      `);
  };
  return material;
}

export function useGrille(map: Texture, read: ReadBass | undefined) {
  const low = useRenderTier() === 'low';
  const invalidate = useThree(state => state.invalidate);
  const cadence = useMemo(() => animationCadence(low ? 30 : 60, invalidate, window), [low, invalidate]);
  const pair = useMemo(() => ({
    geometry: [cloth(0), cloth(1)], meshes: [] as (Mesh | null)[], ...motion(),
    frustum: new Frustum(), matrix: new Matrix4(), bounds: new Box3(), eye: new Vector3(),
    stroke: new Vector2(), last: [0, 0], next: 0,
  }), []);
  const material = useMemo(() => grilleMaterial(map, low, pair), [map, low, pair]);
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
  useFrame(({ camera, size, scene }) => {
    if (low) scene.userData.grillePlaying = false;
    const { excursion, lift, bass, treble, frustum, matrix, bounds, eye, meshes, last, stroke } = pair;
    if (!read && !last[0] && !last[1]) return;
    let mask = 0;
    if (read && !document.hidden) {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (let i = 0; i < 2; i++) {
        const mesh = meshes[i];
        if (mesh && mesh.visible && mesh.worldToLocal(eye.copy(camera.position)).z > 0 &&
            frustum.intersectsBox(bounds.copy(pair.geometry[i].boundingBox!).applyMatrix4(mesh.matrixWorld))) {
          mask |= 1 << i;
        }
      }
    }
    // One FFT per frame, alternating only when both speakers are in view.
    const channel = mask === 3 ? pair.next : mask === 1 ? 0 : 1;
    const sample = mask && read ? read(channel) : null;
    if (!sample) mask = 0;
    for (let i = 0; i < 2; i++) {
      if (!(mask & (1 << i))) {
        last[i] = 0;
        bass.setComponent(i, 0); treble.setComponent(i, 0);
        excursion.setComponent(i, 0); lift.setComponent(i, 0);
        continue;
      }
      if (sample && i === channel) {
        const now = performance.now();
        const dt = last[i] ? (now - last[i]) / 1000 : 1 / 60;
        bass.setComponent(i, followBass(bass.getComponent(i), sample.bass, dt));
        treble.setComponent(i, followBass(treble.getComponent(i), sample.treble, dt));
        last[i] = now;
        pair.next = 1 - i;
      }
      grilleStroke(matrix.multiplyMatrices(camera.matrixWorldInverse, meshes[i]!.matrixWorld),
        size.height * camera.projectionMatrix.elements[5] / 2, stroke);
      excursion.setComponent(i, stroke.x * bass.getComponent(i));
      lift.setComponent(i, stroke.y * bass.getComponent(i));
    }
    if (low) scene.userData.grillePlaying = mask !== 0;
    cadence.schedule(mask !== 0);
  }, .6);
  return { geometry: pair.geometry, meshes: pair.meshes, material };
}
