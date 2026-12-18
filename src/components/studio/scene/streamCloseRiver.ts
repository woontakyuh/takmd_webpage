import { DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { BufferGeometry, Camera, Group, Scene, WebGLRenderer } from 'three';
import { whenMotionIdle } from './motionIdle';
import { glassOpening, riverProjection } from './riverProjection';
import { closeTile, closeTiles } from './hanCloseTiles';

const vertexShader = `
  attribute vec4 paint;
  uniform float fountain;
  ${riverProjection}
  varying vec3 pane;
  varying vec4 surface;
  varying vec2 bay;
  void main() {
    if (paint.a == 7. && fountain < .5) { gl_Position = vec4(2.,2.,2.,1.); return; }
    surface = vec4(paint.rgb / 255., paint.a);
    bay = uv;
    pane = riverRay(position);
    gl_Position = riverClip(pane);
  }
`;

const fragmentShader = `
  ${glassOpening}
  uniform float night, time;
  uniform vec3 horizon;
  varying vec3 pane;
  varying vec4 surface;
  varying vec2 bay;
  float hash(vec2 p) {
    vec3 p3 = fract(p.xyx * vec3(.1031, .1030, .0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  void main() {
    if (!crossesGlass(pane)) discard;
    float reach = length(pane.xz);
    vec2 cell = abs(fract(bay) - .5);
    vec2 aa = clamp(fwidth(bay) * .5, vec2(.002), vec2(.5));
    float kind = floor(surface.a + .5);
    vec3 color = surface.rgb * mix(vec3(.90), vec3(.18,.24,.34), night);
    if (kind == 1. || kind == 2.) {
      bool home = kind == 1.;
      vec2 id = floor(bay) + floor(surface.rg * 100.);
      float seed = hash(id);
      float wing = hash(vec2(floor(id.x * .5), 3.));
      vec2 halfPane = home ? vec2(.406,.32) : vec2(.47,.425);
      vec2 glass = 1. - smoothstep(halfPane-aa, halfPane+aa, cell);
      float paneMask = glass.x * glass.y;
      float facing = abs(normalize(cross(dFdx(pane),dFdy(pane))).z);
      color *= .82 + .18 * facing;
      float altitude = smoothstep(-.20,.04,pane.y / max(1.,reach));
      vec3 sky = mix(vec3(.22,.37,.46),vec3(.67,.79,.83),altitude);
      sky *= .76 + .17 * wing + .16 * seed;
      // A small fraction of units change softly over tens of seconds.
      // Geometry, instance buffers and the room light count stay fixed.
      float activity = sin(.094 * time + 62. * hash(id + 31.));
      float threshold = home ? .63 : .54;
      float occupied = smoothstep(threshold-.04,threshold+.04,seed+.048*activity);
      vec3 warmth = mix(vec3(1.,.69,.36),vec3(.80,.91,1.),hash(id + 12.));
      vec3 interior = mix(vec3(.038,.084,.136),warmth*(.58+.42*seed),occupied);
      vec3 windowColor = mix(sky,interior,night);
      float center = 1.-smoothstep(.018,.025+aa.x,cell.x);
      float sill = smoothstep(.42-aa.y,.42+aa.y,cell.y);
      color *= 1.-.22*sill;
      color = mix(color,windowColor,paneMask);
      color *= 1. - .33*center*(1.-aa.x*2.)*paneMask;
      if (home) {
        float rail = 1.-smoothstep(.012,.021+aa.y,abs(fract(bay.y)-.29));
        color = mix(color,vec3(.78,.82,.83)*(1.-.74*night),rail*(1.-aa.y*2.)*.78);
      }
    } else if (kind == 3.) {
      // The occupied floors sit behind the illuminated perimeter bands.
      float panel = hash(vec2(floor(bay.x),floor(surface.r*30.)));
      float jamb = smoothstep(.425-aa.x,.425+aa.x,cell.x);
      float transom = 1.-smoothstep(.016,.023+aa.y,abs(fract(bay.y)-.68));
      float glow = .66+.16*sin(time*.17+bay.x*.057)+panel*.18;
      vec3 glass = mix(vec3(.19,.41,.53),surface.rgb,.37+bay.y*.30);
      color = mix(glass*(.85+.19*panel),surface.rgb*glow,night);
      color = mix(color,vec3(.94,.67,.40),night*step(.79,panel)*.56);
      color = mix(color,vec3(.86,.89,.90)*(1.-night*.62),max(jamb,transom)*.85);
    } else if (kind == 4.) {
      float pulse = .93+.07*sin(.21*time+bay.x*.34);
      color = mix(mix(surface.rgb,vec3(.96),.48),surface.rgb*1.14*pulse,night);
    } else if (kind == 5.) {
      if (fract(bay.x) > .48) discard;
    } else if (kind == 6.) {
      if (cell.x < .431 && cell.y < .362) discard;
    } else if (kind == 7.) {
      float phase = (mod(floor(bay.x),4.) + bay.y) * .25;
      float mist = .08 + .16 * phase;
      if (abs(fract(2.*bay.x)-.5) > mist) discard;
      vec3 rainbow = .59 + .4*cos(vec3(0.,2.1,4.2)+.045*bay.x+time*.7);
      color = mix(vec3(.84,.92,.98),rainbow,night)*(.93+.07*sin(46.*phase-time*12.));
    }
    float fog = (.33*smoothstep(650.,6000.,reach)+.65*smoothstep(4200.,19900.,reach))*mix(1.,.82,night);
    gl_FragColor = vec4(mix(color,horizon,fog),1.);
  }
`;

type Renderer = { gl: WebGLRenderer; camera: Camera; scene: Scene; invalidate: () => void };
type Clip = Pick<Mesh, 'onBeforeRender' | 'onAfterRender'>;

export function streamCloseRiver(
  root: Group,
  { gl, camera, scene, invalidate }: Renderer,
  uniforms: ShaderMaterial['uniforms'],
  cull: (geometry: BufferGeometry, camera: Camera) => void,
  clip?: Clip,
) {
  const state = {
    active: true,
    expected: closeTiles.length,
    uploaded: 0,
    disposed: 0,
    bytes: 0,
    started: performance.now(),
    compileMs: 0,
    completed: 0,
    failed: false,
    tiles: [] as { name: string; frame: number; bytes: number; generationMs: number; at: number }[],
  };
  root.userData.closeDetail = state;
  const material = new ShaderMaterial({
    name: 'Han close architecture',
    vertexShader,
    fragmentShader,
    uniforms,
    side: DoubleSide,
    toneMapped: false,
    // The detailed curtain walls follow the exact OSM faces. Pull them a
    // depth-buffer step forward instead of displacing the geographic footprint.
    polygonOffset: true,
    polygonOffsetUnits: -1,
    polygonOffsetFactor: 0,
  });
  const layers: Mesh[] = [];
  let cancel = () => {},
    timer = 0,
    compiling = false;
  function dispose() {
    if (!state.active) return;
    state.active = false;
    cancel();
    if (timer) window.clearTimeout(timer);
    for (const layer of layers) {
      layer.removeFromParent();
      layer.geometry.dispose();
      state.disposed++;
    }
    layers.length = 0;
    state.bytes = 0;
    // compileAsync polls the program via this material until it is ready.
    if (!compiling) material.dispose();
    invalidate();
  }
  function fail(error: unknown) {
    if (!state.active) return;
    state.failed = true;
    console.warn('Han detail unavailable', error);
    dispose();
  }
  function queue() {
    cancel = whenMotionIdle(() => {
      if (!state.active) return;
      const base = root.userData.detail;
      if (!base || base.uploaded + base.failures < base.expected) {
        // Do not contend with initial map tiles for the same upload slot.
        timer = window.setTimeout(queue, 48);
        return;
      }
      try {
        const start = performance.now();
        const geometry = closeTile(state.uploaded);
        const generationMs = performance.now() - start;
        const layer = new Mesh(geometry, material);
        layer.name = 'Han close · ' + closeTiles[state.uploaded].name;
        layer.frustumCulled = false;
        layer.raycast = () => undefined;
        layers.push(layer);
        const bytes = geometry.getAttribute('position').array.byteLength;
        const stage = () => {
          // Moving directly into the geographic group could permanently
          // starve a tile facing away from this particular window.
          layer.onBeforeRender = (...args) => {
            if (root.visible) cull(geometry, args[2]);
            else geometry.setDrawRange(0, 0);
            clip?.onBeforeRender(...args);
          };
          layer.onAfterRender = (...args) => {
            clip?.onAfterRender(...args);
            layer.onBeforeRender = clip?.onBeforeRender ?? (() => {});
            layer.onAfterRender = clip?.onAfterRender ?? (() => {});
            root.add(layer);
            state.uploaded++;
            state.bytes += bytes;
            state.tiles.push({ name: layer.name, frame: gl.info.render.frame, bytes, generationMs, at: performance.now() });
            if (state.uploaded < state.expected) queue();
            else state.completed = performance.now();
          };
          (root.parent ?? root).add(layer);
          invalidate();
        };
        if (state.uploaded) stage();
        else {
          // One precompiled pass serves every tile and tier. Keep it outside
          // the scene until KHR_parallel_shader_compile has signalled ready.
          const started = performance.now();
          compiling = true;
          void gl
            .compileAsync(layer, camera, scene)
            .then(() => {
              state.compileMs = performance.now() - started;
              if (state.active) cancel = whenMotionIdle(stage);
            })
            .catch(fail)
            .finally(() => {
              compiling = false;
              if (!state.active) material.dispose();
            });
        }
      } catch (error) {
        fail(error);
      }
    });
  }
  queue();
  return dispose;
}
