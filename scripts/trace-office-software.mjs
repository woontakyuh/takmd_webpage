// Diagnostic only. Use test-office-software.mjs and the uninstrumented drag probe for gate results.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const [mode, dir] = process.argv.slice(2);
if (!['stream', 'drag', 'tv'].includes(mode) || !dir) throw Error('Expected stream|drag|tv and output directory');
const small = mode !== 'stream', drag = mode === 'drag';
const width = small ? 815 : 1280, height = small ? 440 : 800;
await mkdir(dir, { recursive: true });
const preview = await startPublicPreview('dist', 4398);
let browser;
try {
  browser = await chromium.launch({
    ...drag && process.env.DRAG_EXECUTABLE ? { executablePath: process.env.DRAG_EXECUTABLE } : { channel: 'chrome' },
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: small ? 1.25 : 1, timezoneId: 'Asia/Seoul' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  if (!drag) {
    await page.route('**/api/visits', r => r.fulfill({ status: 204 }));
    await page.addInitScript(stamp => {
      const RealDate = Date;
      window.Date = class extends RealDate {
        constructor(...args) { super(...(args.length ? args : [stamp])); }
        static now() { return stamp; }
      };
    }, Date.parse('2026-12-16T12:00:00+09:00'));
  }
  const cdp = await page.context().newCDPSession(page);
  if (drag) await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: small ? 2 : 1 });
  await page.addInitScript(observeScene);
  await page.addInitScript(() => {
    const now = () => performance.now();
    const data = window.profile = { frames: [], gl: [], draws: [], inputs: [], tasks: [], passes: [], shadows: [], targets: [] };
    const proto = WebGL2RenderingContext.prototype;
    let gl, attached = false;
    const seen = new WeakSet(), geometrySeen = new WeakSet();
    let activeDraw = null, activePass = null;
    const label = object => {
      for (let node = object; node; node = node.parent) if (node.name) return node.name;
      return object?.id ?? null;
    };
    const programs = new WeakMap();
    let program = 0, count = 0;
    const bind = proto.useProgram;
    proto.useProgram = function (p) {
      if (p && !programs.has(p)) programs.set(p, ++count);
      program = p ? programs.get(p) : 0;
      return bind.call(this, p);
    };
    for (const op of ['bufferData', 'bufferSubData', 'linkProgram', 'compileShader', 'texSubImage2D', 'texImage2D', 'texStorage2D', 'compressedTexImage2D', 'compressedTexSubImage2D',
      'copyTexSubImage2D', 'blitFramebuffer', 'renderbufferStorage', 'framebufferTexture2D', 'bindFramebuffer', 'generateMipmap']) {
      const native = proto[op];
      proto[op] = function (...args) {
        const start = now();
        const result = native.apply(this, args);
        const stop = now();
        const src = args.at(-1);
        const image = src?.currentSrc || src?.src || (src?.width ? [src.width, src.height] : null);
        data.gl.push([start, stop, op, args[1]?.byteLength ?? args[2]?.byteLength ?? 0,
          label(activeDraw), image, activePass?.name, op === 'bindFramebuffer' ? !!args[1] : undefined]);
        return result;
      };
    }
    const tick = t => {
      const frame = { t, start: now(), calls: 0 };
      data.frames.push(frame);
      if (!attached && t > 1500) {
        gl = window.office()?.gl;
        if (gl) {
          attached = true;
          const render = gl.render, target = gl.setRenderTarget, shadow = gl.shadowMap.render;
          gl.setRenderTarget = function (buffer, ...rest) {
            data.targets.push([now(), buffer?.width ?? 0, buffer?.height ?? 0, buffer?.texture?.name]);
            return target.call(this, buffer, ...rest);
          };
          gl.shadowMap.render = function (...args) {
            const t = now(), dirty = this.enabled && (this.needsUpdate || this.autoUpdate);
            const result = shadow.apply(this, args);
            data.shadows.push([t, now(), dirty, args[0].length]);
            return result;
          };
          gl.render = function (scene, camera) {
            const main = camera.isPerspectiveCamera;
            const pass = activePass = { start: now(), name: main ? 'room' : 'present', geo: gl.info.memory.geometries };
            const result = render.call(this, scene, camera);
            pass.end = now();
            pass.allocated = gl.info.memory.geometries - pass.geo;
            pass.triangles = gl.info.render.triangles;
            pass.calls = gl.info.render.calls;
            data.passes.push(pass);
            activePass = null;
            return result;
          };
          const native = gl.renderBufferDirect;
          gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
            const f = data.frames.at(-1);
            if (!f.calls && camera.isPerspectiveCamera) {
              f.eye = camera.position.toArray();
              f.direction = camera.getWorldDirection(camera.position.clone()).toArray();
            }
            f.calls++;
            const first = !seen.has(object), newGeometry = !geometrySeen.has(geometry);
            if (newGeometry) geometrySeen.add(geometry);
            activeDraw = object;
            const start = now();
            const result = native.call(this, camera, scene, geometry, material, object, group);
            const end = now();
            activeDraw = null;
            if (first || newGeometry || end - start > 2) {
              seen.add(object);
              let name = '';
              for (let node = object; node && !name; node = node.parent) name = node.name;
              data.draws.push([start, end, name || object.id, program, first, geometry.drawRange.count, newGeometry]);
            }
            return result;
          };
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) data.tasks.push([e.startTime, e.duration]);
    }).observe({ entryTypes: ['longtask'] });
    for (const type of ['pointermove', 'pointerdown', 'pointerup']) {
      addEventListener(type, e => data.inputs.push([now(), type, e.clientX, e.clientY]), true);
    }
    performance.mark('trace-origin');
  });
  const events = [];
  cdp.on('Tracing.dataCollected', d => events.push(...d.value));
  await cdp.send('Tracing.start', { categories: 'blink.user_timing,devtools.timeline,cc,viz,gpu,disabled-by-default-gpu.service', options: 'record-as-much-as-possible' });
  const mark = name => page.evaluate(n => { performance.mark(n); }, name);
  const shot = async name => {
    await mark(name + '-start');
    await page.screenshot({ path: dir + '/' + name + '.png' });
    await mark(name + '-end');
  };
  const began = Date.now();
  const nav = page.goto(preview.origin);
  if (drag) {
    for (const t of [500, 2000, 5000, 9000, 15000]) {
      await page.waitForTimeout(Math.max(0, began + t - Date.now()));
      await shot('at-' + t);
    }
    await mark('drag-start');
    const x = width / 2, y = height * .6;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 0; i < 60; i++) {
      await page.mouse.move(x + i * 5, y + Math.sin(i / 8) * 20);
      await page.waitForTimeout(16);
      if (i === 20) await shot('mid');
    }
    await page.mouse.up();
    await shot('up');
    await page.waitForTimeout(2500);
    await shot('end');
  } else {
    await nav;
    await page.waitForFunction(() => performance.getEntriesByName('han-detail-complete').length, null, { timeout: 60000 });
    await page.waitForTimeout(400);
    if (mode === 'tv') {
      await page.waitForTimeout(3800);
      for (const id of ['ai', 'education']) {
        await page.evaluate(id => {
          performance.mark(id + '-start');
          document.getElementById('studio-exhibit-' + id).click();
        }, id);
        await page.waitForTimeout(1800);
        await page.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
        await page.waitForTimeout(1450);
      }
    }
  }
  await nav;
  const end = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
  await cdp.send('Tracing.end');
  await end;
  const data = await page.evaluate(() => ({ ...window.profile,
    builds: performance.getEntriesByType('measure').filter(m => /banpo|han-|geometry/.test(m.name)).map(m => [m.startTime, m.duration, m.name]),
    marks: Object.fromEntries(performance.getEntriesByType('mark').map(m => [m.name, m.startTime])) }));
  data.errors = errors;
  const origin = events.find(e => e.name === 'trace-origin').ts / 1000 - data.marks['trace-origin'];
  const threads = new Map(events.filter(e => e.name === 'thread_name').map(e => [e.tid, e.args.name]));
  data.spans = events.filter(e => e.dur >= 4000).map(e => [e.ts / 1000 - origin, e.dur / 1000, threads.get(e.tid), e.name]).sort((a,b) => a[0] - b[0]);
  if (drag) {
    const down = data.inputs.find(([,kind]) => kind === 'pointerdown')[0];
    const up = data.inputs.find(([,kind]) => kind === 'pointerup')[0];
    const table = data.frames.slice(1).map(({ t, start }, i) => {
      const prev = data.frames[i];
      const within = ([ts]) => ts >= prev.start && ts < start;
      const events = data.gl.filter(within);
      const draws = data.passes.filter(p => within([p.start]) && p.name === 'room');
      const ops = re => events.filter(e => re.test(e[2])).length;
      const gpu = data.spans.filter(([ts,dur,,name]) => ts < start && ts + dur > prev.start && name === 'WebGL');
      return { t: prev.t, dt: Math.round((t-prev.t)*100)/100, cpu: prev.start, phase: prev.start < down ? 'before' : prev.start < up ? 'drag' : 'release',
        uploads: ops(/^buffer/), textures: ops(/^(compressedT|t)ex(Sub)?Image/), programs: ops(/compileShader|linkProgram/),
        targets: data.targets.filter(within).length, copies: ops(/copyTex|blit/), shadow: data.shadows.filter(e => within(e) && e[2]).length,
        builds: data.builds.filter(within).length, created: draws.reduce((n,p)=>n+p.allocated,0),
        calls: draws.reduce((n,p)=>n+p.calls,0), tris: draws.reduce((n,p)=>n+p.triangles,0),
        gpuTasks: gpu.map(([ts,dur]) => [ts,dur]), events };
    }).filter(f => f.cpu >= down-500);
    // A pointerdown can land between the rAF timestamp and actual submission.
    // Attribute uploads using the call times, not just the enclosing frame.
    const held = ([t]) => t >= down && t < up;
    const during = {
      gl: data.gl.filter(e => held(e) && !/copyTex|blit/.test(e[2])),
      targets: data.targets.filter(held),
      shadows: data.shadows.filter(e => held(e) && e[2]),
      builds: data.builds.filter(held),
      firstGeometry: data.draws.filter(e => held(e) && e[6]),
    };
    await writeFile(dir + '/drag-frames.json', JSON.stringify({ down, up, during, table }));
    const active = table.filter(f => f.phase === 'drag');
    console.log('Drag', active.length, 'rAF intervals,', active.filter(f=>f.calls).length, 'drawn');
    console.log('During pointer hold', during);
  }
  await writeFile(dir + '/trace.json.gz', gzipSync(JSON.stringify({ traceEvents: events }), { level: 1 }));
  await writeFile(dir + '/frames.json', JSON.stringify(data));
  const start = data.marks[drag ? 'drag-start' : mode === 'tv' ? 'education-start' : 'han-detail-start'];
  const gaps = data.frames.slice(1).map(({ t }, i) => [data.frames[i].t, t - data.frames[i].t]).filter(([t, dt]) => dt > 40 && t + dt >= start);
  console.log({ start, gaps, errors });
} finally {
  await browser?.close();
  await preview.close();
}
