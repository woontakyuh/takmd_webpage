import { Movable } from './Movable';
import { LoungeBar } from './LoungeBar';
import { library } from './officePlan';
import { FamilyPhoto } from './FamilyPhoto';
import { Architecture } from './Architecture';
import { Furniture } from './Furniture';
import { OfficeLounge } from './OfficeLounge';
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
import { ACADEMIC_OFFICE, RIVER_SHELL } from './roomEdition';
import type { StudioSceneProps } from '../types';

export function RoomContents(props: StudioSceneProps & { readonly phone: boolean; readonly daylight: number }) {
  const zones = props.lighting.roomZones;
  return <group name="office-surroundings">
    <group {...library}><PersonalCorner {...props} /></group>
    <Movable id="desk" handle={false}><FamilyPhoto {...props} /></Movable>
    <Architecture reducedMotion={props.reducedMotion} night={props.night} shades={props.shades} power={zones.downlights} color={props.roomPalette.color} />
    {RIVER_SHELL && <WindowDaylight daylight={props.daylight} shades={props.shades} />}
    <Furniture {...props} lamp={zones.shelf} />
    {(RIVER_SHELL || !ACADEMIC_OFFICE) && <OfficeLounge reducedMotion={props.reducedMotion} />}
    <LoungeBar power={props.lighting.sun.lamp} tint={props.roomPalette.color} reducedMotion={props.reducedMotion} />
    <OfficeLighting stands={zones.lamps} onStandChange={props.onStandChange} palette={props.roomPalette} power={props.lighting.sun.lamp} tvFocused={props.selected === 'education'} reducedMotion={props.reducedMotion} />
    <RoomSwitches indicator={zones.indicator} shadesDrawn={props.shades !== 'stacked'} onControl={props.onRoomControl} panel={props.roomControlPanel} />
    <group {...library}><BookshelfBooks selected={props.selected} selectedBook={props.selectedBook} pageIndex={props.bookPageIndex} reducedMotion={props.reducedMotion} onBookSelect={props.onBookSelect} onBookStep={props.onBookStep} onApproach={props.onBookshelfApproach} shelfReady={props.bookshelfReady} onShelfReady={props.onBookshelfReady} /></group>
    <CalendarClock reducedMotion={props.reducedMotion} />
    {!ACADEMIC_OFFICE && <GoldAward channelUrl={PERSONAL_LINKS.awardShort} position={ROOM.award.position} rotation={ROOM.award.rotation} focused={props.selected === 'award-photo'} reducedMotion={props.reducedMotion} onSelect={props.onAwardPhoto} />}
    <group {...library}>
      <SpineExhibit {...props} />
      <WorkshopObjects focused={props.focused} onApproach={() => props.onSelect('spine')} />
    </group>
  </group>;
}
