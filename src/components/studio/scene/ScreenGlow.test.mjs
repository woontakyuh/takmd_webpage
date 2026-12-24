import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, MeshStandardMaterial, Texture, ShaderLib } from 'three';
import { diffusePass } from './diffusePass';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { litPanel, spillStrength } from './ScreenGlow';

test('daylight and the room dimmer reduce spill without adjusting the LCD output', () => {
  const power = (sun, level) => spillStrength(sun, { shelf: level, lamps: [level,level], downlights: level });
  assert.equal(power(0,0), 1);
  for (const sun of [0,.5,1]) {
    assert.ok(power(sun,0) > power(sun,.5) && power(sun,.5) > power(sun,1));
  }
  assert.ok(power(1,0) < power(0,1));
  assert.ok(litPanel.emissiveIntensity < 1 && litPanel.emissiveIntensity > .95);
});

for (const low of [false,true]) test('printed paper and a display share the same shader on '+(low?'low':'high'), () => {
  const texture = new Texture(), pass = diffusePass();
  const results = [false,true].map(enabled => {
    const material = new MeshStandardMaterial({map:texture,emissiveMap:texture,...(enabled?litPanel:{})});
    const mesh = new Mesh(undefined,material);
    if (low) pass.apply(mesh); else prepareAreaLightMaterial(material);
    const shader = {uniforms:{},fragmentShader:ShaderLib[low?'lambert':'standard'].fragmentShader};
    mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.displayPanel.value,enabled);
    assert.match(shader.fragmentShader,/if \(displayPanel\) gl_FragColor.rgb = totalEmissiveRadiance/);
    const key = mesh.material.customProgramCacheKey();
    pass.restore(); material.dispose(); mesh.geometry.dispose();
    return [key,shader.fragmentShader];
  });
  assert.deepEqual(...results);
  pass.dispose();texture.dispose();
});
