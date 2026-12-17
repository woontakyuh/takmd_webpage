import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { observeScene } from './office-test-scene.mjs';
import sharp from 'sharp';
import { chromium, devices } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

const repeats = Number(process.argv[3] ?? 10);
assert.ok(Number.isInteger(repeats) && repeats > 0);
const out = process.argv[4] ?? '.omo/evidence/arch-release/shelf-led/dimmer';
await mkdir(out, { recursive: true });
const preview = await startPublicPreview(process.argv[2] ?? 'dist', Number(process.argv[5] ?? 4398));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });

function watchRenderer() {
  const links = new WeakMap();
  const proto = WebGL2RenderingContext.prototype;
  const link = proto.linkProgram;
  proto.linkProgram = function (program) {
    links.set(this.canvas, (links.get(this.canvas) ?? 0) + 1);
    return link.call(this, program);
  };
  addEventListener('webglcontextlost', () => console.error('webglcontextlost'), true);
  window.watchOffice = () => {
    const canvas = document.querySelector('.studio-scene canvas');
    const gl = canvas.getContext('webgl2');
    const failed = () => document.querySelector('.office-poster[data-failed="true"], .office-poster [role="alert"]');
    const observer = new MutationObserver(() => {
      if (!canvas.isConnected || failed()) {
        console.error('Office canvas replaced or error boundary shown');
        observer.disconnect();
      }
    });
    observer.observe(document.querySelector('.studio-scene'), {
      subtree: true, childList: true, attributes: true, attributeFilter: ['data-failed'],
    });
    window.officeState = () => ({
      tier: document.documentElement.dataset.tier, links: links.get(canvas),
      lost: gl.isContextLost(), failed: !!failed(), connected: canvas.isConnected,
      ready: document.querySelector('.studio')?.dataset.roomReady === 'true',
    });
    return window.officeState();
  };
}

// Independent of the production table so a change in either the preset or
// the dimming law needs an explicit decision here.
const profiles = {
  Warm: [.7, .8, 1], Bright: [1, .6, .8], Relax: [.3, .7, .55],
  'Night colorful': [.1, .4, .32], Fairfax: [.55, .75, .75],
};

function readZones() {
  const { scene, gl } = window.office();
  const find = name => {
    const node = scene.getObjectByName(name);
    if (!node) throw Error('Missing scene object ' + name);
    return node;
  };
  const lamps = scene.getObjectsByProperty('name', 'Linen floor lamp');
  const downlights = [];
  find('Office ceiling').traverse(m => {
    if (m.isMesh && m.geometry.type === 'CylinderGeometry') downlights.push(m.material.emissiveIntensity);
  });
  const lights = [];
  scene.traverse(m => { if (m.isLight) lights.push([m.id, m.visible]); });
  return {
    ceiling: find('Room ceiling fill').intensity, downlights,
    wash: find('Shelf indirect wash').material.opacity,
    led: find('Recessed opal diffusers').material.emissiveIntensity,
    stands: lamps.map(m => m.getObjectByProperty('isPointLight', true).intensity),
    shades: lamps.map(m => m.children[0].children.find(node => node.material?.emissiveMap)?.material.emissiveIntensity),
    indicator: find('Room lights indicator').material.color.getHexString(),
    halo: find('asymmetric lower front diffuser').material.emissiveIntensity,
    programs: gl.info.programs.map(p => p.id).sort((a, b) => a - b), lights,
  };
}

async function exercise(tier, phone) {
  const profile = phone ? devices['iPhone 15'] : { viewport: { width: 1280, height: 800 } };
  const page = await browser.newPage({ ...profile, timezoneId: 'Asia/Seoul' });
  const errors = [];
  const run = (phone ? 'phone-' : 'desktop-') + tier;
  const samples = [];
  let action = 'load';
  const record = message => errors.push({ action, message });
  page.on('console', message => { if (message.type() === 'error') record(message.text().slice(0, 1000)); });
  page.on('pageerror', error => record(error.message));
  page.on('crash', () => record('page crash'));
  const result = { tier, phone, cycles: 0, errors };
  try {
    await page.addInitScript(watchRenderer);
    await page.addInitScript(observeScene);
    await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
    // Freeze the sampled sun only. Leave scheduling and WebGL warm-up on real clocks.
    await page.addInitScript(() => {
      const NativeDate = Date;
      window.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : ['2026-12-15T22:00:00+09:00'])); }
      };
    });
    await page.goto(preview.origin + '/?tier=' + tier);
    await page.locator('.studio[data-room-ready="true"][data-night="true"] canvas').first().waitFor({ timeout: 90000 });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    page.setDefaultTimeout(5000);
    const before = await page.evaluate(() => window.watchOffice());
    result.initialLinks = before.links;
    assert.ok(before.links > 0);
    assert.equal(before.tier, tier);
    const press = async locator => phone ? locator.tap() : locator.click();
    const cdp = phone ? await page.context().newCDPSession(page) : null;
    const slider = page.locator('#office-room-brightness');
    const power = page.getByRole('switch', { name: 'Room lights' });
    const clock = page.locator('.studio-tools > button[title]');
    const baseline = await page.evaluate(readZones);
    const closePanel = () => press(page.getByRole('button', { name: 'Close controls' }));
    const openPanel = async () => {
      await press(page.locator('.office-help-toggle'));
      await press(page.getByRole('button', { name: 'Room lights', exact: true }));
    };
    const setPercent = async percent => {
      await slider.evaluate((node, value) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(node, value);
        node.dispatchEvent(new Event('input', { bubbles: true }));
      }, String(percent));
      assert.equal(await slider.inputValue(), String(percent));
    };
    const shot = name => page.screenshot({ path: out + '/' + run + '-' + name + '.jpg', quality: 93,
      scale: 'css', style: '#office-room-settings { visibility: hidden !important }' });
    const sample = async (name, preset, master, right = true, capture = true) => {
      action = name;
      const [down, shelf, stand] = profiles[preset].map(gain => gain * master);
      await page.waitForFunction(([a, b]) => {
        const lamps = window.office().scene.getObjectsByProperty('name', 'Linen floor lamp');
        return lamps.length === 2 && lamps.every((lamp, i) =>
          Math.abs(lamp.getObjectByProperty('isPointLight', true).intensity - (i ? b : a)) < 1e-5);
      }, [stand * 3.8, right ? stand * 3.8 : 0]);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const row = await page.evaluate(readZones);
      samples.push({ name, preset, master, ...row });
      const near = (v, expected) => assert.ok(Math.abs(v - expected) < 1e-5, name + ': ' + v + ' vs ' + expected);
      assert.equal(row.downlights.length, 12);
      row.downlights.forEach(v => near(v, 4 * down));
      near(row.ceiling, 5.8 * down);
      near(row.wash, .42 * shelf);
      near(row.led, .65 * shelf);
      row.shades.forEach((v, i) => near(v, i && !right ? 0 : stand * 2.28));
      assert.equal(row.indicator, master ? right ? 'ffe1a2' : 'e89b4f' : '302f2a');
      near(row.halo, name === 'automatic-day' ? 0 : baseline.halo);
      assert.deepEqual(row.lights, baseline.lights, name + ' light IDs and visibility');
      assert.deepEqual(row.programs, baseline.programs, name + ' program IDs');
      if (capture) await shot(name);
    };
    for (let i = 0; i < repeats; i++) {
      action = 'open';
      await openPanel();
      action = 'dimmer';
      if (!phone) await page.locator('#office-room-settings[data-anchor-device="room"]').waitFor();
      await slider.click({ trial: true });
      const box = await slider.boundingBox();
      const x = box.x + box.width / 2;
      const bottom = box.y + box.height - 5;
      const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
      });
      if (phone) await touch('touchStart', bottom);
      else { await page.mouse.move(x, bottom); await page.mouse.down(); }
      await page.waitForFunction(() => document.querySelector('#office-room-brightness').value === '0');
      for (let step = 1; step <= 10; step++) {
        const y = bottom - (box.height - 10) * step / 10;
        if (phone) await touch('touchMove', y);
        else await page.mouse.move(x, y);
      }
      if (phone) await touch('touchEnd');
      else await page.mouse.up();
      assert.equal(await slider.inputValue(), '100');
      if (!i) {
        await sample('front-100', 'Warm', 1);
        for (const n of [50, 10, 0, 100]) {
          await setPercent(n);
          await sample(n === 100 ? 'restored' : 'front-' + n, 'Warm', n / 100, true, n !== 100);
        }
      }
      const presets = await page.getByRole('group', { name: 'Lighting presets' }).getByRole('button').all();
      assert.equal(presets.length, 5);
      for (const preset of presets) {
        const name = await preset.textContent();
        action = name;
        await press(preset);
        assert.equal(await preset.getAttribute('aria-pressed'), 'true');
        if (!i) await sample('preset-' + name.toLowerCase().replaceAll(' ', '-'), name, 1);
      }
      for (const on of [false, true]) {
        action = on ? 'on' : 'off';
        await press(power);
        assert.equal(await power.getAttribute('aria-checked'), String(on));
        if (!i) await sample('power-' + action, 'Fairfax', Number(on));
      }
      await press(page.getByRole('button', { name: 'Use local light' }));
      await closePanel();
      for (const [mode, night] of [['Daylight preview', false], ['Evening preview', true], ['Local light', true]]) {
        action = mode;
        await press(clock);
        await page.locator('.studio[data-night="' + night + '"]').waitFor();
        assert.ok((await clock.getAttribute('aria-label')).startsWith(mode));
        if (!i && mode !== 'Local light') await sample(night ? 'automatic-night' : 'automatic-day', 'Fairfax', Number(night));
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      }
      result.cycles++;
      result.after = await page.evaluate(() => window.officeState());
      assert.deepEqual(errors, []);
      assert.equal(result.after.tier, tier);
      assert.ok(result.after.connected && result.after.ready && !result.after.failed && !result.after.lost);
    }
    action = 'toggle stand';
    const toggleStand = async () => {
      const [x, y] = await page.evaluate(() => {
        const { scene, camera, size } = window.office();
        const right = scene.getObjectsByProperty('name', 'Linen floor lamp')[1];
        const p = right.localToWorld(camera.position.clone().set(0, 1.68, 0)).project(camera);
        return [(p.x + 1) * size.width / 2, (1 - p.y) * size.height / 2];
      });
      if (phone) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    await toggleStand();
    await sample('stand-off', 'Fairfax', 1, false, false);
    await openPanel();
    await setPercent(50);
    await sample('stand-half', 'Fairfax', .5, false, false);
    await press(page.getByRole('button', { name: 'Relax', exact: true }));
    await sample('stand-preset', 'Relax', .5, false, false);
    await press(power);
    await sample('stand-power-off', 'Relax', 0, false, false);
    await press(power);
    await sample('stand-power-on', 'Relax', .5, false);
    await setPercent(0);
    await press(power);
    assert.equal(await slider.inputValue(), '50');
    await sample('stand-restore', 'Relax', .5, false, false);
    await closePanel();
    await toggleStand();
    await sample('stand-on', 'Relax', .5, true, false);
    result.after = await page.evaluate(() => window.officeState());
    assert.deepEqual(errors, []);
    assert.equal(result.after.links, before.links, 'Lighting changes must reuse the loaded WebGL programs');

    // Front looks towards the river. Compare the actual shelf on a second
    // fixed camera after the Front link-count test, allowing the new view to warm up.
    action = 'shelf contrast';
    await page.evaluate(() => {
      const { camera, controls, invalidate } = window.office();
      camera.position.set(2.32, 1.35, 0);
      controls.target.set(-2.6, 1.27, .27);
      camera.zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(43 * Math.PI / 360);
      camera.updateProjectionMatrix();
      controls.update();
      invalidate(1);
    });
    await page.waitForTimeout(1200);
    await openPanel();
    await press(page.getByRole('button', { name: 'Warm', exact: true }));
    const shelfFrames = [];
    for (const percent of [0, 100]) {
      await setPercent(percent);
      await page.waitForTimeout(650);
      const row = await page.evaluate(readZones);
      assert.ok(Math.abs(row.wash - .42 * .8 * percent / 100) < 1e-5);
      assert.ok(Math.abs(row.led - .65 * .8 * percent / 100) < 1e-5);
      const name = 'shelf-' + percent;
      samples.push({ name, ...row });
      const raw = await sharp(await shot(name)).greyscale().raw().toBuffer({ resolveWithObject: true });
      const { width, height } = raw.info;
      let sum = 0, count = 0;
      for (let y = Math.floor(height * .30); y < height * .63; y++) {
        for (let x = Math.floor(width * .30); x < width * .69; x++) {
          sum += raw.data[y * width + x];
          count++;
        }
      }
      shelfFrames.push({ percent, mean: sum / count, programs: row.programs });
    }
    assert.deepEqual(shelfFrames[0].programs, shelfFrames[1].programs);
    result.shelfGray = shelfFrames.map(frame => Number(frame.mean.toFixed(1)));
    assert.ok(result.shelfGray[1] > result.shelfGray[0] + 2, 'No visible change in the shelf crop');
    assert.deepEqual(errors, []);
  } catch (error) {
    record(error.message.slice(0, 700));
    process.exitCode = 1;
  } finally {
    await writeFile(out + '/' + run + '.json', JSON.stringify({ ...result, samples }, null, 2));
    console.log(JSON.stringify(result));
    await page.close();
  }
}

try {
  for (const phone of [true, false]) {
    for (const tier of ['high', 'mid', 'low']) await exercise(tier, phone);
  }
} finally {
  await browser.close();
  await preview.close();
}
