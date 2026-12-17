import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, Scene, Vector4, type WebGLRenderer } from 'three';
import { deskTravelPass } from './deskTravelPass';

test('a fixed view reuses both depth and color, and never holds on to a moving camera', () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera();
  const desk = new Group(),
    top = new Mesh(),
    chair = new Mesh(),
    light = new PointLight(),
    hidden = new Mesh();
  desk.userData.deskStage = true;
  hidden.visible = false;
  scene.background = new Color('white');
  scene.add(chair, desk, hidden);
  desk.add(top, light);
  const calls: string[] = [];
  let fail = false,
    freed = 0;
  const noop = () => {};
  const gl = {
    COLOR_BUFFER_BIT: 1,
    DEPTH_BUFFER_BIT: 2,
    FRAMEBUFFER_COMPLETE: 3,
    isContextLost: () => false,
    getContextAttributes: () => ({ stencil: true, antialias: false }),
    createFramebuffer: () => ({}),
    createRenderbuffer: () => ({}),
    bindFramebuffer: noop,
    bindRenderbuffer: noop,
    renderbufferStorage: noop,
    framebufferRenderbuffer: noop,
    checkFramebufferStatus: () => 3,
    deleteFramebuffer: () => freed++,
    deleteRenderbuffer: () => freed++,
    blitFramebuffer: (...args: number[]) => assert.equal(args[8], 3),
    flush: noop,
  };
  const renderer = {
    autoClear: true,
    clear: noop,
    getContext: () => gl,
    getScissorTest: () => false,
    getRenderTarget: () => null,
    getViewport: (v: Vector4) => v.set(0, 0, 240, 160),
    getPixelRatio: () => 1,
    render() {
      assert.equal(chair.visible, !top.visible);
      assert.equal(light.visible, true);
      assert.equal(hidden.visible, false);
      assert.equal(this.autoClear, chair.visible);
      calls.push(chair.visible ? 'background' : 'desk');
      if (fail) throw new Error('drawing failed');
    },
  };
  const pass = deskTravelPass(renderer as unknown as WebGLRenderer)!;
  assert.equal(pass.render(scene, camera, false), false);
  assert.equal(pass.render(scene, camera, true), true);
  assert.equal(pass.render(scene, camera, true), true);
  assert.deepEqual(calls, ['background', 'desk', 'desk']);
  camera.position.x++;
  camera.updateMatrixWorld();
  assert.equal(pass.render(scene, camera, true), false);
  assert.equal(pass.render(scene, camera, true), true);
  assert.deepEqual(calls.slice(3), ['background', 'desk']);
  const glass = new Mesh(undefined, new MeshBasicMaterial({ transparent: true }));
  scene.add(glass);
  desk.userData.playbackStage = true;
  const draw = renderer.render;
  renderer.render = () => {
    assert.equal(glass.visible, top.visible);
    draw.call(renderer);
  };
  const before = calls.length;
  assert.ok(pass.render(scene, camera, 'ambient'));
  assert.ok(pass.render(scene, camera, 'ambient'));
  pass.invalidate();
  assert.ok(pass.render(scene, camera, 'ambient'));
  assert.deepEqual(calls.slice(before), ['background', 'desk', 'desk', 'background', 'desk']);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  assert.equal(pass.render(scene, camera, 'ambient'), false);
  renderer.render = draw;
  fail = true;
  assert.throws(() => pass.render(scene, camera, true), /drawing failed/);
  assert.ok(chair.visible && top.visible && renderer.autoClear && scene.background);
  pass.dispose();
  assert.equal(freed, 3);
});

test('incompatible depth formats use the normal room pass', () => {
  const gl = { blitFramebuffer() {}, getContextAttributes: () => ({ stencil: false }) };
  assert.equal(deskTravelPass({ getContext: () => gl } as unknown as WebGLRenderer), null);
});
