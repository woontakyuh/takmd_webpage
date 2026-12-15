import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect } from 'react';
import { useArrangement } from '../arrangement';
import { focusFov, ROOM } from './config';
import { useSceneInspection } from './SceneInspection';
import { cancelSceneSingleAction } from './sceneGesture';
import { StereoControls } from './StereoControls';
import { useSceneAction } from './useSceneAction';
import { useStereo } from './useStereo';
import { VintageStereo } from './VintageStereo';
import './whisky-lecture.css';

export function StereoPlayer() {
  const { width, height } = useThree(state => state.size);
  const canvas = useThree(state => state.gl.domElement);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const focused = inspection?.id === 'vintage-stereo';
  const player = useStereo();
  const open = useCallback(() => {
    if (editing) return;
    const [x, y, z] = ROOM.stereo.position;
    const tangent = Math.tan(focusFov(null, width < 760, width, height) * Math.PI / 360);
    const distance = .18 + Math.max(1.09 * height / width, .41 * height / Math.max(120, height - 144)) / (2 * tangent);
    setInspection({ id: 'vintage-stereo', collection: true, offsetY: 24,
      position: [x, y + .07 + distance * .5, z - distance], target: [x, y + .07, z] });
  }, [editing, height, width, setInspection]);
  const close = useCallback(() => {
    cancelSceneSingleAction(canvas);
    setInspection(null);
  }, [canvas, setInspection]);
  useEffect(() => {
    if (!focused) return;
    open();
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.fullscreenElement) return;
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [focused, open, close]);
  const action = useSceneAction({ disabled: editing, visualAccent: !focused, onActivate: focused ? player.toggle : open });
  return <group position={[...ROOM.stereo.position]} rotation={[0, ROOM.stereo.rotation, 0]} name="Vintage stereo">
    <group name="Inspect vintage stereo" {...action.handlers}>
      <VintageStereo playing={player.status === 'playing'} />
      {!editing && !focused && <Html center position={[0, .08, .18]} style={{ pointerEvents: 'none' }}>
        <button className="whisky-lecture-trigger" type="button" aria-label="Inspect vintage stereo"
          onClick={event => { event.stopPropagation(); if (event.detail === 0) open(); }} />
      </Html>}
    </group>
    <StereoControls player={player} focused={focused} close={close} />
  </group>;
}
