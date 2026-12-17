import { Box3, Frustum, Matrix4 } from 'three';
import type { Camera, Object3D, Scene } from 'three';
import type { RenderTier } from './renderTier';
import { ROOM } from './config';

const { leftX, window: opening } = ROOM.architecture;
const paneZ = -ROOM.architecture.farZ;
const sill = opening.bottom + .055 / 2;
const lintel = opening.top - .055 / 2;
const jamb = .045 / 2;

export function riverVisibility(scene: Scene) {
  let diorama: Object3D | undefined;
  const frustum = new Frustum();
  const projection = new Matrix4();
  const pane = new Box3();
  return (camera: Camera) => {
    if (!scene.visible) return false;
    if (diorama?.parent !== scene) diorama = scene.children.find(child => child.name === 'Banpo diorama');
    if (!diorama?.visible || !diorama.children.length) return false;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    pane.min.set(leftX + jamb, sill, paneZ);
    pane.max.set(-leftX - jamb, lintel, paneZ);
    if (camera.matrixWorld.elements[14] > paneZ + .07 && frustum.intersectsBox(pane)) return true;
    pane.min.set(-leftX, sill, paneZ + jamb);
    pane.max.set(-leftX, lintel, -paneZ - jamb);
    if (camera.matrixWorld.elements[12] < -leftX && frustum.intersectsBox(pane)) return true;
    return false;
  };
}

type Timer = Pick<Window, 'setTimeout' | 'clearTimeout'> & { performance: Pick<Performance, 'now'> };

export function riverCadence(tier: RenderTier, phone: boolean, wake: () => void, clock: Timer) {
  return animationCadence(tier === 'high' && !phone ? 30 : 15, wake, clock);
}

export function animationCadence(fps: number, wake: () => void, clock: Timer) {
  const period = 1000 / fps;
  let timer: number | null = null;
  let deadline = 0;
  function stop() {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
    deadline = 0;
  }
  function schedule(visible: boolean) {
    if (!visible) return stop();
    if (timer !== null) return;
    const now = clock.performance.now();
    // Use absolute slots so a late animation frame never shifts the whole timeline.
    // Skip missed slots instead of queuing a burst after a stall.
    if (!deadline) deadline = now + period;
    else if (deadline <= now) deadline += (Math.floor((now - deadline) / period) + 1) * period;
    timer = clock.setTimeout(() => {
      timer = null;
      deadline += period;
      wake();
    }, Math.max(0, deadline - now));
  }
  return { schedule, stop, get scheduled() { return timer !== null; } };
}
