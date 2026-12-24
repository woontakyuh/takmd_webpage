import type { Camera, Scene, WebGLRenderer } from 'three';

// Set on the scene while its shaders are being translated. Nothing has been drawn for the current tier yet.
export const shadersPending = (scene: { readonly userData: Record<string, unknown> }) => scene.userData.shadersPending === true;

const POLL_MS = 30;
const DEADLINE_MS = 120_000;

// Rendering right after compileAsync() blocks the page on every program. Through Direct3D that can take many seconds.
// Poll the renderer's whole program list: compileAsync() only follows each material's latest variant and never settles
// if a material is disposed while it waits.
export function compileShaders(gl: WebGLRenderer, scene: Scene, camera: Camera, done: () => void, fail: (error: Error) => void) {
  try {
    gl.compile(scene, camera);
  } catch (error) {
    fail(error instanceof Error ? error : new Error(String(error)));
    return;
  }
  scene.userData.shadersPending = true;
  document.documentElement.dataset.officeCompiling = 'true';
  const deadline = performance.now() + DEADLINE_MS;
  let timer = 0;
  const release = () => {
    if (!timer) return;
    window.clearTimeout(timer);
    timer = 0;
    scene.userData.shadersPending = false;
    delete document.documentElement.dataset.officeCompiling;
  };
  const poll = () => {
    const programs = (gl.info.programs ?? []) as unknown as readonly { isReady(): boolean }[];
    if (gl.getContext().isContextLost()) return release();
    if (!programs.every(program => program.isReady())) {
      // A stuck driver must not send us back to synchronous rendering.
      if (performance.now() >= deadline) {
        release();
        fail(new Error('Office shader preparation timed out'));
        return;
      }
      timer = window.setTimeout(poll, POLL_MS);
      return;
    }
    release();
    done();
  };
  timer = window.setTimeout(poll, 0);
  return release;
}
