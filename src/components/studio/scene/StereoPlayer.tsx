import { librarySample } from './officeFinishes';
import { lpShelf } from './modularParts';
import { onLibrary } from './officePlan';
import { proposalMemory } from '../proposalMemory';
import { ProposalMemoryFrame } from './ProposalMemoryFrame';
import { ACADEMIC_OFFICE } from './roomEdition';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useArrangement } from '../arrangement';
import { focusFov, ROOM } from './config';
import { useSceneInspection } from './SceneInspection';
import { cancelSceneSingleAction } from './sceneGesture';
import { StereoControls } from './StereoControls';
import { useSceneAction } from './useSceneAction';
import { LpControls } from './LpControls';
import { LpRack, RACK_CENTER } from './LpRack';
import { ALBUM_IDS, type AlbumId } from './MusicAlbums';
import { stereoTracks, useStereo } from './useStereo';
import { VintageStereo } from './VintageStereo';
import './whisky-lecture.css';

const modular = librarySample !== 'S0';
const rackOrigin = modular
  ? onLibrary([lpShelf[0], lpShelf[1]-RACK_CENTER[1], lpShelf[2]]) : ROOM.stereo.position;

export function StereoPlayer({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const { width, height } = useThree(state => state.size);
  const canvas = useThree(state => state.gl.domElement);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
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
      const [rx, ry, rz] = rackOrigin;
      setInspection({ id: 'lp-rack', collection: true, target: [rx,ry,rz],
        position: modular ? [rx+distance,ry+.28*distance,rz] : [rx,ry+.28*distance,rz-distance] });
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
  const browse = () => {
    setPreview(null);
    setAlbum(playingAlbum);
    setSelected(false);
    inspect(true);
  };
  const play = (index: number) => {
    player.play(index, true);
    setSelected(false);
    inspect(false);
  };
  const close = useCallback(() => {
    cancelSceneSingleAction(canvas);
    setInspection(null);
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
  const action = useSceneAction({ disabled: editing, visualAccent: !focused, onActivate: focused ? player.toggle : () => inspect(false) });
  const rack = useSceneAction({ disabled: editing || browsing, onActivate: browse });
  return <><group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]} name="Vintage stereo">
    {ACADEMIC_OFFICE && <group name="Proposal on console" position={[-.756, 0, .03]} scale={1.90}>
      <ProposalMemoryFrame {...proposalMemory} position={[0, 0, 0]} posterSrc="/models/proposal-memory/poster-room.webp" reducedMotion={reducedMotion} />
    </group>}
    <group name="Inspect vintage stereo" {...action.handlers}>
      <VintageStereo player={player} focused={focused} album={playingAlbum} reducedMotion={reducedMotion} />
      {!editing && !focused && <Html center position={[0, .08, .18]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect vintage stereo"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) inspect(false); }} />
      </Html>}
    </group>
  </group>
  <group position={[...rackOrigin]} rotation={[0, modular ? Math.PI/2 : ROOM.stereo.rotation, 0]}>
    <group name="Inspect LP rack" {...rack.handlers}>
      <mesh visible={false} position={[...RACK_CENTER]}>
        <boxGeometry args={[.46, .32, .36]} />
      </mesh>
      <LpRack atlas={atlas} album={preview ?? album} focused={browsing} selected={browsing && selected} reducedMotion={reducedMotion} />
      {!editing && !browsing && <Html center position={[...RACK_CENTER]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect LP rack"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) browse(); }} />
      </Html>}
    </group>
  </group>
  <group position={browsing ? [...rackOrigin] : [...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]}>
    {browsing ? <LpControls album={album} hovered={preview} selected={selected} player={player} flip={flip}
      pendingCover={atlas.uploaded ? undefined : atlas.image}
      preview={setPreview} pick={pick} select={() => pick(album)} back={() => setSelected(false)} close={close} play={play} />
      : <StereoControls player={player} equalizing={equalizing} toggleEQ={() => inspect(false, !equalizing)} focused={focused} close={close} browse={browse} />}
  </group></>;
}
