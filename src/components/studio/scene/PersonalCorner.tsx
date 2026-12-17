import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Group } from 'three';
import type { StudioSceneProps } from '../types';
import { personalInterests, workplace } from '../personal';
import { useArrangement } from '../arrangement';
import { Garment } from './Garment';
import { RACK_RAIL_HALF_HEIGHT } from './GarmentRack';
import { Interactive } from './Interactive';
import { coatX, wardrobePosts, garmentCenter, garmentFront, giX, railDepth, railHeight } from './officePlan';
import { garmentPose } from './wardrobeMotion';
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

type Status = 'loading' | 'ready' | 'failed';

function GarmentDisplay({ coat, x, reading = false, reducedMotion, requested, status, neighbour, setStatus }: {
  requested: boolean; status: Status; neighbour: Status; setStatus: (status: Status) => void;
  coat: boolean; x: number; reading?: boolean; reducedMotion: boolean;
}) {
  const hanger = useRef<Group>(null);
  const progress = useRef(0);
  const group = useRef<Group>(null);
  const { width, height } = useThree(state => state.size);
  const { editing } = useArrangement();
  const { inspection, setInspection, setGiReady } = useSceneInspection();
  const id = coat ? 'physician-coat' : 'control-gi';
  const pending = inspection?.id === id + '-pending';
  const active = inspection?.id === id;
  const ready = status === 'ready' && neighbour !== 'loading';
  useEffect(() => { if (!coat) setGiReady(ready); }, [coat, ready, setGiReady]);
  const span = coat ? .52 : .62;
  useFrame(({ invalidate }, delta) => {
    if (!hanger.current) return;
    const end = ready && (active || reading) ? 1 : 0;
    if (progress.current === end) return;
    progress.current = reducedMotion ? end : Math.max(0, Math.min(1,
      progress.current + Math.sign(end - progress.current) * Math.min(delta, .05) / .52));
    const pose = garmentPose(progress.current);
    hanger.current.position.z = pose.z;
    hanger.current.position.y = pose.y;
    hanger.current.rotation.y = pose.yaw;
    invalidate();
  });
  const approach = useCallback(() => {
    if (!group.current) return;
    if (!ready) {
      setInspection({ id: id + '-pending', position: [width < 760 ? -.22 : .55, 1.43, x],
        target: [-2.5, 1.36, x] });
      return;
    }
    setInspection({ id, ...archivePose(group.current, { width, height }, span, .87, true) });
  }, [id, width, height, setInspection, span, ready, x]);
  const close = useCallback(() => setInspection(null), [setInspection]);
  const { handlers } = useCabinetAction({ disabled: editing || active || pending, onActivate: approach, visualAccent: true });
  useEffect(() => { if (active || (pending && ready)) approach(); }, [active, pending, ready, approach]);
  const gi = personalInterests.bjj;
  const copy = coat ? workplace : { label: gi.eyebrow, title: gi.object, description: gi.description, action: gi.action, href: gi.route };
  return <group ref={group} name={id} position={[x, garmentCenter, garmentFront]} rotation={[0, Math.PI, 0]} {...handlers}>
    <group ref={hanger} name={id + '-hanger'} position={[0, 0, garmentFront - railDepth]}>
      <group position={[0, railHeight - garmentCenter + RACK_RAIL_HALF_HEIGHT * (1 - .835), 0]} scale={.835}>
        <Garment coat={coat} requested={requested} onStatus={setStatus} />
      </group>
    </group>
    {!editing && !active && !pending && <Html center style={{ pointerEvents: 'none' }}>
      <button type="button" className="whisky-lecture-trigger" aria-label={coat ? 'Inspect physician coat' : 'Inspect Control gi'}
        onClick={event => { event.stopPropagation(); if (!event.detail) approach(); }} />
    </Html>}
    {pending && !ready && <RoomArchiveCaption object={group} width={span} height={.87} side
      label="Wardrobe" title={status === 'failed' ? 'Detail unavailable' : 'Loading detail…'}
      description={status === 'failed' ? 'Please reload to try again.' : ''} onClose={close}>
      <span role="status" className="studio-sr-only">{status === 'failed' ? 'Detail unavailable' : 'Loading detail…'}</span>
    </RoomArchiveCaption>}
    {active && ready && <RoomArchiveCaption object={group} width={span} height={.87} side
      label={copy.label} title={copy.title} description={copy.description} onClose={close}>
      <a className="garment-link" href={copy.href} target="_blank" rel="noopener noreferrer">{copy.action} <span aria-hidden="true">↗</span></a>
    </RoomArchiveCaption>}
  </group>;
}

export function PersonalCorner({ selected, onSelect, reducedMotion }: PersonalCornerProps) {
  const surfboard = useRef<Group>(null);
  const { inspection } = useSceneInspection();
  const [coat, setCoat] = useState<Status>('loading');
  const [gi, setGi] = useState<Status>('loading');
  const requested = selected === 'bjj' || !!inspection?.id.match(/^(physician-coat|control-gi)(-pending)?$/);
  return (
    <group>
      <PersonalArtworkFrame />
      <TexturedArtwork />
      <group name="Wardrobe rail"><Rod from={[wardrobePosts[0]+.013, railHeight, railDepth]} to={[wardrobePosts[1]-.013, railHeight, railDepth]} radius={RACK_RAIL_HALF_HEIGHT} color="#aaa69c" /></group>
      <GarmentDisplay coat x={coatX} requested={requested} status={coat} neighbour={gi} setStatus={setCoat} reducedMotion={reducedMotion} />
      <GarmentDisplay coat={false} x={giX} requested={requested} status={gi} neighbour={coat} setStatus={setGi} reducedMotion={reducedMotion} reading={selected === 'bjj'} />
      {!ACADEMIC_OFFICE && <Interactive id="surfing" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion}
        position={ROOM.surfboard.position} rotation={ROOM.surfboard.rotation}>
        <group ref={surfboard}><Surfboard /></group>
        {selected === 'surfing' && <SurfboardStoryAnchor target={surfboard} />}
      </Interactive>}
    </group>
  );
}
