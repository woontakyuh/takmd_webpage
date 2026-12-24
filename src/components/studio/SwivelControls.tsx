import { useEffect, useSyncExternalStore } from 'react';
import type { Swivel } from './scene/eamesSwivel';
import { typing } from './scene/cameraKeyboard';

export function SwivelControls({ chair }: { chair: Swivel }) {
  const facing = useSyncExternalStore(chair.subscribe, chair.facing);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || typing(e.target)) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      if (!e.repeat) chair.request(e.key === 'ArrowLeft' ? 'room' : 'river', performance.now());
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [chair]);
  return <div className="han-optics swivel-controls" role="group" aria-label="Swivel chair">
    {(['room', 'river'] as const).map(face =>
      <button key={face} type="button" aria-pressed={facing === face}
        aria-keyshortcuts={face === 'room' ? 'ArrowLeft' : 'ArrowRight'}
        onClick={() => chair.request(face, performance.now())}>Face the {face}</button>)}
  </div>;
}
