import { useFrame, useThree } from '@react-three/fiber';
import type { Mesh } from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRenderTier } from './Device';
import { chilled, spirits } from './cellarLayout';
import { makeRack } from './cellarPrint';
import { cellarMaterial, type CellarPrints } from './cellarMaterial';
import { useSceneAction } from './useSceneAction';

export function CellarBottles({
  cold = false,
  prints,
  reducedMotion,
  selected,
  open,
  disabled,
  approach,
  choose,
}: {
  cold?: boolean;
  prints: CellarPrints;
  reducedMotion: boolean;
  selected: number;
  open: boolean;
  disabled: boolean;
  approach: () => void;
  choose: (i: number) => void;
}) {
  const picked = useRef(-1);
  const bottle = useSceneAction({ disabled, onActivate: () => (open ? choose(picked.current) : approach()) });
  const low = useRenderTier() === 'low';
  const invalidate = useThree((s) => s.invalidate);
  const list = cold ? chilled : spirits;
  const rack = useMemo(() => makeRack(list, cold, low), [list, cold, low]);
  const material = useMemo(() => cellarMaterial(prints), [prints]);
  useEffect(() => () => rack.geometry.dispose(), [rack]);
  useEffect(() => () => material.dispose(), [material]);
  const moving = useRef(false);
  useLayoutEffect(() => {
    moving.current = true;
    invalidate();
  }, [selected, rack, invalidate]);
  useFrame((state, dt) => {
    if (!moving.current) return;
    moving.current = rack.select(selected, reducedMotion ? 1 : Math.min(dt, 0.08) / 0.16);
    if (moving.current) state.invalidate();
  });
  return (
    <mesh
      geometry={rack.geometry}
      raycast={rack.raycast}
      onBeforeRender={function (this: Mesh, _, __, camera) {
        if (low && this.frustumCulled && !rack.inView(camera, this.matrixWorld)) {
          rack.geometry.setDrawRange(0, 0);
        }
      }}
      onAfterRender={() => rack.geometry.setDrawRange(0, Infinity)}
      material={material}
      name={cold ? 'Wine rack' : 'Spirit bottles'}
      userData={{ spans: rack.spans }}
      {...bottle.handlers}
      onPointerDown={(event) => {
        picked.current = rack.spans.findIndex((span) => event.face!.a < span.end);
        bottle.handlers.onPointerDown(event);
      }}
    />
  );
}
