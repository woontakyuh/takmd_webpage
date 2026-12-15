import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useState } from 'react';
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

export function StereoPlayer({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const { width, height } = useThree(state => state.size);
  const canvas = useThree(state => state.gl.domElement);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const focused = inspection?.id === 'vintage-stereo';
  const player = useStereo();
  const browsing = inspection?.id === 'lp-rack';
  const [album, setAlbum] = useState<AlbumId>(ALBUM_IDS[0]);
  const [selected, setSelected] = useState(false);
  const [transfer, setTransfer] = useState(0);
  const playingAlbum = stereoTracks[player.index].albumId;
  const flip = useCallback((delta: number) => {
    setAlbum(id => ALBUM_IDS[(ALBUM_IDS.indexOf(id) + delta + ALBUM_IDS.length) % ALBUM_IDS.length]);
  }, []);
  const inspect = useCallback((rack: boolean) => {
    if (editing) return;
    const [x, y, z] = ROOM.stereo.position;
    const tangent = Math.tan(focusFov(null, width < 760, width, height) * Math.PI / 360);
    if (rack) {
      const [dx, dy, dz] = RACK_CENTER;
      const target = [x - dx, y + dy + .055, z - dz - .055] as const;
      const distance = .13 + Math.max(.47 * height / width, .56 * height / Math.max(120, height - 150)) / (2 * tangent);
      setInspection({ id: 'lp-rack', collection: true, offsetY: 36, target,
        position: [target[0] + .12 * distance, target[1] + .38 * distance, target[2] - distance] });
      return;
    }
    const center = x - RACK_CENTER[0] * .3;
    const distance = .18 + Math.max(1.44 * height / width, .62 * height / Math.max(120, height - 144)) / (2 * tangent);
    setInspection({ id: 'vintage-stereo', collection: true, offsetY: 24,
      position: [center, y + .17 + distance * .5, z - distance], target: [center, y + .17, z] });
  }, [editing, height, width, setInspection]);
  const browse = () => {
    setAlbum(playingAlbum);
    setSelected(false);
    inspect(true);
  };
  const play = (index: number) => {
    player.play(index);
    setTransfer(value => value + 1);
    setSelected(false);
    inspect(false);
  };
  const close = useCallback(() => {
    cancelSceneSingleAction(canvas);
    setInspection(null);
  }, [canvas, setInspection]);
  useEffect(() => {
    if (focused || browsing) inspect(browsing);
  }, [focused, browsing, inspect]);
  useEffect(() => {
    if (!focused && !browsing) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.fullscreenElement || document.querySelector('dialog:modal')) return;
      if (browsing && !selected && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        flip(event.key === 'ArrowRight' ? 1 : -1);
      } else if (event.key === 'Escape') {
        if (browsing && selected) setSelected(false);
        else close();
      } else return;
      event.preventDefault();
      if (browsing) event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, browsing);
    return () => window.removeEventListener('keydown', key, browsing);
  }, [focused, browsing, selected, flip, close]);
  const action = useSceneAction({ disabled: editing, visualAccent: !focused, onActivate: focused ? player.toggle : () => inspect(false) });
  const rack = useSceneAction({ disabled: editing || (browsing && selected), visualAccent: !browsing,
    onActivate: browsing ? () => setSelected(true) : browse });
  return <group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]} name="Vintage stereo">
    <group name="Inspect vintage stereo" {...action.handlers}>
      <VintageStereo playing={player.status === 'playing'} transfer={transfer} album={playingAlbum} reducedMotion={reducedMotion} />
      {!editing && !focused && <Html center position={[0, .08, .18]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect vintage stereo"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) inspect(false); }} />
      </Html>}
    </group>
    <group name="Inspect LP rack" {...rack.handlers}>
      <LpRack album={album} focused={browsing} selected={browsing && selected} reducedMotion={reducedMotion} />
      {!editing && !browsing && <Html center position={[...RACK_CENTER]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect LP rack"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) browse(); }} />
      </Html>}
    </group>
    {browsing ? <LpControls album={album} selected={selected} player={player} flip={flip}
      select={() => setSelected(true)} back={() => setSelected(false)} close={close} play={play} />
      : <StereoControls player={player} focused={focused} close={close} browse={browse} />}
  </group>;
}
