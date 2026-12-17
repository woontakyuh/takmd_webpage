import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const out = process.argv[2] ?? '.omo/evidence/arch-release/reader-scroll';
await mkdir(out,{recursive:true});
const server = await startPublicPreview('dist',4398);
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu']});
const rows = [], errors = [];
try {
  for (const phone of [false,true]) {
    const page = await browser.newPage(phone ? {...devices['iPhone 15'],viewport:{width:393,height:852}} : {viewport:{width:1440,height:900}});
    const profile = phone ? 'phone' : 'desktop';
    await page.addInitScript(observeScene);
    await page.route('**/api/visits',r=>r.fulfill({status:204}));
    page.on('pageerror',e=>errors.push(e.message));
    const cdp = await page.context().newCDPSession(page);
    const shot = name => page.screenshot({path:out+'/'+profile+'-'+name+'.jpg',quality:90,scale:'css'});
    async function probe(name, area) {
      await area.waitFor({timeout:12000});
      await area.evaluate(el=>{el.scrollTop=0;el.focus({preventScroll:true})});
      await page.waitForTimeout(320);
      const rect = await area.boundingBox();
      const state = () => area.evaluate(el=>{
        const camera=window.office().camera;
        return {top:el.scrollTop,max:el.scrollHeight-el.clientHeight,fov:camera.fov,dir:camera.quaternion.toArray()};
      });
      const start=await state(), steps=[], hits=new Set();
      const x=rect.x+rect.width*.48, y=rect.y+rect.height*.62;
      const animal=name==='Animal lab';
      if(phone){
        const touch=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x,y,id:0}]:[]});
        await touch('touchStart',y);
        for(let i=1;i<=9;i++){await touch('touchMove',y-i*rect.height*.046);await page.waitForTimeout(35)}
        await touch('touchEnd',0);
      } else {
        const iterations=animal?40:2;
        for(let i=0;i<iterations;i++){
          const cy=rect.y+rect.height*([.33,.48,.73,.14,.86][i%5]);
          await page.mouse.move(x,cy);
          hits.add(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.tagName,[x,cy]));
          await page.mouse.wheel(0,animal?85:125);await page.waitForTimeout(70);
          steps.push(await state());
        }
      }
      await page.waitForTimeout(400);
      const end=await state();
      if(!phone){
        for(const key of ['ArrowDown','ArrowUp','PageDown','PageUp','Space']){
          await area.evaluate(el=>{el.scrollTop=(el.scrollHeight-el.clientHeight)/2});
          const a=await state();
          await page.keyboard.press(key);await page.waitForTimeout(380);
          const b=await state();
          if(a.max>0 && (key.endsWith('Up')?b.top>=a.top:b.top<=a.top))errors.push([profile,name,key,a.top,b.top]);
          if(Math.abs(b.fov-start.fov)>.001)errors.push([profile,name,key,'zoom']);
        }
      }
      const leak=[...steps,end].some(s=>Math.abs(s.fov-start.fov)>.001||s.dir.some((x,i)=>Math.abs(x-start.dir[i])>.0001));
      const monotone=steps.every((s,i)=>!i||s.top>=steps[i-1].top);
      const row={profile,name,start,end,leak,monotone,hits:[...hits],steps};rows.push(row);
      if(leak||!monotone||end.max>0&&end.top===0||!phone&&animal&&end.max-end.top>1) errors.push([profile,name,start,end]);
      console.log(profile,name,start.max,end.top,'leak',leak,'monotone',monotone,[...hits]);
      if(animal||name==='CV'||name==='Concept')await shot(name);
    }
    await page.goto(server.origin+'/?exhibit=education&detail=ube');
    const content=page.locator('.tv-teaching-scroll').first();
    await content.waitFor({timeout:45000});await page.waitForTimeout(2600);
    const tabs=page.locator('.tv-teaching header nav button');
    for(const name of ['UBE practice','Simulation','Animal lab','Cadaver']){
      if(name!=='UBE practice'){
        await tabs.getByText(name,{exact:true}).click();await page.waitForTimeout(700);
      }
      if(name==='UBE practice'){
        const topics=page.locator('.tv-teaching .clinical-topics button');
        const labels=await topics.allTextContents();
        assert.equal(labels.length,6);
        for(const label of phone?labels.slice(0,1):labels){
          await topics.getByText(label,{exact:true}).evaluate(b=>b.click());await probe(label,content);
        }
      }else await probe(name,content);
    }
    if(!phone){
      const before=await page.evaluate(()=>window.office().camera.fov);
      await page.mouse.move(36,430);await page.mouse.wheel(0,-80);await page.waitForTimeout(600);
      assert.ok(await page.evaluate(()=>window.office().camera.fov)<before);
    }
    await page.goto(server.origin+'/?exhibit=ai');
    await page.waitForFunction(()=>window.office()?.controls&&document.querySelector('.monitor-screen-reader[data-active=true]'),null,{timeout:50000});
    await page.waitForTimeout(2400);
    await probe('CV',page.locator('.monitor-screen-reader[data-active=true] .monitor-screen-content').last());
    await page.close();
  }
} finally {
  await writeFile(out+'/results.json',JSON.stringify({rows,errors},null,2));
  await browser.close();await server.close();
}
assert.deepEqual(errors,[]);

