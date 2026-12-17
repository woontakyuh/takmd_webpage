// Run against a local build. Exercise the real media element and Fisher graph
// with deterministic, non-musical rumble instead of requesting an LP track.
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

function rumble() {
  const rate = 44100, frames = rate * 20;
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 4, 40);
  let seed = 42, noise = 0;
  for (let i = 0; i < frames; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise += .017 * (seed / 2 ** 32 - .5 - noise);
    wav.writeInt16LE(Math.round(noise * 60000), 44 + i * 4); // silent right channel
  }
  return wav;
}

const preview = await startPublicPreview(process.argv[2] ?? 'dist', 4398);
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({ ...(phone ? devices['iPhone 15'] : { viewport: { width: 1280, height: 800 } }),
      timezoneId: 'Asia/Seoul', reducedMotion: 'no-preference' });
    await page.addInitScript(observeScene);
    await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
    await page.route('**/audio/**', route => route.fulfill({ contentType: 'audio/wav', body: rumble() }));
    await page.clock.setFixedTime(new Date('2026-12-17T22:00:00+09:00'));
    await page.goto(preview.origin + (phone ? '/?tier=low' : '/?tier=high'));
    await page.waitForFunction(() => document.querySelector('.studio[data-room-ready=true]') && window.office()?.controls,
      null, { timeout: 90000 });
    await page.waitForTimeout(2000);
    const programs = () => page.evaluate(() => window.office().gl.info.programs.map(p => p.id).sort((a, b) => a - b));
    const initial = await programs();
    assert.ok(initial.length);
    const lamp = () => page.evaluate(() => {
      const { scene, camera, size } = window.office();
      const [left, right] = scene.getObjectsByProperty('name', 'Linen floor lamp');
      const point = right.localToWorld(camera.position.clone().set(0, 1.68, 0)).project(camera);
      return { x: (point.x + 1) * size.width / 2, y: (1 - point.y) * size.height / 2,
        power: [left, right].map(m => m.getObjectByProperty('isPointLight', true).intensity),
        pose: camera.matrixWorld.toArray() };
    });
    const before = await lamp();
    assert.deepEqual(before.power, [3.8, 3.8]);
    for (const level of [0, 3.8]) {
      if (phone) await page.touchscreen.tap(before.x, before.y);
      else await page.mouse.click(before.x, before.y);
      await page.waitForTimeout(950);
      const after = await lamp();
      assert.deepEqual(after.power, [3.8, level]);
      assert.ok(after.pose.every((v, i) => Math.abs(v - before.pose[i]) < 1e-6));
      assert.deepEqual(await programs(), initial);
    }
    if (!phone) {
      await page.evaluate(() => {
        const { camera, controls, invalidate, gl, scene } = window.office();
        const grille = scene.getObjectByName('AR-3a left linen grille');
        window.lookAtSpeakers = front => {
          camera.position.set(0, 1.1, -1.7);
          controls.target.set(0, 1, front ? 3.04 : -3.04);
          controls.update();
          invalidate();
        };
        window.lookAtSpeakers(true);
        window.cloth = () => {
          const uniforms = gl.properties.get(grille.material).uniforms;
          const [normal,lift,bass,treble] = ['uExcursion','uClothLift','uBass','uTreble']
            .map(name => uniforms[name].value.toArray());
          const project = (y,z) => grille.localToWorld(camera.position.clone().set(0,-.13+y,z)).project(camera);
          const delta = project(lift[0],normal[0]).sub(project(0,0));
          const px = Math.hypot(delta.x * gl.domElement.clientWidth, delta.y * gl.domElement.clientHeight) / 2;
          return { normal, lift, bass, treble, px };
        };
        window.still = () => {
          const { normal, lift, bass, treble } = window.cloth();
          return [...normal, ...lift, ...bass, ...treble].every(level => level === 0);
        };
      });
      await page.waitForTimeout(1800);
      const settled = await programs();
      assert.ok(await page.evaluate(() => window.still()));
      await page.getByRole('button', { name: 'Play music', exact: true }).click();
      const vibrating = () => page.waitForFunction(() => window.cloth().bass[0] > .05);
      const stopped = () => page.waitForFunction(() => window.still());
      await vibrating();
      const reading = await page.evaluate(() => window.cloth());
      const { normal, lift, bass, treble, px } = reading;
      assert.ok(normal[0] > 0 && normal[0] <= .003 && lift[0] > 0);
      assert.ok(bass[0] > 0 && bass[0] <= 1 && treble[0] > 0 && treble[0] <= 1);
      assert.deepEqual([normal[1], lift[1], bass[1], treble[1]], [0, 0, 0, 0]);
      // The test rumble can be quiet. Compare the projected peak at unit
      // envelope, and also report the actual sub-peak measurement.
      const peak = px/bass[0];
      assert.ok(peak >= 1.5 && peak <= 2.5, JSON.stringify(reading));
      console.log('Left channel', { ...reading, peak });
      assert.deepEqual(await programs(), settled);
      const mute = value => page.evaluate(value => {
        document.querySelector('audio[data-office-music]').muted = value;
      }, value);
      await mute(true);
      await stopped();
      await mute(false);
      await vibrating();
      await page.emulateMedia({ reducedMotion:'reduce' });
      await stopped();
      await page.emulateMedia({ reducedMotion:'no-preference' });
      await vibrating();
      assert.deepEqual(await programs(), settled);
      await page.evaluate(() => window.lookAtSpeakers(false));
      await stopped();
      await page.evaluate(() => window.lookAtSpeakers(true));
      await vibrating();
      await page.getByRole('button', { name: 'Pause music', exact: true }).click();
      await stopped();
      assert.deepEqual(await programs(), settled);
    }
    console.log(phone ? 'iPhone tap' : 'Desktop click and stereo', 'passed');
    await page.close();
  }
} finally {
  await browser.close();
  await preview.close();
}
