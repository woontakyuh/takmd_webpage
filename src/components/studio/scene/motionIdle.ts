import { useEffect, useState } from 'react';

export function detailQueue(clock: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'>) {
  const pending = new Set<() => void>();
  let frame: number | null = null;
  let moving = false;

  function schedule() {
    if (!moving && pending.size && frame === null) frame = clock.requestAnimationFrame(next);
  }

  function next() {
    frame = null;
    if (moving) return;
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
    get moving() { return moving; },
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

export function useIdleDetail(requested: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (requested) return whenMotionIdle(() => setReady(true));
    setReady(false);
  }, [requested]);
  return requested && ready;
}
