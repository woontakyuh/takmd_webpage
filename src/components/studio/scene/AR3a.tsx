import { useEffect, useMemo } from 'react';
import { BoxGeometry, CanvasTexture, Float32BufferAttribute, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import { AR3A as B, AR3A_PAIR, cabinetY, supportY } from './AR3aLayout';
import { block, join, useDisposeGeometry } from './SeatingGeometry';
import { useGrille, type ReadBass } from './useGrille';
import { Block } from './Primitives';

function finish(kind: 'walnut' | 'linen' | 'badge') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = kind === 'badge' ? 64 : 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('AR-3a finishes require a canvas context');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (kind === 'badge') {
    ctx.fillStyle = '#d2b273';
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = '#69492c';
    ctx.strokeRect(4, 4, 120, 56);
    ctx.fillStyle = '#713127';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText('AR', 10, 48);
    ctx.font = 'bold 27px Georgia, serif';
    ctx.fillText('3a', 82, 48);
  } else if (kind === 'linen') {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(4, 8);
    const cloth = ctx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const warp = ((x >> 4) + (y >> 4)) % 2 === 0;
      const across = warp ? x : y, along = warp ? y : x;
      const yarn = Math.sin(((across % 8) + .5) * Math.PI / 8);
      const arch = Math.sin(((along % 16) + .5) * Math.PI / 16);
      const fleck = Math.sin(x * 73 + y * 149) * 9;
      const value = Math.round(78 + 97 * yarn + 32 * arch + fleck + (warp ? -9 : 9));
      const offset = 4 * (128 * y + x);
      cloth.data[offset] = value + 17;
      cloth.data[offset + 1] = value;
      cloth.data[offset + 2] = value - 31;
      cloth.data[offset + 3] = 255;
    }
    ctx.putImageData(cloth, 0, 0);
  } else {
    ctx.fillStyle = '#815737';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = -8; i < 136; i++) {
      const wave = Math.sin(i * .11) * 8;
      ctx.strokeStyle = i % 3 ? '#38291c' : '#c69e70';
      ctx.globalAlpha = .07 + .16 * Math.cos(i * 4.7) ** 2;
      ctx.lineWidth = .5 + Math.cos(i * .23) ** 4;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.bezierCurveTo(i + wave, 32, i - wave * .5, 74, i + 2, 128);
      ctx.stroke();
    }
  }
  return texture;
}

// Mitred walnut rails slope down from the cabinet lip to the recessed cloth.
function frameGeometry() {
  const rails = [];
  for (const side of [-1, 1]) for (const horizontal of [true, false]) {
    const length = horizontal ? B.width : B.height;
    const distance = (horizontal ? B.height : B.width) / 2;
    const rail = new BoxGeometry(length, .031, .018);
    const vertices = rail.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const inside = vertices.getY(i) < 0;
      const x = Math.sign(vertices.getX(i)) * (length / 2 - (inside ? .031 : 0));
      const z = vertices.getZ(i) > 0 ? (inside ? .004 : .018) : 0;
      vertices.setXYZ(i, x, distance - (inside ? .031 : 0), z);
    }
    rail.computeVertexNormals();
    rails.push(rail.rotateZ((horizontal ? 0 : Math.PI / 2) + (side < 0 ? Math.PI : 0)));
  }
  return join(rails);
}

function standGeometry() {
  const thickness = .028;
  const plateZ = B.height / 2 * Math.sin(B.tilt);
  const plate = block([.346, thickness, .282], [0, -thickness / 2, 0])
    .rotateX(-B.tilt).translate(0, supportY(plateZ), plateZ);
  const base = block([.322, .024, .258], [0, .012, 0], .004);
  const parts = [plate, base];
  for (const x of [-.087, .087]) {
    // Upright steel supports terminate flush against the inclined plate.
    const post = block([.072, .1, .128], [x, .074, 0]);
    const v = post.attributes.position;
    for (let i = 0; i < v.count; i++) if (v.getY(i) > .08) {
      v.setY(i, supportY(v.getZ(i)) - thickness / Math.cos(B.tilt));
    }
    post.computeVertexNormals();
    parts.push(post);
  }
  return join(parts);
}

// Bake a soft penumbra into the two pairs of quads. No shadow pass or
// new texture is needed, including on the software renderer.
function shadowGeometry(wall: boolean) {
  return join(AR3A_PAIR.map(({position:[x,y,z], rotation}) => {
    const g = new PlaneGeometry(wall ? .87 : .59, wall ? 1.06 : .52, 16, 16);
    const uv = g.attributes.uv;
    const rgba = new Float32Array(uv.count * 4);
    for (let i = 0; i < uv.count; i++) {
      const u = Math.abs(uv.getX(i) * 2 - 1), v = Math.abs(uv.getY(i) * 2 - 1);
      const falloff = (a: number) => wall ? (1-a*a)**2 : 1 / (1 + (a/.61)**10);
      rgba[4*i+3] = (wall ? .27 : .69) * falloff(u) * falloff(v);
    }
    g.setAttribute('color', new Float32BufferAttribute(rgba,4));
    return wall ? g.rotateY(Math.PI).translate(x,.578,3.303)
      : g.rotateX(-Math.PI/2).rotateY(rotation).translate(x,y+.0006,z);
  }));
}

export function AR3aPair({ readBass }: { readBass?: ReadBass }) {
  const surfaces = useMemo(() => ({ wood: finish('walnut'), cloth: finish('linen'), badge: finish('badge') }), []);
  useEffect(() => () => Object.values(surfaces).forEach(texture => texture.dispose()), [surfaces]);
  const geometry = useMemo(() => ({ stand: standGeometry(), frame: frameGeometry(), contact: shadowGeometry(false), wall: shadowGeometry(true) }), []);
  useDisposeGeometry(geometry);
  const grille = useGrille(surfaces.cloth, readBass);
  const front = B.depth / 2 - .018;
  return <group name="Acoustic Research AR-3a stereo pair">
    {(['contact', 'wall'] as const).map(key =>
      <mesh key={key} name={`AR-3a ${key} shadow`} geometry={geometry[key]} raycast={() => undefined}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} toneMapped={false} />
      </mesh>)}
    {AR3A_PAIR.map((speaker, index) => <group key={speaker.channel} name={`AR-3a ${speaker.channel}`}
      position={[...speaker.position]} rotation={[0, speaker.rotation, 0]}>
      <mesh name="Black steel speaker stand" geometry={geometry.stand} castShadow receiveShadow>
        <meshStandardMaterial color="#383834" metalness={.48} roughness={.48} />
      </mesh>
      <group name="AR-3a walnut enclosure" position={[0, cabinetY, 0]} rotation={[-B.tilt, 0, 0]}>
        <Block size={[B.width, B.height, B.depth - .018]} position={[0, 0, -.009]}
          color="#ffffff" texture={surfaces.wood} radius={.008} roughness={.39} material={{ emissive: "#281508", emissiveIntensity: .38 }} />
        <mesh name="Mitred walnut surround" geometry={geometry.frame} position={[0, 0, front]} castShadow receiveShadow>
          <meshStandardMaterial color="#fff1d9" map={surfaces.wood} roughness={.33} emissive="#301906" emissiveIntensity={.36} />
        </mesh>
        <mesh name={`AR-3a ${speaker.channel} linen grille`} ref={mesh => { grille.meshes[index] = mesh; }}
          userData={{ batchRoot: true, playbackStage: true }} position={[0, 0, front + .004]} castShadow receiveShadow
          geometry={grille.geometry[index]} material={grille.material} />
        <mesh name="AR 3a brass badge" position={[-.121, .267, front + .0046]}>
          <planeGeometry args={[.042, .021]} />
          <meshStandardMaterial map={surfaces.badge} metalness={.42} roughness={.38} />
        </mesh>
      </group>
    </group>)}
  </group>;
}
