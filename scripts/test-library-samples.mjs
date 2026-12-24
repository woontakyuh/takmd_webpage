import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import assert from 'node:assert/strict';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const output = process.argv[2] ?? '.omo/evidence/library-clicks';
await mkdir(output, { recursive: true });
const preview = await startPublicPreview('dist', 4398);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

async function run(phone, hour, variant) {
  const page = await browser.newPage({
    ...(phone
      ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 }
      : { viewport: { width: 1280, height: 800 } }),
    reducedMotion: 'reduce',
    timezoneId: 'Asia/Seoul',
  });
  const prefix = output + '/' + variant + '-' + (phone ? 'phone' : 'desktop') + '-' + hour;
  const rows = [],
    errors = [];
  const click = ([x, y]) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const snap = (name) =>
    page.screenshot({ path: prefix + '-' + name + '.jpg', type: 'jpeg', quality: 91, scale: 'css' });
  const inspect = async (subject, instance) => {
    const row = await page.evaluate(([name, index]) => window.officeSight(name, index), [subject, instance]);
    rows.push(row);
    const [left, top, right, bottom] = row.rect;
    const { width, height } = page.viewportSize();
    if (!row.samples || row.blocked.length || left < -1 || top < -1 || right > width + 1 || bottom > height + 1) {
      errors.push(JSON.stringify(row));
    }
    return row;
  };
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250));
  });
  try {
    await page.addInitScript(observeScene);
    await page.route('**/api/visits', (route) => route.fulfill({ status: 204 }));
    await page.clock.setFixedTime(new Date('2026-12-15T' + hour + ':00:00+09:00'));
    await page.goto(preview.origin + '/?library=' + variant);
    await page.waitForFunction(
      () => document.querySelector('.studio[data-room-ready=true]') && window.office()?.controls,
      null,
      { timeout: 90000 },
    );
    page.setDefaultTimeout(6000);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1100);
    if (!process.argv.includes('--lp-only')) {
      await page.locator('#studio-exhibit-books').press('Enter');
      await page.locator('.office-bookshelf-exit').waitFor();
      await page.waitForTimeout(800);
      const books = await page.evaluate(() => {
        const ids = [];
        window.office().scene.traverse((o) => {
          if (o.name.startsWith('shelf-book-')) ids.push(o.name.slice(11));
        });
        return ids;
      });
      assert.equal(books.length, 8);
      for (const id of books) {
        const coords = await page.evaluate((id) => {
          const { camera, scene } = window.office();
          const v = scene
            .getObjectByName((['csrs', 'emory'].includes(id) ? 'book-cover-' : 'book-spine-') + id)
            .getWorldPosition(camera.position.clone())
            .project(camera);
          return [((1 + v.x) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2];
        }, id);
        assert.ok(coords[0] > 0 && coords[0] < page.viewportSize().width);
        await click(coords);
        await page.locator('#office-book-title').waitFor();
        await page.waitForFunction((id) => !!window.office().scene.getObjectByName('book-cover-' + id), id);
        await page.waitForTimeout(350);
        await inspect('book-cover-' + id);
        await snap('book-' + id);
        await button('Close book and return to shelf').click();
        await page.locator('.office-bookshelf-exit').waitFor();
        await page.waitForTimeout(450);
      }
      await page.keyboard.press('Escape');
      await page.locator('.office-bookshelf-exit').waitFor({ state: 'detached' });
      await page.waitForTimeout(700);
    }
    await page.evaluate(() => {
      const { camera, controls, invalidate } = window.office();
      camera.position.set(-0.64, 0.67, 0.18);
      controls.target.set(-2.45, 0.43, 0.18);
      controls.update();
      invalidate(0.5);
    });
    await page.waitForTimeout(580);
    const lp = await page.evaluate(() => {
      const { scene, camera } = window.office(),
        rack = scene.getObjectByName('LP sleeves');
      const matrix = rack.matrixWorld.clone();
      rack.getMatrixAt(5, matrix);
      const v = camera.position
        .clone()
        .set(0, 0, 0)
        .applyMatrix4(matrix)
        .applyMatrix4(rack.matrixWorld)
        .project(camera);
      return [((1 + v.x) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2];
    });
    await click(lp);
    await page.waitForTimeout(750);
    await snap('rack-approach');
    await button('Select album').waitFor();
    await page.waitForFunction(
      () => {
        const rack = window.office().scene.getObjectByName('LP sleeves');
        return rack && Math.abs(rack.instanceMatrix.array[13]) > 0.05;
      },
      null,
      { timeout: 8000 },
    );
    await page.waitForTimeout(700);
    for (let i = 0; i < 10; i++) await inspect('LP sleeves', i);
    await snap('lp');
    await button('Close LP rack').click();
    await writeFile(prefix + '.json', JSON.stringify({ rows, errors }, null, 2));
    console.log(prefix, rows.length, errors.length, errors.slice(0, 1));
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
try {
  for (const phone of [false, true])
    for (const variant of ['A', 'B']) {
      try {
        await run(phone, '12', variant);
      } catch (e) {
        console.error(variant, phone, e.message);
        process.exitCode = 1;
      }
    }
} finally {
  await browser.close();
  await preview.close();
}
