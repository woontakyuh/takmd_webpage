import { useSceneHover } from './useSceneHover';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { MeshStandardMaterial } from 'three';
import { useArrangement } from '../arrangement';
import { scheduleSceneSingleAction } from './sceneGesture';

const CLICK_THRESHOLD = 5;
export const AWARD_INSET_NAME = 'Gold award polished play-button inset';

type Gesture = {
  readonly pointerId: number; readonly x: number; readonly y: number;
  readonly focused: boolean;
};
type Options = {
  readonly focused: boolean; readonly reducedMotion: boolean;
  readonly channelUrl: string; readonly onSelect: () => void;
};

function modified(event: Pick<MouseEvent, 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  return event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
}

export function useAwardInteraction({ focused, reducedMotion, channelUrl, onSelect }: Options) {
  const { editing } = useArrangement();
  const canvas = useThree(state => state.gl.domElement);
  const bodyMaterial = useRef<MeshStandardMaterial>(null);
  const edgeMaterial = useRef<MeshStandardMaterial>(null);
  const gesture = useRef<Gesture | null>(null);
  const lift = useRef(0);
  const hover = useSceneHover(editing);

  useEffect(() => { gesture.current = null; }, [focused]);
  useEffect(() => {
    const cancel = () => { gesture.current = null; };
    const track = (event: PointerEvent) => {
      const start = gesture.current;
      if (start && (event.pointerId !== start.pointerId || modified(event)
        || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CLICK_THRESHOLD)) cancel();
    };
    const key = (event: KeyboardEvent) => { if (modified(event)) cancel(); };
    window.addEventListener('pointerdown', track, true);
    window.addEventListener('pointermove', track, true);
    window.addEventListener('pointerup', cancel);
    window.addEventListener('pointercancel', cancel, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointerdown', track, true);
      window.removeEventListener('pointermove', track, true);
      window.removeEventListener('pointerup', cancel);
      window.removeEventListener('pointercancel', cancel, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', cancel);
    };
  }, []);

  useFrame((_, delta) => {
    lift.current = reducedMotion ? Number(focused) : lift.current + (Number(focused) - lift.current) * (1 - Math.exp(-14 * delta));
    if (bodyMaterial.current) bodyMaterial.current.emissiveIntensity = lift.current * .28;
    if (edgeMaterial.current) edgeMaterial.current.emissiveIntensity = lift.current * .22;
  });

  return {
    bodyMaterial,
    edgeMaterial,
    handlers: {
      ...hover,
      onPointerDown: (event: ThreeEvent<PointerEvent>) => {
        if (editing) return;
        event.stopPropagation();
        gesture.current = event.button !== 0 || !event.isPrimary || modified(event) ? null
          : { pointerId: event.pointerId, x: event.clientX, y: event.clientY, focused };
      },
      onPointerCancel: () => { gesture.current = null; },
      onPointerUp: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        const start = gesture.current;
        gesture.current = null;
        if (editing || !start || start.focused !== focused || event.button !== 0 || !event.isPrimary || modified(event)
          || event.pointerId !== start.pointerId
          || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CLICK_THRESHOLD) return;
        if (!focused) {
          scheduleSceneSingleAction(canvas, onSelect);
        } else {
          scheduleSceneSingleAction(canvas, () => window.open(channelUrl, '_blank', 'noopener,noreferrer'));
        }
      },
      onClick: (event: ThreeEvent<MouseEvent>) => event.stopPropagation(),
    },
  };
}
