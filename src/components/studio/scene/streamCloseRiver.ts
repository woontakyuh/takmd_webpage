import { Mesh, type ShaderMaterial } from 'three';
import type { BufferGeometry, Camera, Group, Scene, WebGLRenderer } from 'three';
import { whenMotionIdle } from './motionIdle';
import { closeRiverMaterial } from './closeRiverMaterial';
import { closeTile, closeTiles } from './hanCloseTiles';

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
  const material = closeRiverMaterial(uniforms);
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
