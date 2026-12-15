import { ROOM } from './config';
import type { StudioSceneProps } from '../types';
import { Interactive } from './Interactive';
import { MacMini } from './MacMini';
import { WirelessKeyboard } from './WirelessKeyboard';
import { MxMasterMouse } from './MxMasterMouse';
import { ScreenBarHalo2Dial } from './ScreenBarHalo2';

const DESK_TOP = 0.0185 + ROOM.desk.height;

export function DeskAccessories({ selected, onSelect, reducedMotion, onClaudeSticker, halo, onHaloControls, roomControlPanel }: Pick<StudioSceneProps, 'selected' | 'onSelect' | 'onClaudeSticker' | 'reducedMotion' | 'halo' | 'onHaloControls' | 'roomControlPanel'>) {
  return (
    <group>
      <WirelessKeyboard position={[0, DESK_TOP, 0.1]} />
      <MxMasterMouse position={[0.31, DESK_TOP, 0.1]} />
      <ScreenBarHalo2Dial position={[.52, DESK_TOP, .064]} halo={halo} onHaloControls={onHaloControls} roomControlPanel={roomControlPanel} />
      <Interactive id="projects" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion} position={ROOM.macMini.position}><MacMini position={[0, 0, 0]} onClaudeSticker={onClaudeSticker} /></Interactive>
    </group>
  );
}
