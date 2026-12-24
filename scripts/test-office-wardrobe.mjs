import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const dir = process.argv[2] ?? '.omo/evidence/wardrobe';
await mkdir(dir, { recursive: true });
const server = await startPublicPreview('dist', 4398);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu'] });
try {
  for (const phone of [false, true]) {
    const device = phone ? 'phone' : 'desktop';
    const page = await browser.newPage({
      ...phone ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 } } : { viewport: { width: 1280, height: 800 } },
      timezoneId: 'Asia/Seoul',
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(observeScene);
    const files = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/models/garments/') && path.endsWith('.glb')) files.push(path);
    });
    await page.route('**/api/visits', r => r.fulfill({ status: 204 }));
    await page.clock.setFixedTime(new Date('2026-12-16T12:00:00+09:00'));
    await page.goto(server.origin);
    await page.waitForFunction(() => document.querySelector('[data-room-ready=true]') && window.office()?.controls);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    const shot = name => page.screenshot({ path: dir + '/' + device + '-' + name + '.jpg', quality: 94, scale: 'css' });
    assert.deepEqual(files.sort(), ['/models/garments/control-gi-room.glb', '/models/garments/physician-coat-room.glb']);
    assert.ok(await page.evaluate(() => ['Room physician coat','Room Control gi']
      .every(name => window.office().scene.getObjectByName(name)?.visible)));
    for (const id of ['physician-coat', 'control-gi']) {
      const coat = id === 'physician-coat';
      const name = coat ? 'Hanging physician coat' : 'Hanging Control gi';
      await page.evaluate(({ phone, id }) => {
        const { controls, camera, scene, invalidate } = window.office();
        camera.position.set(phone ? -.35 : .55, 1.73, -.94);
        controls.target.set(-2.5, 1.61, -.94);
        controls.update();
        invalidate(.8);
        const hanger = scene.getObjectByName(id + '-hanger');
        window.hangerSamples = [];
        const step = () => {
          window.hangerSamples.push([performance.now(), hanger.position.y, hanger.position.z, hanger.rotation.y]);
          window.sampleId = requestAnimationFrame(step);
        };
        step();
      }, { phone, id });
      await page.waitForTimeout(700);
      if (coat) await shot('bay');
      const [x, y] = await page.evaluate(id => {
        const { camera, scene } = window.office();
        const v = scene.getObjectByName(id + '-hanger').getWorldPosition(camera.position.clone()).project(camera);
        return [(1 + v.x) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
      }, id);
      if (phone) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      const link = page.locator('.garment-link');
      await link.waitFor({ timeout: 6000 });
      assert.equal(page.context().pages().length, 1);
      const copy = await page.locator('.room-archive-caption').innerText();
      if (coat) {
        for (const word of ['Chamjoeun General Hospital', 'Spine Center', 'Clinical Professor', 'Hospital website']) assert.ok(copy.includes(word));
        assert.match(await link.getAttribute('href'), /^https:\/\/chamhosp\.co\.kr\//);
        assert.equal(await link.getAttribute('target'), '_blank');
      } else assert.equal(await link.getAttribute('href'), '/jiu-jitsu');
      await page.waitForFunction(n => window.office().scene.getObjectByName(n)?.isGroup, name, { timeout: 15000 });
      await page.waitForTimeout(1500);
      assert.equal(await page.evaluate(() => {
        const { scene } = window.office();
        return ['Room gi assembly', 'Room coat assembly'].every(name => scene.getObjectByName(name)?.visible === false)
          && ['Hanging physician coat', 'Hanging Control gi'].every(name => scene.getObjectByName(name)?.isGroup);
      }), true, 'Both garments must be detailed in the wardrobe close-up');
      await shot(id);
      const visible = await page.evaluate(n => window.officeSight(n), name);
      assert.ok(visible.samples > 0);
      assert.deepEqual(visible.blocked, []);
      const [left, top, right, bottom] = visible.rect;
      assert.ok(left >= 0 && right <= page.viewportSize().width && top >= 0 && bottom <= page.viewportSize().height);
      if (phone) await page.locator('.whisky-lecture-close').first().tap();
      else await page.keyboard.press('Escape');
      await link.waitFor({ state: 'detached' });
      await page.waitForTimeout(1500);
      assert.ok(await page.evaluate(() => ['Room coat assembly', 'Room gi assembly']
        .every(name => window.office().scene.getObjectByName(name)?.visible)), 'Return to room meshes after inspection');
      const frames = await page.evaluate(() => { cancelAnimationFrame(window.sampleId); return window.hangerSamples; });
      await writeFile(dir + '/' + device + '-' + id + '.json', JSON.stringify({ visible, copy, frames }));
      assert.ok(frames.some(f => f[3] < -1.57));
      assert.ok(frames.some(f => f[3] < -.1 && f[3] > -1.5));
      assert.ok(frames.at(-1).slice(1).every((v, i) => Math.abs(v - frames[0][i+1]) < 1e-6));
      console.log(device, id, 'PASS', visible);
    }
    await shot('returned');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
