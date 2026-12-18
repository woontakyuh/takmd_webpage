import type { PersonalBookId } from './personalBooks';
import type { RefObject } from 'react';
import type { RoomLightPalette, RoomZones, StandIndex } from './lightingPresets';
import type { RoomControl } from './OfficeRoomControls';
import type { OfficeLight } from './localTime';
import type { OfficeEntryPhase } from './officeEntry';

export type ExhibitId = 'spine' | 'research' | 'education' | 'ai' | 'bjj' | 'surfing' | 'projects' | 'family' | 'award' | 'award-photo' | 'bookshelf' | 'books';

export type Publication = {
  readonly id: string;
  readonly title: string;
  readonly journal: string;
  readonly year: number;
  readonly date?: string;
  readonly role: string;
  readonly doiUrl: string;
};

export type Presentation = {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly venue: string;
  readonly topic: string;
};

export type PaperMedia = {
  readonly doiUrl: string;
  readonly pageImage: string;
  readonly sourceUrl: string;
  readonly credit: string;
  readonly license: string;
};

export type TalkSlide = { readonly src: string; readonly caption: string; readonly thumbnail?: string; readonly width?: number; readonly height?: number };
export type TalkMedia = { readonly id: string; readonly slides: readonly TalkSlide[]; readonly kind?: 'full' | 'selected' | 'photos'; readonly role?: string };
export type ProjectId = 'imaging' | 'workflow';

export type OfficeCollection = {
  readonly publication: Publication | null;
  readonly paperMedia: PaperMedia | null;
  readonly paperTurn: number;
  readonly paperDirection: 1 | -1;
  readonly paperIndex: number;
  readonly paperCount: number;
  readonly presentation: Presentation | null;
  readonly talkSlide: TalkSlide | null;
};

export type HaloSettings = {
  readonly enabled: boolean | null;
  readonly brightness: number;
  readonly temperature: number;
};

export type ShadePosition = 'stacked' | 'open' | 'closed';

export type StudioSceneProps = {
  readonly tvTeachingPath?: string | null;
  readonly entry: OfficeEntryPhase;
  readonly onEntryComplete: () => void;
  readonly ready: boolean;
  readonly roomReady: boolean;
  readonly onRoomReady: () => void;
  readonly paused?: boolean;
  readonly focused: ExhibitId | null;
  // The guided view entered from the tabs, if any; objects belonging to it open on the first touch.
  readonly guidedSection?: 'research' | 1 | 2 | 3 | 4 | null;
  // On a phone, the object whose content is open in the sheet below the room, by scene name; the camera keeps it in
  // the upper half of the screen.
  readonly readingObject?: string | null;
  readonly monitorScroll: { scrollTop: number };
  readonly selectedBook: PersonalBookId;
  readonly bookPageIndex: number;
  readonly onBookSelect: (id: PersonalBookId) => void;
  readonly onBookStep: (direction: 1 | -1) => void;
  readonly onBookshelfApproach: () => void;
  readonly bookshelfVisit: number;
  readonly bookshelfReady: boolean;
  readonly onBookshelfReady: (ready: boolean) => void;
  readonly familyPhotoSrc: string;
  readonly progress: RefObject<number>;
  readonly selected: ExhibitId | null;
  readonly night: boolean;
  readonly lighting: OfficeLight & { readonly roomZones: RoomZones };
  readonly roomPalette: RoomLightPalette;
  readonly onStandChange: (index: StandIndex, on: boolean) => void;
  readonly shades: ShadePosition;
  readonly halo: { readonly power: number; readonly brightness: number; readonly temperature: number };
  readonly onRoomControl: (control: RoomControl) => void;
  readonly roomControlPanel?: RefObject<HTMLDivElement | null>;
  readonly onHaloControls: () => void;
  readonly reducedMotion: boolean;
  readonly compact: boolean;
  readonly collection: OfficeCollection;
  readonly viewCommand: { readonly sequence: number; readonly view: 0 | 1 | 2 | 3 | 4 };
  readonly presentations: readonly Presentation[];
  readonly onSelect: (id: ExhibitId) => void;
  readonly onClose: () => void;
  readonly onClaudeSticker: () => void;
  readonly onAwardPhoto: () => void;
  readonly publications: readonly Publication[];
  readonly publicationsUpdatedAt: string;
  readonly onPaper: (id: string) => void;
  readonly onPaperStep: (direction: 1 | -1) => void;
  readonly onTalk: (id: string | null) => void;
  readonly onTalkSlide: (index: number) => void;
};

export type StudioContent = {
  readonly publications: readonly Publication[];
  readonly presentations: readonly Presentation[];
  readonly updatedAt: string;
  readonly presentationsUpdatedAt: string;
};
