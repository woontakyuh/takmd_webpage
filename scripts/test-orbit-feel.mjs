import { chromium, devices } from 'playwright-core';
import { strict as assert } from 'node:assert';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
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
   // Lens shift moves the central viewing ray even when the optical axis stays level.
   const sight = point.set(0,0,-1).unproject(camera).sub(camera.position).normalize().toArray();
   return {t:performance.now(),p:camera.position.toArray(),q:controls.target.toArray(),v:camera.getWorldDirection(dir).toArray(),sight,fov:camera.fov,enabled:controls.enabled};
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
// Run once against the production build with --vertical, then use
// --vertical --reference=<production output directory> on the new build.
async function verticalDirection(page, mobile, touch, preset, device) {
 const {width,height}=page.viewportSize();
 const x=Math.round(width/2), y=Math.round(height/2);
 const read=()=>page.evaluate(()=>window.orbitProbe.pose());
 const elevation=pose=>Math.asin(pose.sight[1])*180/Math.PI;
 const reference=process.argv.find(arg=>arg.startsWith('--reference='))?.slice('--reference='.length);
 const file=device+'-vertical.json';
 const baseline=reference ? JSON.parse(await readFile(reference+'/'+file,'utf8')) : null;
 const rows={};
 for(const [name,sign] of [['down',1],['up',-1]]){
   const start=await preset('Front');
   if(mobile)await touch('touchStart',[[x,y]]);
   else {await page.mouse.move(x,y);await page.mouse.down()}
   for(let i=1;i<=16;i++){
     const endY=y+sign*4*i;
     if(mobile)await touch('touchMove',[[x,endY]]);
     else await page.mouse.move(x,endY);
   }
   if(mobile)await touch('touchEnd',[]);
   else await page.mouse.up();
   await page.waitForTimeout(850);
   const end=await read();
   const change=elevation(end)-elevation(start);
   rows[name]={start,end,change};
   console.log(device,name,'centre elevation change',change.toFixed(3));
   await writeFile(out+'/'+file,JSON.stringify(rows,null,2));
   assert.ok(-sign*change>1,device+' drag '+name+' must aim '+name);
   if(baseline)assert.equal(Math.sign(change),Math.sign(baseline[name].change),device+' '+name+' vs production');
   if(source==='dist'){
     assert.ok(distance(start.p,end.p)<.001,device+' vertical drag moved the eye');
     assert.ok(Math.abs(end.v[1])<1e-5,device+' vertical drag pitched the camera');
   }
 }
}
async function movement(page) {
 const result=[];
 for(const label of ['right-pan','shift-pan','W','S','A','D','W+D','Shift+W','wall']){
   const start=await page.evaluate(label=>{
     const wall=label==="wall", z=label==="Shift+W"?1:0;
     const {camera,controls}=window.office();
     camera.position.set(wall?2.28:0,1.68,z);
     controls.target.set(wall?2.48:0,1.68,wall?0:z-1);
     controls.update();
     return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
       window.orbitProbe.begin();
       resolve(window.orbitProbe.pose());
     })));
   },label);
   if(label.endsWith('pan')){
     const button=label==='right-pan'?'right':'left';
     if(button==='left')await page.keyboard.down('Shift');
     await page.mouse.move(570,382);
     await page.mouse.down({button});
     await page.mouse.move(670,432,{steps:16});
     if(button==='left')await page.keyboard.up('Shift');
     await page.mouse.up({button});
   }else{
     const keys=(label==='wall'?'W':label).split('+').map(k=>k==='Shift'?k:k.toLowerCase());
     for(const k of keys)await page.keyboard.down(k);
     await page.waitForTimeout(1500);
     for(const k of keys.reverse())await page.keyboard.up(k);
   }
   await page.waitForTimeout(600);
   const frames=await page.evaluate(()=>window.orbitProbe.end());
   const end=frames.at(-1);
   const diff=f=>f.p.map((v,i)=>v-f.q[i]);
   const row={label,travel:distance(start.p,end.p),delta:end.p.map((v,i)=>v-start.p[i]),
     drift:Math.max(...frames.map(f=>distance(diff(f),diff(start)))),
     hits:frames.filter(f=>f.hit).length,tail:Math.max(...frames.filter(f=>f.t>end.t-800).map(f=>distance(f.p,end.p))),
     maxX:Math.max(...frames.map(f=>f.p[0]))};
   console.log(label,row.travel.toFixed(4),row.drift.toFixed(5),row.hits,row.tail.toFixed(5));
   await writeFile(out+'/'+label+'.json',JSON.stringify({start,frames,row}));
   result.push(row);
 }
 await writeFile(out+'/movement.json',JSON.stringify(result,null,2));
 if(source==='dist'){
   const near=(a,b,tolerance)=>Math.abs(a-b)<=tolerance;
   const [right,shift,w,s,a,d,diag,fast,wall]=result;
   if(!near(right.travel,shift.travel,.002)||right.travel<.05||
      [w,s,a,d,diag].some(r=>!near(r.travel,1.8,.15))||
      !(w.delta[2]<0&&s.delta[2]>0&&a.delta[0]<0&&d.delta[0]>0&&diag.delta[0]>0&&diag.delta[2]<0)||
      !near(fast.travel,3.6,.22)||wall.maxX>2.521||wall.travel<.1||wall.tail>.00001||
      result.some(r=>r.drift>.001||r.hits))throw Error('Movement regression — see movement.json');
 }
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
 if (process.argv.includes('--zoom') && !mobile) {
   const pose = () => page.evaluate(()=>window.orbitProbe.pose());
   const rows = [];
   for (const ctrl of [false,true]) {
     const start = await preset('Front');
     const samples = [];
     for (const sign of [-1,1]) {
       for(let i=0;i<25;i++) {
         await page.locator('canvas').first().evaluate((c,[sign,ctrl])=>c.dispatchEvent(new WheelEvent('wheel',{
           bubbles:true, cancelable:true,clientX:870,clientY:300,deltaY:sign*(ctrl?6:48),ctrlKey:ctrl
         })),[sign,ctrl]);
         await page.waitForTimeout(18);
         samples.push(await pose());
       }
       await page.waitForTimeout(490);
       samples.push(await pose());
     }
     const row={ctrl,position:Math.max(...samples.map(f=>distance(f.p,start.p))),
       target:Math.max(...samples.map(f=>distance(f.q,start.q))),base:start.fov,min:Math.min(...samples.map(f=>f.fov)),end:samples.at(-1).fov};
     console.log(row);
     rows.push({...row,samples});
   }
   await writeFile(out+'/zoom.json',JSON.stringify(rows,null,2));
   await page.close();
   if(source==='dist' && rows.some(r=>r.position>.001 || r.target>.001 || Math.abs(r.min-r.base*.4)>.02 || Math.abs(r.end-70)>.02)) throw Error('In-place zoom drift or FOV range');
   continue;
 }
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
 if(!process.argv.includes('--zoom')&&!process.argv.includes('--movement')){
   await verticalDirection(page,mobile,touch,preset,device);
   if(process.argv.includes('--vertical')){await page.close();continue}
 }
 if (process.argv.includes('--zoom') && mobile) {
   const start=await preset('Front');
   const points=i=>[[105-i,420+i],[215+3*i,420+i]];
   await touch('touchStart',points(0));
   for(let i=1;i<=12;i++){
     await touch('touchMove',points(i));
     await page.waitForTimeout(35);
   }
   await touch('touchEnd',[]);
   await page.waitForTimeout(500);
   const end=await page.evaluate(()=>window.orbitProbe.pose());
   const row={start,end,drift:distance(start.q,end.q),angle:angle(start.v,end.v),travel:distance(start.p,end.p)};
   console.log('pinch',row.drift,row.angle,row.travel);
   await writeFile(out+'/pinch.json',JSON.stringify(row,null,2));
   if(source==='dist' && (row.drift>.001||row.angle>.01||row.travel>.001||row.end.fov>=row.start.fov))throw Error('Pinch must zoom in place');
   await page.close();
   break;
 }
 for(const label of process.argv.includes("--movement")?[]:labels){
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
   if(!mobile){
     await page.keyboard.down('Shift');
     await drag('shift-pan',35,20,10);
     await page.keyboard.up('Shift');
   }
   await drag('pan',35,20,10,mobile?2:1);
   await page.waitForTimeout(550);
   const frames=await page.evaluate(()=>window.orbitProbe.end());
   const holds={},hits=new Set();let jumps=0,peak=0,rotation=0,drift=0,stalled=0;
   frames.forEach((f,i)=>{
     if(f.hit)hits.add(f.hit);
     if(!i)return;
     const prev=frames[i-1],m=distance(prev.p,f.p),a=angle(prev.sight,f.sight);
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
 if(!mobile){
   await preset('Front');
   await movement(page);
 }
 await page.close();
 if(process.argv.includes('--movement'))break;
}
}finally{await browser.close();await server.close()}
