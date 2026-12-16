import { riverProjection, glassOpening, riverScale, outsideShell } from './riverProjection';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, Box3, Color, DoubleSide, Frustum, Matrix4, PerspectiveCamera, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Group, WebGLRenderer } from 'three';
import { createGlassProjector, looksTowardRear } from './WindowRenderRegion';
import { createBridgeLights, createDiorama, createWalkTrees, setDioramaMotion } from './BanpoDioramaGeometry';
import { createRiverCuller } from './riverSectors';
import { setRiverUploadEnabled, streamRiver } from './streamRiver';
import { useRoomReady } from './DeferredAssets';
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
  const other = new Vector4(), crop = new Matrix4();
  let applied = false, exterior = false;
  return {
    crop,
    update(camera: PerspectiveCamera, gl: WebGLRenderer, outside: boolean) {
      exterior = outside;
      if (exterior) {
        camera.updateMatrixWorld();
        crop.identity();
        return true;
      }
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
      // Use the same padded window rectangle for CPU sector culling as for
      // fragment scissoring. A sliver of glass should not submit a city block
      // behind the solid TV wall. These coordinates are still viewport local.
      const sx = viewport.z / clip.z, sy = viewport.w / clip.w;
      crop.makeScale(sx, sy, 1);
      crop.setPosition(sx - 1 - 2 * clip.x / clip.z, sy - 1 - 2 * clip.y / clip.w, 0);
      clip.x += viewport.x;
      clip.y += viewport.y;
      return true;
    },
    onBeforeRender(gl: WebGLRenderer) {
      if (exterior || gl.getRenderTarget() || gl.getScissorTest()) return;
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
    if (surface.a == 1. || (surface.a >= 5. && surface.a <= 7.)) {
      bool tower = surface.a == 7.;
      bool residential = surface.a == 5. || surface.a == 6.;
      vec2 axis = normalize(vec2(normal.z,-normal.x) + vec2(.00001));
      vec2 grid = vec2(dot(geo.xz,axis) / (tower ? 2.4 : 3.9), geo.y / (residential ? 3.05 : 3.7));
      vec2 cell = abs(fract(grid) - .5);
      vec2 aa = clamp(fwidth(grid) * .45, vec2(.01), vec2(.5));
      vec2 size = tower ? vec2(.46,.43) : (residential ? vec2(.41,.325) : vec2(.34,.315));
      vec2 coverage = 1. - smoothstep(size - aa, size + aa, cell);
      float occupancy = hash(floor(grid) + floor(normal.xz * 10.));
      vec3 reflected = mix(vec3(.19,.31,.39), vec3(.59,.73,.79), smoothstep(5.,110.,geo.y));
      vec3 glass = mix(reflected * (.8 + occupancy * .22), vec3(.036,.076,.125), night);
      if (occupancy > (residential ? .63 : .55)) {
        vec3 lit = mix(vec3(1.,.71,.37),vec3(.88,.95,1.),hash(floor(grid)*.91));
        glass = mix(glass, lit * (.6 + .55 * occupancy), night);
      }
      float ledge = smoothstep(.37-aa.y,.37+aa.y,cell.y);
      color *= 1. - ledge * .18;
      color = mix(color, glass, coverage.x * coverage.y);
      if (reach < 1850.) {
        float mullion = 1. - smoothstep(.017, .035 + aa.x, cell.x);
        float reveal = 1. - smoothstep(.016, .035 + aa.y, abs(cell.y - size.y));
        color *= 1. - (1. - aa.x * 2.) * (.24*mullion + .27*reveal);
        float bay = step(.82, hash(vec2(floor(grid.x), floor(normal.z*8.))));
        if (residential) color *= 1. - .19 * bay;
      }
      float rail = 1. - smoothstep(.012,.03 + aa.y,abs(fract(grid.y)-.28));
      if (residential) color = mix(color, vec3(.69,.74,.73)*(1.-.8*night), rail * .48 * (1. - aa.y * 2.));
    } else if (surface.a == 8. || surface.a == 10.) {
      // Adjacent DEM peaks may be kilometres apart. Shade across the elevation
      // angle and use one haze distance per ridge, retaining actual depth.
      float slope = smoothstep(-.025, .065, pane.y / reach);
      reach = surface.a == 8. ? 5800. : 13400.;
      color = mix(surface.rgb * (.72 + .26 * slope), vec3(.035,.082,.125),night);
    } else if (surface.a == 9.) {
      float leaf = .6*hash(floor(geo.xz/14.))+.4*hash(floor(geo.xz/5.));
      float tree = smoothstep(35., 130., geo.y + leaf * 27.);
      vec3 terrain = mix(surface.rgb, vec3(.24,.42,.31),tree) * (.83 + .21*leaf);
      color = mix(terrain * shade, vec3(.055,.086,.119)*(1.-.33*tree),night);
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
      float distanceToBridge = dot(geo.xz - vec2(584., 38.), vec2(.934,.356));
      float glint = exp(-abs(distanceToBridge - wave * 6. - 24.) * .024);
      float dongjak = abs(dot(geo.xz - vec2(-1019.9, -445.3), vec2(.97, -.24)) - wave * 12. - 25.);
      float hannam = abs(dot(geo.xz - vec2(2190.5,1467.9),vec2(.802,.598)) + wave * 10.);
      float dongho = abs(dot(geo.xz - vec2(2923.,2298.1),vec2(.875,.484)) + wave * 14.);
      float seongsu = abs(dot(geo.xz - vec2(3745.,2452.),vec2(.992,-.129)) + wave * 12.);
      float city = pow(hash(vec2(floor(across * 52. + ripple * .8), 1.)), 3.);
      vec3 day = mix(vec3(.16,.48,.58), vec3(.53,.73,.79), smoothstep(500., 3300., reach));
      color = mix(day, vec3(.055,.15,.25), night) + (.019 * wave + .07 * (ripple - .5)) * detail;
      color += vec3(1.,.65,.25) * glint * (.24 + .74 * ripple) * night;
      color += vec3(.38,.57,.88) * exp(-dongjak * .021) * ripple * night;
      color += (vec3(1.,.57,.22) * exp(-hannam*.027) + vec3(.92,.28,.18)*exp(-dongho*.027) +
        vec3(.31,.67,.97)*exp(-seongsu*.025)) * ripple * night;
      color += vec3(.86,.82,.73) * city * pow(ripple, 3.) * night * smoothstep(650., 1600., reach);
      color *= mix(.58, 1., smoothstep(0., 35., abs(distanceToBridge)));
    }
    float fog = .33 * smoothstep(650., 6000., reach) + .65 * smoothstep(4200., 19900., reach);
    fog *= mix(1., .82, night);
    // The distant ridge strips model a skyline at eye level. Fade them
    // and the sparse edge of the terrain together in the aerial view.
    if (mapScale > 1.) {
      fog = mix(fog, 1., smoothstep(1., 70., mapScale) * smoothstep(1600., 3900., reach));
    }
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

type Props = { readonly sky: readonly [string, string]; readonly night: number; readonly ambient: boolean; readonly phone: boolean };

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
    mapScale: { value: 1 },
    outsideRoom: { value: false },
    aperture: { value: new Vector4(-leftX, -farZ, opening.bottom, opening.top) },
  }), []);
  const material = useMemo(() => new ShaderMaterial({
    uniforms, vertexShader, fragmentShader, toneMapped: false, side: DoubleSide,
  }), [uniforms]);
  // Share the live projection uniform with the sky as well as the ground.
  const skyMaterial = useMemo(() => new ShaderMaterial({
    uniforms, side: BackSide, vertexShader: skyVertex, fragmentShader: skyFragment,
    depthWrite: false, toneMapped: false,
  }), [uniforms]);
  useLayoutEffect(() => () => skyMaterial.dispose(), [skyMaterial]);
  const lights = useMemo(() => createBridgeLights(material), [material]);
  const trees = useMemo(() => createWalkTrees(material, false), [material]);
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
    uniforms.night.value = night;
    invalidate();
  }, [invalidate, geometry, uniforms, night, sky]);
  const group = useRef<Group>(null);
  const clip = useMemo(windowClip, []);
  const cull = useMemo(() => createRiverCuller(low ? clip.crop : undefined), [low, clip]);
  const ready = useRoomReady();
  useLayoutEffect(() => {
    if (!ready || !group.current) return;
    const root = group.current;
    const start = () => streamRiver(root, material, invalidate, cull, low ? clip : undefined);
    if (!low) return start();
    // Let the initial room textures and poster transition clear the GPU queue.
    let stop: (() => void) | undefined;
    const timer = window.setTimeout(() => { stop = start(); }, 380);
    return () => { clearTimeout(timer); stop?.(); };
  }, [ready, material, invalidate, cull, low, clip]);
  const bounds = low ? { onBeforeRender: clip.onBeforeRender, onAfterRender: clip.onAfterRender } : {};
  useFrame(({ camera, gl }) => {
    if (group.current) {
      setRiverUploadEnabled(group.current, !cameraMoving());
      const scale = riverScale(camera.position);
      uniforms.mapScale.value = scale;
      uniforms.outsideRoom.value = outsideShell(camera.position);
      group.current.visible = !(camera instanceof PerspectiveCamera) || clip.update(camera, gl, uniforms.outsideRoom.value);
      if (group.current.visible) {
        cull(group.current, camera);
        // The skyline already includes the building masses. Skip subpixel
        // balcony trim in the reduced moving view and restore it on settle.
        if (scale > 1 || (low && cameraMoving() && !close)) {
          for (const layer of group.current.children) if (layer.userData.facadeTrim) layer.visible = false;
        }
      }
    }
    if (ambient) uniforms.time.value = performance.now() / 1000;
    const detail = group.current?.userData.detail;
    const streaming = detail && detail.uploaded < detail.expected;
    const exterior = uniforms.mapScale.value > 1;
    traffic.simplify(exterior || (low && !close && (cameraMoving() || streaming)));
    setDioramaMotion(geometry, exterior || (cameraMoving() && (phone || tier !== 'high')), close);
  }, .5);
  return <group ref={group} name="Banpo diorama">
    <mesh {...bounds} name="Banpo sky" material={skyMaterial} frustumCulled={false} renderOrder={-100} raycast={() => undefined}>
      <sphereGeometry args={[1, 20, 12]} />
    </mesh>
    <primitive {...bounds} object={traffic.mesh} />
    <primitive {...bounds} object={lights} name="Banpo bridge lights" frustumCulled={false} raycast={() => undefined} />
    <primitive {...bounds} object={trees} name="Han riverside walk trees" frustumCulled={false} raycast={() => undefined} />
    {Object.entries(geometry).map(([name, batch]) =>
      <mesh {...bounds} key={name} name={name} geometry={batch} material={material}
        frustumCulled={false} raycast={() => undefined} />)}
  </group>;
}
