import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh, PerspectiveCamera, Scene } from 'three';
import { closeTile, closeTiles } from './hanCloseTiles';
import { streamCloseRiver } from './streamCloseRiver';
import { createRiverCuller } from './riverSectors';

test('close map tiles share one finite buffer per draw and follow the current river bearing', () => {
  const cull = createRiverCuller();
  const camera = new PerspectiveCamera(22, 1.6, 0.015, 60);
  camera.position.set(1.65, 1.02, 0.41);
  let total = 0;
  for (let i = 0; i < closeTiles.length; i++) {
    const g = closeTile(i);
    const { position, paint, uv } = g.attributes;
    assert.ok(position.count > 0);
    assert.equal(position.data, paint.data);
    assert.equal(position.data, uv.data);
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(position.array.byteLength < 512 * 1024);
    total += position.array.byteLength;
    let cursor = 0;
    for (const { first, end, bounds } of g.userData.ranges) {
      assert.equal(first, cursor);
      assert.equal(end % 3, 0);
      assert.ok(end > first && !bounds.isEmpty());
      cursor = end;
    }
    assert.equal(cursor, position.count);
    const visible = (yaw) => {
      camera.lookAt(camera.position.x + Math.sin(yaw), camera.position.y - 0.11, camera.position.z - Math.cos(yaw));
      camera.updateMatrixWorld(true);
      cull(g, camera);
      return g.drawRange.count;
    };
    if (i < 3) {
      assert.ok(visible((50 * Math.PI) / 180) > 0, closeTiles[i].name);
      assert.equal(visible(-Math.PI / 2), 0);
    }
    if (i >= 5) {
      assert.ok(visible(-Math.PI / 6) > 0);
      assert.ok(visible(Math.PI / 2) > 0);
    }
    g.dispose();
  }
  assert.ok(total < 3 * 1024 * 1024);
});

test('one close tile per rendered frame, no late staging after disposal, and no extra shader per tile', async () => {
  const clock = new Map();
  let token = 0;
  const previous = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame];
  globalThis.requestAnimationFrame = (f) => {
    clock.set(++token, f);
    return token;
  };
  globalThis.cancelAnimationFrame = (id) => clock.delete(id);
  const frame = async () => {
    const pending = [...clock.values()];
    clock.clear();
    for (const f of pending) f(performance.now());
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  try {
    for (const exit of ['complete', 'compile', 'staged']) {
      const scene = new Scene(),
        root = new Group(),
        camera = new PerspectiveCamera();
      scene.add(root);
      root.userData.detail = { expected: 1, uploaded: 1, failures: 0 };
      let compiled = 0,
        released = 0,
        materialDisposed = 0,
        resolveCompile;
      const wrapper = {
        scene,
        camera,
        invalidate: () => {},
        gl: {
          info: { render: { frame: 0 } },
          compileAsync: (mesh) => {
            compiled++;
            mesh.material.addEventListener('dispose', () => materialDisposed++);
            if (exit === 'compile')
              return new Promise((resolve) => {
                resolveCompile = resolve;
              });
            return Promise.resolve();
          },
        },
      };
      const stop = streamCloseRiver(root, wrapper, {}, createRiverCuller());
      await frame();
      assert.equal(compiled, 1);
      const state = root.userData.closeDetail;
      if (exit !== 'compile')
        for (let i = 0; i < closeTiles.length; i++) {
          await frame();
          const staged = scene.children.filter((obj) => obj instanceof Mesh);
          assert.equal(staged.length, 1);
          const [tile] = staged;
          tile.geometry.addEventListener('dispose', () => released++);
          if (exit === 'staged') break;
          wrapper.gl.info.render.frame++;
          tile.onBeforeRender(wrapper.gl, scene, camera);
          tile.onAfterRender(wrapper.gl, scene, camera);
          assert.equal(state.uploaded, i + 1);
          assert.equal(state.tiles[i].frame, i + 1);
          assert.equal(root.children[i], tile);
        }
      if (exit === 'complete') {
        assert.equal(state.uploaded, state.expected);
        assert.ok(state.bytes > 0 && state.completed >= state.started);
      }
      stop();
      resolveCompile?.();
      await frame();
      await frame();
      assert.equal(clock.size, 0);
      assert.equal(root.children.length, 0);
      assert.deepEqual(scene.children, [root]);
      assert.equal(state.active, false);
      assert.equal(state.bytes, 0);
      assert.equal(released, exit === 'compile' ? 0 : state.disposed);
      assert.equal(materialDisposed, 1);
      assert.equal(compiled, 1);
    }
  } finally {
    for (const [i, name] of ['requestAnimationFrame', 'cancelAnimationFrame'].entries()) {
      if (previous[i]) globalThis[name] = previous[i];
      else delete globalThis[name];
    }
  }
});
