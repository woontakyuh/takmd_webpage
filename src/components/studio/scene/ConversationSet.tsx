import { useEffect, useMemo } from 'react';
import { MeshStandardMaterial } from 'three';
import { ROOM } from './config';
import { conversationGeometry } from './conversationGeometry';
import { Movable } from './Movable';
import { OfficeSeat } from './OfficeSeat';
import { EamesLounge } from './EamesLounge';
import { plan } from './officePlan';
import { useDisposeGeometry } from './SeatingGeometry';
import { leatherMaps, saddle } from './sofaFinish';

export function ConversationSet({ night }: { night: boolean }) {
  const { main } = plan;
  const model = useMemo(conversationGeometry, []);
  useDisposeGeometry(model.main);
  useEffect(() => () => model.pads.dispose(), [model]);
  const finishes = useMemo(() => {
    const leather = new MeshStandardMaterial({ ...leatherMaps(), ...saddle, vertexColors: true });
    const metal = new MeshStandardMaterial({ color: '#efefec', metalness: 1, roughness: .13 });
    return { leather, metal, sofaShell: leather.clone() };
  }, []);
  useEffect(() => () => {
    finishes.leather.map?.dispose();
    finishes.leather.normalMap?.dispose();
    for (const m of Object.values(finishes)) m.dispose();
  }, [finishes]);

  return <group name="Conversation set">
    <Movable id="sofa"><OfficeSeat>
      <group userData={{ batchRoot: true }} name="Listening sofa" position={ROOM.sofa.position}>
        <mesh geometry={model.main.body} material={finishes.sofaShell} castShadow receiveShadow />
        <mesh geometry={model.main.metal} material={finishes.metal} castShadow receiveShadow />
        {[-.353, .353].map(x =>
          <mesh key={x} geometry={model.pads} material={finishes.leather} position-x={x}
            scale-y={main.seat / .445} castShadow receiveShadow />)}
      </group>
    </OfficeSeat></Movable>
    <OfficeSeat seat="eames">
      <EamesLounge night={night} leather={finishes.leather} />
    </OfficeSeat>
  </group>;
}
