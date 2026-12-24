import { useSceneHover } from './useSceneHover';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { Object3D } from 'three';
import { beginSceneTap, type SceneTap } from './sceneTap';
import { cancelSceneSingleAction, scheduleSceneSingleAction } from './sceneGesture';

export type ActionOptions = {
  readonly hoverOwner?: RefObject<Object3D | null>;
  readonly disabled: boolean;
  readonly onActivate: () => void;
  readonly onHoverChange?: (hovered: boolean) => void;
};
export function useSceneAction({ disabled, onActivate, onHoverChange, hoverOwner }: ActionOptions) {
  const canvas = useThree(state => state.gl.domElement);
  const gesture = useRef<SceneTap | null>(null);
  const mounted = useRef(false);
  const enabled = useRef(!disabled);
  const revision = useRef(0);
  const activate = useRef(onActivate);
  const hover = useSceneHover(disabled, onHoverChange, hoverOwner);
  useLayoutEffect(() => {
    enabled.current = !disabled;
    activate.current = onActivate;
    if (disabled) { revision.current += 1; gesture.current?.cancel(); gesture.current = null; }
  }, [disabled, onActivate]);
  useEffect(() => {
    mounted.current = true;
    return () => { gesture.current?.cancel(); mounted.current = false; };
  }, []);
  return {
    handlers: {
      ...hover,
      onPointerDown: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        gesture.current?.cancel();
        gesture.current = disabled ? null : beginSceneTap(canvas, window, event, () => { gesture.current = null; });
      },
      onPointerCancel: () => { gesture.current?.cancel(); gesture.current = null; },
      onPointerUp: (event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation();
        const start = gesture.current;
        gesture.current = null;
        const accepted = start?.finish(event, event.delta);
        if (disabled || !accepted) return;
        const currentRevision = revision.current;
        scheduleSceneSingleAction(canvas, () => {
          if (mounted.current && enabled.current && currentRevision === revision.current) activate.current();
        });
      },
      onClick: (event: ThreeEvent<MouseEvent>) => event.stopPropagation(),
      onDoubleClick: (event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        cancelSceneSingleAction(canvas);
      },
    },
  };
}

