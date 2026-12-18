import { deskLift } from './motionDeskLayout';
import { shadersPending } from './compileShaders';
import { afterOfficeFrame } from './firstOfficeFrame';
import { ACADEMIC_OFFICE } from './roomEdition';
import { Movable } from './Movable';
import { useFrame } from '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { MeshStandardMaterial } from 'three';
import { moveFocus, useArrangement } from '../arrangement';
import type { StudioSceneProps } from '../types';
import { Interactive } from './Interactive';
import { MonitorArm } from './MonitorArm';
import { Block } from './Primitives';
import { useRenderTier } from './Device';
import { ScreenBarHalo2, ScreenBarLights, haloColor } from './ScreenBarHalo2';
import { TvTeachingReader } from './TvTeachingReader';
import { tvTeachingTopic } from '../tvTeaching';
import { useWorkstationTexture, useDocumentTexture } from './CollectionTextures';
import { tvProgram, useTvPresentationTexture } from './TvPresentationTexture';
import { TvScreenReader } from './TvScreenReader';
import { MonitorScreenReader } from './MonitorScreenReader';
import { MONITOR_SCREEN } from './monitorReading';
import { FOCUS, MONITOR, MOTION, PALETTE, ROOM, WALL_TV } from './config';
import { setWallTvHovered, useWallTvBacklight } from './hoverReactions';
import { TEACHING_WALL_POSE } from './config';
import { monitorReadingPose } from './monitorReading';
import { isScreenFocusSettled } from './screenFocus';

type DisplaysProps = Pick<StudioSceneProps, 'tvTeachingPath' | 'guidedSection' | 'entry' | 'compact' | 'ready' | 'selected' | 'onSelect' | 'reducedMotion' | 'halo' | 'presentations' | 'collection' | 'onTalk' | 'onTalkSlide' | 'onClose' | 'monitorScroll' | 'onRoomReady'>;

export function Displays({ tvTeachingPath, guidedSection, entry, compact, ready, selected, onSelect, reducedMotion, halo, presentations, collection, onTalk, onTalkSlide, onClose, monitorScroll, onRoomReady }: DisplaysProps) {
  const low = useRenderTier() === 'low';
  const bezelLight = useMemo(() => haloColor(halo.temperature), [halo.temperature]);
  const showMonitor = !tvTeachingPath && !(ACADEMIC_OFFICE && guidedSection === 2);
  const entryReader = ready && !selected && (entry === 'capture' || (!compact && entry === 'seated'));
  const lift = useThree(state=>deskLift(state.scene));
  const camera = useThree(state => state.camera);
  const { layout } = useArrangement();
  const monitorMaterial = useRef<MeshStandardMaterial>(null);
  const tvMaterial = useRef<MeshStandardMaterial>(null);
  const focusedScreenRef = useRef<'ai' | 'education' | null>(null);
  const cameraDirection = useMemo(() => new Vector3(), []);
  const { hovered: tvHovered } = useWallTvBacklight();
  const [monitorHovered, setMonitorHovered] = useState(false);
  const [focusedScreen, setFocusedScreen] = useState<'ai' | 'education' | null>(null);
  const [tvTreeScrollOffset, setTvTreeScrollOffset] = useState(0);
  useEffect(() => {
    focusedScreenRef.current = null;
    setFocusedScreen(null);
  }, [selected, Boolean(tvTeachingPath)]);
  useFrame((_, delta) => {
    if (tvMaterial.current) {
      const target = selected === 'education' ? 0.5 : tvHovered ? .18 : .1;
      tvMaterial.current.emissiveIntensity = reducedMotion ? target
        : MathUtils.damp(tvMaterial.current.emissiveIntensity, target, MOTION.object, delta);
    }
    const targetBrightness = selected === 'ai' ? 0.5 : monitorHovered ? .18 : .1;
    if (monitorMaterial.current) monitorMaterial.current.emissiveIntensity = reducedMotion ? targetBrightness
      : MathUtils.damp(monitorMaterial.current.emissiveIntensity, targetBrightness, MOTION.object, delta);
    if (selected !== 'ai' && selected !== 'education') return;
    const pose = moveFocus(selected === 'ai' ? monitorReadingPose() : tvTeachingPath ? TEACHING_WALL_POSE : FOCUS.education, selected, layout, lift.offset);
    const next = (tvTeachingPath && focusedScreenRef.current === 'education') || isScreenFocusSettled(true, camera.position, camera.getWorldDirection(cameraDirection), pose) ? selected : null;
    if (next === focusedScreenRef.current) return;
    focusedScreenRef.current = next;
    setFocusedScreen(next);
  });
  const monitor = useWorkstationTexture();
  const { talk, cover } = tvProgram({ collection, presentations });
  const board = useTvPresentationTexture({ ready, compact, cover, talk, presentations, treeScrollOffset: tvTreeScrollOffset });
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => { invalidate(); }, [invalidate]);
  // Priority 2 runs after OfficeRenderer's explicit gl.render at priority 1.
  const pendingFrame = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => {
    pendingFrame.current?.();
    pendingFrame.current = null;
  }, []);
  useFrame(({ gl, scene }) => {
    if (ready || pendingFrame.current || shadersPending(scene) || gl.getContext().isContextLost()) return;
    pendingFrame.current = afterOfficeFrame(gl.getContext(), onRoomReady);
  }, 2);
  const readingTV = focusedScreen === 'education';
  // On low-end devices build the archive during the approach. Only the
  // settled screen takes focus, accepts input or replaces the 3D display.
  const preparingTV = low && ready && selected === 'education';
  const teachingTopic = tvTeachingTopic(tvTeachingPath ?? null);
  const teachingCover = useDocumentTexture({ image: null, title: teachingTopic?.title ?? 'UBE & Teaching', eyebrow: 'Clinical practice · Teaching', detail: 'Explore the clinical and teaching portfolio', dark: true });
  const screenTexture = teachingTopic ? teachingCover : board;
  return (
    <group>
      <Movable id="desk" handle={false}>
        <group position={ROOM.monitor.position} rotation={[0, ROOM.monitor.rotation, 0]}>
          <group position={MONITOR_SCREEN.mount} rotation={[MONITOR_SCREEN.tilt, 0, 0]}>
            <ScreenBarLights power={showMonitor ? halo.power : 0} temperature={halo.temperature} />
          </group>
        </group>
        {showMonitor && <Interactive id="ai" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion}
          position={ROOM.monitor.position} rotation={ROOM.monitor.rotation} onHoverChange={setMonitorHovered}>
          <MonitorArm />
          <group name="Monitor display and ScreenBar" position={MONITOR_SCREEN.mount} rotation={[MONITOR_SCREEN.tilt, 0, 0]}>
            <Block size={[MONITOR.width, MONITOR.height, 0.027]} radius={0.008} color={PALETTE.ink} roughness={0.3} metalness={0.25} />
            <mesh name="Halo bezel reflection" position={[0, -.203, .0139]} raycast={() => undefined}>
              <planeGeometry args={[.628, .009]} />
              <meshStandardMaterial color={PALETTE.ink} roughness={.3} metalness={.25}
                emissive={bezelLight} emissiveIntensity={halo.power * (low ? .19 : .12)} />
            </mesh>
            <Block size={[0.3, 0.26, 0.035]} position={[0, 0, -0.025]} color={PALETTE.ink} radius={0.028} />
            <mesh visible={focusedScreen !== 'ai' && !entryReader} name="Desk monitor screen" userData={{ playbackStage: true }} position={MONITOR_SCREEN.surface}><planeGeometry args={[MONITOR.screenWidth, MONITOR.screenHeight]} /><meshStandardMaterial ref={monitorMaterial} map={monitor} emissiveMap={monitor} emissive={PALETTE.white} emissiveIntensity={0.1} roughness={0.4} /></mesh>
            {(focusedScreen === 'ai' || entryReader) && ready && <MonitorScreenReader active entry={entryReader} onEngage={entryReader ? () => onSelect('ai') : undefined} hovered={monitorHovered} scrollState={monitorScroll} publicationCount={collection.paperCount} presentationCount={presentations.length} onClose={onClose} />}
            <mesh position={[0.332, -0.203, 0.015]}><sphereGeometry args={[0.002, 8, 6]} /><meshBasicMaterial color={PALETTE.tealLight} /></mesh>
            <ScreenBarHalo2 power={halo.power} temperature={halo.temperature} />
          </group>
        </Interactive>}
      </Movable>
      <Interactive id="education" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion} position={ROOM.gallery.position} rotation={ROOM.gallery.rotation}
        fixed onHoverChange={setWallTvHovered}>
        <group name={WALL_TV.model}>
          <Block size={[WALL_TV.width, WALL_TV.height, WALL_TV.depth]} color={PALETTE.graphite} radius={0.005} roughness={0.32} metalness={0.5} />
          <mesh visible={focusedScreen !== 'education'} name="Wall TV screen" userData={{ playbackStage: true }} position={[0, 0.003, WALL_TV.depth / 2 + 0.001]}>
            <planeGeometry args={[WALL_TV.screenWidth, WALL_TV.screenHeight]} />
            {/* Keep the shallow screen clear of its chassis at distant, oblique camera angles. */}
            <meshStandardMaterial ref={tvMaterial} map={screenTexture} emissiveMap={screenTexture} emissive={PALETTE.white} emissiveIntensity={0.1} roughness={0.82}
              polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
          </mesh>
          {focusedScreen === 'education' && teachingTopic && <TvTeachingReader path={teachingTopic.path} onTalk={onTalk} onClose={onClose} />}
          {(readingTV || preparingTV) && !teachingTopic && <TvScreenReader active={readingTV} compact={compact} hovered={tvHovered} talk={talk} slide={collection.talkSlide} presentations={presentations}
            onTalk={onTalk} onSlide={onTalkSlide} onClose={onClose} treeScrollOffset={tvTreeScrollOffset} onTreeScrollOffset={setTvTreeScrollOffset} />}
          <mesh position={[WALL_TV.width / 2 - 0.034, -WALL_TV.height / 2 + 0.008, 0.017]}><sphereGeometry args={[0.0015, 8, 6]} /><meshBasicMaterial color={PALETTE.tealLight} /></mesh>
        </group>

      </Interactive>
    </group>
  );
}
