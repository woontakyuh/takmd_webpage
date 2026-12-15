import { FramebufferTexture, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2 } from 'three';
import type { WebGLRenderer } from 'three';

export function motionSurface(gl: WebGLRenderer, width: number, height: number, cap: number) {
  const w = Math.ceil(width * cap), h = Math.ceil(height * cap);
  const map = new FramebufferTexture(w, h);
  map.minFilter = map.magFilter = LinearFilter;
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new Scene();
  const scale = new Vector2(1, 1);
  const material = new ShaderMaterial({
    uniforms: { frame: { value: map }, scale: { value: scale } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D frame; uniform vec2 scale; varying vec2 vUv; void main(){ gl_FragColor = texture2D(frame, vUv * scale); }',
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, material);
  quad.frustumCulled = false;
  scene.add(quad);
  gl.initTexture(map);
  void gl.compileAsync(scene, camera);
  return {
    width, height, cap,
    begin(density: number) {
      const x = Math.min(w, Math.ceil(width * density)), y = Math.min(h, Math.ceil(height * density));
      scale.set(x / w, y / h);
      gl.setViewport(0, 0, x / gl.getPixelRatio(), y / gl.getPixelRatio());
    },
    present() {
      gl.copyFramebufferToTexture(map);
      gl.setViewport(0, 0, width, height);
      gl.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}
