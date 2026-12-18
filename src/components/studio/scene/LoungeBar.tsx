import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Group, MathUtils, MeshStandardMaterial, type Object3D } from 'three';
import { useSceneInspection, type SceneInspection } from './SceneInspection';
import { useSceneAction } from './useSceneAction';
import { useRenderTier } from './Device';
import { barView, plan } from './officePlan';
import { bottleRack } from './loungeFinish';
import bottles from './loungeBottles.json';
import { doorPivot, makeCabinet, tumbler } from './loungeCabinet';
import './loungeBar.css';

const Detail = lazy(() => import('./LoungeBottleDetail'));
const title = 'Walnut bar';
const centre = (_: Object3D, __: unknown, size: { width: number; height: number }) =>
  [size.width / 2, size.height / 2] as [number, number];

export function LoungeBar({ power, tint, reducedMotion }: { power: number; tint: string; reducedMotion: boolean }) {
  const { inspection, setInspection } = useSceneInspection();
  const open = inspection?.id === 'lounge-bar';
  const size = useThree((s) => s.size);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const low = useRenderTier() === 'low';
  const phone = size.width < 760;
  const [selected, select] = useState(-1);
  const picked = useRef(-1);
  const pivot = useRef<Group>(null),
    rack = useRef<Group>(null);
  const canvas = useThree((s) => s.gl.domElement);
  const returnSeat = useRef<SceneInspection | null>(null);
  const openBar = useCallback(() => {
    returnSeat.current = inspection?.seat === 'sofa' ? inspection : null;
    setInspection({ id: 'lounge-bar', collection: true, ...barView(phone) });
  }, [inspection, phone, setInspection]);
  useEffect(() => {
    if (inspection?.seat !== 'sofa') return;
    canvas.addEventListener('office:seated-bar', openBar);
    return () => canvas.removeEventListener('office:seated-bar', openBar);
  }, [canvas, inspection, openBar]);
  const cabinet = useSceneAction({ disabled: !!inspection, onActivate: openBar });
  const choose = (i: number) => select((prev) => (prev === i ? -1 : i));
  const drinks = useMemo(() => bottleRack(low), [low]);
  const bottle = useSceneAction({
    disabled: !!inspection && !open,
    onActivate: () => {
      if (!open) openBar();
      else choose(picked.current);
    },
  });
  const model = useMemo(() => {
    const fixed = makeCabinet(false),
      door = makeCabinet(true);
    const wood = new MeshStandardMaterial({ map: drinks.atlas, roughness: .52 });
    return { fixed, door, wood, glass: tumbler() };
  }, [drinks]);
  useEffect(
    () => () => {
      model.fixed.dispose();
      model.door.dispose();
      model.wood.dispose();
      model.glass.dispose();
    },
    [model],
  );
  useEffect(() => () => drinks.dispose(), [drinks]);
  useLayoutEffect(() => {
    drinks.models.forEach(({ material }, i) => {
      material.color.setScalar(.88 + power * .32 + (selected === i ? .14 : 0));
    });
    invalidate();
  }, [drinks, power, selected, invalidate]);
  useEffect(() => {
    if (!open) {
      select(-1);
      return;
    }
    return drinks.loadPrints(invalidate);
  }, [open, drinks, invalidate]);
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (selected !== -1) select(-1);
      else setInspection(returnSeat.current);
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [open, selected, setInspection]);

  const travel = useRef({ leaf: 0, fan: 0, lifts: bottles.map(() => 0), dirty: true });
  useLayoutEffect(() => {
    travel.current.dirty = true;
    scene.userData.barMoving = open || travel.current.leaf > 0;
    invalidate();
    return () => {
      delete scene.userData.barMoving;
    };
  }, [selected, open, phone, drinks, invalidate, scene]);
  useFrame((state, dt) => {
    const r = rack.current,
      door = pivot.current,
      f = travel.current;
    if (!r || !door || !f.dirty) return;
    let moving = false;
    const step = (a: number, b: number, speed: number) => {
      const v = reducedMotion ? b : MathUtils.damp(a, b, speed, Math.min(dt, 0.08));
      if (Math.abs(v - b) < 0.001) return b;
      moving = true;
      return v;
    };
    f.leaf = step(f.leaf, open || (!reducedMotion && f.fan > 0.05) ? 1 : 0, 11);
    f.fan = step(f.fan, open && f.leaf > 0.76 ? 1 : 0, 10);
    const turn = (-f.leaf * Math.PI) / 2;
    door.rotation.y = turn;
    f.lifts.forEach((v, i) => {
      f.lifts[i] = step(v, open && i === selected ? 1 : 0, 12);
    });
    const maxLift = Math.max(...f.lifts);
    for (const [i, spec] of bottles.entries()) {
      const transform = r.children[i];
      const lift = f.lifts[i];
      const fan = f.fan * (1 - maxLift + lift);
      const storedX = i === 0 ? -.119 : (((i - 1) % 3) - 1) * 0.125;
      const storedY = i === 0 ? plan.size[1] : 0.094;
      const storedZ = i === 0 ? .145 : i <= 3 ? 0.138 : -0.06;
      const u = phone ? (i < 4 ? i - 1.5 : i - 5) * 0.206 : (i - 3) * 0.173;
      const x = MathUtils.lerp(storedX, u - 0.06, fan);
      const y = MathUtils.lerp(storedY, phone ? (i < 4 ? 0.69 : 0.244) : 0.38 + 0.17 * u * u, fan);
      const z = MathUtils.lerp(storedZ, 0.83 - 0.32 * u * u, fan);
      const scale = 1 + fan * 0.11 + lift * 0.48 - (i === 0 ? .12 * (1 - fan) : 0);
      transform.position.set(
        MathUtils.lerp(x, phone ? -0.06 : -0.055, lift),
        MathUtils.lerp(y, phone ? 0.897 : 0.48, lift),
        MathUtils.lerp(z, 0.952, lift),
      );
      transform.rotation.y = MathUtils.lerp(
        i === 0 ? Math.PI * 0.56 : 0,
        Math.atan2((phone ? -0.18 : -0.42) - x, (phone ? 2.55 : 2.18) - z),
        fan,
      );
      transform.scale.set(spec.radius * scale, spec.height * scale, spec.radius * scale);
    }
    scene.userData.barMoving = r.userData.animating = f.dirty = moving;
    r.userData.selected = selected;
    r.userData.spread = f.fan;
    if (moving) state.invalidate();
  });
  return (
    <group name="Lounge cabinet" position={plan.barCenter} rotation-y={Math.PI} userData={{ barStage: true }}>
      <group name={title} {...(!inspection ? cabinet.handlers : {})}>
        <mesh geometry={model.fixed} material={model.wood} castShadow receiveShadow />
        <mesh position={[0, .34, -.304]} receiveShadow>
          <boxGeometry args={[.41, .497, .02]} />
          <meshStandardMaterial color="#935f40" emissive={tint} emissiveIntensity={power * .11} roughness={.52} />
        </mesh>
        <mesh geometry={model.glass} position={[.119, plan.size[1], -.174]}>
          <meshBasicMaterial color="#f3e6c9" transparent opacity={.38} depthWrite={false} />
        </mesh>
        <group position={doorPivot} ref={pivot}>
          <mesh geometry={model.door} material={model.wood} castShadow receiveShadow />
        </group>
      </group>
      <group ref={rack} name="Seven bottles" {...bottle.handlers}
        onPointerDown={(e) => {
          picked.current = e.object.userData.slot;
          bottle.handlers.onPointerDown(e);
        }}>
        {drinks.models.map(({ geometry, material }, i) =>
          <mesh key={bottles[i].name} geometry={geometry} material={material} userData={{ slot: i }} />)}
      </group>
      {!inspection && (
        <Html center style={{ pointerEvents: 'none' }}>
          <button type="button" className="whisky-lecture-trigger" aria-label="Open drinks cabinet" onClick={openBar} />
        </Html>
      )}
      {open && (
        <Html fullscreen calculatePosition={centre} zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}>
          <section className="bar-catalog" aria-label={title} onPointerDown={(e) => e.stopPropagation()}>
            <header>
              <span>
                {title} <small> / 07</small>
              </span>
              <button aria-label="Close cabinet" onClick={() => setInspection(returnSeat.current)}>
                Close ×
              </button>
            </header>
            <nav aria-label="Drinks">
              {bottles.map((b, i) => (
                <button type="button" key={b.name} aria-pressed={selected === i} onClick={() => choose(i)}>
                  {b.name}
                </button>
              ))}
            </nav>
            {selected >= 0 && (
              <Suspense fallback={null}>
                <Detail key={selected} index={selected} back={() => select(-1)} />
              </Suspense>
            )}
          </section>
        </Html>
      )}
    </group>
  );
}
