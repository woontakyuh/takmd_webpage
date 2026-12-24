import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, CylinderGeometry, Float32BufferAttribute, PlaneGeometry, SRGBColorSpace } from 'three';
import { Block, Rod } from './Primitives';
import { FenderBadge } from './FenderBadge';
import { inputHardware, inputX } from './guitarLead';
import { ACADEMIC_OFFICE } from './roomEdition';
import { block, join, useDisposeGeometry } from './SeatingGeometry';

export const DELUXE_REVERB_DIMENSIONS = { width: 0.622, height: 0.445, depth: 0.241 } as const;

const knobs = [-.197,-.158,-.119,-.006,.036,.078,.12,.162,.204];
const labels = ['VOLUME','TREBLE','BASS','VOLUME','TREBLE','BASS','REVERB','SPEED','INTENSITY'];

// Reserve the upper quarter of the existing grille canvas for the silk screen.
function faceplate(c: CanvasRenderingContext2D) {
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = '#b4b2a8';
  c.fillRect(0,0,768,512);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#171817';
  c.fillRect(0,0,768,128);
  c.fillStyle = '#f3eee3';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 12px Arial';
  const px = (x: number) => 384 + x * 768 / .568;
  for (const [i,x] of inputX.entries()) {
    if (i % 2 === 0) {
      const center = px((x + inputX[i+1]) / 2);
      c.fillText(i ? 'VIBRATO' : 'NORMAL', center, 14);
      c.fillText('INPUTS', center, 103);
    }
    c.fillText(i % 2 ? '2' : '1', px(x), 40);
  }
  for (const [i,x] of knobs.entries()) {
    c.fillText(labels[i], px(x), 106, 48);
    for (let j=0; j<10; j++) {
      const angle = (j/9 - .5) * 4.6;
      c.fillRect(px(x)+Math.sin(angle)*22-1, 67-Math.cos(angle)*30, 2, 3);
    }
  }
  c.fillText('PILOT',px(.252),106);
}

function useGrilleTexture(): CanvasTexture {
  const anisotropy = useThree(state => Math.min(8, Math.max(1, state.gl.capabilities.getMaxAnisotropy())));
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#aaa99f';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.lineWidth = 1;
      for (let x = -512; x < 1024; x += 7) {
        context.strokeStyle = '#d9d6c9';
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x + 512, 512); context.stroke();
        context.strokeStyle = '#666761';
        context.beginPath(); context.moveTo(x + 3, 0); context.lineTo(x + 515, 512); context.stroke();
      }
      context.globalAlpha = 0.35;
      for (let x = 0; x < 768; x += 8) {
        context.strokeStyle = '#3d3e3b';
        context.beginPath(); context.moveTo(x, 0); context.lineTo(x - 512, 512); context.stroke();
      }
      faceplate(context);
    }
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.anisotropy = anisotropy;
    return result;
  }, [anisotropy]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function panelGeometry() {
  const linen = block([.584,.25,.012], [0,.171,.126], .004);
  const plate = new PlaneGeometry(.568,.069).translate(0,.344,.13215);
  for (const part of [linen, plate]) {
    const uv = part.attributes.uv;
    for (let i=0; i<uv.count; i++) {
      uv.setY(i, part === linen ? .008 + .734 * uv.getY(i) : .758 + .234 * uv.getY(i));
    }
  }
  const controls = knobs.flatMap(x => {
    const knob = new CylinderGeometry(.012,.012,.012,16).rotateX(Math.PI/2).translate(x,.342,.1382);
    knob.setAttribute('color', new Float32BufferAttribute(new Float32Array(knob.attributes.position.count * 3).fill(.009),3));
    const pointer = block([.0018,.007,.0008],[x,.3495,.1446]);
    return [knob,pointer];
  });
  return { face: join([linen,plate]), controls: join(controls), inputs: inputHardware(ACADEMIC_OFFICE) };
}

function ControlPanel() {
  const grille = useGrilleTexture();
  const parts = useMemo(panelGeometry, []);
  useDisposeGeometry(parts);
  return <group>
    <Block size={[.574,.075,.012]} position={[0,.344,.126]} color="#171817" radius={.004} roughness={.38} metalness={.18} />
    <mesh geometry={parts.face} castShadow receiveShadow>
      <meshStandardMaterial map={grille} roughness={.86} />
    </mesh>
    <mesh name="Deluxe Reverb input jacks" geometry={parts.inputs} castShadow receiveShadow>
      <meshStandardMaterial color="#e8e6de" metalness={.79} roughness={.22} />
    </mesh>
    <mesh geometry={parts.controls} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={.48} />
    </mesh>
    <mesh position={[.252,.348,.14]}>
      <sphereGeometry args={[0.008, 18, 10]} /><meshStandardMaterial color="#a71912" emissive="#7e0d09" emissiveIntensity={0.22} roughness={0.3} />
    </mesh>
  </group>;
}

export function DeluxeReverb() {
  return <group name="Fender 65 Deluxe Reverb amplifier">
    <Block size={[0.622, 0.39, 0.241]} position={[0, 0.215, 0]} color="#171816" radius={0.018} roughness={0.88}
      material={{ bumpScale: 0.002 }} />
    <Block size={[0.606, 0.016, 0.014]} position={[0, 0.302, 0.128]} color="#171817" radius={0.003} roughness={0.76} />
    <ControlPanel />
    <group position={[-0.185, 0.247, 0.134]}><FenderBadge /></group>
    <group name="molded strap handle">
      <Rod from={[-0.115, 0.413, 0]} to={[-0.075, 0.435, 0]} radius={0.009} color="#20211e" metalness={0.05} />
      <Rod from={[-0.075, 0.435, 0]} to={[0.075, 0.435, 0]} radius={0.01} color="#20211e" metalness={0.05} />
      <Rod from={[0.075, 0.435, 0]} to={[0.115, 0.413, 0]} radius={0.009} color="#20211e" metalness={0.05} />
      {[-0.12, 0.12].map(x => <Block key={x} size={[0.04, 0.012, 0.035]} position={[x, 0.407, 0]} color="#a6a8a4" radius={0.004} metalness={0.8} roughness={0.24} />)}
    </group>
    {[-0.255, 0.255].map(x => <Block key={x} size={[0.045, 0.034, 0.14]} position={[x, 0.017, 0]} color="#111210" radius={0.006} roughness={0.9} />)}
    {[-0.298, 0.298].map(x => <Block key={x} size={[0.025, 0.35, 0.014]} position={[x, 0.215, 0.128]} color="#1b1c1a" radius={0.003} roughness={0.82} />)}
  </group>;
}
