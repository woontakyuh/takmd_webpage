import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, type Group, type Object3D } from 'three';
import { useSceneInspection, type SceneInspection } from './SceneInspection';
import { useSceneAction } from './useSceneAction';
import { useRenderTier } from './Device';
import { barView, plan } from './officePlan';
import { bottleRack } from './loungeFinish';
import bottles from './loungeBottles.json';
import { CrystalPair, Vitrine } from './LoungeFixtures';
import './loungeBar.css';

const Detail = lazy(() => import('./LoungeBottleDetail'));
const title = 'Glass vitrine';
const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];
const slots = bottles.map((_, i) =>
  [i === 0 ? -.073 : i % 2 ? -.082 : .082, 1.292 - Math.ceil(i / 2) * .398, 0] as const);

export function LoungeBar({ power, reducedMotion }: { power: number; reducedMotion: boolean }) {
  const { inspection, setInspection } = useSceneInspection();
  const open = inspection?.id === 'lounge-bar';
  const phone = useThree(s => s.size.width < 760);
  const scene = useThree(s => s.scene);
  const invalidate = useThree(s => s.invalidate);
  const canvas = useThree(s => s.gl.domElement);
  const low = useRenderTier() === 'low';
  const [selected, select] = useState(-1);
  const picked = useRef(-1);
  const rack = useRef<Group>(null);
  const returnSeat = useRef<SceneInspection | null>(null);
  const openBar = useCallback(() => {
    returnSeat.current = inspection?.seat === 'sofa' ? inspection : null;
    setInspection({ id: 'lounge-bar', collection: true, ...barView(phone) });
  }, [inspection, phone, setInspection]);
  const close = useCallback(() => setInspection(returnSeat.current), [setInspection]);
  useEffect(() => {
    if (inspection?.seat !== 'sofa') return;
    canvas.addEventListener('office:seated-bar', openBar);
    return () => canvas.removeEventListener('office:seated-bar', openBar);
  }, [canvas, inspection, openBar]);
  const cabinet = useSceneAction({ disabled: !!inspection && !open, onActivate: open ? close : openBar });
  const choose = (i: number) => select(prev => prev === i ? -1 : i);
  const drinks = useMemo(() => bottleRack(low), [low]);
  const bottle = useSceneAction({
    disabled: !!inspection && !open,
    onActivate: () => {
      if (!open) openBar();
      choose(picked.current);
    },
  });
  useEffect(() => () => drinks.dispose(), [drinks]);
  useEffect(() => {
    if (!open) { select(-1); return; }
    return drinks.loadPrints(invalidate);
  }, [open, drinks, invalidate]);
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (selected !== -1) select(-1);
      else close();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [open, selected, close]);

  const travel = useRef({ pulls: bottles.map(() => 0), dirty: true });
  useLayoutEffect(() => {
    travel.current.dirty = true;
    invalidate();
    return () => { delete scene.userData.barMoving; };
  }, [selected, open, power, drinks, invalidate, scene]);
  useFrame((state, dt) => {
    const f = travel.current;
    if (!rack.current || !f.dirty) return;
    let moving = false;
    const step = (a: number, b: number) => {
      const v = reducedMotion ? b : MathUtils.damp(a, b, 16, Math.min(dt, .08));
      if (Math.abs(v - b) < .0025) return b;
      moving = true;
      return v;
    };
    drinks.models.forEach(({ material }, i) => {
      const pull = f.pulls[i] = step(f.pulls[i], open && selected === i ? 1 : 0);
      const [x,y,z] = slots[i];
      rack.current!.children[i].position.set(x, y, z + pull * .103);
      material.color.setScalar(.9 + power * .34 + pull * .16);
    });
    scene.userData.barMoving = rack.current.userData.animating = f.dirty = moving;
    if (moving) state.invalidate();
  });
  return (
    <group name="Lounge cabinet" position={plan.barCenter} rotation-y={Math.PI} userData={{ barStage: true }}>
      <group name={title} {...cabinet.handlers}>
        <Vitrine power={power} />
        <CrystalPair />
      </group>
      <group ref={rack} name="Seven bottles" {...bottle.handlers}
        onPointerDown={e => { picked.current = e.object.userData.slot; bottle.handlers.onPointerDown(e); }}>
        {drinks.models.map(({ geometry, material }, i) =>
          <mesh key={bottles[i].name} geometry={geometry} material={material} userData={{ slot: i }}
            position={slots[i]} rotation-y={.14} scale={[bottles[i].radius, bottles[i].height, bottles[i].radius]} />)}
      </group>
      {!inspection && <Html center style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Open drinks cabinet" onClick={openBar} />
      </Html>}
      {open && <Html fullscreen calculatePosition={centre} zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}>
        <section className="bar-catalog" aria-label={title} onPointerDown={e => e.stopPropagation()}>
          <header><span>{title} <small> / 07</small></span>
            <button aria-label="Close cabinet" onClick={close}>Close ×</button>
          </header>
          <nav aria-label="Drinks">
            {bottles.map((b, i) => <button type="button" key={b.name} aria-pressed={selected === i}
              onClick={() => choose(i)}>{b.name}</button>)}
          </nav>
          {selected >= 0 && <Suspense fallback={null}>
            <Detail key={selected} index={selected} back={() => select(-1)} />
          </Suspense>}
        </section>
      </Html>}
    </group>
  );
}
