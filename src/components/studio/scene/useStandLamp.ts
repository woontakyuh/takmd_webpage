import { useFrame, useThree } from '@react-three/fiber';
import { useRef, useState } from 'react';
import { useSceneAction } from './useSceneAction';

export function useStandLamp(power: number, apply: (level: number) => void, onToggle?: () => void, gain = 1) {
  const invalidate = useThree(state => state.invalidate);
  // The standalone AJ fixture has no room controller. The linen pair gets
  // its resolved power (including local intent) from the room instead.
  const [local, setLocal] = useState<number | null>(null);
  const target = (local ?? power) * gain;
  const fade = useRef({ level: target, from: target, to: target, start: 0 });
  const action = useSceneAction({ disabled: false, onActivate() {
    if (onToggle) onToggle();
    else setLocal(value => (value ?? power) > 0 ? 0 : power || 1);
    invalidate();
  } });
  useFrame(() => {
    const f = fade.current;
    if (f.to !== target) {
      f.to = target;
      f.from = f.level;
      f.start = performance.now();
    }
    if (f.level === f.to) return;
    const t = Math.min(1, (performance.now() - f.start) / 250);
    f.level = t === 1 ? f.to : f.from + (f.to - f.from) * t * t * (3 - 2 * t);
    apply(f.level);
    if (t < 1) invalidate();
  });
  return action.handlers;
}
