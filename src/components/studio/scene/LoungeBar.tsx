import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, Raycaster, Vector2, type Group, type Object3D } from 'three';
import { useSceneInspection, type SceneInspection } from './SceneInspection';
import { useSceneAction } from './useSceneAction';
import { beginSceneTap, type SceneTap } from './sceneTap';
import { useRenderTier } from './Device';
import { barView, plan } from './officePlan';
import { bottleRack } from './loungeFinish';
import bottles from './loungeBottles.json';
import { CrystalPair, Vitrine, type VitrineMotion } from './LoungeFixtures';
import { doorStep } from './vitrineMotion';
import './loungeBar.css';

const Detail = lazy(() => import('./LoungeBottleDetail'));
const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];
const slots = bottles.map((_, i) =>
  [i === 0 ? -.073 : i % 2 ? -.082 : .082, 1.292 - Math.ceil(i / 2) * .398, 0] as const);

type Model = ReturnType<typeof bottleRack>['models'][number];
function Bottle({ model, index, ready, choose }: {
  model: Model; index: number; ready: boolean; choose: (index: number) => void;
}) {
  const { handlers } = useSceneAction({ disabled: !ready, onActivate: () => choose(index) });
  const b = bottles[index];
  return <mesh name={b.name} geometry={model.geometry} material={model.material} userData={{ slot: index }}
    position={slots[index]} rotation-y={.14} scale={[b.radius, b.height, b.radius]} {...(ready ? handlers : {})} />;
}

export function LoungeBar({ power, reducedMotion }: { power: number; reducedMotion: boolean }) {
  const { inspection, setInspection } = useSceneInspection();
  const active = inspection?.id === 'lounge-bar';
  const phone = useThree(s => s.size.width < 760);
  const scene = useThree(s => s.scene);
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);
  const canvas = useThree(s => s.gl.domElement);
  const low = useRenderTier() === 'low';
  const [phase, setPhase] = useState<'approach' | 'opening' | 'open' | 'closing'>('approach');
  const ready = active && phase === 'open';
  const [selected, select] = useState(-1);
  const closeButton = useRef<HTMLButtonElement>(null);
  const rack = useRef<Group>(null);
  const door = useRef<VitrineMotion>(null);
  const previous = useRef<SceneInspection | null>(null);
  const openBar = useCallback(() => {
    if (active) return;
    previous.current = inspection;
    setPhase('approach');
    setInspection({ id: 'lounge-bar', collection: true, ...barView(phone),
      onArrive: () => setPhase(p => p === 'approach' ? 'opening' : p) });
  }, [active, inspection, phone, setInspection]);
  const close = useCallback(() => { select(-1); setPhase('closing'); }, []);
  useEffect(() => {
    if (!inspection?.seat && inspection?.id !== 'window') return;
    canvas.addEventListener('office:seated-bar', openBar);
    return () => canvas.removeEventListener('office:seated-bar', openBar);
  }, [canvas, inspection, openBar]);
  const cabinet = useSceneAction({ disabled: active, onActivate: openBar });
  const contents = useSceneAction({ disabled: active, onActivate: openBar });
  const choose = (i: number) => select(prev => prev === i ? -1 : i);
  const drinks = useMemo(() => bottleRack(low), [low]);
  useEffect(() => () => drinks.dispose(), [drinks]);
  useEffect(() => {
    if (!active) { select(-1); return; }
    return drinks.loadPrints(invalidate);
  }, [active, drinks, invalidate]);

  useEffect(() => {
    if (!active) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    };
    // A tap off the bottles must not activate the stereo or guitar behind the dialog.
    const ray = new Raycaster(), pointer = new Vector2();
    let tap: SceneTap | null = null;
    const press = (e: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect();
      pointer.set((e.clientX - bounds.left) * 2 / bounds.width - 1, 1 - (e.clientY - bounds.top) * 2 / bounds.height);
      ray.setFromCamera(pointer, camera);
      if (ready && rack.current && ray.intersectObject(rack.current, true).length) return;
      e.stopImmediatePropagation();
      tap = beginSceneTap(canvas, window, e, () => { tap = null; });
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
  }, [active, ready, selected, close, camera, canvas]);

  const travel = useRef({ pulls: bottles.map(() => 0), progress: 0, dirty: true });
  useLayoutEffect(() => {
    travel.current.dirty = true;
    invalidate();
    return () => { delete scene.userData.barMoving; };
  }, [selected, active, phase, power, drinks, invalidate, scene]);
  useFrame((state, dt) => {
    const f = travel.current;
    if (!rack.current || !f.dirty) return;
    const opening = active && (phase === 'opening' || ready);
    f.progress = doorStep(f.progress, opening, Math.min(dt, .08), reducedMotion);
    const amount = MathUtils.smoothstep(f.progress, 0, 1);
    door.current?.update(amount, power);
    let moving = f.progress !== Number(opening);
    drinks.models.forEach(({ material }, i) => {
      const target = Number(ready && selected === i);
      const value = reducedMotion ? target : MathUtils.damp(f.pulls[i], target, 16, Math.min(dt, .08));
      const pull = f.pulls[i] = Math.abs(value - target) < .0025 ? target : value;
      moving ||= pull !== target;
      const [x,y,z] = slots[i];
      rack.current!.children[i].position.set(x, y, z + pull * .103);
      material.color.setScalar(.9 + power * .34 + pull * .16 + amount * .085);
    });
    scene.userData.barMoving = rack.current.userData.animating = f.dirty = moving;
    if (moving) state.invalidate();
    else if (active && phase === 'opening') setPhase('open');
    else if (active && phase === 'closing') setInspection(previous.current);
  });
  return (
    <group name="Lounge cabinet" position={plan.barCenter} rotation-y={Math.PI} userData={{ barStage: true }}>
      <group name="Glass vitrine" {...cabinet.handlers}>
        <Vitrine motion={door} />
        <CrystalPair />
      </group>
      <group ref={rack} name="Seven bottles" {...(active ? {} : contents.handlers)}>
        {drinks.models.map((model, i) =>
          <Bottle key={bottles[i].name} model={model} index={i} ready={ready} choose={choose} />)}
      </group>
      {!inspection && <Html center style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Open drinks cabinet" onClick={openBar} />
      </Html>}
      {ready && <Html fullscreen calculatePosition={centre} zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}>
        <section className="bar-catalog" role="dialog" aria-label="Whisky Cabinet" onPointerDown={e => e.stopPropagation()}
          onKeyDown={e => {
            if (e.key !== 'Tab') return;
            const buttons = e.currentTarget.querySelectorAll('button');
            const last = buttons[buttons.length - 1];
            if (e.target === (e.shiftKey ? buttons[0] : last)) {
              e.preventDefault();
              (e.shiftKey ? last : buttons[0]).focus();
            }
          }}>
          <header>
            <h2>Whisky Cabinet</h2>
            {selected >= 0 && <button type="button" onClick={() => {
              select(-1);
              closeButton.current?.focus({ preventScroll: true });
            }}>Back</button>}
            <button type="button" ref={closeButton} autoFocus aria-label="Close cabinet" onClick={close}>Close ×</button>
          </header>
          {selected < 0 && <p>Tap a bottle for tasting notes.</p>}
          <nav aria-label="Choose a bottle">
            {bottles.map((b, i) => <button type="button" key={b.name} aria-pressed={selected === i}
              onClick={() => choose(i)}>{b.name}</button>)}
          </nav>
          {selected >= 0 && <Suspense fallback={<p>Reading label…</p>}>
            <Detail key={selected} index={selected} />
          </Suspense>}
        </section>
      </Html>}
    </group>
  );
}
