import { ROOM } from './config';

export const DESKER = {
  width: ROOM.desk.width, depth: ROOM.desk.depth, thickness: .028, floor: .0185,
  minHeight: .63, maxHeight: 1.28,
  centerZ: ROOM.desk.centerZ,
  legX: .785, footDepth: .706, footWidth: .078,
} as const;
