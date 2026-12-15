import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

const repeats = Number(process.argv[3] ?? 10);
assert.ok(Number.isInteger(repeats) && repeats > 0);
const preview = await startPublicPreview(process.argv[2] ?? 'dist');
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

async function exercise(tier, phone) {
  const profile = phone ? devices['iPhone 15'] : { viewport: { width: 1280, height: 800 } };
  const page = await browser.newPage({ ...profile, timezoneId: 'Asia/Seoul' });
  const errors = [];
  let action = 'load';
  const record = message => errors.push({ action, message });
  page.on('console', message => { if (message.type() === 'error') record(message.text().slice(0, 1000)); });
  page.on('pageerror', error => record(error.message));
  page.on('crash', () => record('page crash'));
  const result = { tier, phone, cycles: 0, errors };
  try {
    await page.addInitScript(watchRenderer);
    await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
    await page.clock.setFixedTime(new Date('2026-12-15T22:00:00+09:00'));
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
    for (let i = 0; i < repeats; i++) {
      action = 'open';
      await press(page.locator('.office-help-toggle'));
      await press(page.getByRole('button', { name: 'Room lights', exact: true }));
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
      const presets = await page.getByRole('group', { name: 'Lighting presets' }).getByRole('button').all();
      assert.equal(presets.length, 5);
      for (const preset of presets) {
        action = await preset.innerText();
        await press(preset);
        assert.equal(await preset.getAttribute('aria-pressed'), 'true');
      }
      for (const on of [false, true]) {
        action = on ? 'on' : 'off';
        await press(power);
        assert.equal(await power.getAttribute('aria-checked'), String(on));
      }
      await press(page.getByRole('button', { name: 'Use local light' }));
      await press(page.getByRole('button', { name: 'Close controls' }));
      for (const [mode, night] of [['Daylight preview', false], ['Evening preview', true], ['Local light', true]]) {
        action = mode;
        await press(clock);
        await page.locator('.studio[data-night="' + night + '"]').waitFor();
        assert.ok((await clock.getAttribute('aria-label')).startsWith(mode));
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      }
      result.cycles++;
      result.after = await page.evaluate(() => window.officeState());
      assert.deepEqual(errors, []);
      assert.equal(result.after.tier, tier);
      assert.ok(result.after.connected && result.after.ready && !result.after.failed && !result.after.lost);
    }
    assert.equal(result.after.links, before.links, 'Lighting changes must reuse the loaded WebGL programs');
  } catch (error) {
    record(error.message.slice(0, 700));
    process.exitCode = 1;
  } finally {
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
