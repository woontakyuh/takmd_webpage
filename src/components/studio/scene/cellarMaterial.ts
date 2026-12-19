import { MeshStandardMaterial } from 'three';
import { GLASS_ENVIRONMENT_FRAGMENT } from './GlassMaterial';
import type { CellarPrints } from './cellarTextures';
import type { BottleMotion } from './cellarMotion';

// Fold the glass wall and liquid path from WhiskyBottleMaterial into one opaque
// surface. Each rack keeps a single indexed draw, including paper and metal.
export function cellarMaterial(prints: CellarPrints, motion: BottleMotion) {
  const material = new MeshStandardMaterial({ map: prints.map.value, roughness: 0.058, toneMapped: false });
  material.name = 'Cellar glass, liquid, photographic paper and foil';
  material.userData.keepPhysicalFinish = true;
  const lamp = (material.userData.lamp = { value: 0.6 });
  material.customProgramCacheKey = () => 'cellar-glass-v2';
  material.onBeforeRender = () => {
    material.map = prints.map.value;
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.quality = prints.quality;
    shader.uniforms.detailMap = prints.detailMap;
    shader.uniforms.detailId = prints.detailId;
    shader.uniforms.presented = motion.id;
    shader.uniforms.placement = motion.matrix;
    shader.uniforms.dim = motion.dim;
    shader.uniforms.shelfPower = lamp;
    const varyings = 'varying vec4 tile; varying vec4 drink; varying vec4 cap;\n';
    shader.vertexShader =
      varyings +
      'uniform float presented; uniform mat4 placement; attribute vec4 finishData; attribute vec4 drinkData; attribute vec4 foilData;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
        bool selected = abs(finishData.x-presented)<.5;
        if(selected) objectNormal = mat3(placement)*objectNormal;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        if(selected) transformed=(placement*vec4(position,1.)).xyz;
        tile=finishData; drink=drinkData; cap=foilData;`,
        );
    shader.fragmentShader =
      varyings +
      'uniform float quality; uniform sampler2D detailMap; uniform float detailId; uniform float presented; uniform float dim; uniform float shelfPower;\n' +
      shader.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', GLASS_ENVIRONMENT_FRAGMENT)
        .replace(
          '#include <map_fragment>',
          `
        float t=vMapUv.y;
        float foil=1.-step(cap.w,t);
        float across = vMapUv.x;
        float paper = step(tile.y,t)*step(t,tile.z)*step(abs(across),tile.w);
        float paperV=clamp((t-tile.y)/(tile.z-tile.y),0.,1.);
        vec2 coord = vec2(.5+.49*across/mix(tile.w,1.,foil),
          mix(61.5+257.*paperV,1.5+57.*min(1.,t/cap.w),foil)/320.);
        coord.x=clamp(coord.x,.01,.99);
        float id=floor(tile.x+.5);
        // The catalogue keeps permanent photo IDs. Rack atlases each start at zero.
        float localId = id >= 17. ? id-17. : id;
        vec2 origin=vec2(mod(localId,4.),floor(localId/4.));
        vec2 overview=(vec2(mod(id,6.),floor(id/6.))+coord)/6.;
        vec2 atlas=quality>1.5 ? (origin+coord)*vec2(.25,.2) : overview;
        vec4 ink=texture2D(map,vec2(atlas.x,1.-atlas.y),-.35);
        bool picked=abs(id-presented)<.5;
        if(picked && abs(id-detailId)<.5 && foil<.5){
          ink=texture2D(detailMap,vec2(coord.x,.994-.988*paperV));
        }
        float printed=step(.5,quality);
        paper *= printed * ink.a;

        float stopper = 1.-step(.5,tile.x);
        float ceramic = 1.-step(.6,abs(tile.x-9.));
        float filled = smoothstep(drink.w-.001,drink.w+.002,t);
        float foot = smoothstep(.923,.989,t);
        float darkNeck = float(id==3. || id==11. || id==14.);
        float cork = float(id==5. || id==2.)*(1.-smoothstep(cap.w+.045,cap.w+.05,t));
        vec3 neck=mix(vec3(.26,.208,.151),vec3(.039,.043,.014),darkNeck);
        vec3 tint=mix(mix(neck,vec3(.33,.154,.051),cork),drink.rgb,filled);
        vec3 closure = mix(cap.rgb,ink.rgb,printed*.84);
        vec3 substrate=mix(mix(tint,closure,foil),ink.rgb,paper);
        diffuseColor.rgb*=substrate;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = .054+.60*paper+.22*foil+.14*ceramic+.55*cork;`,
        )
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = .52*foil*(1.-stopper);`)
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 viewDir=normalize(vViewPosition);
        float facing=abs(dot(normal,viewDir));
        float fresnel=pow(1.-facing,3.);
        vec3 refracted=refract(-viewDir,normal,1./1.36);
        float wall = .14/max(facing,.12);
        float path=clamp(-dot(refracted,normal)+wall+.82*fresnel,.44,1.94);
        vec3 transmission=pow(max(tint,vec3(.00045)),vec3(path));
        vec3 ray=reflect(-viewDir,normal);
        // Broad window mullions and the narrow shelf diffuser reflected in
        // curved glass. Their position changes with the eye and surface normal.
        float windowHeight = 1.-smoothstep(.15,.63,abs(ray.y));
        float vertical = smoothstep(.0,.5,ray.z+.38)*windowHeight;
        float left = exp(-abs(ray.x+.92)*65.)*.35+exp(-abs(ray.x+.856)*23.)*.092;
        float right = exp(-abs(ray.x-.70)*60.)*.13+exp(-abs(ray.x-.745)*110.)*.38;
        float shoulder=exp(-abs(ray.y-.79)*18.)*smoothstep(.05,.8,-ray.x);
        float heel=smoothstep(.968,.986,t)*(1.-smoothstep(.986,1.,t));
        float rim=exp(-abs(t-cap.w)*520.)+exp(-abs(t-drink.w)*450.);
        float light=.73+.23*shelfPower;
        float base=.18+.82*smoothstep(.14,.94,facing);
        vec3 glint=vec3(1.,.96,.89)*((left+right)*vertical*(1.-.78*foot)+
          shoulder*(.19+.21*shelfPower)+rim*.075+heel*.06);
        float pool=1.-smoothstep(.68,.97,t);
        float caustic=exp(-abs(t-.912)*55.)*smoothstep(.5,.9,facing);
        vec3 body=transmission*(base+.46*caustic)*(.53+.28*shelfPower+.22*pool)
          *mix(1.,.065,foot);
        body+=.035*fresnel+glint*(1.-cork*.85)+heel*.022;
        body=mix(body,substrate*light+.24*glint,ceramic);
        vec3 wrap=substrate*light*(.52+.55*facing)+glint*.035;
        vec3 top=closure*(.79+.42*facing)+glint*.68;
        outgoingLight = mix(mix(body,top,foil),wrap,paper)*diffuse+
          totalSpecular*mix(.65,.09,paper) + totalDiffuse*(.04+.11*paper) + totalEmissiveRadiance;
        if(!picked) outgoingLight *= 1.-.58*dim;
        #include <opaque_fragment>`,
        );
  };
  return material;
}
