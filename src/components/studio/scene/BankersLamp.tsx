import { useMemo } from 'react';
import {
  BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, LatheGeometry, SphereGeometry, Vector2,
} from 'three';
import { useRenderTier } from './Device';
import { ROOM } from './config';
import { block, join, rail, useDisposeGeometry } from './SeatingGeometry';

export const lampPosition = [-.69, ROOM.desk.height + .0185, -.33] as const;

export const lampAngle = .16;
export const bulbOffset = .094;

export function bankersLampGeometry() {
  const profile = [[0,0],[.091,0],[.093,.004],[.093,.009],[.087,.014],[.085,.018],[.079,.019],
    [.074,.025],[.057,.031],[.038,.034],[.027,.041],[.024,.048],[.025,.052],[.017,.055],
    [.013,.064],[.009,.071],[.009,.224],[.014,.227],[.014,.233],[.01,.236],[.015,.245],[0,.251]];
  const brass: BufferGeometry[] = [new LatheGeometry(profile.map(([x,y]) => new Vector2(x,y)), 40)];
  for (const s of [-1,1]) {
    brass.push(rail([[0,.234,0],[s*.076,.232,0],[s*.132,.247,.014],[s*.15,.27,.036],
      [s*.15,.305,.055],[s*.15,.335,.057]], .0055));
    brass.push(new CylinderGeometry(.012,.012,.029,20).rotateZ(Math.PI/2).translate(s*.145,.335,.057));
    brass.push(new SphereGeometry(.008,12,8).translate(s*.16,.335,.057));
  }
  brass.push(new CylinderGeometry(.0009,.0009,.108,6).translate(.11,.244,.09));
  for (let i = 0; i < 18; i++) brass.push(new SphereGeometry(.0019,6,4).translate(.11,.295-i*.006,.09));
  brass.push(new SphereGeometry(.0048,10,6).scale(1,1.6,1).translate(.11,.187,.09));
  const vertices = [], indices = [], colors = [];
  const sections = [[-.14,.035],[-.14,.74],[-.138,.9],[-.129,.985],[-.115,1],[0,1],
    [.115,1],[.129,.985],[.138,.9],[.14,.74],[.14,.035]];
  for (const [x, scale] of sections) {
    for (let i = 0; i <= 24; i++) {
      const t = Math.PI * i / 24;
      const y = Math.sin(t) ** .78;
      vertices.push(x, .293 + scale * (.098*y - .011*Math.cos(t)), .057 + .08*scale*Math.cos(t));
      const shade = (.44 + .56*y) * (.6 + .4*scale);
      colors.push(shade, shade, shade);
      if (i > 0 && vertices.length > 75) {
        const n = vertices.length/3 - 1;
        indices.push(n-26,n-25,n,n-26,n,n-1);
      }
    }
  }
  const glass = new BufferGeometry();
  glass.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  glass.setAttribute('color', new Float32BufferAttribute(colors, 3));
  glass.setIndex(indices);
  glass.computeVertexNormals();
  const lining = block([.269,.012,.151], [0,0,0], .006).rotateX(.136).translate(0,.294,.057);
  return { brass: join(brass), glass, lining };
}

export default function BankersLamp({ night }: { night: boolean }) {
  const low = useRenderTier() === 'low';
  const model = useMemo(bankersLampGeometry, []);
  useDisposeGeometry(model);
  return <group name="Green glass banker's lamp" position={lampPosition} rotation={[0,lampAngle,0]}>
    <mesh geometry={model.brass} castShadow receiveShadow>
      <meshStandardMaterial color="#be9251" emissive="#854714" emissiveIntensity={night && low ? .65 : 0} metalness={.73} roughness={.29} />
    </mesh>
    <mesh geometry={model.glass} castShadow>
      <meshPhysicalMaterial vertexColors side={DoubleSide} color="#126344" roughness={.24}
        clearcoat={.86} clearcoatRoughness={.16} emissive="#268f56" emissiveIntensity={night ? .48 : .048}
        onBeforeCompile={shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
            'totalEmissiveRadiance *= vColor.rgb * (0.44 + 0.56 * abs(normal.z));');
        }} />
    </mesh>
    <mesh geometry={model.lining}>
      <meshStandardMaterial color="#f2e8cd" emissive="#ffcf87" emissiveIntensity={night ? 2.2 : .08} />
    </mesh>
    {!low && <pointLight position={[0,.25,bulbOffset]} color="#ffcd88" intensity={night ? .19 : 0} distance={.64} decay={2} />}
  </group>;
}
