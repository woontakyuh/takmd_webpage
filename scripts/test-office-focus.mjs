import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, devices } from 'playwright-core';
import sharp from 'sharp';
import { startPublicPreview } from './preview-public-build.mjs';

const output = process.argv[2] ?? '.omo/evidence/office-focus';
await mkdir(output, { recursive: true });
const normalMotion = process.env.FOCUS_MOTION === '1';
const collections = {
  honors: ['honor-neurospine', 'honor-kosess', 'honor-snu-masters'],
  certificates: ['certificate-wcmisst', 'certificate-tsess'],
  credentials: ['credential-ksns', 'credential-snu', 'credential-komiss'],
  awards: ['award-hallym', 'award-snuh', 'award-komiss'],
  'workshop-certificates': ['workshop-certificate-cgbio-photo', 'workshop-certificate-cgbio-faculty'],
  'award-photo': ['KOSESS Best Shorts Award', 'Award photo interaction'],
};

// Read the mounted R3F scene without adding production test hooks.
function observeScene() {
  const roots = new Set();
  let id = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), inject: () => ++id,
    onCommitFiberRoot: (_, root) => roots.add(root), onCommitFiberUnmount() {}, checkDCE() {},
  };
  window.office = () => {
    function visit(fiber) {
      if (!fiber) return;
      const state = fiber.memoizedProps?.value?.getState?.();
      if (state?.gl && state.scene && state.camera) return state;
      return visit(fiber.child) || visit(fiber.sibling);
    }
    for (const root of roots) {
      const state = visit(root.current);
      if (state) return state;
    }
  };
  window.taps = [];
  addEventListener('pointerdown', event => {
    if (event.isTrusted && event.target instanceof HTMLCanvasElement) {
      window.taps.push({ type: event.pointerType, x: event.clientX, y: event.clientY });
    }
  }, true);
}

function measure({ item, members, stage }) {
  const { scene, camera, controls, invalidate } = window.office();
  const vector = () => camera.position.clone().set(0, 0, 0);
  const find = id => scene.getObjectByName(id + ' inspection target') ?? scene.getObjectByName(id);
  const object = find(item);
  if (!object) throw new Error('Missing ' + item);
  let bounds;
  object.traverse(child => {
    if (!bounds && child.geometry) {
      child.geometry.computeBoundingBox();
      bounds = child.geometry.boundingBox.clone().makeEmpty();
    }
  });
  const normal = vector();
  const subjects = stage === 'group' ? members : [item];
  for (const id of subjects) {
    const node = find(id);
    node.updateWorldMatrix(true, true);
    bounds.expandByObject(node, true);
    let face;
    node.traverse(child => {
      if (/restored-print$|document-paper$|original print$|^digital-photo-screen$|^Gold award satin body$|^Hallym polished black engraved face$|^SNU plaque routed wooden reverse$|^snuh-neurosurgery-merit-award$|^KOMISS lifetime membership No. 180$/.test(child.name)) face = child;
    });
    if (!face) throw new Error('Missing physical face for ' + id);
    normal.add(face.getWorldDirection(vector()));
  }
  normal.normalize();
  const center = bounds.getCenter(vector());
  if (stage === 'setup') {
    // Only establish a reproducible starting viewpoint. Both transitions use real canvas input.
    controls.target.copy(center);
    camera.position.copy(center);
    camera.position.z -= 1.2;
    controls.update();
    invalidate();
    window.taps.length = 0;
  }
  camera.updateMatrixWorld();
  function screen(point) {
    const ndc = point.project(camera);
    return [(1 + ndc.x) * innerWidth / 2, (1 - ndc.y) * innerHeight / 2, ndc.z];
  }
  const points = [];
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) {
    for (const z of [bounds.min.z, bounds.max.z]) points.push(screen(vector().set(x, y, z)));
  }
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const caption = document.querySelector('.collection-inspection-copy, .office-frame-info--award-pair[open]');
  const rect = caption?.getBoundingClientRect();
  return {
    item, stage, center: center.toArray(), pixel: screen(center.clone()), taps: window.taps,
    target: controls.target.toArray(), camera: camera.position.toArray(), front: normal.toArray(),
    targetError: controls.target.distanceTo(center),
    frontDot: camera.position.clone().sub(center).normalize().dot(normal),
    framed: left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight && points.every(p => Math.abs(p[2]) < 1),
    bounds: { left, right, top, bottom }, caption: rect?.toJSON(),
    captionClear: !!rect && (rect.left >= right || rect.right <= left || rect.top >= bottom || rect.bottom <= top),
    identity: caption?.dataset.item ?? document.querySelector('.studio').dataset.reading,
    collection: document.querySelector('.collection-inspection-exit')?.ariaLabel,
  };
}

async function sheet(rows, device) {
  const width = device === 'phone' ? 196 : 420, height = device === 'phone' ? 329 : 263;
  const layers = [];
  for (const [i, row] of rows.entries()) {
    const left = (i % 3) * width, top = Math.floor(i / 3) * (height + 24);
    layers.push({ left, top, input: Buffer.from(`<svg width="${width}" height="24"><text x="4" y="16" fill="white" font-size="${device === 'phone' ? 10 : 14}">${row.item}</text></svg>`) });
    layers.push({ left, top: top + 24, input: await sharp(join(output, row.image)).resize(width, height, { fit: 'contain' }).toBuffer() });
  }
  await sharp({ create: { width: width * 3, height: (height + 24) * Math.ceil(rows.length / 3), channels: 3, background: '#192526' } })
    .composite(layers).jpeg({ quality: 94 }).toFile(join(output, device + '-sheet.jpg'));
}

async function run(browser, origin, phone) {
  const device = phone ? 'phone' : 'desktop';
  const page = await browser.newPage({
    ...phone ? devices['iPhone 15'] : { viewport: { width: 1440, height: 900 } },
    reducedMotion: normalMotion ? 'no-preference' : 'reduce', timezoneId: 'Asia/Seoul',
  });
  const errors = [], rows = [];
  page.on('pageerror', error => errors.push(error.message));
  const click = async ([x, y]) => phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  try {
    await page.addInitScript(observeScene);
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00+09:00'));
    await page.goto(origin);
    await page.waitForFunction(() => document.querySelector('.studio[data-room-ready=true]') && window.office()?.controls, null, { timeout: 60000 });
    await page.waitForTimeout(normalMotion ? 3000 : 900);
    const build = await page.evaluate(() => document.documentElement.dataset.build);
    for (const [collection, members] of Object.entries(collections)) for (const item of members) {
      if (process.env.FOCUS_ITEM && item !== process.env.FOCUS_ITEM) continue;
      const key = device + '-' + item.toLowerCase().replaceAll(' ', '-');
      const row = { item, collection, image: key + '.png' };
      rows.push(row);
      const inspect = stage => page.evaluate(measure, { item, members, stage });
      const pair = collection === 'award-photo';
      try {
        row.start = await inspect('setup');
        await page.waitForTimeout(200);
        await click((await inspect('start')).pixel);
        if (!pair) {
          await page.locator('.collection-inspection-exit').waitFor({ timeout: 3000 });
          await page.waitForTimeout(normalMotion ? 2500 : 300);
          row.group = await inspect('group');
          row.groupImage = key + '-group.png';
          await page.screenshot({ path: join(output, row.groupImage), scale: 'css' });
          if (row.group.collection !== 'Close ' + collection + ' inspection' || !row.group.framed
            || row.group.frontDot < .999 || row.group.targetError > .003) throw new Error('Wrong collection framing');
          await click((await inspect('second-click')).pixel);
        }
        await page.locator(pair ? '.office-frame-info--award-pair[open]' : '.collection-inspection-copy').waitFor({ timeout: 3000 });
        await page.waitForTimeout(normalMotion ? 2500 : 350);
        row.detail = await inspect('detail');
        const d = row.detail;
        if (d.identity !== (pair ? collection : item) || !d.framed || d.frontDot < .999 || d.targetError > .003
          || !d.captionClear || d.taps.length !== (pair ? 1 : 2) || d.taps.some(t => t.type !== (phone ? 'touch' : 'mouse'))) {
          throw new Error('Wrong item, input, framing or caption');
        }
      } catch (error) {
        row.error = error.message;
        process.exitCode = 1;
      }
      await page.screenshot({ path: join(output, row.image), scale: 'css' });
      console.log(device, item, row.error ?? 'PASS');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(normalMotion ? 2500 : 350);
      row.reset = await page.evaluate(() => !window.office().camera.view?.enabled && !document.querySelector('.studio[data-inspecting], .studio[data-reading]'));
      if (!row.reset) { console.error(device, item, 'camera failed to reset'); process.exitCode = 1; }
      await writeFile(join(output, device + '-index.json'), JSON.stringify({ device, build, normalMotion, rows, errors }, null, 2));
    }
    if (!rows.length) throw new Error('No matching focus items');
    await sheet(rows, device);
    if (errors.length) process.exitCode = 1;
  } finally { await page.close(); }
}

const preview = await startPublicPreview('dist');
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const phone of [false, true]) await run(browser, preview.origin, phone);
} finally {
  await browser?.close();
  await preview.close();
}
