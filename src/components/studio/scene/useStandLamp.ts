import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { useSceneAction } from './useSceneAction';

// Local intent survives the sun clock. The next explicit whole-room command
// hands control back to the room, even if its numerical power hasn't changed.
export function useStandLamp(power: number, apply: (level: number) => void, command = 0) {
  const invalidate = useThree(state => state.invalidate);
  const fade = useRef({ command, local: false, level: power, from: power, to: power, start: 0 });
  const action = useSceneAction({ disabled: false, onActivate() {
    const f = fade.current;
    f.local = true;
    f.from = f.level;
    f.to = f.to > 0 ? 0 : power || 1;
    f.start = performance.now();
    invalidate();
  } });
  useFrame(() => {
    const f = fade.current;
    if (f.command !== command) {
      f.command = command;
      f.local = false;
    }
    if (!f.local) {
      f.to = power;
      if (f.level === power) return;
      f.level = power;
    } else {
      if (f.level === f.to) return;
      const t = Math.min(1, (performance.now() - f.start) / 250);
      f.level = t === 1 ? f.to : f.from + (f.to - f.from) * t * t * (3 - 2 * t);
      if (t < 1) invalidate();
    }
    apply(f.level);
  });
  return action.handlers;
}
