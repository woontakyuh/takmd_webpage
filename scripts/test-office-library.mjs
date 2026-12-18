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
    const exhibits = [
      ['Workshop /workshops/dummy', '/workshops/dummy', 0.94],
      ['Workshop /workshops/animal-pig', '/workshops/animal-pig', 0.925],
      ['Exhibit spine', '/workshops/cadaver', 1.1],
      ['Workshop /ube', '/ube', 0.89],
    ];
    const layout = await page.evaluate(names => {
      const { scene, camera, raycaster } = window.office();
      scene.updateMatrixWorld(true);
      const models = names.map(name => scene.getObjectByName(name).getWorldPosition(camera.position.clone()).z);
      const panes = scene.getObjectsByProperty('name', 'Sliding display glass').map(mesh => {
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
        return [box.min.z, box.max.z];
      }).sort((a,b) => a[0] - b[0]);
      const lights = scene.getObjectByName('Recessed opal diffusers');
      lights.geometry.computeBoundingBox();
      const matrix = lights.matrixWorld.clone();
      const ray = new raycaster.constructor();
      const target = camera.position.clone(), eye = target.clone(), direction = target.clone();
      const glare = [1.2, 1.45, 1.65].map(height => ({ height, samples: 0, direct: 0, rear: 0 }));
      let underside = -Infinity;
      for (let i = 0; i < lights.count; i++) {
        lights.getMatrixAt(i, matrix);
        matrix.premultiply(lights.matrixWorld);
        underside = Math.max(underside, lights.geometry.boundingBox.clone().applyMatrix4(matrix).min.y);
        // Aim through each actual diffuser, rather than sampling a coarse
        // screen grid that can miss a 6 mm strip. The rear check proves the
        // emitter exists and its raycast has not been disabled.
        for (const row of glare) for (const u of [-.45, 0, .45]) {
          target.set(u, 0, 0).applyMatrix4(matrix);
          eye.set(-.32, row.height, 0);
          ray.set(eye, direction.subVectors(target, eye).normalize());
          if (ray.intersectObject(lights, false).length) row.direct++;
          eye.copy(target);
          eye.x -= .01;
          ray.set(eye, direction.set(1, 0, 0));
          if (ray.intersectObject(lights, false).some(hit => hit.instanceId === i)) row.rear++;
          row.samples++;
        }
      }
      const gaps = {};
      scene.traverse(node => {
        if (!node.name.endsWith(' inspection target')) return;
        const box = lights.geometry.boundingBox.clone().makeEmpty().expandByObject(node, true);
        if (box.min.y > 1.85 && !box.isEmpty()) gaps[node.name] = underside - box.max.y;
      });
      return { models, panes, gaps, glare };
    }, exhibits.map(([name]) => name));
    await writeFile(dir + '/' + device + '-layout.json', JSON.stringify(layout, null, 2));
    const { models, panes, gaps, glare } = layout;
    for (const { samples, direct, rear } of glare) {
      assert.ok(samples > 0);
      assert.equal(direct, 0);
      assert.equal(rear, samples);
    }
    assert.equal(panes.length, 2);
    assert.ok(Math.abs(panes[0][1] - panes[1][0]) < .001);
    const pitch = models[0] - models[1];
    assert.ok(pitch > .5 && models.slice(1).every((z,i) => Math.abs(models[i] - z - pitch) < .001));
    assert.ok(Math.abs((models[1] + models[2]) / 2 - panes[0][1]) < .001);
    assert.equal(Object.keys(gaps).length, 7);
    assert.ok(Object.values(gaps).every(gap => gap >= .06));
    for (const [subject, route, y] of exhibits) {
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
