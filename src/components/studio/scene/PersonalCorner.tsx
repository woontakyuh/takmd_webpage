import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import type { Group } from 'three';
import type { StudioSceneProps } from '../types';
import { personalInterests, physicianCoat } from '../personal';
import { useArrangement } from '../arrangement';
import { DoctorCoat, JiuJitsuGi } from './Garment';
import { RACK_RAIL_HALF_HEIGHT } from './GarmentRack';
import { Interactive } from './Interactive';
import { Rod } from './Primitives';
import { PersonalArtworkFrame } from './PersonalArtworkFrame';
import { TexturedArtwork } from './TexturedArtwork';
import { Surfboard } from './Surfboard';
import { SurfboardStoryAnchor } from './SurfboardStoryAnchor';
import { ROOM } from './config';
import { useSceneInspection } from './SceneInspection';
import { useCabinetAction } from './WhiskyCabinetDoor';
import { archivePose } from './roomArchiveLayout';
import { RoomArchiveCaption } from './RoomArchiveCaption';
import { ACADEMIC_OFFICE } from './roomEdition';

type PersonalCornerProps = Pick<StudioSceneProps, 'selected' | 'onSelect' | 'reducedMotion'>;

function GarmentDisplay({ coat, x, reading = false }: { coat: boolean; x: number; reading?: boolean }) {
  const group = useRef<Group>(null);
  const { width, height } = useThree(state => state.size);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const id = coat ? 'physician-coat' : 'control-gi';
  const active = inspection?.id === id;
  const span = coat ? .52 : .62;
  const approach = useCallback(() => {
    if (!group.current) return;
    setInspection({ id, ...archivePose(group.current, { width, height }, span, .87, true) });
  }, [id, width, height, setInspection, span]);
  const close = useCallback(() => setInspection(null), [setInspection]);
  const { handlers } = useCabinetAction({ disabled: editing || active, onActivate: approach, visualAccent: true });
  useEffect(() => { if (active) approach(); }, [active, approach]);
  const gi = personalInterests.bjj;
  const copy = coat ? physicianCoat : { label: gi.eyebrow, title: gi.object, description: gi.description, action: gi.action, href: gi.route };
  return <group ref={group} name={id} position={[x, 1.875, 2.935]} rotation={[0, Math.PI, 0]} {...handlers}>
    <group position={[0, .375 - RACK_RAIL_HALF_HEIGHT * .835, -.152]} rotation={[0, -Math.PI / 2, 0]} scale={.835}>
      {coat ? <DoctorCoat focused={active} /> : <JiuJitsuGi focused={active || reading} />}
    </group>
    {!editing && !active && <Html center style={{ pointerEvents: 'none' }}>
      <button type="button" className="whisky-lecture-trigger" aria-label={coat ? 'Inspect physician coat' : 'Inspect Control gi'}
        onClick={event => { event.stopPropagation(); if (!event.detail) approach(); }} />
    </Html>}
    {active && <RoomArchiveCaption object={group} width={span} height={.87} side
      label={copy.label} title={copy.title} description={copy.description} onClose={close}>
      <a className="garment-link" href={copy.href} target="_blank" rel="noopener noreferrer">{copy.action} ↗</a>
    </RoomArchiveCaption>}
  </group>;
}

export function PersonalCorner({ selected, onSelect, reducedMotion }: PersonalCornerProps) {
  const surfboard = useRef<Group>(null);
  return (
    <group>
      <PersonalArtworkFrame />
      <TexturedArtwork />
      <Rod from={[-1.497, 2.25, 3.087]} to={[-.438, 2.25, 3.087]} radius={RACK_RAIL_HALF_HEIGHT} color="#aaa69c" />
      <GarmentDisplay coat x={-.683} />
      <GarmentDisplay coat={false} x={-1.194} reading={selected === 'bjj'} />
      {!ACADEMIC_OFFICE && <Interactive id="surfing" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion}
        position={ROOM.surfboard.position} rotation={ROOM.surfboard.rotation}>
        <group ref={surfboard}><Surfboard /></group>
        {selected === 'surfing' && <SurfboardStoryAnchor target={surfboard} />}
      </Interactive>}
    </group>
  );
}
