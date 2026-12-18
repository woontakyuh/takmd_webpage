import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { MathUtils, type Group } from 'three';

export function CellarDoor({
  open,
  reducedMotion,
  angle,
  position,
  children,
}: {
  open: boolean;
  reducedMotion: boolean;
  angle: number;
  position: [number, number, number];
  children: ReactNode;
}) {
  const hinge = useRef<Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    invalidate();
  }, [open, invalidate]);
  useFrame((state, dt) => {
    const group = hinge.current!;
    const end = open ? angle : 0;
    if (group.rotation.y === end) return;
    const next = reducedMotion ? end : MathUtils.damp(group.rotation.y, end, 8, Math.min(dt, 0.08));
    const moving = Math.abs(next - end) > 0.002;
    group.rotation.y = moving ? next : end;
    group.userData.animating = moving;
    if (moving) state.invalidate();
  });
  return (
    <group ref={hinge} name="Glass hinge" position={position}>
      {children}
    </group>
  );
}
