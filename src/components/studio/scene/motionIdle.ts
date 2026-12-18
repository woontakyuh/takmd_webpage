import { useEffect, useState } from 'react';

export function detailQueue(clock: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>) {
  const pending = new Set<() => void>();
  let frame: number | null = null;
  let moving = false;
  const holds = new Set<() => void>();
  const busy = () => moving || holds.size > 0;

  function schedule() {
    if (!busy() && pending.size && frame === null) frame = clock.requestAnimationFrame(next);
  }

  function next() {
    frame = null;
    if (busy()) return;
    const work = pending.values().next().value;
    if (!work) return;
    pending.delete(work);
    try { work(); } finally { schedule(); }
  }

  function cancelFrame() {
    if (frame !== null) clock.cancelAnimationFrame(frame);
    frame = null;
  }

  return {
    get moving() { return busy(); },
    get held() { return holds.size > 0; },
    // A captured control can outlive camera motion. Only resume deferred
    // uploads once all pointers and the camera have settled.
    hold() {
      const release = () => {
        if (holds.delete(release)) schedule();
      };
      holds.add(release);
      cancelFrame();
      return release;
    },
    motion(value: boolean) {
      if (moving === value) return;
      moving = value;
      if (moving) cancelFrame();
      else schedule();
    },
    enqueue(work: () => void) {
      const task = () => work();
      pending.add(task);
      schedule();
      return () => {
        pending.delete(task);
        if (!pending.size) cancelFrame();
      };
    },
  };
}

const queue = detailQueue({
  requestAnimationFrame: task => requestAnimationFrame(task),
  cancelAnimationFrame: id => cancelAnimationFrame(id),
});

export const setCameraMotion = queue.motion;
export const cameraMoving = () => queue.moving;
export const whenMotionIdle = queue.enqueue;
export const holdSceneDetails = queue.hold;
export const sceneDetailsHeld = () => queue.held;

export function useIdleDetail(requested: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (requested) return whenMotionIdle(() => setReady(true));
    setReady(false);
  }, [requested]);
  return requested && ready;
}
