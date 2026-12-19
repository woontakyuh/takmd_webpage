import { useFrame, useThree } from '@react-three/fiber';
import type { Mesh } from 'three';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRenderTier } from './Device';
import { chilled, spirits } from './cellarLayout';
import { makeRack } from './cellarPrint';
import { cellarMaterial } from './cellarMaterial';
import type { CellarPrints } from './cellarTextures';
import { bottleMotion, type BottleTurn } from './cellarMotion';
import { useSceneAction } from './useSceneAction';

export function CellarBottles({
  cold = false,
  prints,
  turn,
  reducedMotion,
  selected,
  open,
  disabled,
  approach,
  choose,
}: {
  cold?: boolean;
  prints: CellarPrints;
  turn: BottleTurn;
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
  const mesh = useRef<Mesh>(null);
  const motion = useMemo(() => bottleMotion(list, cold), [list, cold]);
  const material = useMemo(() => cellarMaterial(prints, motion), [prints, motion]);
  useEffect(() => () => rack.geometry.dispose(), [rack]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(() => {
    invalidate();
  }, [selected, rack, invalidate]);
  useFrame(({ camera, size }, dt) => {
    if (!mesh.current || (selected < 0 && motion.id.value < 0)) return;
    if (
      motion.step(
        selected,
        Math.min(dt, 0.05),
        reducedMotion,
        turn,
        camera,
        mesh.current.matrixWorld,
        size.width,
        size.height,
      )
    )
      invalidate();
  });
  // The two racks share a preview texture, but their transforms and label uniforms are independent.
  // Keep PhoneMerge from folding one rack into the other.
  return (
    <mesh
      ref={mesh}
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
      userData={{ batchRoot: true, spans: rack.spans, motion }}
      {...bottle.handlers}
      onPointerDown={(event) => {
        picked.current = rack.spans.findIndex((span) => event.face!.a < span.end);
        bottle.handlers.onPointerDown(event);
      }}
    />
  );
}
