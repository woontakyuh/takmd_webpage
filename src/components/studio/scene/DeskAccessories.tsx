import { Block } from './Primitives';
import { deskPad, ROOM } from './config';
import type { StudioSceneProps } from '../types';
import { Interactive } from './Interactive';
import { MacMini } from './MacMini';
import { WirelessKeyboard } from './WirelessKeyboard';
import { MxMasterMouse } from './MxMasterMouse';
import { haloDialPosition } from './haloDialLayout';
import { ScreenBarHalo2Dial } from './ScreenBarHalo2';

const DESK_TOP = 0.0185 + ROOM.desk.height;

export function DeskAccessories({ selected, focused, readingObject, onSelect, reducedMotion, onClaudeSticker, halo, onHaloControls, roomControlPanel }: Pick<StudioSceneProps, 'selected' | 'focused' | 'readingObject' | 'onSelect' | 'onClaudeSticker' | 'reducedMotion' | 'halo' | 'onHaloControls' | 'roomControlPanel'>) {
  return (
    <group>
      <group name="Desk mat" position={[deskPad.x, DESK_TOP + deskPad.thickness/2, deskPad.z]}>
        <Block size={[deskPad.width, deskPad.thickness, deskPad.depth]} radius={.0014} color="#63594f" roughness={.86} />
      </group>
      <WirelessKeyboard position={[0, DESK_TOP + deskPad.thickness, deskPad.keyboardZ]} />
      <MxMasterMouse position={[.305, DESK_TOP + deskPad.thickness, deskPad.keyboardZ]} />
      <ScreenBarHalo2Dial position={haloDialPosition} preserveView={!!(selected || focused || readingObject)}
        halo={halo} onHaloControls={onHaloControls} roomControlPanel={roomControlPanel} />
      <Interactive id="projects" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion} position={ROOM.macMini.position}><MacMini position={[0, 0, 0]} onClaudeSticker={onClaudeSticker} /></Interactive>
    </group>
  );
}
