import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRenderTier } from './Device';
import { chilled, spirits } from './cellarLayout';
import { applyPrints, makeRack, preview, prints } from './cellarPrint';
import { useSceneAction } from './useSceneAction';

export function CellarBottles({
  cold = false,
  loadPrints,
  power,
  selected,
  open,
  disabled,
  approach,
  choose,
}: {
  cold?: boolean;
  loadPrints?: boolean;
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
  const map = useMemo(() => preview(list), [list]);
  useEffect(() => () => rack.geometry.dispose(), [rack]);
  useEffect(() => () => map.dispose(), [map]);
  useLayoutEffect(() => {
    rack.select(selected);
    invalidate();
  }, [selected, rack, invalidate]);
  useEffect(() => {
    if (!(loadPrints ?? open)) return;
    let active = true;
    prints()
      .then((image) => {
        if (active) {
          applyPrints(map, image);
          invalidate();
        }
      })
      .catch(() => {
        /* Keep the measured colour strip offline. */
      });
    return () => {
      active = false;
    };
  }, [loadPrints, open, map, invalidate]);
  const light = 0.85 + power * 0.28;
  return (
    <mesh
      geometry={rack.geometry}
      name={cold ? 'Wine rack' : 'Spirit bottles'}
      userData={{ spans: rack.spans }}
      {...bottle.handlers}
      onPointerDown={(event) => {
        picked.current = rack.spans.findIndex((span) => event.face!.a < span.end);
        bottle.handlers.onPointerDown(event);
      }}
    >
      <meshBasicMaterial map={map} color={[light, light, light]} toneMapped={false} />
    </mesh>
  );
}
