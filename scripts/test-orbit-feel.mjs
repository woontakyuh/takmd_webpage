import { chromium, devices } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const [out = '.omo/evidence/orbit', source = 'dist'] = process.argv.slice(2);
await mkdir(out, {recursive: true});
const server = await startPublicPreview(source,4398);
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const labels=['Overview','Front','CV','Talks','Research','UBE & Teaching'];
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const angle=(a,b)=>Math.acos(Math.min(1,Math.max(-1,a.reduce((n,x,i)=>n+x*b[i],0))))*180/Math.PI;
const summary=[];
function monitor(){
 const {scene,camera,controls,raycaster}=window.office();
 const eye=camera.position.clone(), dir=eye.clone(),point=eye.clone(),ray=new raycaster.constructor();
 ray.camera=camera;
 const meshes=[];
 scene.updateMatrixWorld(true);
 scene.traverse(m=>{
   if(!m.isMesh || m.isInstancedMesh && m.count>1500)return;
   for(let p=m;p;p=p.parent)if(p.name==='Banpo diorama')return;
   if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();
   const sphere=m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld);
   meshes.push({m,sphere});
 });
 let active=null;
 function pose(){
   camera.updateMatrixWorld();
   return {t:performance.now(),p:camera.position.toArray(),q:controls.target.toArray(),v:camera.getWorldDirection(dir).toArray(),fov:camera.fov,enabled:controls.enabled};
 }
 function frame(){
   if(active){
     const record=pose();
     record.phase=active.phase;
     const candidates=[];
     for(const {m,sphere} of meshes){
       if(sphere.center.distanceTo(camera.position)>sphere.radius+.095)continue;
       let p=m;while(p&&p.visible)p=p.parent;
       if(p||!m.parent)continue;
       candidates.push(m);
     }
     eye.copy(camera.position);ray.near=0;
     outer:for(const u of [-.95,0,.95])for(const v of [-.95,0,.95]){
       point.set(u,v,-1).unproject(camera).sub(eye);
       ray.far=point.length()+.035;
       ray.set(eye,point.normalize());
       for(const m of candidates){
         const hits=[];
         if(m.userData.staticMerge==='merged')m.constructor.prototype.raycast.call(m,ray,hits);
         else m.raycast(ray,hits);
         if(hits.some(h=>h.distance<=ray.far)){
           record.hit=m.name||m.parent.name||'mesh';break outer;
         }
       }
     }
     active.samples.push(record);
   }
   requestAnimationFrame(frame);
 }
 window.orbitProbe={pose,begin:()=>{active={phase:'hold',samples:[]}},phase:id=>{active.phase=id},
   end:()=>{const result=active.samples;active=null;return result}};
 requestAnimationFrame(frame);
}
try{
for(const mobile of [false,true]){
 const device=mobile?'phone':'desktop';
 const width=mobile?393:1280,height=mobile?852:800;
 const page=await browser.newPage({...mobile?devices['iPhone 15']:{},viewport:{width,height},timezoneId:'Asia/Seoul'});
 const cdp=await page.context().newCDPSession(page);
 await page.addInitScript(observeScene);
 await page.route('**/api/visits',r=>r.fulfill({status:204}));
 await page.goto(server.origin);
 await page.waitForFunction(()=>document.querySelector('[data-room-ready=true]')&&window.office()?.controls);
 await page.waitForTimeout(1500);
 await page.evaluate(monitor);
 const preset=async label=>{
   await page.locator('.office-guided button').filter({hasText:new RegExp('^'+label+'$')}).evaluate(b=>{ if (!(b instanceof HTMLButtonElement)) throw Error("Preset is not a button"); b.click(); });
   await page.waitForTimeout(2000);
   return page.evaluate(()=>window.orbitProbe.pose());
 };
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
 for(const label of labels){
   if(label!=='Overview')await preset('Overview');
   const initial=await preset(label);
   const anchor=await page.evaluate(([w,h])=>{
     const valid=(x,y)=>document.elementFromPoint(x,y) instanceof HTMLCanvasElement;
     for(const u of [.44,.22,.1,.07,.78,.88])for(const v of [.46,.33,.6,.18,.76]){
       const x=Math.round(w*u), y=Math.round(h*v);
       if(valid(x,y)&&valid(x+38,y)&&valid(x-26,y))return [x,y];
     }
     return [w*.4,h*.45];
   },[width,height]);
   const [x,y]=anchor;
   await page.evaluate(()=>window.orbitProbe.begin());
   const step=async id=>{await page.evaluate(name=>window.orbitProbe.phase(name),id);};
   async function drag(kind,dx,dy,count,fingers=1){
     const button=kind==='pan'?'right':'left';
     const positions=t=>fingers===1?[[x+dx*t,y+dy*t]]:[[x-26+dx*t,y+dy*t],[x+38+(kind==='pinch'?-dx:dx)*t,y+dy*t]];
     if(mobile)await touch('touchStart',positions(0));
     else{await page.mouse.move(x,y);await page.mouse.down({button})}
     for(const sign of [1,-1]){
       await step(kind+(sign>0?'+':'-'));
       for(let i=1;i<=count;i++){
         const coords=positions(sign===1?i/count:1-i/count);
         if(mobile)await touch('touchMove',coords);
         else await page.mouse.move(...coords[0]);
       }
     }
     if(mobile)await touch('touchEnd',[]);else await page.mouse.up({button});
     await step('settle');await page.waitForTimeout(490);
   }
   await drag('horizontal',mobile?137:248,0,32);
   await drag('vertical',0,150,24);
   if(mobile)await drag('pinch',-20,0,10,2);
   else{
     await page.mouse.move(x,y);
     for(const d of [-1,1]){await step('wheel'+d);for(let i=0;i<6;i++)await page.mouse.wheel(0,d*36)}
   }
   await drag('pan',35,20,10,mobile?2:1);
   await page.waitForTimeout(550);
   const frames=await page.evaluate(()=>window.orbitProbe.end());
   const holds={},hits=new Set();let jumps=0,peak=0,rotation=0,drift=0,stalled=0;
   frames.forEach((f,i)=>{
     if(f.hit)hits.add(f.hit);
     if(!i)return;
     const prev=frames[i-1],m=distance(prev.p,f.p),a=angle(prev.v,f.v);
     peak=Math.max(peak,m);rotation=Math.max(rotation,a);
     if(m>.65||a>12)jumps++;
     if(f.phase.startsWith('horizontal')||f.phase.startsWith('vertical'))drift=Math.max(drift,distance(initial.q,f.q));
     if(f.phase!=='settle'&&f.phase!=='hold'){
       const part=holds[f.phase]??={n:0,m:0};
       part.n++;part.m+=m+a/90;
       if(part.n>=5&&m<.0001&&a<.005)stalled++;
     }
   });
   await preset(label==='Overview'?'Front':'Overview');
   const again=await preset(label);
   const row={device,label,frames:frames.length,locked:!initial.enabled,jumps,peak,rotation,stalled,unresponsive:Object.keys(holds).filter(k=>holds[k].m<.001),hitFrames:frames.filter(f=>f.hit).length,hits:[...hits],drift,arrival:distance(initial.p,again.p),targetError:distance(initial.q,again.q),angleError:angle(initial.v,again.v)};
   const base=out+'/'+device+'-'+label.split(' ')[0];
   await writeFile(base+'.json',JSON.stringify({initial,again,anchor,holds,frames,row}));
   await page.screenshot({path:base+'.jpg',type:'jpeg',quality:85,scale:'css'});
   summary.push(row);
   console.log(device,label,jumps,stalled,row.hitFrames,row.arrival.toFixed(3),row.unresponsive);
   await writeFile(out+'/summary.json',JSON.stringify(summary,null,2));
 }
 await page.close();
}
}finally{await browser.close();await server.close()}
