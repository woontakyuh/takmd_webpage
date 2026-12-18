import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSceneInspection, type SceneInspection } from './SceneInspection';
import { useSceneAction } from './useSceneAction';
import { barView, plan } from './officePlan';
import { CrystalPair, Vitrine } from './LoungeFixtures';
import { CellarBottles } from './CellarBottles';
import { CellarCatalog } from './CellarCatalog';
import './loungeBar.css';

const title = 'Glass vitrine';

export function LoungeBar({ power, reducedMotion }: { power: number; reducedMotion: boolean }) {
  const { inspection, setInspection } = useSceneInspection();
  const open = inspection?.id === 'lounge-bar';
  const phone = useThree(s => s.size.width < 760);
  const canvas = useThree(s => s.gl.domElement);
  const [selected, select] = useState(-1);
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
  useEffect(() => { if (!open) select(-1); }, [open]);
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

  return (
    <group name="Lounge cabinet" position={plan.barCenter} rotation-y={Math.PI} userData={{ barStage: true }}>
      <group name={title} {...cabinet.handlers}>
        <Vitrine power={power} open={open} reducedMotion={reducedMotion} />
        <CrystalPair />
      </group>
      <CellarBottles power={power} selected={selected} open={open} disabled={!!inspection && !open}
        approach={openBar} choose={choose} />
      {!inspection && <Html center style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Open drinks cabinet" onClick={openBar} />
      </Html>}
      {open && <CellarCatalog selected={selected} choose={choose} close={close} />}
    </group>
  );
}
