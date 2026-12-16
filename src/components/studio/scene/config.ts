import { librarySample, outsideSample } from './officeFinishes';
import { garmentCenter, garmentFront, giX, guitarPosition, guitarYaw, libraryView, sofaCenter, tableCenter } from './officePlan';
import { awardBay, awardLevel, ceremonyX, goldX, niche, specimenX } from './shelfLayout';
import type { ExhibitId } from '../types';
import { ACADEMIC_OFFICE, RIVER_SHELL, TV_WALL_SHIFT } from './roomEdition';

export const LIGHTING = {
  finish: '#30332E', reflector: '#F4EBDD', warm: '#FFD29A',
  amber: '#FFB96C', warmWhite: '#FFE2B9', cable: '#262925',
} as const;

export const PALETTE = {
  paper: '#EAE8E1', paperLight: '#F8F6F0', plaster: '#DCD8CC', ink: '#202D2A',
  muted: '#5C655F', teal: '#355A50', tealLight: '#769B88', clay: '#AC5737',
  walnut: '#77503A', walnutDark: '#463729', bone: '#E7DDC6', line: '#CBCDC3',
  board: '#283C3D', steel: '#65716D', linen: '#454C40', stone: '#CAC5B8',
  white: '#FFFFFF', nightBg: '#182824', nightSurface: '#34463D', sun: '#FFE0AC',
  aluminium: '#B8BDBF', aluminiumEdge: '#D8DCDE', graphite: '#34393B',
  rubber: '#222626', keyIvory: '#E4E2DB', keySage: '#9CB7A3',
} as const;

export const MONITOR = { width: 0.718, height: 0.422, screenWidth: 0.697, screenHeight: 0.697 * 9 / 16 } as const;

export const WALL_TV = {
  model: 'Samsung 98-inch Neo QLED QN90F',
  width: 2.1851, height: 1.2493, depth: 0.0311,
  screenWidth: 2.1694, screenHeight: 1.2203,
} as const;

export const CLOCK = { case: '#E4E2DA', back: '#090A0A', rim: '#B9BCB4', face: '#252624', card: '#1E201E', numeral: '#F6F5EE' } as const;

export const GOLD_AWARD = { satin: '#D6B77A', edge: '#C7A15A', mirror: '#D9AD4A', back: '#D6B77A' } as const;

export const INTERIOR = {
  oak: '#A78A67', oakLight: '#C3AA85', oakShadow: '#6A513B', ivory: '#F1EDE4',
  plaster: '#E3DCD0', sand: '#D5C7B1', upholstery: '#D5C8B6', bronze: '#51493E',
  stone: '#DED8CB', microcement: '#DFDAD0', lightWood: '#B6A184',
} as const;

export type Point = readonly [number, number, number];
export type CameraPose = {
  readonly position: Point;
  readonly target: Point;
  readonly zoom: number;
};

const lounge = { position: [1.65, .0185, .41], rotation: -.48 } as const;

export const PERSONAL_ROOM = {
  platform: { size: [5.6, 0.08, 6.8], position: [0, -0.045, 0], radius: 0.008 },
  architecture: { height: 3.2, farZ: 3.36, leftX: -2.76,
    window: { rearBays: 4, sideBays: 5, centerZ: 0, width: 6.72, bottom: .035, top: 3.08 } },
  desk: { position: [-0.05, 0, -1.5], rotation: Math.PI, width: 1.8, depth: 0.8, height: 0.755, centerZ: -0.05 },
  spine: { position: [-2.42, 0.5695, -0.16], height: 0.54, rotation: Math.PI / 2 - 0.12 },
  folio: { position: [0.38, 0.7805, -1.66], rotation: Math.PI - 0.17,
    stowed: { position: [0.66, 0.7805, -1.55], rotation: Math.PI } },
  monitor: { position: [-0.05, 0.781, -1.2], rotation: Math.PI },
  macMini: { position: [.345, 0.7735, -0.345] },
  award: { position: [-1.728, 1.7, 3.09], rotation: Math.PI },
  clock: { position: [0.91, 0.9628, 3.104], rotation: Math.PI, scale: 0.6 },
  gallery: { position: [0, 1.94, 3.245], rotation: Math.PI },
  chair: { position: [-0.2, 0.0185, -2.59], rotation: Math.PI - 0.23 },
  sofa: { position: [0, .0185, sofaCenter] },
  table: { position: [0, .0185, tableCenter] },
  lounge,
  ottoman: { position: [lounge.position[0] + Math.sin(lounge.rotation), lounge.position[1], lounge.position[2] + Math.cos(lounge.rotation)] },
  stereo: { position: [0, .53, 3.061], rotation: Math.PI },
  credenza: { position: [-2.42, 0.0185, 0.55], width: 3.023, depth: 0.373, height: 0.55 },
  music: { position: guitarPosition, rotation: guitarYaw },
  signe: { position: [-2.63, 0.0185, 3.18], radius: .0555 },
  wardrobe: { position: [-2.658, 0.0185, -1.95], rotation: Math.PI * 1.5, width: 1.18, height: 0.08, depth: 0.204 },
  surfboard: { position: [-2.382, 0, -3.01], rotation: Math.PI / 2 + 0.18 },
} as const;

// The rotated desk's top is offset 50 mm from its frame origin.
const chairZ = RIVER_SHELL ? -2.59 : -3.26;
const deskZ = chairZ + .61;
const rearEdge = deskZ - PERSONAL_ROOM.desk.centerZ + PERSONAL_ROOM.desk.depth / 2;
const monitorZ = rearEdge - .066;
const miniX = .465;
const miniZ = rearEdge - .087;
export const deskPad = { x: .09, z: .14, width: .74, depth: .33, thickness: .003, keyboardZ: .145 } as const;
const wallOffset = 3.4 + TV_WALL_SHIFT;

const seatedHeight = .72;
// Align the upright active area to the seated eye, leaving 0.1 mm for rounding.
export const monitorSurface = [0, .004, .0145] as const;
export const monitorMountHeight = 1.1999 - seatedHeight - MONITOR.screenHeight / 2 - monitorSurface[1];
const top = seatedHeight + .0185;
const screenY = top + monitorMountHeight + monitorSurface[1];
const screenZ = monitorZ - monitorSurface[2];
const miniTarget = [-miniX, top + .026, miniZ] as const;
export const ROOM = ACADEMIC_OFFICE ? {
  ...PERSONAL_ROOM,
  award: { ...PERSONAL_ROOM.award, position: [goldX, awardLevel, 3.115] as const },
  platform: RIVER_SHELL ? PERSONAL_ROOM.platform : { ...PERSONAL_ROOM.platform, size: [6.0, 0.08, 4.2] as const, position: [0, -0.045, -2.1] as const },
  architecture: RIVER_SHELL ? PERSONAL_ROOM.architecture : { ...PERSONAL_ROOM.architecture, farZ: PERSONAL_ROOM.architecture.farZ + TV_WALL_SHIFT, leftX: -2.96 },
  desk: { ...PERSONAL_ROOM.desk, height: seatedHeight, position: [0, 0, deskZ] as const },
  chair: { ...PERSONAL_ROOM.chair, position: [0, 0.0185, chairZ] as const, rotation: Math.PI },
  monitor: { rotation: PERSONAL_ROOM.desk.rotation, position: [0, top, monitorZ] as const },
  macMini: { position: [miniX, top, deskZ - miniZ] as const },
  folio: { ...PERSONAL_ROOM.folio, position: [.35, top + .007, deskZ - .125] as const,
    stowed: { ...PERSONAL_ROOM.folio.stowed, position: [.548, top + .007, deskZ + .028] as const } },
  wardrobe: RIVER_SHELL ? { ...PERSONAL_ROOM.wardrobe, position: [-2.658, .0185, -1.76] as const } : { ...PERSONAL_ROOM.wardrobe, position: [-2.858, 0.0185, -1.95] as const },
  gallery: { ...PERSONAL_ROOM.gallery, position: [0, 1.82, 3.245 + TV_WALL_SHIFT] as const },
  clock: { ...PERSONAL_ROOM.clock, position: [0, 2.70, 3.20 + TV_WALL_SHIFT] as const },
  signe: { ...PERSONAL_ROOM.signe, position: [-2.63, 0.0185, 3.18 + TV_WALL_SHIFT] as const },
  spine: RIVER_SHELL ? { position: [specimenX, niche.base, niche.depth] as const, height: .54, rotation: Math.PI - .12 } : { ...PERSONAL_ROOM.spine, position: [-0.9, 0.82, 3.11 + TV_WALL_SHIFT] as const, height: 0.30, rotation: Math.PI },
} : PERSONAL_ROOM;

const familyPosition: Point = [ROOM.desk.position[0] - .67, ROOM.desk.height + .0185, ROOM.desk.position[2] + .23];
export const FAMILY_PHOTO = { position: familyPosition, rotation: Math.PI - .13 } as const;
const familyFocus: CameraPose = {
  position: [familyPosition[0] + Math.sin(.13)*.478, familyPosition[1] + .1865, familyPosition[2] - Math.cos(.13)*.478],
  target: [familyPosition[0], familyPosition[1] + .0965, familyPosition[2]],
  zoom: 1,
};

export const PERSONAL_TOUR: readonly [CameraPose, CameraPose, CameraPose, CameraPose, CameraPose] = [
  { position: [5.43472317, 3.236, -4.71354786], target: [-0.15, 1.35, -0.4], zoom: 1 },
  { position: [0, 1.6, -0.8], target: [0, 1.6, 3.2], zoom: 1 },
  { position: [0.6, 2.1, 0.44], target: [-2.42, 0.867, 0.44], zoom: 1 },
  { position: [0.1, 1.55, -4.2], target: [2.4, 0.75, -1.85], zoom: 1 },
  { position: [1.7, 1.92, -3.45], target: [-2.48, 1.55, -2.35], zoom: 1 },
];

export const TEACHING_WALL_POSE: CameraPose = {
  position: [0, 1.55, -2.7 + wallOffset], target: [0, 1.55, -0.28 + wallOffset], zoom: 1,
};

const overviewPoses = {
  S0: [
    { position: [-2, 6.5, -7.68], target: [.58, .62, -.38], zoom: 1 },
    { position: [7.35, 8.95, -8.7], target: [.3, .6, -.52], zoom: 1 },
  ],
  tower: [
    { position: [5.9, 4.75, -9.25], target: [0, 1.46, 0], zoom: 1 },
    { position: [7.8, 4.9, -10.35], target: [0, 1.46, 0], zoom: 1 },
  ],
  inside: [
    { position: [2.42, 2.44, 3.03], target: [-.62, 1.02, -.66], zoom: 1 },
    { position: [-2.38, 2.44, 3.03], target: [.55, 1.15, -.98], zoom: 1 },
  ],
} as const satisfies Record<typeof outsideSample, readonly [CameraPose, CameraPose]>;

export const overviewFov = { S0: [58, 79], tower: [53, 79], inside: [76, 100] }[outsideSample];

export const TOUR: typeof PERSONAL_TOUR = ACADEMIC_OFFICE ? [
  overviewPoses[outsideSample][0],
  { position: [-2.17, 1.60, 2.73], target: [1.12, 1.38, -.71], zoom: 1 },
  TEACHING_WALL_POSE,
  libraryView([0,1.52,-1.4], [0,1.43,3.05]), { position: [0,1.53,2.68], target: [0,1.37,-1.7], zoom: 1 },
] : PERSONAL_TOUR;

export const PERSONAL_FOCUS: Readonly<Record<ExhibitId, CameraPose>> = {
  bookshelf: { position: [-1.875, 1.42, 2.35], target: [-1.875, 1.445, 3.004], zoom: 1 },
  books: { position: [-1.80, 1.64, 1.87], target: [-1.80, 1.25, 2.15], zoom: 1 },
  spine: { position: [-0.45, 1.6, 0.17], target: [-2.38, 0.9, 1.22], zoom: 1 },
  research: { position: [0.33257091, 1.38670429, -2.00025145], target: [0.405, 0.7985, -1.696], zoom: 1 },
  education: { position: [0, 1.943, 1.02], target: [0, 1.943, 3.22], zoom: 1 },
  ai: { position: [0.03, 1.255, -2.2], target: [-0.05, 1.155, -1.2], zoom: 1 },
  family: familyFocus,
  'award-photo': { position: [1.876, 1.58, 2.08], target: [1.876, 1.45, 3.09], zoom: 1 },
  award: { position: [ROOM.award.position[0], 1.91, 2.215], target: [ROOM.award.position[0], 1.795, 3.06], zoom: 1 },
  projects: { position: [-.17526226, 1.44831439, -1.78846985], target: [-.345, 0.815, -1.155], zoom: 1 },
  bjj: { position: [-1.25, 1.82, -1.02], target: [-2.505, 1.30, -2.318], zoom: 1 },
  surfing: { position: [0.15, 1.85, -5.5], target: [-2.382, 1.46, -3.01], zoom: 1 },
};

function shiftDeskPose(pose: CameraPose): CameraPose {
  const offset = ROOM.desk.position[2] - PERSONAL_ROOM.desk.position[2];
  const dy = ROOM.desk.height - PERSONAL_ROOM.desk.height;
  return { ...pose, position: [pose.position[0], pose.position[1] + dy, pose.position[2] + offset],
    target: [pose.target[0], pose.target[1] + dy, pose.target[2] + offset] };
}

export const FOCUS: typeof PERSONAL_FOCUS = ACADEMIC_OFFICE ? {
  ...PERSONAL_FOCUS,
  surfing: { position: [.72, 1.62, -1.3], target: [.4, 1.24, -3.2], zoom: 1 },
  education: { position: [0, 1.823, 1.02 + TV_WALL_SHIFT], target: [0, 1.823, 3.22 + TV_WALL_SHIFT], zoom: 1 },
  bjj: libraryView([giX, garmentCenter, .85], [giX, garmentCenter, garmentFront]),
  spine: libraryView([specimenX, 1.28, 1.38], [specimenX, 1.12, niche.depth]),
  research: shiftDeskPose(PERSONAL_FOCUS.research),
  ai: { position: [0, screenY, screenZ - .7], target: [0, screenY, screenZ], zoom: 1 },
  projects: { position: [-miniX, miniTarget[1]+.633314388774916, miniZ-.65581624773617155], target: miniTarget, zoom: 1 },
  bookshelf: libraryView([awardBay, 1.45, 2.35], [awardBay, 1.445, 3.004]),
  books: libraryView([awardBay, 1.64, 1.87], [awardBay, 1.25, 2.15]),
  award: libraryView([goldX, awardLevel + .21, 2.215], [goldX, awardLevel + .095, 3.06]),
  'award-photo': libraryView([ceremonyX, awardLevel + .215, 2.3], [ceremonyX, awardLevel + .085, 3.11]),
} : PERSONAL_FOCUS;

export const PERSONAL_MOBILE_TOUR: readonly [CameraPose, CameraPose, CameraPose, CameraPose, CameraPose] = [
  { position: [6, 3.5, -6.5], target: [0.1, 0.85, -0.1], zoom: 1 },
  // Talks along the wall from the far right: the certificates, the award photo and the gold plaque on the left, the
  // whole television, the clock and the stereo below; the books bay only peeks in at the edge (owner's reference).
  { position: [3.6, 1.6, -1.0], target: [0.6, 1.5, 3.36], zoom: 1 },
  { position: [1.45, 2.3, 0.6], target: [-2.42, 0.867, 0.6], zoom: 1 },
  { position: [-0.95, 1.7, -4.8], target: [2.4, 0.7, -2.15], zoom: 1 },
  { position: [.95, 2.074, -3.375], target: [-2.48, 1.5, -2.35], zoom: 1 },
];

export const MOBILE_TOUR: typeof PERSONAL_MOBILE_TOUR = ACADEMIC_OFFICE ? [
  overviewPoses[outsideSample][1],
  { position: [-2.17, 1.60, 2.73], target: [.37, 1.34, -1.06], zoom: 1 },
  TOUR[2], TOUR[3], TOUR[4],
] : PERSONAL_MOBILE_TOUR;

export const PERSONAL_MOBILE_FOCUS: Readonly<Record<ExhibitId, CameraPose>> = {
  bookshelf: FOCUS.bookshelf,
  books: FOCUS.books,
  spine: { position: [1.55, 2.12, 0.85], target: [-2.42, 0.867, 0.85], zoom: 1 },
  research: { position: [0.34403977, 1.59559296, -1.88147424], target: [0.392, 0.7985, -1.658], zoom: 1 },
  education: FOCUS.education,
  ai: FOCUS.ai,
  family: FOCUS.family,
  'award-photo': FOCUS['award-photo'],
  award: { position: [ROOM.award.position[0], 1.60, 2.135], target: [ROOM.award.position[0], 1.448, 3.06], zoom: 1 },
  projects: { position: [-.08416018, 1.75479586, -2.12846746], target: [-.345, 0.815, -1.155], zoom: 1 },
  bjj: { position: [-0.7, 2.05, -0.88], target: [-2.505, 1.30, -2.318], zoom: 1 },
  surfing: { position: [0.8, 2.15, -5.5], target: [-2.082, 1.46, -2.71], zoom: 1 },
};

export const MOBILE_FOCUS: typeof PERSONAL_MOBILE_FOCUS = ACADEMIC_OFFICE
  ? { ...PERSONAL_MOBILE_FOCUS, surfing: FOCUS.surfing, bjj: FOCUS.bjj, spine: FOCUS.spine, award: FOCUS.award, research: shiftDeskPose(PERSONAL_MOBILE_FOCUS.research), projects: { position: [-miniX,miniTarget[1]+1.1,miniZ-.8299955081864056], target: miniTarget, zoom: 1 } } : PERSONAL_MOBILE_FOCUS;

export const MOTION = { camera: 4.5, object: 8, hoverLift: 0.008 } as const;

export const SIDE_READER_SPACE = 438;

export function tvReadingSize(width: number, height: number) {
  const tvWidth = Math.min(Math.max(32, width - 32), Math.max(32, height - (width > height && height < 560 ? 144 : 240)) * WALL_TV.width / WALL_TV.height);
  return tvWidth * WALL_TV.screenWidth / WALL_TV.width;
}

export function focusFov(id: ExhibitId | null, compact: boolean, width: number, height: number): number {
  const base = width < height ? 60 : 42;
  if (id === 'bookshelf' && librarySample !== 'S0') {
    return Math.max(base, 2*Math.atan(.83 * height / (2*.59*width)) * 180/Math.PI);
  }
  if (id === 'education') {
    const distance = ROOM.gallery.position[2] - WALL_TV.depth / 2 - .001 - FOCUS.education.position[2];
    return 2 * Math.atan(WALL_TV.screenWidth * height / (2 * distance * tvReadingSize(width, height))) * 180 / Math.PI;
  }
  if (id === 'research') {
    const pose = compact ? MOBILE_FOCUS.research : FOCUS.research;
    const distance = Math.hypot(...pose.position.map((value, index) => value - pose.target[index]));
    const availableWidth = Math.max(32, width - (compact ? 44 : SIDE_READER_SPACE + 64));
    const pageWidth = compact ? 0.4 : 0.44;
    return Math.max(base, 2 * Math.atan(pageWidth * height / (2 * distance * availableWidth)) * 180 / Math.PI);
  }
  if (id === 'family' || id === 'award-photo' || id === 'books') {
    const pose = FOCUS[id];
    const distance = Math.hypot(...pose.position.map((value, index) => value - pose.target[index]));
    const availableWidth = Math.max(32, width - (compact ? 48 : 400));
    const frameWidth = id === 'family' ? 0.286 : id === 'books' ? (compact ? 0.48 : 0.54) : 0.334;
    return Math.max(base, 2 * Math.atan(frameWidth * height / (2 * distance * availableWidth)) * 180 / Math.PI);
  }
  if (id !== 'ai') return base;
  const availableWidth = Math.max(32, width - (compact ? 48 : SIDE_READER_SPACE + 56));
  const pose = compact ? MOBILE_FOCUS[id] : FOCUS[id];
  const distance = Math.hypot(...pose.position.map((value, index) => value - pose.target[index]));
  const fitted = 2 * Math.atan(0.8 * height / (2 * distance * availableWidth)) * 180 / Math.PI;
  return Math.max(base, fitted);
}




export function teachingWallFov(width: number, height: number): number {
  const distance = TEACHING_WALL_POSE.target[2] - TEACHING_WALL_POSE.position[2];
  const visibleHeight = Math.max(2.7, 2.8 * height / Math.max(1, width));
  return 2 * Math.atan(visibleHeight / (2 * distance)) * 180 / Math.PI;
}
