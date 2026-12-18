// Run against dist. The probe intentionally waits until after streaming to read
// the driver name, as a synchronous GL query can stall the first visible frames.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

const out = process.argv[2] ?? '.omo/evidence/office-software';
const exhibits = ['ai', 'education', 'research', 'spine', 'projects', 'family', 'award-photo', 'bookshelf', 'books', 'surfing', 'bjj'];
const profiles = [
  { width: 815, height: 440, scale: 1.25, throttle: 2 },
  { width: 1280, height: 800, scale: 1, throttle: 1 },
];

async function inspect(page, id) {
  return page.evaluate(async id => {
    const studio = document.querySelector('.studio');
    const frames = [];
    function navigate(path) {
      history.pushState(null, '', path);
      dispatchEvent(new PopStateEvent('popstate'));
    }
    const trigger = document.getElementById('studio-exhibit-' + id);
    if (studio.dataset.selected) throw Error('Previous exhibit still active');
    await new Promise(done => requestAnimationFrame(start => {
      let prev = start;
      if (trigger && id !== 'books') trigger.click();
      else navigate('/?exhibit=' + id);
      function tick(t) {
        frames.push(Math.round((t - prev) * 100) / 100);
        prev = t;
        if (t - start < 1800) requestAnimationFrame(tick);
        else done();
      }
      requestAnimationFrame(tick);
    }));
    if (studio.dataset.selected !== id) throw Error('Failed to open ' + id);
    if (id === 'surfing' && !document.querySelector('.surfboard-story[open]')?.checkVisibility({ visibilityProperty: true })) {
      throw Error('Surfing story is not visible');
    }
    const sorted = frames.toSorted((a, b) => a - b);
    navigate('/');
    return { id, p90: sorted[Math.ceil(.9 * sorted.length) - 1], max: sorted.at(-1), frames };
  }, id);
}

async function measure({ width, height, scale, throttle }, origin) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, timezoneId: 'Asia/Seoul' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    // Freeze only civil time. The Playwright clock replaces Performance and
    // can hide the renderer's native marks from the probe.
    await page.addInitScript(stamp => {
      const NativeDate = Date;
      globalThis.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : [stamp])); }
        static now() { return stamp; }
      };
    }, Date.parse('2026-12-16T12:00:00+09:00'));
    await page.addInitScript(() => {
      window.ticks = [];
      function tick(t) {
        window.ticks.push(t);
        if (!performance.getEntriesByName('han-detail-complete').length) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    await page.goto(origin);
    await page.waitForFunction(() => performance.getEntriesByName('han-detail-complete').length, null, { timeout: 60000 });
    await page.waitForTimeout(250);
    const stream = await page.evaluate(() => {
      const marks = performance.getEntriesByType('mark');
      const start = marks.find(m => m.name === 'han-detail-start').startTime;
      const done = marks.find(m => m.name === 'han-detail-complete').startTime;
      const uploads = marks.filter(m => m.name.startsWith('han-detail-upload-')).map(m => m.startTime);
      const gaps = window.ticks.slice(1).map((t, i) => t >= start && window.ticks[i] <= done ? t - window.ticks[i] : 0);
      const gl = document.querySelector('.studio-scene canvas').getContext('webgl2');
      const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
      return { gpu, start, done, uploads, max: Math.max(...gaps) };
    });
    assert.match(stream.gpu, /SwiftShader/);
    console.log(width, 'stream', stream);
    await page.waitForTimeout(4000);
    const focus = [];
    for (const id of exhibits) {
      const row = await inspect(page, id);
      console.log(width, id, row.p90, row.max);
      focus.push(row);
      await page.waitForFunction(() => !document.querySelector('.studio').dataset.selected);
      await page.waitForTimeout(1450);
    }
    await writeFile(out + '/' + width + '.json', JSON.stringify({ stream, focus, errors }, null, 2));
    assert.deepEqual(errors, []);
    return stream.max <= 100 && focus.every(r => r.max <= 100 && r.p90 <= 33);
  } finally {
    await browser.close();
  }
}

await mkdir(out, { recursive: true });
const preview = await startPublicPreview('dist', 4398);
try {
  for (const profile of profiles) if (!await measure(profile, preview.origin)) process.exitCode = 1;
} finally {
  await preview.close();
}
