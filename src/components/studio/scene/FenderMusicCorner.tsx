import { ACADEMIC_OFFICE } from './roomEdition';
import { HoverAccent } from './HoverAccent';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { Group } from 'three';
import { OfficeIcon } from '../OfficeIcon';
import { useArrangement } from '../arrangement';
import { focusFov } from './config';
import { Cable } from './Cable';
import { Block } from './Primitives';
import { ampCabinet, AMP_LOCAL } from './shelfLayout';
import { DeluxeReverb } from './DeluxeReverb';
import { FenderStrat } from './FenderStrat';
import { proposalMemory } from '../proposalMemory';
import { ProposalMemoryFrame } from './ProposalMemoryFrame';
import { useSceneInspection } from './SceneInspection';
import { useCabinetAction } from './WhiskyCabinetDoor';

export const FENDER_MUSIC_CORNER_BOUNDS = {
  min: [-.19, 0, AMP_LOCAL[2] - .16],
  max: [AMP_LOCAL[0] + .38, 1.112, .20],
} as const;

const [ampX, , ampZ] = AMP_LOCAL;
const guitarLead = [
  [.075, .225, -.018], [.101, .207, .035], [.116, .129, .123], [.119, .030, .156],
  [.167, .005, .185], [.232, .005, .15], [.237, .005, .075],
  [ampX - .26, .006, ampZ + .30], [ampX - .26, .026, ampZ + .24],
  [ampX - .26, .22, ampZ + .218], [ampX - .26, .33, ampZ + .196], [ampX - .26, .342, ampZ + .142],
] as const;

export function FenderMusicCorner({ reducedMotion = false }: { readonly reducedMotion?: boolean }) {
  const corner = useRef<Group>(null);
  const close = useRef<HTMLButtonElement>(null);
  const { width, height } = useThree(state => state.size);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const selected = inspection?.id === 'music-corner';
  const approach = useCallback(() => {
    if (!corner.current || editing) return;
    const tangent = Math.tan(focusFov(null, width < 760, width, height) * Math.PI / 360);
    const distance = Math.max(1.48 * height / Math.max(100, width - 64),
      1.28 * height / Math.max(100, height - 128)) / (2 * tangent);
    const target = new Vector3((ampX + .38 - .19) / 2, .57, AMP_LOCAL[2] / 2);
    const position = target.clone().add(new Vector3(ACADEMIC_OFFICE ? (width < 760 ? .18 : 0) : distance * .62, distance * (ACADEMIC_OFFICE ? .27 : .18), distance));
    corner.current.updateWorldMatrix(true, false);
    setInspection({ id: 'music-corner', position: corner.current.localToWorld(position).toArray(), target: corner.current.localToWorld(target).toArray() });
  }, [editing, setInspection, width, height]);
  const guitar = useCabinetAction({ disabled: editing, onActivate: approach });
  const amplifier = useCabinetAction({ disabled: editing, onActivate: approach });
  useEffect(() => { if (selected) approach(); }, [approach, selected]);
  useEffect(() => {
    if (!selected) return;
    close.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.fullscreenElement) return;
      event.preventDefault();
      setInspection(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [selected, setInspection]);
  return <group ref={corner} name="Fender music corner" userData={{ front: '+Z', floorY: 0 }}>
    <group name="Approach Fender Stratocaster" position={[0, -0.006582, 0]} {...guitar.handlers}>
      <HoverAccent active={guitar.hovered && !selected}><FenderStrat focused={selected} reducedMotion={reducedMotion} /></HoverAccent>
      {!editing && <Html center position={[0, 0.65, 0.14]} style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Approach Fender Stratocaster"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
      </Html>}
    </group>
    <group name="Approach Fender amplifier" position={[...AMP_LOCAL]} {...amplifier.handlers}>
      <HoverAccent active={amplifier.hovered && !selected}><DeluxeReverb /></HoverAccent>
      {!ACADEMIC_OFFICE && <ProposalMemoryFrame {...proposalMemory} reducedMotion={reducedMotion} />}
      {!editing && <Html center position={[0, 0.23, 0.14]} style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Approach Fender amplifier"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
      </Html>}
    </group>
    {ACADEMIC_OFFICE && <>
      {ampCabinet.map((part, i) => <Block key={i} radius={.002} size={part.size} position={part.position} color={part.color} />)}
      <group scale={1.90} position={[ampX, .64, ampZ]}>
        <ProposalMemoryFrame {...proposalMemory} position={[0, 0, 0]} posterSrc="/models/proposal-memory/poster-room.webp" reducedMotion={reducedMotion} />
      </group>
      <Cable radius={.0038} segments={56} points={guitarLead} />
    </>}
    {selected && <Html fullscreen zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}
      calculatePosition={(_object, _camera, viewport) => [viewport.width / 2, viewport.height / 2]}>
      <button ref={close} className="whisky-lecture-close" type="button" aria-label="Close music corner"
        onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); setInspection(null); }}><OfficeIcon name="close" /></button>
    </Html>}
  </group>;
}
