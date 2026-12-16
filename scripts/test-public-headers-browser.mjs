import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

const academic = /ACADEMIC_OFFICE\s*=\s*true/.test(await readFile(new URL('../src/components/studio/scene/roomEdition.ts', import.meta.url), 'utf8'));
const fixture = await mkdtemp(join(tmpdir(), 'takmd-header-policy-'));
let browser;
let fixturePreview;
let productionPreview;
let attackerPreview;
try {
  const policy = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  await writeFile(join(fixture, '_headers'), policy);
  await writeFile(join(fixture, 'index.html'), `<!doctype html><html><title>Policy probe</title><body><script>
    window.inlineAllowed = true;
    window.workerReady = new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob(['postMessage(42)'], {type:'text/javascript'}));
      const worker = new Worker(url);
      worker.onmessage = event => { worker.terminate(); URL.revokeObjectURL(url); resolve(event.data); };
      worker.onerror = reject;
    });
    window.wasmReady = WebAssembly.instantiate(new Uint8Array([0,97,115,109,1,0,0,0])).then(() => true);
  </script><iframe src="/child.html" title="Internal frame"></iframe></body></html>`);
  await writeFile(join(fixture, 'child.html'), '<!doctype html><html><title>Allowed child</title><body>Same-origin content</body></html>');
  await symlink(new URL('../package.json', import.meta.url), join(fixture, 'outside.json'));
  fixturePreview = await startPublicPreview(fixture);
  productionPreview = await startPublicPreview(resolve(process.env.PUBLIC_BUILD_DIR ?? 'dist'));
  for (const [path, status] of [['/%2e%2e%2fpackage.json', 403], ['/%E0%A4%A', 400], ['/_headers', 404], ['/outside.json', 403]]) {
    assert.equal((await fetch(fixturePreview.origin + path)).status, status, path);
  }
  const head = await fetch(fixturePreview.origin, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal((await fetch(fixturePreview.origin, { headers: { Range: 'bytes=invalid' } })).status, 416);
  console.log('PASS: loopback preview blocks decoded traversal, malformed URLs, private config and invalid ranges; HEAD has no body');
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const canPlayType = HTMLMediaElement.prototype.canPlayType;
    HTMLMediaElement.prototype.canPlayType = function(type) { return type.includes('mpegurl') ? '' : canPlayType.call(this, type); };
    window.policyViolations = [];
    document.addEventListener('securitypolicyviolation', event => window.policyViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI }));
  });
  const page = await context.newPage();
  await page.goto(fixturePreview.origin);
  assert.equal(await page.evaluate(() => window.inlineAllowed), true);
  assert.equal(await page.evaluate(() => window.workerReady), 42);
  assert.equal(await page.evaluate(() => window.wasmReady), true);
  assert.equal(await page.frameLocator('iframe').locator('body').textContent(), 'Same-origin content');
  assert.deepEqual(await page.evaluate(() => window.policyViolations), []);
  assert.equal(await page.evaluate(() => document.featurePolicy.allowsFeature('camera')), false);
  assert.equal(await page.evaluate(() => document.featurePolicy.allowsFeature('microphone')), false);
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.src = 'https://example.invalid/policy-probe.js';
    document.body.append(script);
  });
  await page.waitForFunction(() => window.policyViolations.some(event => event.directive === 'script-src-elem'));
  console.log('PASS: browser allows inline boot, WebAssembly, blob worker, same-origin frame; rejects external script and device access');

  await writeFile(join(fixture, 'external-parent.html'), `<!doctype html><iframe src="${productionPreview.origin}/build.json" title="Cross-origin frame"></iframe>`);
  await page.goto(`${fixturePreview.origin}/external-parent.html`);
  await page.waitForFunction(() => window.policyViolations.some(event => event.directive === 'frame-src'));
  console.log('PASS: outgoing cross-origin frame blocked');

  const attacker = join(fixture, 'attacker');
  await mkdir(attacker);
  await writeFile(join(attacker, '_headers'), '');
  await writeFile(join(attacker, 'index.html'), `<!doctype html><iframe src="${fixturePreview.origin}/child.html"></iframe>`);
  attackerPreview = await startPublicPreview(attacker);
  const ancestorBlocked = page.waitForEvent('console', { predicate: message => message.text().includes('frame-ancestors') });
  await page.goto(attackerPreview.origin);
  await ancestorBlocked;
  console.log('PASS: incoming cross-origin framing rejected by frame-ancestors');

  const externalRequests = [];
  const decoderResponses = new Set();
  const modelRequests = [];
  const modelResponses = new Map();
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (/\.glb$/i.test(pathname) || pathname.startsWith('/vendor/draco/')) modelRequests.push(pathname);
  });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === productionPreview.origin && url.pathname.endsWith('.glb')) modelResponses.set(url.pathname, response);
    if (url.origin === productionPreview.origin && url.pathname.startsWith('/vendor/draco/') && response.ok()) decoderResponses.add(url.pathname);
  });
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== productionPreview.origin) {
      externalRequests.push(url.href);
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const spinePath = '/?exhibit=spine';
  for (const path of academic ? ['/', spinePath, '/cv'] : ['/', '/cv']) {
    const errors = [];
    const listener = error => errors.push(error.message);
    page.on('pageerror', listener);
    const spineRequests = path === spinePath
      ? ['/studio/office/spine.glb', '/vendor/draco/draco_wasm_wrapper.js', '/vendor/draco/draco_decoder.wasm']
      : [];
    const anatomy = spineRequests.map(url => page.waitForResponse(productionPreview.origin + url, { timeout: 120000 }));
    const [response, ...resources] = await Promise.all([page.goto(`${productionPreview.origin}${path}`), ...anatomy]);
    for (const resource of resources) {
      assert.ok(resource.ok(), resource.url());
      assert.equal(await resource.finished(), null);
    }
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['content-security-policy'], (await fetch(fixturePreview.origin)).headers.get('content-security-policy'));
    await page.locator('.studio[data-room-ready=true]').waitFor({ state: 'attached', timeout: 120000 });
    if (path === '/') {
      if (academic) {
        await page.locator('.office-poster').waitFor({ state: 'hidden', timeout: 120000 });
        const wardrobe = ['/models/garments/control-gi-room.glb', '/models/garments/physician-coat-room.glb'];
        const initial = [...wardrobe, '/studio/lounge/eames-lounge.glb', '/studio/lounge/eames-ottoman.glb', '/studio/lounge/stratocaster-room.glb'];
        assert.deepEqual(modelRequests.toSorted(), initial, 'Only the room wardrobe, Eames pair and room guitar may load before reveal');
        for (const pathname of modelRequests) {
          const model = modelResponses.get(pathname);
          assert.ok(model?.ok(), pathname + ' must load from the site before reveal');
          const body = await model.body();
          assert.equal(body.toString('ascii', 0, 4), 'glTF');
          if (wardrobe.includes(pathname)) {
            assert.ok(gzipSync(body).length <= 200000, pathname + ' exceeds its gzip budget');
            const doc = JSON.parse(body.subarray(20, 20 + body.readUInt32LE(12)).toString());
            const triangles = doc.accessors[doc.meshes[0].primitives[0].indices].count / 3;
            assert.ok(triangles >= 10000 && triangles <= 25000, pathname + ' is outside the room LOD range');
            assert.ok(doc.extensionsRequired.includes('EXT_meshopt_compression'));
            assert.ok(doc.materials[0].normalTexture);
          }
        }
        const phone = await page.evaluate(() => document.documentElement.dataset.tier === 'low'
          || matchMedia('(max-width: 759px), (pointer: coarse)').matches);
        const detail = phone ? '/studio/lounge/stratocaster-detail-phone.glb' : '/studio/lounge/stratocaster-detail.glb';
        const [guitar] = await Promise.all([
          page.waitForResponse(productionPreview.origin + detail),
          page.locator('button[aria-label="Approach Fender Stratocaster"]').press('Enter'),
        ]);
        assert.ok(guitar.ok(), 'Fender inspection must load the guitar from the site');
        assert.equal((await guitar.body()).toString('ascii', 0, 4), 'glTF');
        assert.deepEqual(modelRequests.toSorted(), [...initial, detail].toSorted(), 'Fender must load only its tier-specific detail, without Draco');
        console.log('PASS: wardrobe, room guitar and Eames pair loaded before reveal, Fender inspection loaded only', detail);
      }
      if (!academic) {
        await page.getByRole('button', { name: 'Play music', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('audio[data-active=true]')?.currentTime > .1);
        await page.getByRole('button', { name: 'Pause music', exact: true }).click();
        await page.getByRole('button', { name: 'Play proposal recording', exact: true }).focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => {
          const video = document.querySelector('video[data-office-memory=proposal]');
          return video?.currentSrc.startsWith('blob:') && video.currentTime > .1;
        }, null, { timeout: 30000 });
        console.log('PASS: music and HLS recording actually play through the local playlist and blob MediaSource');
      }
    }
    if (path === spinePath || (!academic && path === '/')) {
      assert.ok(decoderResponses.has('/vendor/draco/draco_wasm_wrapper.js'), 'Draco wrapper must load from the site');
      assert.ok(decoderResponses.has('/vendor/draco/draco_decoder.wasm'), 'Draco WebAssembly must load from the site');
      console.log('PASS: local Draco wrapper and decoder loaded on', path);
    }
    assert.deepEqual(await page.evaluate(() => window.policyViolations), [], `CSP violations on ${path}`);
    assert.deepEqual(errors, [], `Runtime errors on ${path}`);
    assert.deepEqual(externalRequests, [], 'The production room must make no third-party requests');
    console.log(`PASS: production ${path} initializes its 3D office under the response policy`);
    page.off('pageerror', listener);
  }
  for (const [path, contentType] of [['/models/proposal-memory/hls/master.m3u8', 'application/vnd.apple.mpegurl'], ['/audio/two-ton-shoe-paper-bag.m4a', 'audio/mp4']]) {
    const response = await fetch(`${productionPreview.origin}${path}`, { headers: { Range: 'bytes=0-31' } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-type'), contentType);
    assert.equal((await response.arrayBuffer()).byteLength, 32);
  }
  console.log('PASS: HLS and music keep correct MIME types and byte-range access');
  await context.close();
} finally {
  await browser?.close();
  await productionPreview?.close();
  await attackerPreview?.close();
  await fixturePreview?.close();
  await rm(fixture, { recursive: true, force: true });
}
