import { Matrix4, Mesh, Vector4 } from 'three';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

// Reuse the fixed room's color and depth on a software rasterizer. Desk,
// cabinet and ambient animation each have a different live layer. Never reuse
// an image across modes or read any pixels back to the CPU.
export function deskTravelPass(renderer: WebGLRenderer) {
  const context = renderer.getContext();
  if (
    !('blitFramebuffer' in context) ||
    !context.getContextAttributes()?.stencil ||
    context.getContextAttributes()?.antialias
  )
    return null;
  const gl: WebGL2RenderingContext = context;

  const viewport = new Vector4(),
    view = new Matrix4(),
    last = new Matrix4();
  const hidden: Mesh[] = [];
  type Surface = { buffer: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer };
  let still: Surface | null = null;
  let stage: 'deskStage' | 'barStage' | 'playbackStage' = 'deskStage';
  let cachedWidth = 0, cachedHeight = 0;
  let width = 0,
    height = 0,
    cached = false;
  const invalidate = () => {
    cached = false;
  };
  function dispose() {
    if (still) {
      gl.deleteFramebuffer(still.buffer);
      gl.deleteRenderbuffer(still.color);
      gl.deleteRenderbuffer(still.depth);
    }
    still = null;
    invalidate();
  }
  function allocate() {
    const buffer = gl.createFramebuffer(),
      color = gl.createRenderbuffer(),
      depth = gl.createRenderbuffer();
    if (buffer && color && depth) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, depth);
      const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (complete) return { buffer, color, depth };
    }
    gl.deleteFramebuffer(buffer);
    gl.deleteRenderbuffer(color);
    gl.deleteRenderbuffer(depth);
    return null;
  }
  // A stencil-enabled drawing buffer gives the same packed depth format as
  // the cache. Rendering stays on the original canvas throughout the lift.
  function copy(buffer: WebGLFramebuffer, binding: number, w: number, h: number) {
    gl.bindFramebuffer(binding, buffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(binding, null);
  }
  function prepare(w: number, h: number) {
    // The warmed stationary surface also fits every smaller desk viewport.
    // Preserve its allocation across play, pause and desk movement.
    if (still && (w > width || h > height)) dispose();
    if (!still) {
      width = gl.drawingBufferWidth || w;
      height = gl.drawingBufferHeight || h;
      still = allocate();
    }
  }

  // Do not hide lights or change the material program while filtering meshes.
  function partition(node: Object3D, foreground: boolean, parentLive = false) {
    if (!node.visible) return;
    let live = parentLive || node.userData[stage] === true;
    if (stage === 'playbackStage' && node instanceof Mesh) {
      // Glass and light decals must composite over the changing geometry.
      const m = node.material;
      live ||= Array.isArray(m) ? m.some(item => item.transparent) : m.transparent;
    }
    if (node instanceof Mesh && live !== foreground) {
      node.visible = false;
      hidden.push(node);
      return;
    }
    for (const child of node.children) partition(child, foreground, live);
  }
  function restore() {
    for (const mesh of hidden) mesh.visible = true;
    hidden.length = 0;
  }
  function render(scene: Scene, camera: Camera, active: boolean | 'ambient' | 'bar') {
    const next = active === 'ambient' ? 'playbackStage' : active === 'bar' ? 'barStage' : 'deskStage';
    if (stage !== next) {
      stage = next;
      invalidate();
    }
    if (!active || renderer.getRenderTarget() || renderer.getScissorTest() || gl.isContextLost()) {
      invalidate();
      return false;
    }
    renderer.getViewport(viewport);
    const w = Math.round(viewport.z * renderer.getPixelRatio()),
      h = Math.round(viewport.w * renderer.getPixelRatio());
    if (w !== cachedWidth || h !== cachedHeight) invalidate();
    prepare(w, h);
    if (!still) return false;
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (cached && view.elements.some((x, i) => Math.abs(x - last.elements[i]) > 1e-6)) {
      invalidate();
      return false;
    }
    const clear = renderer.autoClear,
      background = scene.background;
    try {
      if (!cached) {
        partition(scene, false);
        renderer.render(scene, camera);
        restore();
        copy(still.buffer, gl.DRAW_FRAMEBUFFER, w, h);
        last.copy(view);
        cachedWidth = w;
        cachedHeight = h;
        cached = true;
      } else {
        // Clear the browser-owned drawing buffer before the copy. A lazy
        // first-draw clear would erase the newly restored room.
        renderer.clear();
        copy(still.buffer, gl.READ_FRAMEBUFFER, w, h);
      }
      // Submit the room copy before SwiftShader builds the foreground routines.
      gl.flush();
      partition(scene, true);
      scene.background = null;
      renderer.autoClear = false;
      renderer.render(scene, camera);
      gl.flush();
      return true;
    } catch (error) {
      invalidate();
      throw error;
    } finally {
      restore();
      renderer.autoClear = clear;
      scene.background = background;
    }
  }
  return { render, invalidate, dispose };
}
