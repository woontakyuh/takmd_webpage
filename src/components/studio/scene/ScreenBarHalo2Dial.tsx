import { useSceneAction } from './useSceneAction';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { useArrangement } from '../arrangement';
import type { ReactNode } from 'react';
import { CanvasTexture, CylinderGeometry, SRGBColorSpace } from 'three';
import type { StudioSceneProps } from '../types';
import type { Point } from './config';
import { HALO_DIAL as DIAL, haloDialFocus, haloDialId, haloPanelBounds } from './haloDialLayout';
import { useSceneInspection } from './SceneInspection';
import { deskLift } from './motionDeskLayout';
import { useRoomControlPanelAnchor } from './useRoomControlPanelAnchor';

const TILT_TANGENT = Math.tan(DIAL.topTilt);
const TOP_CENTER_HEIGHT = DIAL.maxHeight - DIAL.metalRadius * TILT_TANGENT;
const SHELL_HEIGHT = TOP_CENTER_HEIGHT - DIAL.baseHeight;
const SURFACE_ROTATION = -Math.PI / 2 + DIAL.topTilt;

type HaloDialProps = {
  readonly position: Point;
  readonly preserveView: boolean;
} & Pick<StudioSceneProps, 'halo' | 'onHaloControls' | 'roomControlPanel'>;

export function ScreenBarHalo2Dial({ position, preserveView, halo, onHaloControls, roomControlPanel }: HaloDialProps) {
  const shell = useMemo(() => createSlopedDialShell(), []);
  const display = useHaloDialDisplay(halo);
  const { scene, size } = useThree();
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const dialGroup = useRoomControlPanelAnchor('halo', roomControlPanel, haloPanelBounds);
  const { handlers } = useSceneAction({
    disabled: editing,
    onActivate: () => {
      onHaloControls();
      const panel = roomControlPanel?.current;
      if (!panel || !dialGroup.current || preserveView || inspection || deskLift(scene).moving) return;
      setInspection(haloDialFocus(dialGroup.current, size.width, size.height, panel.offsetHeight || 380));
    },
  });

  useLayoutEffect(() => {
    const panel = roomControlPanel?.current;
    if (!panel || inspection?.id !== haloDialId) return;
    // The popover owns its close button, light dismiss and Escape. Only undo
    // a camera move made by this dial, never another exhibit's inspection.
    const sync = (event?: Event) => {
      if (!panel.matches(':popover-open') || panel.dataset.device !== 'halo') {
        if (event?.type === 'toggle') setInspection(null);
        return;
      }
      if (!dialGroup.current) return;
      const pose = haloDialFocus(dialGroup.current, size.width, size.height, panel.offsetHeight);
      if (pose.offsetX !== inspection.offsetX || pose.offsetY !== inspection.offsetY ||
          pose.position.some((v, i) => Math.abs(v - inspection.position[i]) > 1e-5)) setInspection(pose);
    };
    const resize = new ResizeObserver(() => sync());
    resize.observe(panel);
    panel.addEventListener('toggle', sync);
    return () => {
      resize.disconnect();
      panel.removeEventListener('toggle', sync);
    };
  }, [inspection, setInspection, dialGroup, roomControlPanel, size.width, size.height]);
  useEffect(() => () => shell.dispose(), [shell]);

  return <group ref={dialGroup} name="ScreenBar Halo 2 wireless dial" position={[...position]} {...handlers}>
    <mesh name="thin dark rubber dial base" position={[0, DIAL.baseHeight / 2, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[DIAL.diameter / 2, DIAL.diameter / 2, DIAL.baseHeight, 64]} />
      <meshStandardMaterial color="#181A18" roughness={0.88} metalness={0.04} />
    </mesh>
    <mesh name="sloped grey aluminium dial shell" geometry={shell} castShadow receiveShadow>
      <meshPhysicalMaterial color="#6D716E" roughness={0.31} metalness={0.84}
        clearcoat={0.08} clearcoatRoughness={0.46} />
    </mesh>
    <SlopedSurface offset={0.00016}>
      <mesh name="dark metal rotating ring" castShadow receiveShadow>
        <circleGeometry args={[DIAL.rotatingRingRadius, 64]} />
        <meshPhysicalMaterial color="#4A4E4B" roughness={0.29} metalness={0.82}
          clearcoat={0.11} clearcoatRoughness={0.42} />
      </mesh>
    </SlopedSurface>
    <SlopedSurface offset={0.00038}>
      <mesh name="recessed round black glass touch panel" castShadow receiveShadow>
        <circleGeometry args={[DIAL.glassRadius, 64]} />
        <meshPhysicalMaterial color="#090B0A" roughness={0.14} metalness={0.3}
          clearcoat={0.76} clearcoatRoughness={0.16} />
      </mesh>
    </SlopedSurface>
    <SlopedSurface offset={0.00061}>
      <mesh name="wireless dial circular OLED readout">
        <circleGeometry args={[DIAL.glassRadius * 0.95, 64]} />
        <meshBasicMaterial map={display} transparent alphaTest={0.03} depthWrite={false} toneMapped={false} />
      </mesh>
    </SlopedSurface>
  </group>;
}

function SlopedSurface({ offset, children }: { readonly offset: number; readonly children: ReactNode }) {
  return <group position={[0, TOP_CENTER_HEIGHT + Math.cos(DIAL.topTilt) * offset, Math.sin(DIAL.topTilt) * offset]}
    rotation={[SURFACE_ROTATION, 0, 0]}>
    {children}
  </group>;
}

function createSlopedDialShell() {
  const geometry = new CylinderGeometry(DIAL.metalRadius, DIAL.metalRadius, SHELL_HEIGHT, 64, 1, false);
  const positions = geometry.getAttribute('position');
  const topEdge = 0;
  for (let index = 0; index < positions.count; index += 1) {
    if (positions.getY(index) > topEdge) {
      positions.setY(index, positions.getY(index) - positions.getZ(index) * TILT_TANGENT);
    }
  }
  positions.needsUpdate = true;
  geometry.translate(0, DIAL.baseHeight + SHELL_HEIGHT / 2, 0);
  geometry.computeVertexNormals();
  return geometry;
}

function useHaloDialDisplay({ power, brightness, temperature }: StudioSceneProps['halo']) {
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 768;
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.generateMipmaps = false;
    return { canvas, texture: result };
  }, []);
  useEffect(() => {
    const context = canvas.getContext('2d');
    if (!context) return;
    drawDialDisplay(context, canvas.width, canvas.height, { power, brightness, temperature });
    texture.needsUpdate = true;
  }, [canvas, power, brightness, temperature, texture]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function drawDialDisplay(context: CanvasRenderingContext2D, width: number, height: number, halo: StudioSceneProps['halo']) {
  const center = width / 2;
  const muted = 'rgba(191, 204, 194, 0.66)';
  const bright = 'rgba(224, 233, 224, 0.94)';
  context.clearRect(0, 0, width, height);
  drawBrightnessIcon(context, 174, 286, muted);
  drawTemperatureIcon(context, 587, 386, muted);
  drawBrightnessIcon(context, 174, 483, muted);
  context.fillStyle = bright;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '500 65px Arial, sans-serif';
  context.fillText(`${Math.round(halo.power * 100)}%`, center, 286);
  context.fillText(halo.power <= 0 ? 'OFF' : `${Math.round(halo.temperature)} K`, center, 386);
  context.fillText(`${Math.round(halo.brightness * 100)}%`, center, 483);
  context.fillStyle = muted;
  context.font = '500 31px Arial, sans-serif';
  context.fillText('BenQ', 466, 168);

}

function drawBrightnessIcon(context: CanvasRenderingContext2D, x: number, y: number, color: string) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 5;
  context.beginPath();
  context.arc(x, y, 24, 0, Math.PI * 2);
  context.stroke();
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    const start = 36;
    const end = 51;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * start, y + Math.sin(angle) * start);
    context.lineTo(x + Math.cos(angle) * end, y + Math.sin(angle) * end);
    context.stroke();
  }
  context.restore();
}

function drawTemperatureIcon(context: CanvasRenderingContext2D, x: number, y: number, color: string) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = 5;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(x, y - 40);
  context.lineTo(x, y + 16);
  context.arc(x, y + 28, 14, 0, Math.PI * 2);
  context.moveTo(x - 11, y - 40);
  context.lineTo(x + 11, y - 40);
  context.stroke();
  context.restore();
}
