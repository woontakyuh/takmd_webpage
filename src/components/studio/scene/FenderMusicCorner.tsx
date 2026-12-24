import { ACADEMIC_OFFICE } from './roomEdition';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import type { Group } from 'three';
import { OfficeIcon } from '../OfficeIcon';
import { useArrangement } from '../arrangement';
import { focusFov } from './config';
import { guitarHardware } from './guitarLead';
import { useDisposeGeometry } from './SeatingGeometry';
import { AMP_LOCAL } from './shelfLayout';
import { DeluxeReverb } from './DeluxeReverb';
import { FenderStrat } from './FenderStrat';
import { proposalMemory } from '../proposalMemory';
import { ProposalMemoryFrame } from './ProposalMemoryFrame';
import { useSceneInspection } from './SceneInspection';
import { useCabinetAction } from './WhiskyCabinetDoor';

export const FENDER_MUSIC_CORNER_BOUNDS = {
  min: [AMP_LOCAL[0] - .32, 0, -.19],
  max: [.26, 1.112, .28],
} as const;

const { min, max } = FENDER_MUSIC_CORNER_BOUNDS;

function InstrumentLead() {
  const hardware = useMemo(guitarHardware, []);
  useDisposeGeometry(hardware);
  return <>
    <mesh name="Stratocaster jack plug" geometry={hardware.plug} castShadow receiveShadow>
      <meshStandardMaterial color="#e8e6de" metalness={.79} roughness={.22} />
    </mesh>
    <mesh name="Guitar instrument lead" geometry={hardware.cable} castShadow receiveShadow>
      <meshStandardMaterial color="#191918" roughness={.78} />
    </mesh>
  </>;
}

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
    const distance = Math.max((max[0] - min[0] + .18) * height / Math.max(100, width - 64),
      1.28 * height / Math.max(100, height - 128)) / (2 * tangent);
    const target = new Vector3((max[0] + min[0]) / 2, .57, AMP_LOCAL[2] / 2);
    const position = target.clone().add(new Vector3(ACADEMIC_OFFICE ? (width < 760 ? .18 : 0) : distance * .62, ACADEMIC_OFFICE ? Math.max(.58, distance * .27) : distance * .18, distance));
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
      <FenderStrat focused={selected} reducedMotion={reducedMotion} />
      {!editing && <Html center position={[0, 0.65, 0.14]} style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Approach Fender Stratocaster"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
      </Html>}
    </group>
    <group name="Approach Fender amplifier" position={[...AMP_LOCAL]} {...amplifier.handlers}>
      <DeluxeReverb />
      {!ACADEMIC_OFFICE && <ProposalMemoryFrame {...proposalMemory} reducedMotion={reducedMotion} />}
      {!editing && <Html center position={[0, 0.23, 0.14]} style={{ pointerEvents: 'none' }}>
        <button type="button" className="whisky-lecture-trigger" aria-label="Approach Fender amplifier"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
      </Html>}
    </group>
    {ACADEMIC_OFFICE && <InstrumentLead />}
    {selected && <Html fullscreen zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}
      calculatePosition={(_object, _camera, viewport) => [viewport.width / 2, viewport.height / 2]}>
      <button ref={close} className="whisky-lecture-close" type="button" aria-label="Close music corner"
        onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); setInspection(null); }}><OfficeIcon name="close" /></button>
    </Html>}
  </group>;
}
