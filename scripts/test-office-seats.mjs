import { chromium, devices } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';
const [mode = 'all', folder = '.omo/evidence/seat-sample/final'] = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const preview = await startPublicPreview('dist', 4398);
const failures = [];
const rows = [];
const check = (condition, note) => {
  if (!condition) failures.push(note);
};
const distance = (a, b) => Math.hypot(...a.map((n, i) => n - b[i]));
const profiles =
  mode === 'all' ? ['desktop', 'phone', 'low'] : mode === 'framing' ? ['desktop', 'wide', 'phone'] : [mode];
function instrumentation() {
  window.readSeat = () => {
    const { camera, controls, gl } = window.office();
    const p = camera.position;
    camera.updateMatrixWorld();
    const dir = camera.getWorldDirection(p.clone());
    const bottom = p.clone().addScaledVector(dir, 1.17);
    bottom.y -= 0.2;
    const top = bottom.clone();
    top.y += 0.4;
    bottom.project(camera);
    top.project(camera);
    const tilt = (Math.atan2(Math.abs(top.x - bottom.x) * camera.aspect, Math.abs(top.y - bottom.y)) * 180) / Math.PI;
    return {
      position: p.toArray(),
      target: controls.target.toArray(),
      dir: dir.toArray(),
      tilt,
      fov: camera.fov,
      lens: camera.view?.enabled ? camera.view.offsetY / camera.view.height : 0,
      moving: controls.enabled,
      calls: gl.info.render.calls,
      programs: gl.info.programs?.length,
    };
  };
  window.riverFraming = () => {
    const { camera } = window.office();
    const eye = camera.position;
    const xFraction = (v) => (1 + v.project(camera).x) / 2;
    // Project all corners of the side bay upright, including its 88 mm depth.
    const rightEdge = Math.max(
      ...[2.681, 2.769].flatMap((x) => [-0.693, -0.651].map((z) => xFraction(eye.clone().set(x, eye.y, z)))),
    );
    // Relative to the rear glazing, from the mapped island and bridge sites.
    const landmarks = [47.2, 50, 54.6, 47.6].map((degrees) => {
      const angle = (degrees * Math.PI) / 180;
      return xFraction(eye.clone().add(eye.clone().set(Math.sin(angle), 0, -Math.cos(angle))));
    });
    return { rightEdge, landmarks };
  };
  // Sample the real mesh, never dispatch synthetic scene events.
  window.seatPoint = (name) => {
    const { scene, camera, gl, raycaster } = window.office();
    const node = scene.getObjectByName(name);
    if (!node) return null;
    const canvas = gl.domElement;
    const area = canvas.getBoundingClientRect();
    const ray = new raycaster.constructor();
    ray.camera = camera;
    scene.updateMatrixWorld(true);
    const obj = name === 'Inspect LP rack' ? scene.getObjectByName('LP rack tap surface') : node;
    const center = obj.getWorldPosition(camera.position.clone());
    if (name === 'Inspect LP rack') {
      const sleeves = scene.getObjectByName('LP sleeves');
      const m = sleeves.matrixWorld.clone();
      sleeves.getMatrixAt(5, m);
      center.set(0, 0, 0).applyMatrix4(m).applyMatrix4(sleeves.matrixWorld);
    }
    if (name.startsWith('Sit ')) {
      const model = scene.getObjectByName(
        name === 'Sit sofa' ? 'Florence Knoll Relaxed two-seater' : 'Eames lounge chair',
      );
      model.getWorldPosition(center);
      center.y += 0.43;
    }
    center.project(camera);
    const targets = [scene.getObjectByName('Sit sofa'), scene.getObjectByName('Sit eames')];
    for (let ring = 0; ring <= 18; ring++)
      for (let i = 0; i < Math.max(1, 8 * ring); i++) {
        const angle = (Math.PI * 2 * i) / Math.max(1, 8 * ring);
        const x = (0.5 + center.x * 0.5) * area.width + ring * 7 * Math.cos(angle);
        const y = (0.5 - center.y * 0.5) * area.height + ring * 7 * Math.sin(angle);
        if (x < 25 || y < 70 || x > area.width - 25 || y > area.height - 86) continue;
        if (document.elementFromPoint(x + area.left, y + area.top) !== canvas) continue;
        ray.setFromCamera({ x: (x / area.width) * 2 - 1, y: 1 - (y / area.height) * 2 }, camera);
        if (!ray.intersectObject(obj, true).length) continue;
        if (name === 'Inspect LP rack') {
          const sleeves = scene.getObjectByName('LP sleeves');
          const hit = ray.intersectObject(sleeves, false)[0];
          const table = scene.getObjectByName('Noguchi coffee table');
          const block = table.visible ? ray.intersectObject(table, true)[0] : null;
          if (!hit || (block && block.distance < hit.distance)) continue;
          window.lpSight = {
            instance: hit.instanceId,
            lpDistance: hit.distance,
            tableDistance: block?.distance ?? null,
          };
        }
        if (name.startsWith('Sit ')) {
          let o = ray.intersectObjects(targets, true)[0]?.object;
          while (o && o !== node) o = o.parent;
          if (!o) continue;
        }
        return [x + area.left, y + area.top];
      }
    return null;
  };
}
async function exercise(browser, profile, hour) {
  const low = profile === 'low',
    phone = profile === 'phone';
  const root = profile + '-' + hour;
  const page = await browser.newPage({
    ...(phone
      ? { ...devices['iPhone 15'], viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 }
      : {
          viewport: low
            ? { width: 815, height: 440 }
            : profile === 'wide'
              ? { width: 1920, height: 1080 }
              : { width: 1280, height: 800 },
          deviceScaleFactor: low ? 1.25 : 1,
        }),
    timezoneId: 'Asia/Seoul',
    reducedMotion: 'no-preference',
  });
  page.on('pageerror', (e) => {
    console.error(root, e.message);
    failures.push(root + ': ' + e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(root, m.text().slice(0, 200));
  });
  const snap = async (name) => {
    if (!low) await page.screenshot({ path: join(folder, root + '-' + name + '.jpg'), quality: 94, scale: 'css' });
  };
  const tap = ([x, y]) => (phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const point = (name) => page.evaluate((name) => window.seatPoint(name), name);
  const pose = () => page.evaluate(() => window.readSeat());
  const { width, height } = page.viewportSize();
  try {
    await page.addInitScript(observeScene);
    await page.addInitScript(instrumentation);
    await page.addInitScript(
      (t) => {
        const D = Date;
        window.Date = class extends D {
          constructor(...a) {
            super(...(a.length ? a : [t]));
          }
          static now() {
            return t;
          }
        };
      },
      Date.parse('2026-12-16T' + hour + ':00:00+09:00'),
    );
    await page.route('**/api/visits', (r) => r.fulfill({ status: 204 }));
    if (low) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 2 });
    await page.goto(preview.origin);
    await page.waitForFunction(
      () =>
        window.office()?.scene.getObjectByName('Sit eames') &&
        document.querySelector('.studio[data-room-ready=true]') &&
        performance.getEntriesByName('han-detail-complete').length,
      null,
      { timeout: 90000 },
    );
    await page.waitForTimeout(1700);
    if (profile === 'moved') {
      const entry = await pose();
      await page.mouse.move(640, 395);
      await page.keyboard.down('Shift');
      await page.mouse.down();
      await page.mouse.move(597, 401, { steps: 10 });
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await page.keyboard.down('w');
      await page.waitForTimeout(245);
      await page.keyboard.up('w');
      await page.waitForTimeout(500);
      await page.mouse.wheel(0, 130);
      await page.waitForTimeout(800);
      const moved = await pose();
      check(distance(moved.position, entry.position) > 0.15 && moved.fov > entry.fov + 2, root + ' walk and widen');
    }
    page.setDefaultTimeout(7500);
    const start = () =>
      page.evaluate(() => {
        window.frameTimes = [];
        window.recording = true;
        window.resourcesAfter = performance.now();
        const { gl, camera, scene } = office();
        const render = gl.render;
        const draws = (window.draws = []);
        window.restoreRender = () => {
          gl.render = render;
        };
        gl.render = function (s, c, ...args) {
          if (s !== scene || c !== camera) return render.call(this, s, c, ...args);
          const d = { raf: document.timeline.currentTime, start: performance.now(), pos: c.position.toArray() };
          draws.push(d);
          const result = render.call(this, s, c, ...args);

          d.counts = [
            gl.info.render.calls,
            gl.info.render.triangles,
            gl.info.programs.length,
            performance.now() - d.start,
          ];
          return result;
        };
        const record = (t) => {
          if (window.recording) {
            window.frameTimes.push(t);
            requestAnimationFrame(record);
          }
        };
        requestAnimationFrame(record);
      });
    const finish = () =>
      page.evaluate(() => {
        window.recording = false;
        window.restoreRender();
        const moved = window.draws.map(
          (d, i, a) => i > 0 && d.pos.some((x, j) => Math.abs(x - a[i - 1].pos[j]) > 1e-8),
        );
        const travel = window.draws.slice(Math.max(0, moved.indexOf(true) - 1), moved.lastIndexOf(true) + 1);
        const gap = (key) =>
          travel
            .slice(1)
            .map((f, i) => f[key] - travel[i][key])
            .sort((a, b) => a - b);
        const renderRaf = gap('raf'),
          starts = gap('start');
        const stamps = window.frameTimes;
        const dt = stamps
          .slice(1)
          .map((t, i) => t - stamps[i])
          .sort((a, b) => a - b);
        const assets = performance
          .getEntriesByType('resource')
          .filter((r) => r.startTime >= window.resourcesAfter)
          .map((r) => [r.name, r.transferSize]);
        return {
          renderRaf,
          starts,
          draws: window.draws,
          max: dt.at(-1),
          p90: dt[Math.floor(dt.length * 0.9)],
          count: dt.length,
          stamps,
          assets,
        };
      });
    for (const seat of mode === 'framing' ? ['eames'] : ['sofa', 'eames']) {
      const label = root + '-' + seat;
      let pixel = await point('Sit ' + seat);
      if (!pixel && phone) {
        // Portrait may crop the chair. Aim at the physical seat from inside
        // the entrance; record this pose as the one that must be restored.
        await page.evaluate((seat) => {
          const { camera, controls, gl, invalidate } = window.office();
          camera.position.set(-1.27, 1.49, 2.38);
          controls.target.set(seat === 'sofa' ? 0 : 1.65, 0.66, 0.41);
          controls.update();
          gl.domElement.dispatchEvent(new Event('office:motion'));
          invalidate();
        }, seat);
        await page.waitForTimeout(750);
        pixel = await point('Sit ' + seat);
      }
      if (!pixel) throw Error('No clickable ' + seat + ' pixel');
      const previous = await pose();
      await snap(seat + '-before');
      await page.waitForTimeout(400);
      await start();
      await tap(pixel);
      await page.locator('.studio[data-seat="' + seat + '"]').waitFor();
      await page.waitForTimeout(2600);
      const metrics = await finish();
      const seated = await pose();
      const row = { label, pixel, previous, seated, metrics };
      rows.push(row);
      console.log(
        label,
        JSON.stringify({
          eye: seated.position,
          tilt: seated.tilt,
          max: metrics.max,
          p90: metrics.p90,
          network: metrics.assets.length,
        }),
      );
      check(metrics.count > 15 && (!low || metrics.max <= 100.1), label + ' frame gate ' + metrics.max);
      {
        console.log(
          label,
          'render rAF',
          metrics.renderRaf.length,
          metrics.renderRaf.at(-1),
          'start max',
          metrics.starts.at(-1),
        );
        check(
          metrics.renderRaf.length > 2 && metrics.renderRaf.at(-1) <= 100.1,
          label + ' rendered rAF ' + metrics.renderRaf.at(-1),
        );
      }
      check(seated.tilt <= 0.5 && !seated.moving, label + ' level or controls');
      check(
        await page.evaluate((seat) => window.office().scene.getObjectByName('Sit ' + seat)?.visible, seat),
        label + ' occupied seat hidden',
      );
      check(
        distance(seated.position, seat === 'sofa' ? [0, 1.0685, 3.04 - Math.sqrt(3) * 1.485] : [1.785, 1.0185, 0.571]) <
          0.004,
        label + ' eye',
      );
      if (seat === 'eames') {
        row.framing = await page.evaluate(() => window.riverFraming());
        check(row.framing.rightEdge <= 0.12, label + ' mullion overlaps river');
        check(
          row.framing.landmarks.every((x) => x >= 0.12 && x <= 0.94),
          label + ' island or bridge clipped',
        );
      }
      await snap(seat + '-seated');
      await page.keyboard.down('w');
      await page.waitForTimeout(250);
      await page.keyboard.up('w');
      check(distance((await pose()).position, seated.position) < 0.001, label + ' walking');
      if (seat === 'sofa' && !low) {
        let lp = await point('Inspect LP rack');
        if (!lp) throw Error('No LP sleeve pixel clear of the table');
        row.lp = { ...(await page.evaluate(() => window.lpSight)), pixel: lp };
        await tap(lp);
        await page.locator('.lp-rack').waitFor();
        await page.waitForTimeout(1800);
        await snap('lp');
        await page.getByRole('button', { name: 'Select album', exact: true }).click();
        await page.locator('.lp-booklet').waitFor();
        await page.getByRole('button', { name: 'Close LP rack' }).click();
        await page.locator('.studio[data-seat="sofa"]').waitFor();
        await page.waitForTimeout(2400);
        check(distance((await pose()).position, seated.position) < 0.003, label + ' LP return');
      }
      if (!low) {
        const drag = async (x1, y1, x2, y2) => {
          if (phone) {
            const cdp = await page.context().newCDPSession(page);
            const touch = (type, t) =>
              cdp.send('Input.dispatchTouchEvent', {
                type,
                touchPoints:
                  t == null ? [] : [{ id: 0, x: width * (x1 + t * (x2 - x1)), y: height * (y1 + t * (y2 - y1)) }],
              });
            await touch('touchStart', 0);
            for (let j = 1; j <= 12; j++) await touch('touchMove', j / 12);
            await touch('touchEnd', null);
            await cdp.detach();
            await page.waitForTimeout(350);
            return;
          }
          await page.mouse.move(width * x1, height * y1);
          await page.mouse.down();
          await page.mouse.move(width * x2, height * y2, { steps: 10 });
          await page.mouse.up();
          await page.waitForTimeout(330);
        };
        await drag(0.49, 0.2, 0.49, 0.85);
        row.down = await pose();
        check(row.down.lens > seated.lens, label + ' vertical direction');
        if (seat === 'eames') {
          const drop = Math.atan(
            (row.down.position[1] - row.down.target[1]) /
              Math.hypot(row.down.position[0] - row.down.target[0], row.down.position[2] - row.down.target[2]),
          );
          const initial = Math.atan(seated.position[1] - seated.target[1]);
          check(Math.abs(drop - initial - 0.015) < 0.001, label + ' lower stop ' + drop);
        }
        await snap(seat + '-down');
        await drag(0.14, 0.52, 0.9, 0.54);
        row.edge = await pose();
        row.yaw =
          (Math.acos(
            Math.max(
              -1,
              Math.min(
                1,
                row.edge.dir.reduce((s, v, i) => s + v * seated.dir[i], 0),
              ),
            ),
          ) *
            180) /
          Math.PI;
        check(
          row.down.tilt <= 0.5 &&
            row.edge.tilt <= 0.5 &&
            Math.abs(row.yaw - 60) < 0.1 &&
            distance(row.edge.position, seated.position) < 0.001,
          label + ' head turn ' + row.yaw,
        );
        await snap(seat + '-side');
      }
      await start();
      if (phone) await page.getByRole('button', { name: 'Stand up' }).tap();
      else if (seat === 'sofa') await page.keyboard.press('Escape');
      else await tap([width * 0.51, height * 0.45]);
      await page.locator('.studio:not([data-seat])').waitFor();
      await page.waitForTimeout(2550);
      row.return = await finish();
      console.log(label, 'return', row.return.max, row.return.renderRaf.at(-1));
      check(
        row.return.renderRaf.length > 2 && row.return.renderRaf.at(-1) <= 100.1 && row.return.max <= 100.1,
        label + ' return frame gap ' + row.return.renderRaf.at(-1),
      );
      row.after = await pose();
      await snap(seat + '-after');
      check(
        distance(row.after.position, previous.position) < 0.004 &&
          distance(row.after.target, previous.target) < 0.004 &&
          Math.abs(row.after.fov - previous.fov) < 0.05 &&
          Math.abs(row.after.lens - previous.lens) < 0.001,
        label + ' original framing',
      );
    }
  } catch (e) {
    console.error(root, e.message);
    failures.push(root + ' ' + e.message);
    await snap('error').catch(() => {});
  } finally {
    await page.close();
  }
}
try {
  for (const profile of profiles) {
    const low = profile === 'low';
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: [
        '--mute-audio',
        ...(low
          ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
          : ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']),
      ],
    });
    try {
      for (const hour of low || mode === 'moved' ? ['14'] : ['14', '21']) {
        await exercise(browser, profile, hour);
        await writeFile(join(folder, 'results-' + mode + '.json'), JSON.stringify({ rows, failures }, null, 2));
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await preview.close();
}
if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
}
