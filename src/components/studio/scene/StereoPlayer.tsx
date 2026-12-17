import { proposalMemory } from '../proposalMemory';
import { ProposalMemoryFrame } from './ProposalMemoryFrame';
import { ACADEMIC_OFFICE } from './roomEdition';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useArrangement } from '../arrangement';
import { focusFov, ROOM } from './config';
import { useSceneInspection } from './SceneInspection';
import { cancelSceneSingleAction } from './sceneGesture';
import { StereoControls } from './StereoControls';
import { useSceneAction } from './useSceneAction';
import { LpRack, RACK_CENTER } from './LpRack';
import { ALBUM_IDS, type AlbumId } from './MusicAlbums';
import { stereoTracks, useStereo } from './useStereo';
import { AR3aPair } from './AR3a';
import { VintageStereo } from './VintageStereo';
import './whisky-lecture.css';

const LpControls = lazy(() => import('./LpControls').then(({ LpControls }) => ({ default: LpControls })));

export function StereoPlayer({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const { width, height } = useThree(state => state.size);
  const canvas = useThree(state => state.gl.domElement);
  const { editing } = useArrangement();
  const { inspection, setInspection, setListening } = useSceneInspection();
  const fromSeat = useRef<typeof inspection>(null);
  const equalizing = inspection?.id === 'receiver-eq';
  const focused = equalizing || inspection?.id === 'vintage-stereo';
  const player = useStereo();
  const browsing = inspection?.id === 'lp-rack';
  const [album, setAlbum] = useState<AlbumId>(ALBUM_IDS[0]);
  const [atlas] = useState(() => ({ image: new Image(), uploaded: false }));
  const [selected, setSelected] = useState(false);
  const [preview, setPreview] = useState<AlbumId | null>(null);
  const pick = (id: AlbumId) => {
    setPreview(null);
    setAlbum(id);
    setSelected(true);
  };
  const playingAlbum = stereoTracks[player.index].albumId;
  const flip = useCallback((delta: number) => {
    setPreview(null);
    setAlbum(id => ALBUM_IDS[(ALBUM_IDS.indexOf(id) + delta + ALBUM_IDS.length) % ALBUM_IDS.length]);
  }, []);
  const inspect = useCallback((rack: boolean, eq = false) => {
    if (editing) return;
    const [x, y, z] = ROOM.stereo.position;
    const tangent = Math.tan(focusFov(null, width < 760, width, height) * Math.PI / 360);
    if (rack) {
      const distance = .2 + Math.max(1.24 * height / width, .86) / (2 * tangent);
      setInspection({ id: 'lp-rack', collection: true, target: [x,y,z],
        position: [x, y + .28 * distance, z - distance] });
      return;
    }
    if (eq) {
      const landscape = width >= 620 && height <= 530;
      const space = Math.max(100, height - (landscape ? 305 : 390));
      const span = width < 520 ? .31 : .53;
      const distance = Math.max(span * height / width, .155 * height / space) / (2 * tangent);
      const center = x + (width < 520 ? .216 : .25);
      setInspection({ id: 'receiver-eq', collection: true, offsetY: landscape ? 82 : Math.min(141, (height - 210) / 2),
        target: [center, y + .063, z - .2], position: [center, y + .063 + distance * .09, z - .2 - distance] });
      return;
    }
    const distance = .18 + Math.max(1.44 * height / width, .83 * height / Math.max(120, height - 144)) / (2 * tangent);
    setInspection({ id: 'vintage-stereo', collection: true, offsetY: 24,
      position: [x, y + .31 + distance * .5, z - distance], target: [x, y + .31, z] });
  }, [editing, height, width, setInspection]);
  const browse = useCallback(() => {
    setPreview(null);
    setAlbum(playingAlbum);
    setSelected(false);
    inspect(true);
  }, [inspect, playingAlbum]);
  useEffect(() => {
    if (inspection?.seat === 'sofa') fromSeat.current = inspection;
    else if (!browsing && !focused) fromSeat.current = null;
    setListening(!!fromSeat.current && player.status === 'playing');
  }, [inspection, browsing, focused, player.status, setListening]);
  useEffect(() => {
    if (inspection?.seat !== 'sofa') return;
    canvas.addEventListener('office:seated-lp', browse);
    return () => canvas.removeEventListener('office:seated-lp', browse);
  }, [canvas, inspection, browse]);
  const play = (index: number) => {
    if (index === player.index && player.status === 'paused' && player.cue.album === playingAlbum) player.toggle();
    else player.play(index, true);
    setSelected(false);
    inspect(false);
  };
  const close = useCallback(() => {
    cancelSceneSingleAction(canvas);
    setInspection(fromSeat.current);
  }, [canvas, setInspection]);
  const previousFraming = useRef(inspect);
  useEffect(() => {
    if (previousFraming.current !== inspect && (focused || browsing)) inspect(browsing, equalizing);
    previousFraming.current = inspect;
  }, [focused, browsing, equalizing, inspect]);
  useEffect(() => {
    if (!focused && !browsing) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.fullscreenElement || document.querySelector('dialog:modal')) return;
      if (browsing && !selected && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        flip(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'Escape') {
        if (equalizing) {
          event.stopImmediatePropagation();
          inspect(false);
        } else if (browsing && selected) setSelected(false);
        else close();
      } else return;
      event.preventDefault();
      if (browsing) event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, browsing || equalizing);
    return () => window.removeEventListener('keydown', key, browsing || equalizing);
  }, [focused, browsing, selected, flip, close, equalizing, inspect]);
  const action = useSceneAction({ disabled: editing, onActivate: focused ? player.toggle : () => inspect(false) });
  const rack = useSceneAction({ disabled: editing || browsing, onActivate: browse });
  return <><group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]} name="Vintage stereo">
    {ACADEMIC_OFFICE && <group name="Proposal on console" position={[-.756, 0, .03]} scale={1.90}>
      <ProposalMemoryFrame {...proposalMemory} position={[0, 0, 0]} posterSrc="/models/proposal-memory/poster-room.webp" reducedMotion={reducedMotion} />
    </group>}
    <group name="Inspect vintage stereo" {...action.handlers}>
      <VintageStereo player={player} focused={focused} reducedMotion={reducedMotion} />
      {!editing && !focused && <Html center position={[0, .08, .18]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect vintage stereo"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) inspect(false); }} />
      </Html>}
    </group>
  </group>
  <group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]}>
    <group name="Inspect LP rack" {...rack.handlers}>
      <mesh name="LP rack tap surface" visible={false} position={[...RACK_CENTER]}>
        <boxGeometry args={[.46, .32, .36]} />
      </mesh>
      <LpRack cue={player.cue} atlas={atlas} album={preview ?? album} focused={browsing} selected={browsing && selected} reducedMotion={reducedMotion} />
      {!editing && !browsing && <Html center position={[...RACK_CENTER]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect LP rack"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) browse(); }} />
      </Html>}
    </group>
  </group>
  <group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]}>
    {browsing ? <Suspense fallback={null}><LpControls album={album} hovered={preview} selected={selected} player={player} flip={flip}
      pendingCover={atlas.uploaded ? undefined : atlas.image}
      preview={setPreview} pick={pick} select={() => pick(album)} back={() => setSelected(false)} close={close} play={play} /></Suspense>
      : <StereoControls player={player} equalizing={equalizing} toggleEQ={() => inspect(false, !equalizing)} focused={focused} close={close} browse={browse} />}
  </group>
  <AR3aPair readBass={reducedMotion ? undefined : player.readBass} /></>;
}
