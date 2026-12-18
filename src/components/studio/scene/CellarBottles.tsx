import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRenderTier } from './Device';
import { chilled, spirits } from './cellarLayout';
import { makeRack } from './cellarPrint';
import { cellarMaterial, type CellarPrints } from './cellarMaterial';
import { useSceneAction } from './useSceneAction';

export function CellarBottles({
  cold = false,
  prints,
  power,
  selected,
  open,
  disabled,
  approach,
  choose,
}: {
  cold?: boolean;
  prints: CellarPrints;
  power: number;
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
  useLayoutEffect(() => {
    rack.select(selected);
    invalidate();
  }, [selected, rack, invalidate]);
  material.userData.lamp.value = power;
  return (
    <mesh
      geometry={rack.geometry}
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
