import { useEffect, useMemo } from 'react';
import { MeshStandardMaterial } from 'three';
import { ROOM } from './config';
import { conversationGeometry } from './conversationGeometry';
import { Movable } from './Movable';
import { OfficeSeat } from './OfficeSeat';
import { plan } from './officePlan';
import { useDisposeGeometry } from './SeatingGeometry';
import { leatherMaps, saddle } from './sofaFinish';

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
    <OfficeSeat seat="chair">{seat(true)}</OfficeSeat>
  </group>;
}
