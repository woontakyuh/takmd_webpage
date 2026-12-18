import { BufferGeometry, Mesh } from 'three';
import type { Camera, Group, Material } from 'three';
import { whenMotionIdle } from './motionIdle';
import { riverFacades, riverPark, riverStructures, riverTile } from './BanpoDioramaGeometry';
import { tiles } from './banpo-diorama.json';

// A tile can be prepared just before pointerdown while the previous
// submission is fenced. Check it again before three collects drawables.
const staged = new WeakMap<Group, Mesh>();
export function setRiverUploadEnabled(root: Group, enabled: boolean) {
  const mesh = staged.get(root);
  if (mesh) mesh.visible = enabled;
}

type Clip = Pick<Mesh, 'onBeforeRender' | 'onAfterRender'>;

export function streamRiver(root: Group, material: Material, invalidate: () => void,
  cull: (geometry: BufferGeometry, camera: Camera) => void, clip?: Clip) {
  const controller = new AbortController();
  const layers: Mesh[] = [];
  const pending = new Map<number, Uint8Array>();
  const parts = clip ? 6 : 1;
  const facades = Array.from({ length: parts }, (_, index) => () => riverFacades(index, parts));
  const bridges = clip ? [() => riverStructures('crossings'), () => riverStructures('banpo')] : [() => riverStructures()];
  const builders = [...bridges, ...facades, riverPark];
  let next = 0, queued = false;
  let cancel = () => {};
  const state = { expected: tiles.count + builders.length, uploaded: 0, failures: 0 };
  root.userData.detail = state;
  performance.mark('han-detail-start');

  function schedule() {
    if (queued || controller.signal.aborted) return;
    while (pending.get(next - builders.length)?.length === 0) {
      pending.delete(next++ - builders.length);
    }
    const tile = next - builders.length;
    const bytes = pending.get(tile);
    if (tile >= 0 && !bytes) return;
    queued = true;
    cancel = whenMotionIdle(() => {
      const start = performance.now();
      const geometry: BufferGeometry = bytes ? riverTile(bytes, !!clip) : builders[next]();
      performance.measure('han-geometry-' + next, { start });
      pending.delete(tile);
      const mesh = new Mesh(geometry, material);
      mesh.name = 'Han detail ' + next;
      mesh.userData.facadeTrim = next >= bridges.length && next < bridges.length + facades.length;
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      // The portrait Front can face away from both windows. Stage the buffer
      // outside the culled group until Three has uploaded it, even in that pose.
      mesh.onBeforeRender = (...args) => {
        // The first upload is outside the group, so it also needs sector
        // selection before drawing. A hidden window still uploads the buffer.
        if (root.visible) cull(geometry, args[2]);
        else geometry.setDrawRange(0, 0);
        clip?.onBeforeRender(...args);
      };
      mesh.onAfterRender = (...args) => {
        clip?.onAfterRender(...args);
        mesh.onBeforeRender = clip?.onBeforeRender ?? (() => {});
        mesh.onAfterRender = clip?.onAfterRender ?? (() => {});
        staged.delete(root);
        root.add(mesh);
        // Share both attributes, including the underlying WebGL buffer. Splitting
        // after the first draw preserves a single completion callback per tile.
        const split = geometry.userData.trimStart;
        if (split !== undefined) {
          const trim = new BufferGeometry();
          trim.setAttribute('position', geometry.getAttribute('position'));
          trim.setAttribute('paint', geometry.getAttribute('paint'));
          trim.userData.ranges = geometry.userData.ranges.splice(split);
          const layer = new Mesh(trim, material);
          layer.name = mesh.name + ' trim';
          layer.userData.facadeTrim = true;
          layer.frustumCulled = false;
          layer.raycast = mesh.raycast;
          layer.onBeforeRender = mesh.onBeforeRender;
          layer.onAfterRender = mesh.onAfterRender;
          layers.push(layer);
          root.add(layer);
        }
        state.uploaded++;
        performance.mark('han-detail-upload-' + next);
        next++;
        queued = false;
        if (state.uploaded === state.expected) performance.mark('han-detail-complete');
        schedule();
      };
      layers.push(mesh);
      staged.set(root, mesh);
      (root.parent ?? root).add(mesh);
      invalidate();
    });
  }

  async function load(index: number) {
    const url = '/models/han-river/map/' + tiles.revision + '-' + index + '.bin';
    const response = await fetch(url, { signal: controller.signal, priority: 'low' });
    if (!response.ok || !response.body) throw Error('Han tile ' + response.status);
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    pending.set(index, new Uint8Array(await new Response(stream).arrayBuffer()));
    schedule();
  }

  async function worker(first: number) {
    for (let i = first; i < tiles.count && !controller.signal.aborted; i += 2) {
      try { await load(i); }
      catch {
        if (controller.signal.aborted) return;
        try { await load(i); }
        catch {
          if (controller.signal.aborted) return;
          state.failures++;
          pending.set(i, new Uint8Array());
          schedule();
        }
      }
    }
  }
  cancel = whenMotionIdle(() => {
    schedule();
    void worker(0);
    void worker(1);
  });
  return () => {
    staged.delete(root);
    controller.abort();
    cancel();
    for (const layer of layers) {
      layer.removeFromParent();
      layer.geometry.dispose();
    }
    pending.clear();
  };
}
