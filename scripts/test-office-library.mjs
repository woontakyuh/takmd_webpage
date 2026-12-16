// Exercise the actual room hit areas without opening a workshop or leaving the preview.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';
const dir = process.argv[2] ?? '.omo/evidence/office-library';
await mkdir(dir, { recursive: true });
const server = await startPublicPreview('dist', 4398);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  for (const phone of [false, true]) {
    const device = phone ? 'phone' : 'desktop',
      rows = [],
      errors = [];
    const page = await browser.newPage({
      ...(phone
        ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 } }
        : { viewport: { width: 1280, height: 800 } }),
      reducedMotion: 'reduce',
    });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/visits', (r) => r.fulfill({ status: 204 }));
    await page.addInitScript(observeScene);
    await page.addInitScript(() => {
      window.picks = [];
      addEventListener(
        'office:navigate',
        (event) => {
          event.stopImmediatePropagation();
          window.picks.push(event.detail);
        },
        true,
      );
    });
    await page.goto(server.origin);
    await page.waitForFunction(
      () => window.office()?.controls && performance.getEntriesByName('han-detail-complete').length,
    );
    const look = async (subject, y, distance) => {
      await page.evaluate(
        ([subject, y, d]) => {
          const { scene, camera, controls, invalidate } = window.office();
          const obj = scene.getObjectByName(subject);
          const p = obj.getWorldPosition(camera.position.clone());
          camera.position.set(p.x + d, y + 0.12, p.z);
          camera.zoom = 1;
          camera.updateProjectionMatrix();
          controls.target.set(p.x, y, p.z);
          controls.update();
          invalidate(0.9);
        },
        [subject, y, distance],
      );
      await page.waitForTimeout(950);
    };
    const ray = async (subject) => {
      const row = await page.evaluate((n) => window.officeSight(n), subject);
      rows.push(row);
      const [l, t, r, b] = row.rect;
      if (
        !row.samples ||
        row.blocked.length ||
        l < 0 ||
        t < 0 ||
        r > page.viewportSize().width ||
        b > page.viewportSize().height
      )
        errors.push(row);
      return [(l + r) / 2, (t + b) / 2];
    };
    const click = ([x, y]) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    for (const [subject, route, y] of [
      ['Workshop /workshops/dummy', '/workshops/dummy', 0.94],
      ['Workshop /ube', '/ube', 0.89],
      ['Exhibit spine', '/workshops/cadaver', 1.1],
      ['Workshop /workshops/animal-pig', '/workshops/animal-pig', 0.925],
    ]) {
      await look(subject, y, 1.24);
      const point = await ray(subject);
      await click(point);
      await page.waitForFunction(() => window.picks.length > 0, null, { timeout: 3500 });
      const action = await page.evaluate(() => window.picks.shift());
      if (action !== route) errors.push({ subject, action, point });
      console.log(device, subject, action, rows.at(-1).blocked);
    }
    for (const [target, caption, id] of [
      ['Personal painting on library shelf', 'Original painting, uncropped', 'painting'],
      ['SZQ Gallery textured canvas, 2020', 'Original SZQ canvas paint and signature', 'canvas'],
    ]) {
      await look(target, 1.84, 1.5);
      await click(await ray(target));
      const card = page.locator('.room-archive-caption').first();
      await card.waitFor({ timeout: 6000 });
      await page.waitForTimeout(800);
      await ray(caption);
      await page.screenshot({ path: dir + '/' + device + '-' + id + '.jpg', quality: 90, scale: 'css' });
      await page.keyboard.press('Escape');
      await card.waitFor({ state: 'detached', timeout: 5000 });
      await page.waitForTimeout(650);
    }
    await writeFile(dir + '/' + device + '.json', JSON.stringify({ rows, errors }, null, 2));
    console.log(device, errors);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
