import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import assert from 'node:assert/strict';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const output = process.argv[2] ?? '.omo/evidence/office-sightlines';
await mkdir(output, { recursive: true });
const preview = await startPublicPreview(process.argv[3] ?? 'dist');
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function run(phone, hour) {
  const page = await browser.newPage({ ...(phone ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 } : { viewport: { width: 1280, height: 800 } }),
    reducedMotion: 'reduce', timezoneId: 'Asia/Seoul' });
  const prefix = output + '/' + (phone ? 'phone' : 'desktop') + '-' + hour;
  const rows = [], errors = [], media = [];
  const click = ([x, y]) => phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const button = name => page.getByRole('button', { name, exact: true });
  const snap = name => page.screenshot({ path: prefix + '-' + name + '.jpg', type: 'jpeg', quality: 91, scale: 'css' });
  const checkView = async name => {
    const row = await page.evaluate(label => window.openingSight(label), name);
    rows.push(row);
    if (!row.samples || row.blocked.length || (name === 'Front' && !row.lamps)) errors.push(JSON.stringify(row));
    await snap(name.toLowerCase());
    return row;
  };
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
  const enter = async id => {
    await page.evaluate(id => {
      history.pushState(null, '', id ? '/?exhibit=' + id : '/');
      dispatchEvent(new PopStateEvent('popstate'));
    }, id);
    await page.waitForTimeout(id ? 850 : 400);
  };
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  page.on('request', r => { if (/\/proposal-memory\/.*\.(m3u8|ts|mp4)/.test(r.url())) media.push(r.url()); });
  try {
    await page.addInitScript(observeScene);
    await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
    await page.clock.setFixedTime(new Date('2026-12-15T' + hour + ':00:00+09:00'));
    await page.goto(preview.origin);
    await page.waitForFunction(() => document.querySelector('.studio[data-room-ready=true]') && window.office()?.controls, null, { timeout: 90000 });
    page.setDefaultTimeout(6000);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1100);
    const front = await checkView('Front');
    const look = async (eye, target) => {
      await page.evaluate(([eye, target]) => {
        const { camera, controls, invalidate } = window.office();
        camera.position.fromArray(eye);
        controls.target.fromArray(target);
        camera.zoom = 1;
        camera.updateProjectionMatrix();
        controls.update();
        invalidate(.5);
      }, [eye, target]);
      await page.waitForTimeout(600);
    };
    await look([-1.2, 1.40, 2.80], [-2.72, 1.2, 2.19]);
    await snap('switches');
    for (const [mesh, control] of [['Room lights wall switch', 'room'], ['Roller blinds wall switch', 'shades']]) {
      const { rect: [l, t, r, b] } = await inspect(mesh);
      await click([(l+r)/2, (t+b)/2]);
      const panel = page.locator('#office-room-settings[data-device=' + control + ']');
      await panel.waitFor();
      if (control === 'room') {
        const power = panel.getByRole('switch', { name: 'Room lights' });
        const original = await power.getAttribute('aria-checked');
        await power.click();
        assert.notEqual(await power.getAttribute('aria-checked'), original);
        await power.click();
      }
      await panel.getByRole('button', { name: 'Close controls' }).click();
      await panel.waitFor({ state: 'hidden' });
    }
    // From the seated side, desk-local +X points toward world -X.
    await look([-.33, 1.49, -2.82], [-.33, .88, -1.694]);
    await inspect('ScreenBar Halo 2 wireless dial');
    await look(front.eye, front.target);
    const tvSight = await page.evaluate(() => window.deskSight());
    rows.push(tvSight);
    if (tvSight.blocked.length || tvSight.centerError > .001 || tvSight.clearance < .012) errors.push(JSON.stringify(tvSight));
    await button('Overview').click();
    await page.waitForTimeout(750);
    const overview = await checkView('Overview');
    for (const [name, eye, target, fov] of [
      ['Entry', [-2.17, 1.60, 2.73], phone ? [.37, 1.34, -1.06] : [1.12, 1.38, -.71], phone ? 72 : 60],
      ['Axis', [0, 1.53, 2.68], [0, 1.37, -1.7], phone ? 80 : 41],
      ['Restore', overview.eye, overview.target, overview.fov],
    ]) {
      await page.evaluate(([eye, target, fov]) => {
        const { camera, controls, invalidate } = window.office();
        camera.position.fromArray(eye);
        controls.target.fromArray(target);
        camera.zoom = Math.tan(camera.fov * Math.PI / 360) / Math.tan(fov * Math.PI / 360);
        camera.updateProjectionMatrix();
        controls.update();
        invalidate(.5);
      }, [eye, target, fov]);
      await page.waitForTimeout(600);
      if (name !== 'Restore') await checkView(name);
    }
    await button('Front').click();
    await page.waitForTimeout(650);
    await look([0,1.62,.9], phone ? [-.69,2.11,-3.36] : [2.76,1.85,-.62]);
    const programs = () => page.evaluate(() => window.office().gl.info.programs.length);
    const coords = await page.evaluate(phone => {
      const { camera } = window.office();
      const p = camera.position.clone().fromArray(phone ? [-.69, 2.11, -3.36] : [2.76, 1.85, -.62]).project(camera);
      return [(1 + p.x) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
    }, phone);
    const eye = () => page.evaluate(() => window.office().camera.position.toArray());
    const start = await eye();
    const beforeWindow = await programs();
    await click(coords);
    await button('Close window view').waitFor();
    await page.waitForTimeout(650);
    await page.locator('.studio-header').waitFor({ state: 'hidden' });
    await snap('window');
    const [x, y, z] = await eye();
    assert.ok(Math.abs(y - 1.6185) < .01 && (phone ? Math.abs(z + 2.82) < .01 && Math.abs(x + .69) < .01 : Math.abs(x - 2.34) < .01 && Math.abs(z) < .01));
    const glass = await inspect(phone ? 'Desk window glass' : 'Window glass');
    assert.equal(glass.samples, 9);
    if (phone) await button('Close window view').click();
    else {
      await page.mouse.move(700, 440);
      await page.mouse.down();
      await page.mouse.move(1220, 440, { steps: 9 });
      await page.mouse.up();
      await page.waitForTimeout(700);
      const angle = await page.evaluate(() => {
        const { camera, controls } = window.office();
        return Math.atan2(camera.position.z - controls.target.z, controls.target.x - camera.position.x);
      });
      assert.ok(Math.abs(angle + .35) < .001);
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(650);
    assert.equal(await programs(), beforeWindow, 'Window view compiled a new program');
    assert.ok((await eye()).every((v, i) => Math.abs(v - start[i]) < .01));
    await button('Front').click();
    await page.waitForTimeout(750);
    const initial = await programs();
    await enter('family');
    await inspect('Exhibit family');
    await snap('family');
    await enter(null);
    assert.equal(await programs(), initial);
    await enter('ai&stage=approach');
    await inspect('Monitor display and ScreenBar');
    await snap('monitor-approach');
    await enter('ai');
    const reader = page.locator('.monitor-screen-reader[data-active=true] .monitor-screen-content').first();
    await reader.waitFor();
    const area = await reader.boundingBox();
    assert.ok(area && area.width > 250 && area.x >= -1 && area.x + area.width <= page.viewportSize().width + 1);
    await snap('monitor');
    await enter(null);
    await enter('research');
    await snap('research');
    {
      const paper = await inspect('Research paper face');
      const sheet = phone ? await page.locator('.studio-dialog[open] .studio-reader-body').boundingBox() : null;
      paper.sheet = sheet;
      const [left, top, right, bottom] = paper.rect;
      if (left < 0 || top < 0 || right > page.viewportSize().width || bottom > page.viewportSize().height ||
        (sheet && right > sheet.x && bottom > sheet.y)) errors.push('Paper outside reading area');
    }
    await enter(null);
    await enter('education');
    await snap('tv');
    await inspect('Samsung 98-inch Neo QLED QN90F');
    await enter(null);
    await page.locator('#studio-exhibit-books').press('Enter');
    await page.locator('.office-bookshelf-exit').waitFor();
    await page.waitForTimeout(800);
    const books = await page.evaluate(() => {
      const ids = [];
      window.office().scene.traverse(o => { if (o.name.startsWith('shelf-book-')) ids.push(o.name.slice(11)); });
      return ids;
    });
    assert.equal(books.length, 8);
    for (const id of books) {
      const coords = await page.evaluate(id => {
        const { camera, scene } = window.office();
        const v = scene.getObjectByName('book-spine-' + id).getWorldPosition(camera.position.clone()).project(camera);
        return [(1 + v.x) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
      }, id);
      await click(coords);
      await page.locator('#office-book-title').waitFor();
      await page.waitForFunction(id => !!window.office().scene.getObjectByName('book-cover-' + id), id);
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
    const lp = await page.evaluate(() => {
      const { scene, camera } = window.office();
      return scene.getObjectByName('LP rack').getWorldPosition(camera.position.clone()).toArray();
    });
    assert.ok(Math.abs(lp[0]) < .001 && Math.abs(lp[2] - 3.061) < .001 && Math.abs(lp[1] - .3445) < .001);
    await look([lp[0], lp[1]+.57, lp[2]-1.32], lp);
    await button('Inspect LP rack').press('Enter');
    await button('Select album').waitFor();
    await page.waitForFunction(() => {
      const rack = window.office().scene.getObjectByName('LP sleeves');
      return rack && Math.abs(rack.instanceMatrix.array[13]) > .05;
    }, null, { timeout: 8000 });
    await page.waitForTimeout(700);
    for (let i = 0; i < 10; i++) await inspect('LP sleeves', i);
    await snap('lp');
    await button('Close LP rack').click();
    await page.waitForTimeout(500);
    await look([1.24, 1.32, 1.38], [2.32, .54, 2.68]);
    await button('Approach Fender amplifier').press('Enter');
    await button('Close music corner').waitFor();
    await page.waitForTimeout(500);
    await inspect('Fender 65 Deluxe Reverb amplifier');
    await snap('music-corner');
    await button('Close music corner').click();
    await page.waitForTimeout(500);
    {
      await look([.756,1.10,1.70], [.756,.68,3.03]);
      await inspect('proposal memory frame');
      assert.equal(media.length, 0);
      const previousPrograms = await programs();
      await button('Play proposal recording').press('Enter');
      await page.waitForFunction(() => document.querySelector('video[data-office-memory=proposal]')?.currentTime > .15, null, { timeout: 20000 });
      const seek = page.getByLabel('Recording position');
      await page.waitForFunction(() => document.querySelector('video[data-office-memory=proposal]')?.duration > 5);
      await seek.press('PageUp');
      await page.waitForFunction(() => {
        const v = document.querySelector('video[data-office-memory=proposal]');
        return v && !v.seeking && v.currentTime > 3 && v.readyState >= 2;
      }, null, { timeout: 20000 });
      await page.waitForTimeout(550);
      await button('Pause recording').click();
      await page.waitForTimeout(300);
      assert.equal(await programs(), previousPrograms, 'Video activation compiled a new shader');
      await inspect('proposal memory frame');
      await snap('proposal');
      assert.ok(media.length > 0);
      assert.ok(await page.locator('video[data-office-memory=proposal]').evaluate(v => v.paused && v.playsInline));
      await page.getByLabel('Recording position').press('ArrowRight');
      await button('Play recording').click();
      await button('Pause recording').waitFor();
      await button('Close Marry me.').click();
      await page.locator('video[data-office-memory=proposal]').waitFor({ state: 'detached' });
      await page.waitForTimeout(600);
      const coat = await page.evaluate(() => {
        const { scene, camera } = window.office();
        return scene.getObjectByName('physician-coat-hanger').getWorldPosition(camera.position.clone()).toArray();
      });
      await look([-.48, 1.60, coat[2]], coat);
      if (phone) await click([page.viewportSize().width / 2, page.viewportSize().height / 2]);
      else await button('Inspect physician coat').press('Enter');
      const link = page.locator('.garment-link');
      await link.waitFor();
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.match(await link.getAttribute('href'), /^https:\/\/chamhosp\.co\.kr\//);
      await page.waitForFunction(() => window.office().scene.getObjectByName('Hanging physician coat')?.isGroup, null, { timeout: 15000 });
      await page.waitForTimeout(900);
      assert.equal(await page.locator('canvas').first().evaluate(c => c.getBoundingClientRect().left), 0);
      await inspect('Hanging physician coat');
      await inspect('Chamjoeun Hospital pocket embroidery');
      await snap('coat');
      await page.keyboard.press('Escape');
      await link.waitFor({ state: 'detached' });
    }
  } catch (e) {
    errors.push(e.stack ?? e.message);
    await snap('failure');
  } finally {
    await writeFile(prefix + '.json', JSON.stringify({ rows, errors, media }, null, 2));
    console.log(prefix, rows.length, errors.map(e => e.slice(0, 125)));
    if (errors.length) process.exitCode = 1;
    await page.close();
  }
}

try {
  for (const hour of [12, 22]) for (const phone of [true, false]) await run(phone, hour);
} finally {
  await browser.close();
  await preview.close();
}
