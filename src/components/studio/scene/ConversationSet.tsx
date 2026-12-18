import { Html } from '@react-three/drei';
import { useEffect, useMemo, useState } from 'react';
import { MeshStandardMaterial } from 'three';
import { ROOM } from './config';
import { conversationGeometry } from './conversationGeometry';
import { Movable } from './Movable';
import { OfficeSeat } from './OfficeSeat';
import { plan } from './officePlan';
import { useSceneInspection } from './SceneInspection';
import { useDisposeGeometry } from './SeatingGeometry';
import { leatherMaps, saddle } from './sofaFinish';
import { useSceneAction } from './useSceneAction';

export function ConversationSet() {
  const { guest, main } = plan;
  const model = useMemo(conversationGeometry, []);
  useDisposeGeometry(model.main);
  useDisposeGeometry(model.chair);
  useEffect(() => () => model.pads.dispose(), [model]);
  const finishes = useMemo(() => {
    const leather = new MeshStandardMaterial({ ...leatherMaps(), ...saddle, vertexColors: true });
    const metal = new MeshStandardMaterial({ color: '#efefec', metalness: 1, roughness: .13 });
    // Share cushions, maps and chrome. Each outer shell can highlight independently.
    return { leather, metal, sofaShell: leather.clone(), chairShell: leather.clone() };
  }, []);
  useEffect(() => () => {
    finishes.leather.map?.dispose();
    finishes.leather.normalMap?.dispose();
    for (const m of Object.values(finishes)) m.dispose();
  }, [finishes]);

  const { inspection } = useSceneInspection();
  const [open, setOpen] = useState(false);
  const { handlers } = useSceneAction({
    disabled: !!inspection, onActivate: () => setOpen(value => !value),
  });
  useEffect(() => {
    if (inspection) setOpen(false);
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [open, inspection]);

  function seat(single: boolean) {
    const parts = single ? model.chair : model.main;
    const shell = single ? finishes.chairShell : finishes.sofaShell;
    const scale: [number, number, number] = single
      ? [(guest.width - .193) / .701, 1, guest.depth / main.depth]
      : [1, main.seat / guest.seat, 1];
    return <>
      <mesh geometry={parts.body} material={shell} castShadow receiveShadow />
      <mesh geometry={parts.metal} material={finishes.metal} castShadow receiveShadow />
      {(single ? [0] : [-.353, .353]).map(x =>
        <mesh key={x} geometry={model.pads} material={finishes.leather} position-x={x}
          scale={scale} castShadow receiveShadow />)}
    </>;
  }
  return <group name="Conversation set">
    <Movable id="sofa"><OfficeSeat>
      <group name="Listening sofa" position={ROOM.sofa.position}>{seat(false)}</group>
    </OfficeSeat></Movable>
    <group name="Guest armchair" position={guest.center} rotation-y={guest.yaw}
      userData={{ batchRoot: true }} {...(!inspection ? handlers : {})}>
      {seat(true)}
      {open && !inspection && <Html center position={[0, 1.03, 0]} zIndexRange={[38, 34]}>
        <aside className="settee-note" aria-label="Guest armchair" onPointerDown={e => e.stopPropagation()}>
          <button type="button" aria-label="Close seating information" onClick={() => setOpen(false)}>×</button>
          <strong>Florence Knoll Lounge Chair</strong>
          <p>Knoll · 1205S1</p>
          <small>{[guest.width, guest.depth, guest.height].map(m => +(m * 100).toFixed(1)).join(' × ')} cm</small>
        </aside>
      </Html>}
    </group>
  </group>;
}
