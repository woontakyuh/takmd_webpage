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
  let samples = 0;
  let slow = 0;
  let scale = 1;
  return (delta: number, pixels: number, dpr: number) => {
    if (delta > (phone ? .033 : .020)) slow++;
    if (++samples === 12) {
      if (slow >= 3) scale = Math.max(.75, scale - .125);
      samples = slow = 0;
    }
    return Math.min(dpr, Math.sqrt((phone ? 400_000 : 1_600_000) / pixels)) * scale;
  };
}
