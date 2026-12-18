// The WebGL renderer submits work asynchronously. Poll outside the scene's
// demand loop so even a completely still room can finish the hand-off.
export function afterOfficeFrame(gl: WebGLRenderingContext | WebGL2RenderingContext, ready: () => void,
  frames: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> = window) {
  let frame = 0;
  let sync: WebGLSync | null = null;
  const gpu = 'fenceSync' in gl ? gl : null;
  const release = () => {
    if (sync) gpu?.deleteSync(sync);
    sync = null;
  };
  const check = () => {
    if (gl.isContextLost()) {
      release();
      return;
    }
    if (gpu && sync) {
      const result = gpu.clientWaitSync(sync, 0, 0);
      if (result === gpu.TIMEOUT_EXPIRED) {
        frame = frames.requestAnimationFrame(check);
        return;
      }
      release();
      if (result === gpu.WAIT_FAILED) gl.finish();
    }
    if (!gl.isContextLost()) ready();
  };
  if (gpu) sync = gpu.fenceSync(gpu.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (sync) gl.flush();
  else gl.finish();
  frame = frames.requestAnimationFrame(check);
  return () => {
    frames.cancelAnimationFrame(frame);
    release();
  };
}
