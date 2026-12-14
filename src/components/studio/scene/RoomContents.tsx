import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import { FirstPart, invalidateOffice, RoomStage } from './FirstRoom';
import { Architecture } from './Architecture';
import { Furniture } from './Furniture';
import { OfficeLounge } from './OfficeLounge';
import { OfficeLighting, WindowDaylight } from './OfficeLighting';
import { RoomSwitches } from './RoomSwitches';
import { BookshelfBooks } from './BookshelfBooks';
import { PersonalCorner } from './PersonalCorner';
import { CalendarClock } from './CalendarClock';
import { GoldAward } from './GoldAward';
import { Greenery } from './Greenery';
import { SpineExhibit } from './SpineExhibit';
import { WorkshopObjects } from './WorkshopObjects';
import { Movable } from './Movable';
import { Displays } from './Displays';
import { PERSONAL_LINKS } from '../personal';
import { ROOM } from './config';
import { ACADEMIC_OFFICE, RIVER_SHELL, TV_WALL_SHIFT } from './roomEdition';
import { preloadRoomAssets } from './preloadRoomAssets';
import type { StudioSceneProps } from '../types';

// The loading picture stands outside the canvas bundle, so the share of room files received reaches it as an event.
function LoadProgress() {
  const { loaded, total } = useProgress();
  useEffect(() => { if (total) window.dispatchEvent(new CustomEvent('office:load-progress', { detail: loaded / total })); }, [loaded, total]);
  return null;
}

function StageReady({ onReady }: { readonly onReady: () => void }) {
  const frames = useRef(0);
  useLayoutEffect(invalidateOffice, []);
  useFrame(() => { if (++frames.current === 2) onReady(); });
  return null;
}

export function RoomContents(props: StudioSceneProps & { readonly phone: boolean; readonly daylight: number }) {
  const [stage, setStage] = useState(0);
  const [surroundings, setSurroundings] = useState(false);
  useEffect(() => {
    if (!props.roomReady) return;
    const frame = requestAnimationFrame(() => setSurroundings(true));
    return () => cancelAnimationFrame(frame);
  }, [props.roomReady]);
  const pending = useRef<number | null>(null);
  useEffect(() => { preloadRoomAssets(props.phone); }, [props.phone]);
  useEffect(() => () => { if (pending.current !== null) cancelAnimationFrame(pending.current); }, []);
  const advance = useCallback(() => {
    pending.current = requestAnimationFrame(() => setStage(value => value + 1));
  }, []);
  return <group name="office-surroundings">
    {!ACADEMIC_OFFICE && <LoadProgress />}
    {surroundings && <>
      <Suspense fallback={null}><PersonalCorner {...props} /></Suspense>
      <Suspense fallback={null}><Movable id="plant"><Greenery reducedMotion={props.reducedMotion} /></Movable></Suspense>
    </>}
    <RoomStage active fallback={<FirstPart part="architecture" {...props} />}>
      <Architecture overview={props.viewCommand.view === 0 && !props.selected} night={props.night} sky={props.lighting.sun.windowSky} blindLift={props.blindLift} reducedMotion={props.reducedMotion} phone={props.phone} />
      {RIVER_SHELL && <WindowDaylight daylight={props.daylight} blindLift={props.blindLift} />}
      <StageReady onReady={advance} />
    </RoomStage>
    <RoomStage active={stage >= 1} fallback={<FirstPart part="furniture" {...props} />}>
      <Furniture {...props} lamp={props.lighting.sun.lamp} />
      {!ACADEMIC_OFFICE && <OfficeLounge />}
      <Displays {...props} display="tv" />
      <OfficeLighting palette={props.roomPalette} power={props.lighting.sun.lamp} tvFocused={props.selected === 'education'} reducedMotion={props.reducedMotion} />
      <RoomSwitches onControl={props.onRoomControl} panel={props.roomControlPanel} />
      <StageReady onReady={advance} />
    </RoomStage>
    <RoomStage active={stage >= 2} fallback={<FirstPart part="books" {...props} />}>
      {<group position={ACADEMIC_OFFICE ? [0, -.482, TV_WALL_SHIFT] : [0, 0, 0]}><BookshelfBooks selected={props.selected} selectedBook={props.selectedBook} pageIndex={props.bookPageIndex} reducedMotion={props.reducedMotion} onBookSelect={props.onBookSelect} onBookStep={props.onBookStep} onApproach={props.onBookshelfApproach} shelfReady={props.bookshelfReady} onShelfReady={props.onBookshelfReady} /></group>}
      <CalendarClock reducedMotion={props.reducedMotion} />
      {!ACADEMIC_OFFICE && <GoldAward channelUrl={PERSONAL_LINKS.awardShort} position={ROOM.award.position} rotation={ROOM.award.rotation} focused={props.selected === 'award-photo'} reducedMotion={props.reducedMotion} onSelect={props.onAwardPhoto} />}
      <StageReady onReady={advance} />
    </RoomStage>
    {stage >= 3 && <Suspense fallback={null}>
      <SpineExhibit {...props} />
      <WorkshopObjects focused={props.focused} onApproach={() => props.onSelect('spine')} />
      <StageReady onReady={props.onRoomReady} />
    </Suspense>}
  </group>;
}
