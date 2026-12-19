import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  MathUtils,
  Raycaster,
  Vector2,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three';
import { useSceneInspection, type SceneInspection } from './SceneInspection';
import { beginSceneTap, type SceneTap } from './sceneTap';
import { cellarTextures } from './cellarTextures';
import { chilled, spirits } from './cellarLayout';
import { useRoomReady } from './DeferredAssets';
import { cellarPose, doorStep, doorAngle } from './vitrineMotion';

type Phase = 'approach' | 'opening' | 'ready' | 'closing';

export function useCellar(reducedMotion: boolean) {
  const { inspection, setInspection } = useSceneInspection();
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const [phase, setPhase] = useState<Phase>('approach');
  const [selected, select] = useState(-1);
  const previous = useRef<SceneInspection | null>(null);
  const next = useRef<boolean | null>(null);
  const active = inspection?.cellar;
  const ready = !!active && phase === 'ready';
  const gl = useThree((s) => s.gl);
  const roomReady = useRoomReady();
  const turn = useMemo(() => ({ angle: 0, manual: false }), []);
  const prints = useMemo(() => cellarTextures(gl, invalidate), [gl, invalidate]);
  useEffect(() => prints.start(), [prints]);
  useEffect(() => {
    if (roomReady) return prints.preload();
  }, [roomReady, prints]);
  useLayoutEffect(() => {
    if (selected >= 0) {
      turn.angle = 0;
      turn.manual = false;
    }
    prints.inspect((active === 'wine' ? chilled : spirits)[selected]);
  }, [active, selected, prints, turn]);

  const show = useCallback(
    (cold: boolean) => {
      if (!active) previous.current = inspection;
      const cellar = cold ? 'wine' : 'spirits';
      prints[cellar].load();
      select(-1);
      setPhase('approach');
      setInspection({
        id: cold ? 'wine-cellar' : 'book-spirits',
        cellar,
        collection: true,
        ...cellarPose(cold, aspect),
        onArrive: () => setPhase((p) => (p === 'approach' ? 'opening' : p)),
      });
    },
    [active, aspect, inspection, prints, setInspection],
  );
  const exit = useCallback((destination: boolean | null) => {
    next.current = destination;
    select(-1);
    setPhase('closing');
  }, []);
  const close = useCallback(() => exit(null), [exit]);
  const choose = useCallback((i: number) => select((prev) => (prev === i ? -1 : i)), []);
  useEffect(() => {
    if (!inspection?.seat && inspection?.id !== 'window') return;
    const seated = (e: Event) => show((e as CustomEvent<boolean>).detail);
    canvas.addEventListener('office:seated-cellar', seated);
    return () => canvas.removeEventListener('office:seated-cellar', seated);
  }, [canvas, inspection, show]);

  const progress = useRef(0);
  useLayoutEffect(() => {
    if (!active) {
      progress.current = 0;
      select(-1);
    }
    invalidate();
  }, [active, phase, invalidate]);
  useFrame((state, dt) => {
    if (!active || phase === 'approach' || phase === 'ready') return;
    const opening = phase === 'opening';
    progress.current = doorStep(progress.current, opening, Math.min(0.08, dt), reducedMotion);
    if (progress.current !== Number(opening)) {
      state.invalidate();
      return;
    }
    if (opening) setPhase('ready');
    else if (next.current !== null) show(next.current);
    else setInspection(previous.current);
  });
  useEffect(() => {
    if (!active) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (selected >= 0) select(-1);
      else close();
    };
    const ray = new Raycaster(),
      point = new Vector2();
    let tap: SceneTap | null = null;
    const press = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      point.set((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height);
      ray.setFromCamera(point, camera);
      const rack = scene.getObjectByName(active === 'wine' ? 'Wine rack' : 'Spirit bottles');
      if (ready && rack && ray.intersectObject(rack, false).length) return;
      e.stopImmediatePropagation();
      tap = beginSceneTap(canvas, window, e, () => {
        tap = null;
      });
    };
    const release = (e: PointerEvent) => {
      if (!tap) return;
      e.stopImmediatePropagation();
      if (tap.finish(e)) {
        if (selected >= 0) select(-1);
        else close();
      }
      tap = null;
    };
    window.addEventListener('keydown', escape, true);
    canvas.addEventListener('pointerdown', press, true);
    canvas.addEventListener('pointerup', release, true);
    return () => {
      tap?.cancel();
      window.removeEventListener('keydown', escape, true);
      canvas.removeEventListener('pointerdown', press, true);
      canvas.removeEventListener('pointerup', release, true);
    };
  }, [active, ready, selected, close, camera, canvas, scene]);
  return {
    active,
    ready,
    phase,
    reducedMotion,
    selected,
    show,
    close,
    choose,
    prints,
    turn,
    progress,
    disabled: !!inspection,
    switchSection: () => exit(active !== 'wine'),
  };
}

export type Cellar = ReturnType<typeof useCellar>;

// Only the two pivots and the existing light uniforms move during the reveal.
export function useShelfMotion(cellar: Cellar, cold: boolean, power: number) {
  const ref = useRef<Group>(null);
  const active = cellar.active === (cold ? 'wine' : 'spirits');
  const last = useRef(-1);
  useFrame(() => {
    const amount = active ? MathUtils.smoothstep(cellar.progress.current, 0, 1) : 0;
    const value = power + 0.48 * amount;
    const group = ref.current;
    if (!group || (last.current === value && group.userData.amount === amount)) return;
    last.current = value;
    group.userData.amount = amount;
    group.userData.animating =
      active && (cellar.phase === 'opening' || cellar.phase === 'closing') && amount > 0 && amount < 1;
    group.traverse((o) => {
      if (o.name === 'Glass hinge') o.rotation.y = Math.sign(o.position.x) * doorAngle * amount;
      if (o.name === 'Shelf wash') ((o as Mesh).material as MeshBasicMaterial).color.setScalar(value);
      if (o.name === 'Shelf LED') ((o as Mesh).material as MeshStandardMaterial).emissiveIntensity = value * 2.1;
      if (o.name === 'Wine rack' || o.name === 'Spirit bottles')
        ((o as Mesh).material as MeshStandardMaterial).userData.lamp.value = value;
    });
  });
  return ref;
}
