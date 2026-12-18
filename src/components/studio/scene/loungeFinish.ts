import {
  CanvasTexture,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  LatheGeometry,
  MeshStandardMaterial,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { whenMotionIdle } from './motionIdle';
import bottles from './loungeBottles.json';

export function cabinetFinish() {
  const light = { value: new Color() };
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    userData: { keepPhysicalFinish: true },
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.barTint = light;
    shader.vertexShader =
      'attribute float finish; varying vec4 joinery;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\njoinery=vec4(position,finish);');
    shader.fragmentShader =
      'uniform vec3 barTint; varying vec4 joinery;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 p = joinery.xyz;
        float wood = p.y + p.z*.37 + sin(p.x*13.+p.y*7.)*.003 + .0015*sin(p.x*31.+p.y*19.);
        float grain = .86+.055*sin(wood*720.+2.*sin(wood*80.))+.05*sin(wood*1340.+sin(wood*160.))+.065*sin(wood*170.);
        if(joinery.w>3.5 && abs(dot(normalize(vNormal),normalize(vViewPosition)))>.45 && mod(gl_FragCoord.x+gl_FragCoord.y,4.)>0.) discard;
        if (joinery.w < .5) diffuseColor.rgb *= .96+.06*fract(sin(dot(floor(p.xy*600.),vec2(17.,63.)))*753.);
        else if(joinery.w < 2.5) diffuseColor.rgb *= grain;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        if (joinery.w > 1.5 && joinery.w < 2.5) {
          float wash = exp(-5.*max(.0,.9-p.y));
          totalEmissiveRadiance += barTint * (.045+.26*wash);
        }
        if (joinery.w > 2.5) totalEmissiveRadiance += vec3(.17,.14,.10)*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        if(joinery.w>2.5) roughnessFactor=.19;`,
        );
  };
  return { material, light };
}

export const bottlePath = (i: number, small: boolean) => '/studio/lounge/bar/' + i + (small ? '-small' : '') + '.webp';

// One indexed lathe. Each instance reads its own measured 41-row profile,
// so the broad faceted decanter and slender bottles do not share a silhouette.
export function bottleRack(low: boolean) {
  const n = bottles.length;
  const points = Array.from({ length: 41 }, (_, i) => new Vector2(1, i / 40));
  points.unshift(new Vector2(0, 0));
  points.push(new Vector2(0, 1));
  const geometry = new LatheGeometry(points, low ? 16 : 32, -Math.PI);
  const W = 128,
    H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W * n;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const slots = new Float32Array(n * 2);
  const profile = new Float32Array(72 * 4);
  bottles.forEach((b, i) => {
    slots.set([i, b.closure], i * 2);
    const shape = atob(b.profile);
    for (let j = 0; j < 41; j++) profile[i * 41 + j] = shape.charCodeAt(j) / 254;
    const x = i * W;
    const fill = c.createLinearGradient(0, 0, 0, H);
    const level = 1 - b.fill;
    fill.addColorStop(0, '#e6c48a');
    fill.addColorStop(level - 0.005, '#9a7143');
    fill.addColorStop(level, b.fill < 0.6 ? '#955126' : '#a65c20');
    fill.addColorStop(0.91, ['#c77a29', '#593317', '#604524', '#a85016', '#6b2b12', '#68270f', '#883718'][i]);
    fill.addColorStop(1, '#402513');
    c.fillStyle = fill;
    c.fillRect(x, 0, W, H);
    c.fillStyle = b.cap;
    c.fillRect(x, 0, W, H * (1 - b.closure));
    c.fillStyle = '#cb985f';
    c.fillRect(x, H * (1 - b.closure), W, 2);
    for (const [bottom, top, angle] of b.label) {
      const w = (W * angle) / Math.PI;
      c.fillStyle = ['#f2e7ca', '#c5ae7b', '#c6bc92', '#985226', '#efdeb6', '#3d5262', '#f2dec2'][i];
      c.fillRect(x + (W - w) / 2, (1 - top) * H, w, (top - bottom) * H);
    }
  });
  // Use each instance index to address a uniform profile. No network asset or
  // photo-derived colour is involved before the cabinet is opened.
  geometry.setAttribute('slot', new InstancedBufferAttribute(slots, 2));
  const atlas = new CanvasTexture(canvas);
  atlas.colorSpace = SRGBColorSpace;
  atlas.generateMipmaps = false;
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      atlas: { value: atlas },
      profile: { value: profile },
      brightness: { value: 1 },
      hoverBoost: { value: 0 },
      pickedSlot: { value: -1 },
    },
    vertexShader: `
      attribute vec2 slot;
      uniform vec4 profile[72];
      varying vec2 st;
      varying float edge;
      varying float id;
      void main(){
        int row=int(position.y*40.+.5);
        int offset=int(slot.x)*41+row;
        float radius=profile[offset/4][offset%4];
        vec3 p=position*vec3(radius,1.,radius);
        vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vec3 n=normalize(mat3(modelViewMatrix*instanceMatrix)*normal);
        edge=abs(dot(normalize(-mv.xyz),n));
        st=vec2((slot.x+clamp(uv.x,.005,.995))/7.,clamp(position.y,.002,.998));
        id=slot.x;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      uniform float brightness;
      uniform float hoverBoost;
      uniform float pickedSlot;
      varying vec2 st;
      varying float edge;
      varying float id;
      void main(){
        float u=fract(st.x*7.);
        vec3 hue=texture2D(atlas,st).rgb;
        float stripe=exp(-abs(u-.357)*90.)+.48*exp(-abs(u-.646)*130.);
        float glint=.17*pow(1.-edge,3.)+.38*stripe;
        vec3 tint=hue*(.54+.51*edge)+vec3(glint,glint*.91,glint*.84);
        gl_FragColor=vec4(tint*(brightness+hoverBoost+(abs(pickedSlot-id)<.2?.14:0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const loaded = new Set<number>();
  function loadPrints(wake: () => void) {
    let alive = true;
    const pending: (() => void)[] = [];
    bottles.forEach((b, i) => {
      if (loaded.has(i)) return;
      const image = new Image();
      image.decoding = 'async';
      image.src = bottlePath(i, true);
      image
        .decode()
        .then(() => {
          if (!alive) return;
          pending.push(
            whenMotionIdle(() => {
              if (!alive) return;
              const labelOnly = i === 6;
              for (const [bottom, top, angle] of b.label) {
                const w = (W * angle) / Math.PI;
                c.drawImage(
                  image,
                  0,
                  labelOnly ? 0 : (1 - top) * image.height,
                  image.width,
                  labelOnly ? image.height : (top - bottom) * image.height,
                  i * W + (W - w) / 2,
                  (1 - top) * H,
                  w,
                  (top - bottom) * H,
                );
              }
              loaded.add(i);
              atlas.needsUpdate = true;
              wake();
            }),
          );
        })
        .catch(() => {
          /* The relief and accessible name remain available offline. */
        });
    });
    return () => {
      alive = false;
      pending.forEach((cancel) => cancel());
    };
  }
  return {
    geometry,
    material,
    loadPrints,
    dispose() {
      geometry.dispose();
      material.dispose();
      atlas.dispose();
    },
  };
}
