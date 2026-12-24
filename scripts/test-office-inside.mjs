// Measure the real render camera after OrbitControls, including near-plane corners.
// GPU uniform reads are restricted to the sweep, away from performance probes.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const out = process.argv[2] || '.omo/evidence/arch-release/inside-default/path';
const presets = ['Overview', 'Front', 'CV', 'Talks', 'Research', 'UBE & Teaching'];
const exhibits = ['ai','education','research','spine','projects','family','award-photo','bookshelf','books','surfing','bjj'];

function observeCamera() {
  const { camera, controls, scene, gl, invalidate } = window.office();
  const ceiling = scene.getObjectByName('Office ceiling');
  const rear = scene.getObjectByName('Rear glazing');
  const water = scene.getObjectByName('Han water');
  const river = scene.getObjectByName('Banpo diorama');
  if (!ceiling || !rear || !water || scene.getObjectByName('Tower section')) throw Error('Unexpected room shell');
  const log = { maxVertical: 0, minRear: 0, frames: [], failures: [], scale: [], phase: 'entry' };
  const point = camera.position.clone();
  const within = p => Math.abs(p.x) < 2.76 && p.y > 0 && p.y < 3.01 && Math.abs(p.z) < 3.32;
  const render = gl.render;
  gl.render = function(s, c, ...args) {
    if (s === scene && c === camera) {
      c.updateMatrixWorld();
      const row = [performance.now(), log.phase, ...c.position.toArray(), c.getEffectiveFOV()];
      log.frames.push(row);
      const checkVertical = /^(entry|pinch|FOV zoom|walk|Shift pan|orbit|360 sweep|rear|wide)/.test(log.phase);
      if (checkVertical) {
        const dir=c.getWorldDirection(point);
        const center=c.position.clone().addScaledVector(dir,3);
        const right=point.setFromMatrixColumn(c.matrixWorld,0);
        for (const side of [-1,1]) {
          const a=center.clone().addScaledVector(right,side).project(c);
          const b=center.clone().addScaledVector(right,side); b.y+=1; b.project(c);
          const angle=Math.atan2(Math.abs(a.x-b.x)*innerWidth,Math.abs(a.y-b.y)*innerHeight)*180/Math.PI;
          log.maxVertical=Math.max(log.maxVertical,angle);
          if(angle>.5)log.failures.push([...row,angle]);
        }
      }
      if (!within(c.position) || !ceiling.visible || !rear.visible) log.failures.push(row);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        point.set(x,y,-1).unproject(c);
        log.minRear=Math.min(point.z,log.minRear);
        if (!within(point) || point.z < -3.36 + .119) log.failures.push([...row, ...point.toArray()]);
      }
    }
    return render.call(this, s, c, ...args);
  };
  const gpu = gl.getContext(), after = water.onAfterRender;
  let pending;
  water.onAfterRender = function(...args) {
    if (pending && args[2] === camera) {
      const program = gpu.getParameter(gpu.CURRENT_PROGRAM);
      const location = gpu.getUniformLocation(program, 'cameraPosition');
      const eye = camera.position.toArray();
      const uniform = Array.from(gpu.getUniform(program, location));
      const error = Math.hypot(...uniform.map((v,i) => v - eye[i]));
      const scale = Math.hypot(...uniform) / Math.hypot(...eye);
      pending.gpu = { eye, uniform, scale, error };
      pending = null;
    }
    after.apply(this,args);
  };
  window.pathLog = log;
  window.sweep = async degrees => {
    const angle = degrees * Math.PI / 180;
    camera.position.set(-2 * Math.sin(angle), 2.06, 2 * Math.cos(angle));
    controls.target.set(0, 1.43, 0);
    controls.update();
    const row = { degrees };
    pending = row;
    invalidate();
    for (let i=0; i<5; i++) await new Promise(requestAnimationFrame);
    pending = null;
    row.visible = river.visible;
    row.eye = camera.position.toArray();
    // There is no draw when the solid walls fill the view. Verify that the
    // transform remains a unit camera translation on those frames as well.
    const source = water.material.vertexShader;
    if (!/\) - cameraPosition;/.test(source) || /outsideRoom|mapScale/.test(source)) throw Error('Variable map transform');
    row.scale = row.gpu?.scale ?? 1;
    log.scale.push(row);
  };
}

async function exercise(browser, server, device, query) {
  const mobile = device === 'phone';
  const page = await browser.newPage({
    ...(mobile ? devices['iPhone 15'] : {}),
    viewport: mobile ? {width:393,height:852} : {width:1280,height:800},
    timezoneId:'Asia/Seoul',
  });
  const failures = [];
  page.on('pageerror', e => failures.push(e.message));
  await page.addInitScript(observeScene);
  await page.addInitScript(() => {
    const D = Date;
    window.Date = class extends D {
      constructor(...args) { super(...(args.length ? args : ['2026-12-17T12:00:00+09:00'])); }
      static now() { return D.parse('2026-12-17T12:00:00+09:00'); }
    };
  });
  await page.route('**/api/visits', route => route.fulfill({status:204}));
  await page.goto(server.origin + query);
  await page.waitForFunction(() => window.office()?.controls && performance.getEntriesByName('han-detail-complete').length);
  await page.waitForTimeout(800);
  await page.evaluate(observeCamera);
  const phase = name => page.evaluate(name => { window.pathLog.phase = name; },name);
  const pose = () => page.evaluate(() => {
    const { camera,controls } = window.office();
    return { eye:camera.position.toArray(),target:controls.target.toArray(),fov:camera.getEffectiveFOV() };
  });
  const command = async label => {
    await phase('preset '+label);
    await page.locator('.office-guided button').filter({hasText:new RegExp('^'+label+'$')}).evaluate(b=>b.click());
    await page.waitForTimeout(1950);
    return pose();
  };
  const result = { device, query, presets:{}, focus:{} };
  result.presets.Overview = await command('Overview');
  if (!query) {
    for (const label of presets.slice(1)) result.presets[label] = await command(label);
    for (const id of exhibits) {
      await phase('focus '+id);
      await page.evaluate(id => {
        history.pushState(null,'','/?exhibit='+id);
        dispatchEvent(new PopStateEvent('popstate'));
      },id);
      await page.waitForFunction(id=>document.querySelector('.studio')?.dataset.selected===id,id,{timeout:6000});
      await page.waitForTimeout(1500);
      result.focus[id] = await pose();
    }
    await page.evaluate(()=>{history.pushState(null,'','/');dispatchEvent(new PopStateEvent('popstate'));});
    await page.waitForTimeout(1100);
    await command('Front');
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type,points) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
      await phase('pinch');
      const fingers = span => [[195-span,400],[195+span,400]];
      result.pinch = [await pose()];
      for (const sign of [1,-1]) {
        await touch('touchStart',fingers(80-sign*55));
        for (let n=1;n<=18;n++) await touch('touchMove',fingers(80+sign*(110*n/18-55)));
        await touch('touchEnd',[]);
        await page.waitForTimeout(480);
        result.pinch.push(await pose());
      }
      assert.ok(result.pinch[1].fov < result.pinch[0].fov*.5 && Math.abs(result.pinch[2].fov-70)<.1);
      assert.ok(result.pinch.every(p=>Math.hypot(...p.eye.map((v,i)=>v-result.pinch[0].eye[i]))<.001));
    } else {
      await phase('FOV zoom');
      result.zoom = [await pose()];
      for (const sign of [-1,1]) {
        for (let i=0;i<10;i++) await page.mouse.wheel(0,sign*110);
        await page.waitForTimeout(560);
        result.zoom.push(await pose());
      }
      assert.ok(result.zoom[1].fov < result.zoom[0].fov*.5 && Math.abs(result.zoom[2].fov-70)<.1);
      assert.ok(result.zoom.every(p=>Math.hypot(...p.eye.map((v,i)=>v-result.zoom[0].eye[i]))<.001));
      await phase('Shift pan');
      result.pan = [await pose()];
      await page.mouse.move(582,398);
      await page.keyboard.down('Shift');
      await page.mouse.down();
      await page.mouse.move(1210,690,{steps:25});
      await page.mouse.up();
      await page.keyboard.up('Shift');
      await page.waitForTimeout(390);
      result.pan.push(await pose());
      assert.ok(Math.hypot(...result.pan[0].eye.map((v,i)=>v-result.pan[1].eye[i]))>.1);
      for(const key of ['s','a','w','d']){
        await phase('walk '+key);
        await page.keyboard.down('Shift');await page.keyboard.down(key);
        await page.waitForTimeout(1450);
        await page.keyboard.up(key);await page.keyboard.up('Shift');
        await page.waitForTimeout(300);
      }
    }
    await phase('wide rotation');
    await page.mouse.move(185,300);
    await page.mouse.down();
    await page.mouse.move(325,400,{steps:18});
    await page.mouse.up();
    await page.waitForTimeout(850);
    await command('Overview');
    await phase('orbit');
    const [w,h] = mobile ? [393,852] : [1280,800];
    for (const sign of [1,-1]) {
      await page.mouse.move(w*(.5-.35*sign),h*(.5-.20*sign));
      await page.mouse.down();
      await page.mouse.move(w*(.5+.35*sign),h*(.5+.20*sign),{steps:34});
      await page.mouse.up();
      await page.waitForTimeout(800);
    }
  }
  await command('Front');
  await phase('rear');
  await page.evaluate(()=>{
    const {camera,controls,invalidate}=window.office();
    camera.position.set(0,1.69,-3.35);controls.target.set(0,1.20,-1.95);controls.update();invalidate(.5);
  });
  await page.waitForTimeout(650);
  result.rear=await pose();
  assert.ok(Math.abs(result.rear.eye[2]+3.2)<.001);
  await command('Front');
  await phase('360 sweep');
  for (let degrees=0;degrees<360;degrees+=10) {
    await page.evaluate(a=>window.sweep(a),degrees);
    if (!query && degrees%60===0) await page.screenshot({path:out+'/'+device+'-'+degrees+'.jpg',quality:95,scale:'css'});
  }
  Object.assign(result,await page.evaluate(()=>window.pathLog),{errors:failures});
  await writeFile(out+'/'+device+'.json',JSON.stringify(result));
  console.log(device,'frames', result.frames.length,'violations',result.failures.length,'GPU samples',result.scale.filter(s=>s.gpu).length);
  await page.close();
  assert.deepEqual(failures,[]);
  assert.equal(result.failures.length,0,JSON.stringify(result.failures.slice(0,3)));
  assert.ok(result.scale.some(s=>s.gpu) && result.scale.every(s=>Math.abs(s.scale-1)<1e-5 && (!s.visible || s.gpu?.error<1e-5)));
  return result.presets.Overview;
}

await mkdir(out,{recursive:true});
const server = await startPublicPreview('dist',4398);
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
try {
  const overview = await exercise(browser,server,'desktop','');
  await exercise(browser,server,'phone','');
  for (const legacy of ['S0','tower','inside']) {
    const pose = await exercise(browser,server,legacy,'/?outside='+legacy);
    assert.ok(Math.hypot(...pose.eye.map((v,i)=>v-overview.eye[i]))<.001);
  }
} finally {
  await browser.close();
  await server.close();
}
