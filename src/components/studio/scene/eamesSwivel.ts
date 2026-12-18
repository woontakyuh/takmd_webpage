import { MathUtils, type Vector3 } from 'three';
import { plan } from './officePlan';

export const riverYaw = MathUtils.degToRad(-140);
export const eyeSetback = .15;
export type Facing = 'room' | 'river';

// Only the chair carries the eye around the column. Looking to the side
// rotates the line of sight about the eye, never the seat or the base.
export function seatedView(eye: Vector3, target: Vector3, yaw: number, look: number) {
  const [x, y, z] = plan.guest.center;
  const axis = plan.guest.yaw + yaw;
  eye.set(x - eyeSetback * Math.sin(axis), y + 1, z - eyeSetback * Math.cos(axis));
  target.set(eye.x + Math.sin(axis + look), eye.y - .025 - .126 * yaw / riverYaw, eye.z + Math.cos(axis + look));
}

export function createSwivel() {
  let yaw = 0, look = 0, tilt = 0;
  let seated = false, requested: Facing | null = null;
  let motion: { start: number; duration: number; from: number; to: number; head: number; tilt: number } | null = null;
  const listeners = new Set<() => void>();
  const facing = () => yaw < riverYaw / 2 ? 'river' : 'room';
  const notify = () => listeners.forEach(listener => listener());

  function turn(to: Facing, start: number, duration = 1400) {
    motion = { start, duration, from: yaw, to: to === 'room' ? 0 : riverYaw, head: look, tilt };
    notify();
  }
  return {
    facing,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    get yaw() { return yaw; },
    get look() { return look; },
    get tilt() { return tilt; },
    get arrived() { return seated; },
    get moving() { return !!motion; },
    arrive(now: number) {
      if (seated) return;
      seated = true;
      turn(requested ?? 'river', now + (requested ? 0 : 600));
    },
    request(direction: Facing, now: number) {
      requested = direction;
      if (seated) turn(direction, now);
    },
    drag(delta: number, dy: number) {
      motion = null;
      tilt = MathUtils.clamp(tilt + dy, -.36, .22);
      look = MathUtils.clamp(look + delta, -Math.PI * .435, Math.PI * .435);
    },
    stand(now: number) {
      seated = false;
      turn('room', now, 560);
    },
    advance(now: number, reduced: boolean) {
      if (!motion) return;
      const before = facing();
      const t = reduced ? 1 : MathUtils.smoothstep(now - motion.start, 0, motion.duration);
      yaw = MathUtils.lerp(motion.from, motion.to, t);
      look = motion.head * (1 - t);
      tilt = motion.tilt * (1 - t);
      if (t === 1) motion = null;
      if (before !== facing()) notify();
    },
  };
}
export type Swivel = ReturnType<typeof createSwivel>;
