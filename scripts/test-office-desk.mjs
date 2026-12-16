import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const out=process.argv[2]??'.omo/evidence/desk';
await mkdir(out,{recursive:true});
const preview=await startPublicPreview('dist',4398);
const names=['28 mm continuous laminate','DESKER height display','Exhibit family','Research folio placement','Exhibit projects','Desk monitor screen','ScreenBar Halo 2 wireless dial','dark-grey aluminium cylindrical lamp head','Fixed feet and lower sleeves','Desk chair','Telescoping middle sleeves'];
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
    for (const state of ['sit','stand']){
      const stand=state==='stand';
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
        await pose([-.65,1.06,-3.05],[-.65,.70,-2.15],phone?51:38);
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
          if(!(Math.abs(dy-(i===10?.175:i>=8?0:.35))<.001))errors.push(n+' travel '+dy);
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
            const row=await page.evaluate(n=>window.officeSight(n),name);
            console.log(profile,state,id,row.samples,row.blocked);
            sights.push({state,id,...row});
            if(!row.samples||row.blocked.length)errors.push(state+' '+id+' blocked by '+row.blocked);
          }else if(!await page.locator('.monitor-screen-reader[data-active=true]').count())errors.push(state+' missing monitor reader');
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
