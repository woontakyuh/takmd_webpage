import { riverProjection, glassOpening } from './riverProjection';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, Box3, Color, DoubleSide, Frustum, Matrix4, PerspectiveCamera, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Group, WebGLRenderer } from 'three';
import { createGlassProjector, looksTowardRear } from './WindowRenderRegion';
import { createBridgeLights, createDiorama, createWalkTrees, setDioramaMotion } from './BanpoDioramaGeometry';
import { useSceneInspection } from './SceneInspection';
import { cameraMoving } from './motionIdle';
import { ROOM } from './config';
import { useRenderTier } from './Device';
import { createBanpoTraffic } from './BanpoTraffic';

const { leftX, farZ, window: opening } = ROOM.architecture;
const rear = new Box3(
  new Vector3(leftX, opening.bottom, -farZ),
  new Vector3(-leftX, opening.top, -farZ),
);

const side = new Box3(
  new Vector3(-leftX, opening.bottom, -farZ),
  new Vector3(-leftX, opening.top, farZ),
);

function windowClip() {
  const deskRegion = createGlassProjector(rear);
  const sideRegion = createGlassProjector(side);
  const frustum = new Frustum(), matrix = new Matrix4();
  const viewport = new Vector4(), saved = new Vector4(), clip = new Vector4();
  const other = new Vector4();
  let applied = false;
  return {
    update(camera: PerspectiveCamera, gl: WebGLRenderer) {
      const facesRear = looksTowardRear(camera);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      gl.getViewport(viewport);
      const back = facesRear && camera.position.z > -farZ + .07 && frustum.intersectsBox(rear)
        && deskRegion(matrix, viewport.z, viewport.w, clip);
      const right = frustum.intersectsBox(side) && sideRegion(matrix, viewport.z, viewport.w, other);
      if (!back && !right) return false;
      if (!back) clip.copy(other);
      else if (right) {
        const x = Math.min(clip.x, other.x), y = Math.min(clip.y, other.y);
        clip.set(x, y, Math.max(clip.x + clip.z, other.x + other.z) - x, Math.max(clip.y + clip.w, other.y + other.w) - y);
      }
      clip.x += viewport.x;
      clip.y += viewport.y;
      return true;
    },
    onBeforeRender(gl: WebGLRenderer) {
      if (gl.getRenderTarget() || gl.getScissorTest()) return;
      gl.getScissor(saved);
      gl.setScissor(clip);
      gl.setScissorTest(true);
      applied = true;
    },
    onAfterRender(gl: WebGLRenderer) {
      if (!applied) return;
      gl.setScissorTest(false);
      gl.setScissor(saved);
      applied = false;
    },
  };
}

const vertexShader = `
  attribute vec4 paint;
  ${riverProjection}
  varying vec3 geo, pane;
  varying vec4 surface;
  void main() {
    #ifdef USE_INSTANCING
      geo = (instanceMatrix * vec4(position, 1.)).xyz;
    #else
      geo = position;
    #endif
    surface = vec4(paint.rgb / 255., paint.a);
    pane = riverRay(geo);
    gl_Position = riverClip(pane);
  }
`;

const fragmentShader = `
  uniform float night, time;
  ${glassOpening}
  uniform vec3 horizon;
  varying vec3 geo, pane;
  varying vec4 surface;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.37, 73.53))) * 18347.17); }
  void main() {
    if (!crossesGlass(pane)) discard;
    float reach = length(pane.xz);
    vec3 normal = normalize(cross(dFdx(geo), dFdy(geo)));
    float shade = .70 + .30 * abs(dot(normal, normalize(vec3(.4, .9, .12))));
    vec3 color = surface.rgb * shade * mix(vec3(1.), vec3(.25,.32,.44), night);
    if (surface.a == 1.) {
      vec2 grid = vec2((geo.x + geo.z * .73) / 6., geo.y / 5.);
      vec2 cell = abs(fract(grid) - .5);
      vec2 aa = min(vec2(.5), .5 * fwidth(grid));
      vec2 coverage = 1. - smoothstep(vec2(.32) - aa, vec2(.32) + aa + .001, cell);
      float occupancy = hash(floor(grid));
      vec3 glass = mix(vec3(.28,.44,.55), vec3(.05,.11,.19), night);
      if (occupancy > .59) glass = mix(glass, mix(vec3(1.,.74,.39), vec3(1.,.96,.81), occupancy), night);
      color = mix(color, glass, coverage.x * coverage.y);
    } else if (surface.a == 2.) {
      color = mix(mix(surface.rgb, vec3(.96,.89,.75), .28), surface.rgb * 1.33, night);
    } else if (surface.a == 3.) {
      float frame = smoothstep(.7,.95,cos((geo.x + geo.z * .83) * 1.1));
      color = mix(surface.rgb * shade, vec3(.8,.89,.89), .46 * frame);
      color += night * vec3(.18,.10,.07) * (.5 + .5 * sin(geo.y));
    } else if (surface.a == 4.) {
      float across = atan(pane.x, -pane.z);
      float wave = sin(reach * .23 + time * 1.2 + 2. * sin(geo.x * .09) + sin(geo.z * .17));
      float ripple = hash(floor(vec2(across * 64., reach * .45 + wave + time * .6)));
      float detail = 1. - smoothstep(2., 10., fwidth(reach));
      float distanceToBridge = dot(geo.xz - vec2(611., -65.), vec2(.959,.283));
      float glint = exp(-abs(distanceToBridge - wave * 6. - 24.) * .024);
      float dongjak = abs(dot(geo.xz - vec2(-1019.9, -445.3), vec2(.97, -.24)) - wave * 12. - 25.);
      float city = pow(hash(vec2(floor(across * 52. + ripple * .8), 1.)), 3.);
      vec3 day = mix(vec3(.16,.48,.58), vec3(.53,.73,.79), smoothstep(500., 3300., reach));
      color = mix(day, vec3(.055,.15,.25), night) + (.019 * wave + .07 * (ripple - .5)) * detail;
      color += vec3(1.,.65,.25) * glint * (.24 + .74 * ripple) * night;
      color += vec3(.38,.57,.88) * exp(-dongjak * .021) * ripple * night;
      color += vec3(.86,.82,.73) * city * pow(ripple, 3.) * night * smoothstep(650., 1600., reach);
      color *= mix(.58, 1., smoothstep(0., 35., abs(distanceToBridge)));
    }
    float fog = smoothstep(1200., 5700., reach) * .73;
    gl_FragColor = vec4(mix(color, horizon, fog), 1.);
  }
`;

const skyVertex = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.);
    gl_Position = clip.xyww;
  }
`;
const skyFragment = `
  ${glassOpening}
  varying vec3 ray;
  uniform vec3 zenith, horizon;
  void main() {
    if (!crossesGlass(ray)) discard;
    float t = smoothstep(-.035, .32, normalize(ray).y);
    gl_FragColor = vec4(mix(horizon, zenith, t), 1.);
  }
`;

type Props = { readonly sky: readonly [string, string]; readonly night: boolean; readonly ambient: boolean; readonly phone: boolean };

export function BanpoDiorama({ sky, night, ambient, phone }: Props) {
  const close = useSceneInspection().inspection?.id === 'window';
  const tier = useRenderTier();
  const low = tier === 'low';
  const reduced = low || phone;
  const geometry = useMemo(() => {
    const start = performance.now();
    const batches = createDiorama(reduced, low, true);
    performance.measure('banpo-geometry', { start, detail: { reduced } });
    return batches;
  }, [reduced, low]);
  const invalidate = useThree(state => state.invalidate);
  const uniforms = useMemo(() => ({
    time: { value: 0 },
    zenith: { value: new Color() },
    horizon: { value: new Color() },
    night: { value: 0 },
    aperture: { value: new Vector4(-leftX, -farZ, opening.bottom, opening.top) },
  }), []);
  const material = useMemo(() => new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, toneMapped: false, side: DoubleSide,
  }), [uniforms]);
  const lights = useMemo(() => createBridgeLights(material), [material]);
  const trees = useMemo(() => createWalkTrees(material, reduced), [material, reduced]);
  useLayoutEffect(() => () => {
    trees.dispose();
    trees.geometry.dispose();
  }, [trees]);
  const traffic = useMemo(() => createBanpoTraffic(uniforms), [uniforms]);
  useLayoutEffect(() => traffic.dispose, [traffic]);
  useLayoutEffect(() => () => {
    Object.values(geometry).forEach(batch => batch.dispose());
  }, [geometry]);
  useLayoutEffect(() => () => {
    lights.dispose();
    lights.geometry.dispose();
    lights.material.dispose();
  }, [lights]);
  useLayoutEffect(() => {
    uniforms.zenith.value.set(sky[0]).convertLinearToSRGB();
    uniforms.horizon.value.set(sky[1]).convertLinearToSRGB();
    uniforms.night.value = Number(night);
    invalidate();
  }, [invalidate, geometry, uniforms, night, sky]);
  const group = useRef<Group>(null);
  const clip = useMemo(windowClip, []);
  const bounds = low ? { onBeforeRender: clip.onBeforeRender, onAfterRender: clip.onAfterRender } : {};
  useFrame(({ camera, gl }) => {
    if (group.current) group.current.visible = !(camera instanceof PerspectiveCamera) || clip.update(camera, gl);
    if (ambient) uniforms.time.value = performance.now() / 1000;
    setDioramaMotion(geometry, cameraMoving() && (phone || tier !== 'high'), close);
  }, .5);
  return <group ref={group} name="Banpo diorama">
    <mesh {...bounds} name="Banpo sky" frustumCulled={false} renderOrder={-100} raycast={() => undefined}>
      <sphereGeometry args={[1, 20, 12]} />
      <shaderMaterial uniforms={uniforms} side={BackSide} vertexShader={skyVertex} fragmentShader={skyFragment}
        depthWrite={false} toneMapped={false} />
    </mesh>
    <primitive {...bounds} object={traffic.mesh} />
    <primitive {...bounds} object={lights} name="Banpo bridge lights" frustumCulled={false} raycast={() => undefined} />
    <primitive {...bounds} object={trees} name="Han riverside walk trees" frustumCulled={false} raycast={() => undefined} />
    {Object.entries(geometry).map(([name, batch]) =>
      <mesh {...bounds} key={name} name={name} geometry={batch} material={material}
        frustumCulled={false} raycast={() => undefined} />)}
  </group>;
}
