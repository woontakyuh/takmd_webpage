import { Architecture } from './Architecture';
import { Furniture } from './Furniture';
import { lazy, Suspense } from 'react';
import { SceneBoundary } from '../OfficePoster';
import { OfficeLighting, WindowDaylight } from './OfficeLighting';
import { RoomSwitches } from './RoomSwitches';
import { BookshelfBooks } from './BookshelfBooks';
import { PersonalCorner } from './PersonalCorner';
import { CalendarClock } from './CalendarClock';
import { GoldAward } from './GoldAward';
import { SpineExhibit } from './SpineExhibit';
import { WorkshopObjects } from './WorkshopObjects';
import { PERSONAL_LINKS } from '../personal';
import { ROOM } from './config';
import { ACADEMIC_OFFICE, RIVER_SHELL, TV_WALL_SHIFT } from './roomEdition';
import type { StudioSceneProps } from '../types';

const OfficeLounge = lazy(async () => ({ default: (await import('./OfficeLounge')).OfficeLounge }));

export function RoomContents(props: StudioSceneProps & { readonly phone: boolean; readonly daylight: number }) {
  return <group name="office-surroundings">
    <PersonalCorner {...props} />
    <Architecture overview={props.viewCommand.view === 0 && !props.selected} night={props.night} sky={props.lighting.sun.windowSky} blindLift={props.blindLift} reducedMotion={props.reducedMotion} phone={props.phone} />
    {RIVER_SHELL && <WindowDaylight daylight={props.daylight} blindLift={props.blindLift} />}
    <Furniture {...props} lamp={props.lighting.sun.lamp} />
    {props.roomReady && (RIVER_SHELL || !ACADEMIC_OFFICE) && <SceneBoundary onError={() => console.warn('Lounge assets unavailable.')}>
      <Suspense fallback={null}><OfficeLounge reducedMotion={props.reducedMotion} /></Suspense>
    </SceneBoundary>}
    <OfficeLighting palette={props.roomPalette} power={props.lighting.sun.lamp} tvFocused={props.selected === 'education'} reducedMotion={props.reducedMotion} />
    <RoomSwitches onControl={props.onRoomControl} panel={props.roomControlPanel} />
    <group position={ACADEMIC_OFFICE ? [0, -.482, TV_WALL_SHIFT] : [0, 0, 0]}><BookshelfBooks selected={props.selected} selectedBook={props.selectedBook} pageIndex={props.bookPageIndex} reducedMotion={props.reducedMotion} onBookSelect={props.onBookSelect} onBookStep={props.onBookStep} onApproach={props.onBookshelfApproach} shelfReady={props.bookshelfReady} onShelfReady={props.onBookshelfReady} /></group>
    <CalendarClock reducedMotion={props.reducedMotion} />
    {!ACADEMIC_OFFICE && <GoldAward channelUrl={PERSONAL_LINKS.awardShort} position={ROOM.award.position} rotation={ROOM.award.rotation} focused={props.selected === 'award-photo'} reducedMotion={props.reducedMotion} onSelect={props.onAwardPhoto} />}
    <SpineExhibit {...props} />
    <WorkshopObjects focused={props.focused} onApproach={() => props.onSelect('spine')} />
  </group>;
}
