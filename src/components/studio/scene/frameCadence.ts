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
    return Math.max(.4, Math.min(cap, Math.sqrt((phone ? 400_000 : 800_000) / pixels)) * scale);
  };
}

export function refineDensity(previous: number, resting: number) {
  for (const step of [.75, 1, 1.5]) {
    if (step > previous && step < resting) return step;
  }
  return resting;
}

export function gestureWindow() {
  const pointers = new Set<number>();
  let tail = 0;
  let moving = false;
  return {
    input(type: string, id: number, scene: boolean) {
      if (type === 'pointerdown') pointers.add(id);
      if (type === 'pointerup' || type === 'pointercancel') pointers.delete(id);
      if (type === 'blur') pointers.clear();
      if (type === 'pointermove' && !pointers.has(id)) return;
      if (scene && (type === 'pointerdown' || type === 'wheel' || type === 'pointermove' || type === 'office:motion')) moving = true;
      tail = .18;
    },
    advance(delta: number, changed: boolean) {
      if (changed) {
        moving = true;
        tail = .18;
      } else if (!pointers.size) {
        tail = Math.max(0, tail - delta);
        if (!tail) {
          moving = false;
        }
      }
    },
    get busy() { return pointers.size > 0 || tail > 0; },
    get settling() { return !pointers.size && tail > 0; },
    get moving() { return moving; },
  };
}
