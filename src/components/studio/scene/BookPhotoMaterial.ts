import type { MeshStandardMaterial } from 'three';
import type { BookSurface } from '../personalBookSurfaces';

type Compile = MeshStandardMaterial['onBeforeCompile'];

/** Correct only photographic illumination and blank-margin occlusion, never printed content. */
export function bookPhotoMaterial(surface: BookSurface): Compile {
  return shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 pageUv;\nvarying vec2 vBookPageUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBookPageUv = pageUv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBookPageUv;');
    const photo = surface.photo;
    const [top, bottom] = photo?.paper ?? [.92, .92];
    shader.uniforms.pageGlow = { value: photo ? .24 : 0 };
    shader.uniforms.margin = { value: photo?.clearMargin ?? [-1, 0, 0] };
    shader.uniforms.bookPaperTop = { value: top };
    shader.uniforms.bookPaperBottom = { value: bottom };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float pageGlow; uniform vec3 margin; uniform float bookPaperTop;\nuniform float bookPaperBottom;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * pageGlow;');
    const margin = `
      float blank = (1.0 - smoothstep(margin.x - .002, margin.x, vBookPageUv.x))
        * smoothstep(margin.y - .002, margin.y, 1.0-vBookPageUv.y)
        * (1.0-smoothstep(margin.z, margin.z + .002, 1.0-vBookPageUv.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.94, .925, .895), blank);
    `;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float illumination = mix(bookPaperBottom, bookPaperTop, vBookPageUv.y);
      diffuseColor.rgb = min(diffuseColor.rgb / illumination * .92, vec3(1.0));
      ${margin}`);
  };
}
