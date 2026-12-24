import { cameraMoving, useIdleDetail } from './motionIdle';
import { ACADEMIC_OFFICE } from './roomEdition';
import { SceneBoundary } from '../OfficePoster';
import { usePhone, useRenderTier } from './Device';
import { guitarDetailUrl, guitarMix, setDetailOpacity } from './guitarFocus';
import { GUITAR_MODEL } from './loungeAssets';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useState } from 'react';
import { Float32BufferAttribute, Mesh, MeshStandardMaterial, NoBlending, Source } from 'three';
import type { BufferGeometry, Group, Material, Texture } from 'three';
import { Rod } from './Primitives';

// Preserve vertex/index order: the Sienna shader identifies the body through mesh connectivity.
// The phone copy changes only textures, matching the existing 1024px browser upload.
const MODEL_URL = '/models/fender/stratocaster-sunburst.glb?v=20260918-original' as const;
const DARK = '#20201d';

const SIENNA_FRAGMENT = `
  #include <map_fragment>
  float bodyLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec2 bodyPosition = (vBodyPosition.xy - vec2(-0.6763, 0.9686)) / vec2(0.6780, 0.9686);
  float bodyEdge = smoothstep(0.36, 0.96, length(bodyPosition));
  float darkFinish = 1.0 - smoothstep(0.08, 0.22, bodyLuma);
  float backFactor = 1.0 - smoothstep(1.08, 1.17, vBodyPosition.z);
  vec3 frontCherry = vec3(0.42, 0.015, 0.008);
  vec3 rearSunburst = mix(vec3(0.72, 0.24, 0.045), vec3(0.27, 0.018, 0.008), bodyEdge);
  vec3 siennaSurface = mix(frontCherry, rearSunburst, backFactor);
  diffuseColor.rgb = mix(diffuseColor.rgb, siennaSurface, vBodySurface * darkFinish * 0.92);
`;

const MAPLE_FRAGMENT = `
  #include <map_fragment>
  float neckLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float boardU = smoothstep(0.187, 0.195, vMapUv.x) * (1.0 - smoothstep(0.315, 0.323, vMapUv.x));
  float darkBoard = 1.0 - smoothstep(0.38, 0.58, neckLuma);
  vec3 mapleWood = vec3(0.54, 0.30, 0.12) + neckLuma * vec3(0.78, 0.65, 0.46);
  diffuseColor.rgb = mix(diffuseColor.rgb, mapleWood, boardU * darkBoard * 0.94);
  float blackDot = 0.0;
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.1870))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.3154))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.4292))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.5317))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2314, 0.6641))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2788, 0.6641))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.7754))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.8394))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.8965))));
  blackDot = max(blackDot, 1.0 - smoothstep(0.0055, 0.0080, distance(vMapUv, vec2(0.2549, 0.9478))));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.018, 0.012), blackDot * boardU);
`;

function fitGuitarTexture(texture: Texture, limit: number, resized: Map<Texture, Texture>): Texture {
  const image: unknown = texture.image;
  if (typeof ImageBitmap === 'undefined' || !(image instanceof ImageBitmap) || Math.max(image.width, image.height) <= limit) return texture;
  const cached = resized.get(texture);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const scale = limit / Math.max(image.width, image.height);
  canvas.width = Math.max(1, Math.floor(image.width * scale));
  canvas.height = Math.max(1, Math.floor(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) return texture;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const fitted = texture.clone();
  // A pre-sized canvas makes Three honor flipY=false; its internal Bitmap resize inherits unrelated upload state.
  fitted.source = new Source(canvas);
  fitted.needsUpdate = true;
  resized.set(texture, fitted);
  return fitted;
}

function adaptMaterial(source: Material, limit: number, resized: Map<Texture, Texture>): Material {
  const material = source.clone();
  if (!(material instanceof MeshStandardMaterial)) return material;
  material.userData.keepPhysicalFinish = true;
  for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
    const texture = material[key];
    if (texture) material[key] = fitGuitarTexture(texture, limit, resized);
  }
  if (ACADEMIC_OFFICE) {
    // Keep one program per finish through the detail crossfade. The room
    // asset has no normal image. Reuse a bound sampler and bypass the
    // entire tangent-space transform until the authored map is available.
    if (!material.normalMap) {
      material.normalMap = material.roughnessMap;
      material.normalScale.set(0, 0);
    }
    material.blending = NoBlending;
    material.forceSinglePass = true;
  }
  const fragment = material.name === 'Neck' ? MAPLE_FRAGMENT : material.name === 'Guitar' ? SIENNA_FRAGMENT : null;
  if (!fragment) return material;
  material.onBeforeCompile = shader => {
    if (material.name === 'Guitar') {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float bodySurface;\nvarying float vBodySurface;\nvarying vec3 vBodyPosition;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodySurface = bodySurface;\nvBodyPosition = position;');
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nvarying float vBodySurface;\nvarying vec3 vBodyPosition;',
      );
    }
    if (ACADEMIC_OFFICE) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
        if (normalScale.x != 0. || normalScale.y != 0.) {
          #include <normal_fragment_maps>
        }
      `);
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', fragment);
  };
  material.customProgramCacheKey = () => `fender-${material.name}-sienna-maple-v2`;
  return material;
}

function prepareGeometry(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  const position = geometry.getAttribute('position');
  const bodySurface = new Float32Array(position.count);
  const index = geometry.getIndex();
  // The room GLB omits tangents to save transfer. Match the detailed
  // model's tangent-space shader without fetching the larger asset early.
  if (ACADEMIC_OFFICE && index && geometry.attributes.normal && !geometry.attributes.tangent) {
    geometry.computeTangents();
  }
  if (!index || position.count < 9_000) {
    geometry.setAttribute('bodySurface', new Float32BufferAttribute(bodySurface, 1));
    return geometry;
  }

  const parent = Array.from({ length: position.count }, (_, vertex) => vertex);
  const find = (vertex: number): number => {
    let root = vertex;
    while (parent[root] !== root) root = parent[root];
    while (parent[vertex] !== vertex) {
      const next = parent[vertex];
      parent[vertex] = root;
      vertex = next;
    }
    return root;
  };
  const unite = (first: number, second: number) => {
    const firstRoot = find(first), secondRoot = find(second);
    if (firstRoot !== secondRoot) parent[secondRoot] = firstRoot;
  };
  const welded = new Map<string, number>();
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const key = `${Math.round(position.getX(vertex) * 100_000)}:${Math.round(position.getY(vertex) * 100_000)}:${Math.round(position.getZ(vertex) * 100_000)}`;
    const match = welded.get(key);
    if (match === undefined) welded.set(key, vertex);
    else unite(vertex, match);
  }
  for (let offset = 0; offset < index.count; offset += 3) {
    const first = index.getX(offset), second = index.getX(offset + 1), third = index.getX(offset + 2);
    unite(first, second);
    unite(second, third);
  }

  const bounds = new Map<number, { min: number[]; max: number[] }>();
  for (let vertex = 0; vertex < position.count; vertex += 1) {
    const root = find(vertex);
    const component = bounds.get(root) ?? {
      min: [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
      max: [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
    };
    const values = [position.getX(vertex), position.getY(vertex), position.getZ(vertex)];
    for (let axis = 0; axis < 3; axis += 1) {
      component.min[axis] = Math.min(component.min[axis], values[axis]);
      component.max[axis] = Math.max(component.max[axis], values[axis]);
    }
    bounds.set(root, component);
  }
  const bodyRoot = [...bounds].find(([, component]) =>
    component.max[0] - component.min[0] > 1.3
    && component.max[1] - component.min[1] > 1.8
    && component.max[2] - component.min[2] > 0.15,
  )?.[0];
  if (bodyRoot !== undefined) {
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      if (find(vertex) === bodyRoot) bodySurface[vertex] = 1;
    }
  }
  geometry.setAttribute('bodySurface', new Float32BufferAttribute(bodySurface, 1));
  return geometry;
}

function useGuitar(url: string, textureLimit: number) {
  const { scene } = useGLTF(url, false);
  const prepared = useMemo(() => {
    const clone = scene.clone(true);
    const materials: Material[] = [];
    const geometries: BufferGeometry[] = [];
    const textures = new Map<Texture, Texture>();
    clone.name = url === GUITAR_MODEL || !ACADEMIC_OFFICE
      ? 'Fender Stratocaster sunburst licensed mesh' : 'Fender Stratocaster inspection mesh';
    clone.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.userData.staticMerge = 'guitar';
      child.castShadow = true;
      child.receiveShadow = true;
      child.geometry = prepareGeometry(child.geometry);
      geometries.push(child.geometry);
      const source = Array.isArray(child.material) ? child.material : [child.material];
      const adapted = source.map(material => {
        const result = adaptMaterial(material, textureLimit, textures);
        materials.push(result);
        return result;
      });
      child.material = Array.isArray(child.material) ? adapted : adapted[0];
    });
    return { model: clone, materials, geometries, textures };
  }, [scene, textureLimit, url]);
  useLayoutEffect(() => () => {
    prepared.materials.forEach(material => material.dispose());
    prepared.geometries.forEach(geometry => geometry.dispose());
    prepared.textures.forEach(texture => texture.dispose());
  }, [prepared]);

  return prepared;
}

type Focus = { readonly focused: boolean; readonly reducedMotion: boolean };
type DetailState = { detailMix: number; detailReady: boolean };

function GuitarMesh({ model }: { readonly model: Group }) {
  return <primitive object={model} position={[.676, .54, -1.138]} rotation={[Math.PI / 2, 0, 0]} dispose={null} />;
}

type InspectionProps = Focus & {
  readonly url: string;
  readonly room: Group;
  readonly state: DetailState;
};

function InspectionGuitar(props: InspectionProps) {
  // Wait for both transfer and camera motion before preparing geometry and materials.
  useGLTF(props.url, false);
  const ready = useIdleDetail(true);
  return ready ? <PreparedGuitar {...props} /> : null;
}

function PreparedGuitar({ url, room, state, focused, reducedMotion }: InspectionProps) {
  const limit = useThree(store => store.gl.capabilities.maxTextureSize);
  const detail = useGuitar(url, limit);
  const invalidate = useThree(store => store.invalidate);
  useLayoutEffect(() => {
    detail.model.visible = false;
    invalidate();
    return () => {
      room.visible = true;
      state.detailMix = 0;
      state.detailReady = false;
      invalidate();
    };
  }, [detail, room, state, invalidate]);
  useLayoutEffect(() => { invalidate(); }, [focused, invalidate]);
  useFrame((_, delta) => {
    if (cameraMoving()) return;
    const mix = guitarMix(state.detailMix, focused, reducedMotion, delta);
    if (mix === state.detailMix) return;
    state.detailMix = mix;
    // Both meshes use the identical September positions and indices. The room version
    // supplies opaque depth until the last frame so the wall never bleeds through.
    room.visible = mix < 1;
    detail.model.visible = mix > 0;
    for (const material of detail.materials) setDetailOpacity(material, mix);
    if (mix > 0 && mix < 1) invalidate();
  });
  useFrame(() => { state.detailReady = state.detailMix === 1; }, 2);
  return <GuitarMesh model={detail.model} />;
}

export function FenderStrat({ focused, reducedMotion }: Focus) {
  const textureLimit = useThree(store => store.gl.capabilities.maxTextureSize);
  const phone = usePhone();
  const tier = useRenderTier();
  const room = useGuitar(ACADEMIC_OFFICE ? GUITAR_MODEL : textureLimit <= 1024
    ? '/models/fender/stratocaster-phone.glb?v=20260922-1' : MODEL_URL, textureLimit);
  const [state] = useState<DetailState>({ detailMix: 0, detailReady: false });
  const requested = useIdleDetail(ACADEMIC_OFFICE && focused);
  const [url, setUrl] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (requested) setUrl(guitarDetailUrl(phone, tier));
  }, [requested, phone, tier]);
  return <group name="Fender USA Stratocaster Sienna Sunburst on floor stand" userData={state}>
    <group scale={.24}>
      <GuitarMesh model={room.model} />
      {url && <SceneBoundary key={url} onError={() => useGLTF.clear(url)}>
        <Suspense fallback={null}>
          <InspectionGuitar url={url} room={room.model} state={state} focused={focused}
            reducedMotion={reducedMotion} />
        </Suspense>
      </SceneBoundary>}
    </group>
    <group name="padded A-frame guitar stand">
      <Rod from={[-0.112, 0.018, -0.09]} to={[-0.052, 0.43, -0.055]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[0.112, 0.018, -0.09]} to={[0.052, 0.43, -0.055]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[-0.112, 0.018, -0.09]} to={[-0.18, 0.018, 0.11]} radius={0.009} color={DARK} metalness={0.28} />
      <Rod from={[0.112, 0.018, -0.09]} to={[0.18, 0.018, 0.11]} radius={0.009} color={DARK} metalness={0.28} />
      {/* The imported body's two lower curves meet the foam at slightly different heights. */}
      <Rod from={[-0.0964, 0.12507, -0.0809]} to={[-0.09, 0.12507, -0.052]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[0.0968, 0.12215, -0.0812]} to={[0.09, 0.12215, -0.052]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[-0.09, 0.12507, -0.052]} to={[-0.09, 0.12507, 0.044]} radius={0.012} color="#393833" />
      <Rod from={[0.09, 0.12215, -0.052]} to={[0.09, 0.12215, 0.044]} radius={0.012} color="#393833" />
      <Rod from={[-0.09, 0.12507, 0.044]} to={[-0.09, 0.15, 0.044]} radius={0.012} color="#393833" />
      <Rod from={[0.09, 0.12215, 0.044]} to={[0.09, 0.147, 0.044]} radius={0.012} color="#393833" />
      <Rod from={[-0.0564, 0.4, -0.0575]} to={[-0.0564, 0.4, -0.039]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[0.0564, 0.4, -0.0575]} to={[0.0564, 0.4, -0.039]} radius={0.008} color={DARK} metalness={0.28} />
      <Rod from={[-0.063, 0.4, -0.039]} to={[0.063, 0.4, -0.039]} radius={0.012} color="#393833" />
    </group>
  </group>;
}
