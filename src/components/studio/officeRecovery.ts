import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { claimOfficeRetry, clearOfficeRetry } from './officeBoot';

type SceneState = {
  readonly phase: 'opening' | 'ready' | 'lost' | 'failed';
  readonly canvas: number;
  readonly scene: number;
  readonly attempts: number;
};

export const openingOffice: SceneState = { phase: 'opening', canvas: 0, scene: 0, attempts: 0 };

type Signal = 'drawn' | 'lost' | 'restored' | 'timeout' | 'error';

export function recoverOffice(state: SceneState, generation: number, signal: Signal): SceneState {
  if (generation !== state.scene || state.phase === 'failed') return state;
  if (signal === 'drawn') return state.phase === 'opening' ? { ...state, phase: 'ready', attempts: 0 } : state;
  if (signal === 'lost') return state.phase === 'lost' ? state : { ...state, phase: 'lost' };
  if (signal === 'restored' && state.phase !== 'lost') return state;
  if (signal === 'timeout' && state.phase === 'ready') return state;
  if (state.phase === 'lost' || (state.phase === 'opening' && state.attempts > 0)) {
    if (state.attempts < 2) {
      return {
        phase: 'opening', scene: state.scene + 1, attempts: state.attempts + 1,
        canvas: signal === 'restored' ? state.canvas : state.canvas + 1,
      };
    }
  }
  return { ...state, phase: 'failed' };
}

export function useOfficeRecovery(mounted: boolean) {
  const [state, setState] = useState(openingOffice);
  const current = useRef(openingOffice);
  const { scene, phase } = state;
  const signal = useCallback((event: Signal) => {
    const from = current.current;
    const next = recoverOffice(from, scene, event);
    if (next === from) return;
    current.current = next;
    if (next.phase === 'ready') clearOfficeRetry(window);
    if (next.phase === 'failed' && from.phase === 'opening' && !from.attempts && claimOfficeRetry(window)) {
      window.location.reload();
      return;
    }
    setState(next);
  }, [scene]);
  const onRoomReady = useCallback(() => signal('drawn'), [signal]);
  const onSceneError = useCallback(() => signal('error'), [signal]);
  const onContextLost = useCallback((event: Event) => {
    event.preventDefault();
    // The browser can present an empty drawing buffer immediately after dispatch.
    flushSync(() => signal('lost'));
  }, [signal]);
  const onContextRestored = useCallback(() => signal('restored'), [signal]);

  useLayoutEffect(() => {
    if (phase !== 'lost') return;
    const timer = window.setTimeout(() => signal('timeout'), 2500);
    return () => window.clearTimeout(timer);
  }, [phase, signal]);
  useEffect(() => {
    if (!mounted || phase !== 'opening') return;
    let timeout: number;
    const watch = () => {
      window.clearTimeout(timeout);
      if (!document.hidden) timeout = window.setTimeout(() => {
        // Slow shader translation is progress, not a failed start. Reloading would begin it again.
        if (document.documentElement.dataset.officeCompiling) return watch();
        if (current.current === state) signal('timeout');
      }, 60000);
    };
    watch();
    document.addEventListener('visibilitychange', watch);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', watch);
    };
  }, [mounted, phase, signal, state]);

  return { state, onRoomReady, onSceneError, onContextLost, onContextRestored };
}
