import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { useSceneAction } from './useSceneAction';

// Local intent survives the sun clock. The next explicit whole-room command
// hands control back to the room, even if its numerical power hasn't changed.
export function useStandLamp(power: number, apply: (level: number) => void, command = 0, gain = 1) {
  const invalidate = useThree(state => state.invalidate);
  const multiplier = useRef(1);
  const fade = useRef({ command, local: false, level: power, from: power, to: power, start: 0 });
  const action = useSceneAction({ disabled: false, onActivate() {
    const f = fade.current;
    f.local = true;
    f.from = f.level;
    f.to = f.to > 0 ? 0 : power || 1;
    f.start = performance.now();
    invalidate();
  } });
  useFrame((_, delta) => {
    const f = fade.current;
    const previous = f.level;
    const lastGain = multiplier.current;
    if (f.command !== command) {
      f.command = command;
      f.local = false;
    }
    if (!f.local) {
      f.to = power;
      f.level = power;
    } else if (f.level !== f.to) {
      const t = Math.min(1, (performance.now() - f.start) / 250);
      f.level = t === 1 ? f.to : f.from + (f.to - f.from) * t * t * (3 - 2 * t);
      if (t < 1) invalidate();
    }
    // Attenuate the resolved level, including a manually enabled lamp.
    // Playback never changes the user's on/off target or master command.
    if (lastGain !== gain) {
      const step = Math.min(Math.abs(gain - lastGain), delta);
      multiplier.current = lastGain + Math.sign(gain - lastGain) * step;
      if (multiplier.current !== gain) invalidate();
    }
    if (previous !== f.level || lastGain !== multiplier.current) apply(f.level * multiplier.current);
  });
  return action.handlers;
}
