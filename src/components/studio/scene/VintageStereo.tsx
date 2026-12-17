import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Frustum, MathUtils, Matrix4, SRGBColorSpace } from 'three';
import type { BufferGeometry, Group, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { useRenderTier } from './Device';
import { changingRecords, recordPose, slotX, slotY } from './recordCue';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import type { AlbumId } from './MusicAlbums';
import type { useStereo } from './useStereo';
import { dialAngle, dialNames, dials } from './receiver';
import { animationCadence } from './riverCadence';

const ReceiverTargets = lazy(() => import('./ReceiverControls').then(module => ({ default: module.ReceiverTargets })));

const nickel = '#dbd6c9', steel = '#928d82', black = '#262422', trim = '#544e42';
const movingControl = { staticMerge: 'receiver-control' };
const controls = [-157, -121, -84, ...dialNames.map(name => dials[name].x)];
const keys = ['LOUD', 'LOW', '◀', '▶', 'HIGH', 'MUTE'];

function surface(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const image = document.createElement('canvas');
  image.width = width; image.height = height;
  const context = image.getContext('2d');
  if (context) paint(context);
  const map = new CanvasTexture(image);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function walnut() {
  return surface(512, 256, c => {
    c.fillStyle = '#82492d';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 640; i++) {
      c.strokeStyle = i % 3 ? '#2f150c45' : '#e8ab6f66';
      c.lineWidth = .4 + .35 * Math.sin(i * 8);
      c.beginPath();
      for (let x = 0; x <= 512; x += 4) {
        const y = (i * 37.23) % 266 - 5;
        c.lineTo(x, y + 3 * Math.sin(y * .12 + x * .021) + 1.5 * Math.sin(y * .01 - x * .036) + .42 * Math.cos(x * 7 + i));
      }
      c.stroke();
    }
  });
}

function receiverFace(on: boolean) {
  return surface(1600, 384, c => {
    c.scale(4, 4);
    const gradient = c.createLinearGradient(0, 0, 0, 96);
    gradient.addColorStop(0, '#e6dfcc'); gradient.addColorStop(.53, '#bdb5a4'); gradient.addColorStop(1, '#eee6d4');
    c.fillStyle = gradient; c.fillRect(0, 0, 400, 96);
    for (let y = 0; y < 384; y++) {
      c.fillStyle = y % 5 === 2 ? '#fffcf333' : '#55433311';
      c.fillRect(0, y / 4, 352 + 48 * Math.sin(y * 64), .18);
    }
    const text = (s: string, x: number, y: number, size: number, color = '#28221c') => {
      c.fillStyle = color; c.font = `bold ${size}px Arial`; c.textAlign = 'center'; c.fillText(s, x, y);
    };
    c.save(); c.translate(28, 9); c.scale(.54, .8);
    c.fillStyle = '#191b19'; c.fillRect(0, 0, 400, 50);
    const glass = c.createLinearGradient(0, 0, 0, 50);
    glass.addColorStop(0, on ? '#784824' : '#292923');
    glass.addColorStop(.42, on ? '#322112' : '#121516');
    glass.addColorStop(1, on ? '#613512' : '#24221f');
    c.fillStyle = glass; c.fillRect(4, 4, 392, 42);
    const ink = on ? '#ffdc8d' : '#b5ad96';
    text('T H E    F I S H E R', 215, 10, 8, ink);
    c.save(); c.translate(-18, 10); c.scale(1.23, .79);
    for (let i = 0; i <= 100; i++) {
      const x = 85 + i * 2.39;
      const h = i % 10 === 0 ? 5 : i % 5 === 0 ? 3 : 1.6;
      c.fillStyle = ink;
      c.fillRect(x, 21 - h, .55, h); c.fillRect(x, 26, .55, h * .8);
      if (i % 10 === 0) text(String(88 + i / 5), x, 14, 5.4, ink);
    }
    text('FM', 69, 16, 5, ink); text('AM', 69, 36, 5, ink);
    [54, 60, 65, 70, 80, 90, 100, 120, 140, 160].forEach((n, i) => text(String(n), 85 + i * 26.5, 37, 4.7, ink));
    c.fillStyle = on ? '#ff693d' : '#955746'; c.fillRect(206, 5, 1.2, 40);
    c.restore();
    c.fillStyle = on ? '#ffce79' : '#a7a18e'; c.fillRect(10, 9, 43, 32);
    for (let i = -8; i <= 8; i++) {
      c.save(); c.translate(31.5, 38); c.rotate(i * .092);
      c.fillStyle = i > 5 ? '#b63f1e' : black; c.fillRect(-.35, -26, .7, i % 2 ? 2 : 4); c.restore();
    }
    text('SIGNAL', 31.5, 30, 3.8);
    c.save(); c.translate(31.5, 39); c.rotate(on ? .3 : -.68); c.fillStyle = '#692e1e'; c.fillRect(-.45, -25, .85, 25); c.restore();
    c.fillStyle = '#ffffff11'; c.fillRect(0, 0, 400, 16); c.restore();
    text('MANUAL', 285, 11, 3.2); text('TUNING', 285, 15, 3.2);
    text('TUNE - O - MATIC', 349, 5, 3.5);
    text('500-TX', 385, 15, 5.3);
    text('PHONES', 16, 82, 3.2);
    for (let i = 0; i < 4; i++) {
      const x = 326 + i * 13;
      c.fillStyle = black; c.fillRect(x, 8, 5, 27);
      c.fillStyle = on ? '#ff6331' : '#a64c3c'; c.fillRect(x, 29 - i * 3, 5, 1.3);
      for (let j = 0; j < 9; j++) c.fillRect(x - 2.7, 10 + j * 2.8, 2, .35);
    }
    const labels = ['SELECTOR', 'SPEAKERS', 'MODE', 'BASS', 'TREBLE', 'BALANCE', 'VOLUME'];
    controls.forEach((x, i) => {
      text(labels[i], x + 200, 57, 3.6);
      for (let k = -5; k <= 5; k++) {
        c.save(); c.translate(x + 200, 75); c.rotate(k * .43);
        c.fillStyle = trim; c.fillRect(-.37, i === 6 ? -16 : -13, .74, 1.6); c.restore();
      }
    });
    keys.forEach((s, i) => text(s, 315 + i * 12, 65, 2.7));
    text('SOLID STATE', 347, 87, 3.1); text('FM-AM STEREO RECEIVER', 347, 92, 3.1);
  });
}

function vinylAtlas() {
  return surface(2048, 1536, c => ALBUM_IDS.forEach((album, i) => {
    const info = MUSIC_ALBUMS[album];
    c.save();
    c.translate((i % 4) * 512, Math.floor(i / 4) * 512);
    c.scale(2 / 3, 2 / 3);
    c.translate(384, 384);
    c.fillStyle = '#141518'; c.fillRect(-384, -384, 768, 768);
    for (let i = 138; i < 380; i += 2) {
      c.beginPath(); c.arc(0, 0, i, 0, Math.PI * 2);
      c.strokeStyle = i % 48 < 4 ? '#494a4d' : '#26272a'; c.lineWidth = .8; c.stroke();
    }
    c.fillStyle = ['#a03321', '#723d4b', '#235976', '#326553', '#995e24'][(album - 1) % 5];
    c.beginPath(); c.arc(0, 0, 124, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#f8bc75'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 117, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#ffe2ac'; c.textAlign = 'center'; c.font = 'bold 25px Georgia'; c.fillText(info.artist, 0, -50, 182);
    c.font = '13px Arial'; c.fillText('SIDE A', -71, 6); c.fillText('33⅓ RPM', 69, 6);
    c.fillText(info.album, 0, 46, 178);
    c.fillText(String(info.year), 0, 72);
    c.restore();
  }));
}

function parts() {
  const pieces: BufferGeometry[] = [];
  function add(shape: BufferGeometry, x: number, y: number, z: number, color: string) {
    const data = new Float32Array(shape.attributes.position.count * 3);
    const tint = new Color(color);
    for (let i = 0; i < data.length; i += 3) tint.toArray(data, i);
    shape.setAttribute('color', new Float32BufferAttribute(data, 3));
    pieces.push(shape.translate(x, y, z));
  }
  return {
    box(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
      add(new BoxGeometry(w, h, d), x, y, z, color);
    },
    round(x: number, y: number, z: number, radius: number, length: number, color: string, front = false) {
      const shape = new CylinderGeometry(radius, radius, length, radius > 100 ? 80 : 24);
      if (front) shape.rotateX(Math.PI / 2);
      add(shape, x, y, z, color);
    },
    finish() {
      const geometry = mergeGeometries(pieces);
      pieces.forEach(piece => piece.dispose());
      return geometry;
    },
  };
}

function knob() {
  const p = parts();
  p.round(0, 0, -7, 10, 13, steel, true);
  p.round(0, 0, 0, 9.4, 1.8, nickel, true);
  p.box(0, 6, 1, 1.6, 6, .6, black);
  return p.finish();
}

function loudnessButton() {
  const p = parts();
  p.round(0, 0, 0, 4, 9, '#ffffff', true);
  return p.finish();
}

function receiver() {
  const p = parts();
  for (const x of [-175, 175]) for (const z of [-135, 135]) p.round(x, 4, z, 16, 8, black);
  p.box(0, 65, 181, 406, 102, 6, trim);
  p.box(0, 65, 184, 403, 99, 2, nickel);
  p.box(0, 67, 186, 400, 1.6, 2, nickel);
  controls.forEach((x, i) => {
    const r = i === 6 ? 13 : 10;
    p.round(x, 38, 187, r + 1, 3, black, true);
    if (i >= 3) return;
    p.round(x, 38, 194, r, 13, steel, true);
    p.round(x, 38, 201, r - .6, 1.8, nickel, true);
    p.box(x, 38 + r - 3, 202, 1, 5, .6, trim);
  });
  keys.forEach((_, i) => {
    const x = 115 + i * 12;
    if (i) p.round(x, 38, 189, 3.2, 8, i === 2 || i === 3 ? black : steel, true);
    p.round(x, 71, 188, 5, 5, trim, true);
    p.round(x, 71, 193, 3.5, 9, i ? '#bfa46b' : steel, true);
  });
  p.round(-184, 38, 186, 4.2, 2, black, true);
  p.round(85, 81, 192, 12, 13, steel, true); p.round(85, 81, 199, 11, 2, nickel, true);
  p.box(0, 122, -22, 309, 1, 147, trim);
  for (let row = -2; row <= 2; row++) for (let i = -17; i <= 17; i++) {
    p.box(i * 8.5, 122.6, -22 + row * 27, 4.6, .45, 22, black);
  }
  return p.finish();
}

function turntable() {
  const p = parts();
  for (const x of [-190, 190]) for (const z of [-145, 145]) p.round(x, 5, z, 16, 10, black);
  p.box(0, 63, 0, 437, 5, 338, trim);
  p.box(0, 66, 0, 433, 3, 334, '#514f47');
  p.box(-204, 28, 181, 24, 18, 2, '#d0b07b');
  p.round(-49, 103, 0, 3.5, 8, nickel);
  p.round(168, 81, -94, 25, 27, black);
  p.round(168, 98, -94, 16, 10, steel);
  p.round(168, 108, -94, 12, 12, black);
  p.round(180, 87, -54, 5, 41, steel);
  p.round(168, 90, 52, 4, 46, nickel);
  p.box(168, 114, 52, 18, 4, 6, black);
  p.box(-184, 70, 139, 28, 6, 13, black);
  p.box(-191, 76, 139, 9, 9, 9, nickel);
  return p.finish();
}

function platter() {
  const p = parts();
  p.round(0, 73, 0, 144, 12, black);
  p.round(0, 84, 0, 151, 16, steel);
  p.round(0, 91, 0, 151.5, 3, nickel);
  p.round(0, 95, 0, 150, 5, black);
  p.round(0, 98.5, 0, 149, 2, '#141518');
  return p.finish();
}

function tonearm() {
  const p = parts();
  p.round(0, 0, 54, 4, 214, nickel, true);
  p.round(0, 0, -41, 14, 28, '#c39d60', true);
  p.round(0, 0, -53, 14.3, 3, nickel, true);
  p.round(0, 0, -28, 14.3, 3, steel, true);
  p.round(0, 0, 0, 12, 14, steel);
  p.box(0, 0, 178, 17, 8, 38, nickel);
  p.box(0, -7, 183, 12, 6, 17, steel);
  p.box(0, -12, 188, 2, 4, 3, black);
  p.box(13, 3, 174, 18, 2, 4, nickel);
  return p.finish();
}

// The ten discs use fixed UVs on one texture. A change of record never
// replaces a material or uploads a label in the middle of a transfer.
function pressing(id: AlbumId) {
  const disc = new CylinderGeometry(149, 149, 1.4, 80).rotateX(Math.PI / 2);
  const { position, uv } = disc.attributes;
  const x = (id - 1) % 4, y = 2 - Math.floor((id - 1) / 4);
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (x + .5 + position.getX(i) / 304) / 4, (y + .5 + position.getY(i) / 304) / 3);
  }
  return disc;
}

type StereoProps = {
  readonly player: ReturnType<typeof useStereo>;
  readonly focused: boolean;
  readonly reducedMotion: boolean;
};

export function VintageStereo({ player, focused, reducedMotion }: StereoProps) {
  const { active, cue } = player;
  const low = useRenderTier() === 'low';
  const invalidate = useThree(state => state.invalidate);
  const scene = useThree(state => state.scene);
  const restoreAt = useRef(0);
  const rotation = useMemo(() => animationCadence(low ? 30 : 60, invalidate, window), [low, invalidate]);
  useLayoutEffect(() => rotation.stop, [rotation, active, cue.id, reducedMotion]);
  useLayoutEffect(() => { invalidate(); }, [invalidate, player.settings]);
  useLayoutEffect(() => {
    if (low && !reducedMotion && !cue.settled) {
      restoreAt.current = 0;
      changingRecords.add(scene);
    }
    invalidate();
    return () => { changingRecords.delete(scene); };
  }, [scene, invalidate, low, cue, cue.id, reducedMotion]);
  const arm = useRef<Group>(null), record = useRef<Group>(null);
  const lever = useRef<Mesh>(null);
  const discs = useRef<(Mesh | null)[]>([]);
  const view = useMemo(() => ({ frustum: new Frustum(), matrix: new Matrix4() }), []);
  const pressings = useMemo(() => ALBUM_IDS.map(pressing), []);
  useEffect(() => () => pressings.forEach(g => g.dispose()), [pressings]);
  const assets = useMemo(() => {
    const face = surface(1600, 768, c => {
      for (const on of [false, true]) {
        const tile = receiverFace(on);
        c.drawImage(tile.image, 0, on ? 0 : 384);
        tile.dispose();
      }
    });
    face.repeat.y = .5;
    return {
      wood: walnut(), panel: receiver(), dial: knob(), button: loudnessButton(), deck: turntable(), platter: platter(), arm: tonearm(),
      face, labels: vinylAtlas(),
      badge: surface(96, 72, c => {
        c.fillStyle = '#cfb279'; c.fillRect(0, 0, 96, 72);
        c.fillStyle = '#292218'; c.font = 'bold 57px Georgia'; c.textAlign = 'center';
        c.fillText('AR', 48, 56);
      }),
    };
  }, []);
  const renderer = useThree(state => state.gl);
  // Both dial states and all labels must be resident before the first play.
  useLayoutEffect(() => {
    if (!low) return;
    renderer.initTexture(assets.face);
    renderer.initTexture(assets.labels);
  }, [renderer, assets, low]);
  useEffect(() => () => Object.values(assets).forEach(asset => asset.dispose()), [assets]);
  useLayoutEffect(() => { assets.face.offset.y = active ? .5 : 0; }, [assets, active]);

  useFrame(({ camera }) => {
    if (!arm.current || !record.current || !lever.current || cue.phase === 'idle') return;
    const previous = cue.album;
    const now = performance.now();
    player.advance(now, reducedMotion);
    if (low && cue.settled && changingRecords.has(scene)) {
      // Keep the small render surface through the 200 ms contact fade.
      // The first full-size draw can otherwise stall the last few frames.
      if (!restoreAt.current) restoreAt.current = now + 250;
      if (cue.phase !== 'contact' || now >= restoreAt.current) changingRecords.delete(scene);
    }
    if (previous && previous !== cue.album) {
      const stored = discs.current[previous - 1]!;
      stored.position.set(slotX(previous), slotY, 0);
      stored.rotation.set(0, Math.PI / 2, 0);
      stored.scale.setScalar(0); // fully enclosed by the jacket
    }
    const disc = cue.album && discs.current[cue.album - 1];
    if (disc && cue.album) {
      const p = recordPose(cue.album, cue.travel, cue.angle);
      disc.position.set(p.x, p.y, p.z);
      disc.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
      disc.scale.setScalar(cue.travel ? 1 : 0);
    }
    record.current.rotation.y = cue.angle;
    const swing = MathUtils.smoothstep(cue.arm, 0, 1);
    const lift = MathUtils.smoothstep(cue.lift, 0, 1);
    arm.current.rotation.y = -.53 * swing;
    arm.current.rotation.x = MathUtils.lerp(.023 + .035 * swing, -.058, lift);
    lever.current.rotation.x = -.68 * cue.lever;
    if (cue.phase !== 'contact') {
      invalidate();
    } else if (!reducedMotion && disc) {
      const projected = view.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      rotation.schedule(view.frustum.setFromProjectionMatrix(projected).intersectsObject(disc));
    }
  });
  return <group name="Fisher and Acoustic Research components" scale={.001} userData={{ playbackStage: true }}>
    <group name="Fisher 500-TX" position={[-250, 0, 0]}>
      <mesh position={[0, 65, -3]} castShadow receiveShadow>
        <boxGeometry args={[429, 114, 362]} />
        <meshStandardMaterial map={assets.wood} roughness={.49} />
      </mesh>
      <mesh name="Fisher knobs, pushbuttons and ventilation grille" geometry={assets.panel}>
        <meshStandardMaterial vertexColors roughness={.38} metalness={.43} />
      </mesh>
      {dialNames.map(name => <mesh key={name} name={'Fisher ' + name} geometry={assets.dial} userData={movingControl}
        position={[dials[name].x, 38, 201]} scale={name === 'volume' ? [1.3, 1.3, 1] : 1}
        rotation={[0, 0, dialAngle(name, player.settings[name])]}>
        <meshStandardMaterial vertexColors roughness={.38} metalness={.43} />
      </mesh>)}
      <mesh name="Fisher loudness" geometry={assets.button} userData={movingControl} position={[115, 38, player.settings.loudness ? 187 : 191]}>
        <meshStandardMaterial vertexColors color={player.settings.loudness ? '#ffb450' : steel} roughness={.38} metalness={.43} />
      </mesh>
      {focused && <Suspense fallback={null}><ReceiverTargets player={player} /></Suspense>}
      <mesh name="Fisher FM AM dial and signal meter" position={[0, 65, 185.2]}>
        <planeGeometry args={[400, 96]} />
        <meshBasicMaterial map={assets.face} toneMapped={false} />
      </mesh>
    </group>
    <group name="Acoustic Research AR-XA" position={[250, 0, 0]}>
      <mesh position={[0, 36, 0]} castShadow receiveShadow>
        <boxGeometry args={[460, 52, 360]} />
        <meshStandardMaterial map={assets.wood} roughness={.47} />
      </mesh>
      <mesh name="AR-XA deck and lever switch" geometry={assets.deck}>
        <meshStandardMaterial vertexColors roughness={.42} metalness={.37} />
      </mesh>
      <mesh name="AR badge" position={[-204, 28, 182.2]}>
        <planeGeometry args={[24, 18]} />
        <meshStandardMaterial map={assets.badge} roughness={.42} metalness={.3} />
      </mesh>
      <group name="AR-XA rotating platter" ref={record} position={[-49, 0, 0]}>
        <mesh name="AR-XA aluminium platter and rubber mat" geometry={assets.platter}>
          <meshStandardMaterial vertexColors roughness={.35} metalness={.47} />
        </mesh>
      </group>
      {ALBUM_IDS.map((id, i) => <mesh key={id} name={i ? `AR-XA vinyl ${id}` : 'AR-XA vinyl'}
        ref={mesh => { discs.current[i] = mesh; }} geometry={pressings[i]} userData={movingControl}
        position={[slotX(id), slotY, 0]} rotation={[0, Math.PI / 2, 0]} scale={0}>
        <meshStandardMaterial map={assets.labels} roughness={.32} metalness={.16} />
      </mesh>)}
      <mesh name="AR-XA cue lever" ref={lever} position={[180, 108, -38]}>
        <boxGeometry args={[4, 5, 32]} />
        <meshStandardMaterial color={nickel} roughness={.31} metalness={.59} />
      </mesh>
      <group name="AR-XA tonearm" ref={arm} position={[168, 123, -94]}>
        <mesh geometry={assets.arm}>
          <meshStandardMaterial vertexColors roughness={.31} metalness={.6} />
        </mesh>
      </group>
    </group>
  </group>;
}
