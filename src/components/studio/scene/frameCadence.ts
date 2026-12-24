// A wake may arrive during advance() itself, for example from a turning page.
export function demandFrames(draw: (delta: number, intervalMs: number) => void, clock: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>) {
  let request: number | null = null;
  let previous: number | null = null;
  let remaining = 0;
  function wake(seconds = 0) {
    remaining = Math.max(remaining, seconds);
    request ??= clock.requestAnimationFrame(tick);
  }
  function tick(now: number) {
    request = null;
    const intervalMs = previous === null ? 0 : now - previous;
    const delta = previous === null ? 1 / 60 : Math.min(intervalMs / 1000, 0.05);
    previous = now;
    remaining -= delta;
    draw(delta, intervalMs);
    if (remaining > 0) wake();
    if (request === null) previous = null;
  }
  function stop() {
    if (request !== null) clock.cancelAnimationFrame(request);
    request = null;
    previous = null;
    remaining = 0;
  }
  return { wake, stop };
}

export function motionBudget(phone: boolean) {
  let slow = 0, samples = 0, fastWindows = 0;
  let scale = 1;
  return (delta: number, pixels: number, cap: number) => {
    if (delta > 0) {
      if (delta > .018) slow++;
      if (++samples === 12) {
        fastWindows = slow === 0 ? fastWindows + 1 : 0;
        if (slow >= 3) scale = Math.max(.67, scale - .16);
        if (fastWindows === 4) {
          scale = Math.min(1, scale + .16);
          fastWindows = 0;
        }
        samples = slow = 0;
      }
    }
    const floor = Math.max(1, Math.min(1.25, cap));
    return Math.max(floor, Math.min(cap, Math.sqrt((phone ? 800_000 : 2_000_000) / pixels)) * scale);
  };
}

// The camera's animation delta is clamped for physics. Resolution restoration must use wall time,
// including skipped GPU frames and a finger that is still touching the screen without moving.
export function gestureWindow(now = () => performance.now()) {
  const pointers = new Set<number>();
  let movedWhileHeld = false;
  let motionUntil = 0;
  let busyUntil = 0;
  function moved() {
    motionUntil = busyUntil = now() + 180;
  }
  return {
    input(type: string, id: number, scene: boolean) {
      if (type === 'pointerdown' && scene) pointers.add(id);
      if (type === 'pointerup' || type === 'pointercancel') pointers.delete(id);
      if (type === 'blur') pointers.clear();
      if (!pointers.size) movedWhileHeld = false;
      if (type === 'pointermove' && !pointers.has(id)) return;
      if (scene && (type === 'pointerdown' || type === 'wheel' || type === 'pointermove' || type === 'office:motion')) moved();
      else busyUntil = now() + 180;
    },
    advance(changed: boolean) {
      movedWhileHeld = changed && pointers.size > 0;
      if (changed) moved();
    },
    // When a software GPU fence takes longer than the motion timeout,
    // confirm that the held pose has actually settled before switching LOD.
    get movedWhileHeld() { return movedWhileHeld; },
    get held() { return pointers.size > 0; },
    get busy() { return now() < busyUntil; },
    get moving() { return now() < motionUntil; },
  };
}
