import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const out=process.argv[2]??'.omo/evidence/desk';
await mkdir(out,{recursive:true});
const preview=await startPublicPreview('dist',4398);
const names=['28 mm continuous laminate','DESKER height display','Exhibit family','Research folio placement','Exhibit projects','Desk monitor screen','ScreenBar Halo 2 wireless dial','dark-grey aluminium cylindrical lamp head','Fixed feet and lower sleeves','Desk chair','Telescoping middle sleeves','VESA plate','Rear edge clamp','Wireless keyboard','Desk mat','Logitech MX Master 4'];
async function run(profile){
  const low=profile==='software', phone=profile==='phone';
  const browser=await chromium.launch({channel:'chrome',args:low?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const errors=[],sights=[],moves=[];
  try{
    const page=await browser.newPage(phone?{...devices['iPhone 15'],viewport:{width:393,height:852}}:{viewport:low?{width:815,height:440}:{width:1280,height:800},deviceScaleFactor:low?1.25:1});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(observeScene);
    await page.addInitScript(()=>{const D=Date;window.Date=class extends D{constructor(...a){super(...(a.length?a:[1797382800000]))}static now(){return 1797382800000}}});
    await page.route('**/api/visits',r=>r.fulfill({status:204}));
    if(low)await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:2});
    const ready=async()=>{await page.waitForFunction(()=>window.office()?.controls && performance.getEntriesByName('han-detail-complete').length,null,{timeout:80000});await page.waitForTimeout(1800)};
    await page.goto(preview.origin);await ready();
    const snap=async key=>page.screenshot({path:out+'/'+profile+'-'+key+'.jpg',quality:95,scale:'css'});
    const pose=async (eye,target,fov=44)=>{
      await page.evaluate(({eye,target,fov})=>{
        const {camera,controls,invalidate}=window.office();
        camera.position.set(...eye);controls.target.set(...target);
        camera.zoom=Math.tan(camera.fov*Math.PI/360)/Math.tan(fov*Math.PI/360);
        camera.updateProjectionMatrix();controls.update();invalidate();
      },{eye,target,fov});
      await page.waitForTimeout(700);
    };
    const heights=()=>page.evaluate(names=>{
      const {scene,camera}=window.office();
      return Object.fromEntries(names.map(n=>[n,scene.getObjectByName(n)?.getWorldPosition(camera.position.clone()).y]));
    },names);
    const before=await heights();
    const fit = async state => {
      const data = await page.evaluate(state => {
        const { scene, camera } = window.office();
        scene.updateMatrixWorld(true);
        const panel = scene.getObjectByName('Desk monitor screen');
        panel.geometry.computeBoundingBox();
        const bounds = name => panel.geometry.boundingBox.clone().makeEmpty().expandByObject(scene.getObjectByName(name),true);
        const top = bounds('28 mm continuous laminate'), keyboard = bounds('Wireless keyboard');
        const lcd = bounds('Desk monitor screen'), body = bounds('Monitor display and ScreenBar');
        const mini = bounds('Exhibit projects'), clamp = bounds('Rear edge clamp');
        const dial = bounds('ScreenBar Halo 2 wireless dial'), mat = bounds('Desk mat');
        const dialClearance = { mini: mini.min.x - dial.max.x, lower: mini.max.y - dial.max.y,
          freeDepth: dial.min.z - top.min.z, mat: dial.min.z - mat.max.z,
          clamp: clamp.min.x - dial.max.x, base: dial.min.y - top.max.y };
        const seat = scene.getObjectByName('Desk chair').getWorldPosition(camera.position.clone());
        const eye = seat.clone().add(camera.position.clone().set(0,state==='sit'?1.20:1.58,.22));
        const screen = panel.getWorldPosition(camera.position.clone());
        const sight = window.deskSight(eye.toArray());
        const normal = panel.getWorldDirection(camera.position.clone());
        return {state, dialClearance, normal:normal.toArray(), seat:seat.toArray(), eye:eye.toArray(), screen:screen.toArray(),
          miniCenterX:(mini.max.x+mini.min.x)/2, clampGap:clamp.min.x-mini.max.x,
          miniToKeys:mini.min.z-keyboard.max.z, miniRearInset:top.max.z-mini.max.z,
          eyeDistance:eye.distanceTo(screen), rearInset:top.max.z-body.min.z, clearDepth:body.min.z-top.min.z,
          keys:keyboard.min.z-top.min.z, screenGap:lcd.min.y-top.max.y, screenTop:lcd.max.y-seat.y,
          tv:{blocked:sight.blocked.length, samples:sight.samples, clearance:sight.clearance}};
      },state);
      await writeFile(out+'/'+profile+'-'+state+'-fit.json',JSON.stringify(data,null,2));
      // 운탁씨 요청 “현재 방에 모니터는 더 높이고” replaces the previous eye-height limit.
      const seatedTop = data.screenTop - (state === 'stand' ? .35 : 0);
      const gap = data.dialClearance;
      if (gap.mini < .02 || gap.mini > .03 || gap.lower <= 0 || gap.freeDepth < .55 ||
          gap.mat <= 0 || gap.clamp <= 0 || Math.abs(gap.base) > .001)
        errors.push(state + ' Halo dial clearance ' + JSON.stringify(gap));
      if (Math.abs(data.miniCenterX)>.001 || data.clampGap<.02 || data.clampGap>.04 ||
          data.miniRearInset<0 || data.miniRearInset>.04 || data.miniToKeys<.30 ||
          Math.abs(data.seat[2]+2.59)>.001 || data.rearInset>.12 || data.clearDepth<.55 ||
          data.eyeDistance<.70 || data.eyeDistance>.80 || data.keys<.10 || data.keys>.15 || Math.abs(data.normal[2]+1)>1e-7 || data.screenGap<.15 || data.screenGap>.18 || seatedTop<1.26 || seatedTop>1.29)
        errors.push(state+' desk fit '+JSON.stringify(data));
    };
    for (const state of ['sit','stand']){
      const stand=state==='stand';
      await fit(state);
      if(!phone&&!low){
        await pose([.035,1.65,-3.09],[0,stand?1.29:.935,-1.64],54);
        await snap(state+'-front');
        await pose([2.47,1.12,-2.02],[0,.966,-2.02],44);
        await snap(state+'-side');
        const guides=await page.evaluate(stand=>{
          const {camera,scene}=window.office();
          const px=p=>{const v=p.project(camera);return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2]};
          const eye=camera.position.clone().set(0,.0185+(stand?1.58:1.20),-2.37);
          const display=scene.getObjectByName('Desk monitor screen').getWorldPosition(eye.clone());
          return {angle:Math.atan2(eye.y-display.y,display.z-eye.z)*180/Math.PI,eye:px(eye.clone()),screen:px(display),feet:px(eye.clone().setY(.0185)),head:px(eye.setY(.0185+(stand?1.72:1.34)))};
        },stand);
        await writeFile(out+'/'+state+'-guides.json',JSON.stringify(guides));
      }
      if(!stand){
        const control=await page.evaluate(()=>{
          const {scene,camera}=window.office();
          return scene.getObjectByName('DESKER height display').getWorldPosition(camera.position.clone()).toArray();
        });
        await pose([control[0],control[1]+.36,control[2]-.8],control,phone?51:38);
        const [x,y]=await page.evaluate(()=>{
          const {scene,camera}=window.office();
          const p=scene.getObjectByName('DESKER height display').getWorldPosition(camera.position.clone()).project(camera);
          return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];
        });
        await snap('control');
        await page.evaluate(()=>{
          const {scene}=window.office(), group=scene.getObjectByName('Furniture layout desk');
          window.travel=[];
          const end=performance.now()+4000;
          requestAnimationFrame(function tick(t){window.travel.push([t,group.position.y]);if(t<end)requestAnimationFrame(tick)});
        });
        if(phone)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
        await page.waitForTimeout(4170);
        const frames=await page.evaluate(()=>window.travel);
        const gaps=frames.slice(1).map(([t],i)=>t-frames[i][0]).sort((a,b)=>a-b);
        const changed=frames.filter((f,i)=>i && f[1]!==frames[i-1][1]);
        const updates=changed.slice(1).map(([t],i)=>t-changed[i][0]).sort((a,b)=>a-b);
        const travel={p90:updates[Math.ceil(updates.length*.9)-1],max:updates.at(-1),updates:changed.length};
        console.log(profile,'rendered height steps',travel);
        const result={travel,p90:gaps[Math.ceil(gaps.length*.9)-1],max:gaps.at(-1),frames};
        moves.push(result);
        console.log(profile,'frame gaps',result.p90,result.max);
        await snap('raised');
        const after=await heights();
        for(const [i,n] of names.entries()){
          const dy=after[n]-before[n];
          if(!(Math.abs(dy-(i===10?.175:i===8||i===9?0:.35))<.001))errors.push(n+' travel '+dy);
        }
        console.log(profile,'movement',errors);
        if(low)break;
        await page.reload();await ready();
        if(Math.abs((await heights())[names[0]]-before[names[0]]-.35)>.001)errors.push('session reset');
      }
    }
    if(!low){
      for(const state of ['stand','sit']){
        await page.evaluate(state=>sessionStorage.setItem('office.desk.stand',state==='stand'?'1':'0'),state);
        await page.goto(preview.origin);await page.reload();await ready();
        for(const [id,name] of [['family','Exhibit family'],['ai&stage=approach','Monitor display and ScreenBar'],['projects','Exhibit projects'],['research','Research paper face'],['ai',null]]){
          await page.evaluate(id=>{history.pushState(null,'','/?exhibit='+id);dispatchEvent(new PopStateEvent('popstate'))},id);
          await page.waitForTimeout(1900);
          await snap(state+'-'+id.split('&').join('-'));
          if(name){
            const row=await page.evaluate(n=>{
              const sight=window.officeSight(n);
              if(n==='Exhibit projects'){
                const {controls,camera}=window.office();
                const delta=camera.position.clone().sub(controls.target);
                sight.approach=Math.atan2(delta.y,Math.hypot(delta.x,delta.z))*180/Math.PI;
              }
              return sight;
            },name);
            if(id==='projects'&&Math.abs(row.approach-44)>.1)errors.push(state+' mini angle '+row.approach);
            console.log(profile,state,id,row.samples,row.blocked);
            sights.push({state,id,...row});
            if(!row.samples||row.blocked.length)errors.push(state+' '+id+' blocked by '+row.blocked);
          }else{
            const reader = await page.locator('.monitor-screen-reader[data-active=true]').boundingBox();
            if(!reader){errors.push(state+' missing monitor reader');continue}
            // Mobile CV uses the responsive dialog, not the in-scene CSS plane.
            const rect = phone ? await page.locator('.loading-monitor-screen').boundingBox() : await page.evaluate(()=>{
              const {camera,scene}=window.office(), mesh=scene.getObjectByName('Desk monitor screen');
              mesh.geometry.computeBoundingBox();
              const {min,max}=mesh.geometry.boundingBox;
              const [l,b]=mesh.localToWorld(min.clone()).project(camera).toArray();
              const [r,t]=mesh.localToWorld(max.clone()).project(camera).toArray();
              return {x:(l+1)*innerWidth/2, y:(1-t)*innerHeight/2, width:(r-l)*innerWidth/2, height:(t-b)*innerHeight/2};
            });
            if (!rect || reader.x<0 || reader.y<0 || reader.x + reader.width > page.viewportSize().width ||
                reader.y + reader.height > page.viewportSize().height) errors.push(state+' reader outside viewport');
            if(!rect) continue;
            const offset=Math.max(...Object.keys(rect).map(key=>Math.abs(rect[key]-reader[key])));
            sights.push({state,id,rect,reader,offset});
            if(offset>2)errors.push(state+' reader offset '+offset+'px');
          }
        }
      }
    }
    if(low&&[moves[0],moves[0].travel].some(g=>g.p90>33||g.max>100))errors.push('Exceeded software frame budget');
  }finally{
    await writeFile(out+'/'+profile+'.json',JSON.stringify({errors,sights,moves},null,2));
    await browser.close();
  }
  assert.deepEqual(errors,[]);
}
for(const profile of process.argv.length>3?process.argv.slice(3):['desktop','phone','software']){
  try{await run(profile)}catch(e){console.error(e.message);process.exitCode=1}
}

await preview.close();
