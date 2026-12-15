import { Box3, Frustum, Matrix4 } from 'three';
import type { Camera, Object3D, Scene } from 'three';
import type { BlindLift } from '../types';
import type { RenderTier } from './renderTier';
import { ROOM } from './config';

const { leftX, window: opening } = ROOM.architecture;
const paneZ = -ROOM.architecture.farZ;
const sill = opening.bottom + .055 / 2;
const lintel = opening.top - .055 / 2;
const jamb = .045 / 2;
const closed = opening.bottom - .01;
const travel = opening.top - opening.bottom - .06;

export function riverVisibility(scene: Scene) {
  let diorama: Object3D | undefined;
  const frustum = new Frustum();
  const projection = new Matrix4();
  const pane = new Box3();
  return (camera: Camera, lift: BlindLift) => {
    if (!scene.visible) return false;
    if (diorama?.parent !== scene) diorama = scene.children.find(child => child.name === 'Banpo diorama');
    if (!diorama?.visible || !diorama.children.length) return false;
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let side = 0; side < 2; side++) {
      const top = Math.min(lintel, closed + travel * lift[side]);
      if (top <= sill) continue;
      const edge = side === 0 ? leftX : 0;
      pane.min.set(edge + jamb, sill, paneZ);
      pane.max.set(edge - leftX - jamb, top, paneZ);
      if (camera.matrixWorld.elements[14] > paneZ + .07 && frustum.intersectsBox(pane)) return true;
      const sideEdge = side === 0 ? paneZ : 0;
      pane.min.set(-leftX, sill, sideEdge + jamb);
      pane.max.set(-leftX, top, sideEdge - paneZ - jamb);
      if (camera.matrixWorld.elements[12] < -leftX && frustum.intersectsBox(pane)) return true;
    }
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
