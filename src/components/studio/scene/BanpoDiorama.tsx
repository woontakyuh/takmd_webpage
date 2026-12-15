import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, DoubleSide, Frustum, Matrix4, PerspectiveCamera, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Group, WebGLRenderer } from 'three';
import { createWindowRegionProjector } from './WindowRenderRegion';
import { createBridgeLights, createDiorama, setDioramaMotion } from './BanpoDioramaGeometry';
import { useSceneInspection } from './SceneInspection';
import { cameraMoving } from './motionIdle';
import { ROOM } from './config';
import { useRenderTier } from './Device';
import { createBanpoTraffic } from './BanpoTraffic';

const { leftX, window: opening } = ROOM.architecture;
const aperture = new Box3(
  new Vector3(leftX - .04, opening.bottom, opening.centerZ - opening.width / 2),
  new Vector3(leftX - .04, opening.top, opening.centerZ + opening.width / 2),
);

function windowClip() {
  const project = createWindowRegionProjector(aperture);
  const frustum = new Frustum(), matrix = new Matrix4();
  const viewport = new Vector4(), saved = new Vector4(), clip = new Vector4();
  let applied = false;
  return {
    update(camera: PerspectiveCamera, gl: WebGLRenderer) {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!frustum.intersectsBox(aperture)) return false;
      gl.getViewport(viewport);
      const area = project(camera, viewport.z, viewport.w);
      clip.set(viewport.x + area.x, viewport.y + viewport.w - area.y - area.height, area.width, area.height);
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
  uniform vec4 aperture;
  varying vec3 geo, pane;
  varying vec4 surface;
  void main() {
    #ifdef USE_INSTANCING
      geo = (instanceMatrix * vec4(position, 1.)).xyz;
    #else
      geo = position;
    #endif
    surface = vec4(paint.rgb / 255., paint.a);
    // Off-axis perspective. Project metre-scale vertices through the physical
    // opening, preserving homogeneous W for perspective interpolation and clipping.
    vec2 delta = geo.xz - vec2(1090., -140.);
    vec2 right = vec2(.69, .724);
    float eye = clamp((cameraPosition.z + 5.) * 38., -360., 360.);
    float depth = dot(delta, vec2(-right.y, right.x)) + 18. * (cameraPosition.x - 3.);
    float side = dot(delta, right) + eye;
    float elevation = geo.y - 235. - 20. * (cameraPosition.y - 2.3);
    pane = vec3(side * 1.94 + .31 * depth, elevation * 3.1 + .47 * depth, depth);
    vec4 projected = vec4(aperture.x * depth, aperture.y * depth + pane.y,
                          aperture.z * depth - pane.x, depth);
    gl_Position = projectionMatrix * viewMatrix * projected;
    // Reserve the last sliver of the depth buffer behind the room for the city.
    gl_Position.z = gl_Position.w * .99999 - .60 * (projectionMatrix * viewMatrix * vec4(aperture.xyz, 1.)).w;
  }
`;

const fragmentShader = `
  uniform float night, time;
  uniform vec4 aperture;
  varying vec3 geo, pane;
  varying vec4 surface;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.37, 73.53))) * 18347.17); }
  void main() {
    if (pane.z < 225. || abs(pane.x) > aperture.w * pane.z || abs(pane.y) > ${(opening.top - opening.bottom) / 2} * pane.z) discard;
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
      float across = pane.x / pane.z;
      float wave = sin(pane.z * .23 + time * 1.2 + 2. * sin(geo.x * .09) + sin(geo.z * .17));
      float ripple = hash(floor(vec2(across * 64., pane.z * .45 + wave + time * .6)));
      float detail = 1. - smoothstep(2., 10., fwidth(pane.z));
      float distanceToBridge = dot(geo.xz - vec2(611., -65.), vec2(.959,.283));
      float glint = exp(-abs(distanceToBridge - wave * 6. - 24.) * .024);
      float dongjak = abs(dot(geo.xz - vec2(-1019.9, -445.3), vec2(.97, -.24)) - wave * 12. - 25.);
      float city = pow(hash(vec2(floor(across * 52. + ripple * .8), 1.)), 3.);
      vec3 day = mix(vec3(.16,.48,.58), vec3(.53,.73,.79), smoothstep(500., 3300., pane.z));
      color = mix(day, vec3(.055,.15,.25), night) + (.019 * wave + .07 * (ripple - .5)) * detail;
      color += vec3(1.,.65,.25) * glint * (.24 + .74 * ripple) * night;
      color += vec3(.38,.57,.88) * exp(-dongjak * .021) * ripple * night;
      color += vec3(.86,.82,.73) * city * pow(ripple, 3.) * night * smoothstep(650., 1600., pane.z);
      color *= mix(.58, 1., smoothstep(0., 35., abs(distanceToBridge)));
    }
    float fog = smoothstep(1200., 5700., pane.z) * .73;
    gl_FragColor = vec4(mix(color, mix(vec3(.82,.89,.92), vec3(.12,.21,.34), night), fog), 1.);
  }
`;

type Props = { readonly night: boolean; readonly ambient: boolean; readonly phone: boolean };

export function BanpoDiorama({ night, ambient, phone }: Props) {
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
    night: { value: 0 },
    aperture: { value: new Vector4(leftX - .04, (opening.bottom + opening.top) / 2, opening.centerZ, opening.width / 2) },
  }), []);
  const material = useMemo(() => new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, toneMapped: false, side: DoubleSide,
  }), [uniforms]);
  const lights = useMemo(() => createBridgeLights(material), [material]);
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
    uniforms.night.value = Number(night);
    invalidate();
  }, [invalidate, geometry, uniforms, night]);
  const group = useRef<Group>(null);
  const clip = useMemo(windowClip, []);
  const bounds = low ? { onBeforeRender: clip.onBeforeRender, onAfterRender: clip.onAfterRender } : {};
  useFrame(({ camera, gl }) => {
    if (group.current) group.current.visible = !low || !(camera instanceof PerspectiveCamera) || clip.update(camera, gl);
    if (ambient) uniforms.time.value = performance.now() / 1000;
    setDioramaMotion(geometry, cameraMoving() && (phone || tier !== 'high'), close && camera.position.x < leftX + .75);
  }, .5);
  return <group ref={group} name="Banpo diorama">
    <primitive {...bounds} object={traffic.mesh} />
    <primitive {...bounds} object={lights} name="Banpo bridge lights" frustumCulled={false} raycast={() => undefined} />
    {Object.entries(geometry).map(([name, batch]) =>
      <mesh {...bounds} key={name} name={name} geometry={batch} material={material}
        frustumCulled={false} raycast={() => undefined} />)}
  </group>;
}
