// Run against a built office. The baseline records failures without changing the scene code.
import { chromium, devices } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

const [out = '.omo/evidence/arch-release/vertical-drag/after', source = 'dist'] = process.argv.slice(2);
const seatZoom = process.argv.includes('--seat-zoom');
const preview = await startPublicPreview(source,Number(process.env.OFFICE_TEST_PORT ?? 4398));
await mkdir(out,{recursive:true});
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const rows = [];
const errors = [];

function readPose(){
  const {camera:c,controls}=window.office();
  c.updateMatrixWorld();
  const v=c.position.clone(), dir=c.getWorldDirection(v.clone());
  const sight=v.clone().set(0,0,-1).unproject(c).sub(c.position).normalize();
  const tilt=[];
  for(const x of [-2.76,-2.38,0,2.76]) for(const z of [-3.36,-1,1,3.36]){
    const a=v.clone().set(x,.5,z).project(c), b=v.clone().set(x,2,z).project(c);
    if(a.z>0 && a.z<1 && Math.abs(a.x)<1.05 && b.z>0 && b.z<1)
      tilt.push(Math.atan2(Math.abs(a.x-b.x)*c.aspect,Math.abs(a.y-b.y))*180/Math.PI);
  }
  return {eye:v.toArray(),target:controls.target.toArray(),ray:Math.asin(sight.y)*180/Math.PI,axis:dir.y,tilt:Math.max(0,...tilt),
    offset:c.view?.enabled?c.view.offsetY:0,fov:c.fov,locked:!controls.enabled,
    state:{...document.querySelector('.studio').dataset}};
}

try {
  for(const phone of [false,true]){
    const device=phone?'iphone':'desktop';
    const page=await browser.newPage({...phone?devices['iPhone 15']:{},viewport:phone?{width:393,height:852}:{width:1280,height:800},
      deviceScaleFactor:phone?3:1,timezoneId:'Asia/Seoul',reducedMotion:seatZoom?'no-preference':'reduce'});
    const cdp=await page.context().newCDPSession(page);
    await page.addInitScript(observeScene);
    await page.route('**/api/visits*',r=>r.fulfill({status:204}));
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(preview.origin);
    await page.waitForFunction(()=>window.office()?.controls && document.querySelector('.studio[data-room-ready=true]'),null,{timeout:60000});
    await page.waitForTimeout(1500);
    const wait=ms=>page.waitForTimeout(ms);
    const tap=([x,y])=>phone?page.touchscreen.tap(x,y):page.mouse.click(x,y);
    const preset=async name=>{
      await page.locator('.office-guided button').filter({hasText:new RegExp('^'+name+'$')}).evaluate(b=>b.click());
      await wait(260);
    };
    const navigate=async path=>{
      await page.evaluate(path=>{ history.pushState(null,'',path);dispatchEvent(new PopStateEvent('popstate')); },path);
      await wait(290);
    };
    const drag=async dy=>{
      const point=await page.evaluate(dy=>{
        const canvas=window.office().gl.domElement;
        for(const u of [.5,.25,.75,.1,.9,.035,.965,.015,.985]) for(const v of [.5,.35,.65,.2,.8,.12,.88,.06,.94]){
          const x=Math.floor(innerWidth*u),y=Math.floor(innerHeight*v);
          if(y+dy>0&&y+dy<innerHeight&&document.elementFromPoint(x,y)===canvas)return {x,y};
        }
      },dy);
      if(!point)return null;
      const {x,y}=point;
      const touch=(type,at)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:at==null?[]:[{id:1,x,y:at}]});
      if(phone)await touch('touchStart',y);
      else{await page.mouse.move(x,y);await page.mouse.down()}
      for(let i=1;i<=10;i++) {
        const at=y+dy*i/10;
        if(phone)await touch('touchMove',at);else await page.mouse.move(x,at);
      }
      await wait(90);
      const last=await page.evaluate(readPose);
      if(phone)await touch('touchEnd');else await page.mouse.up();
      await wait(200);
      return {last,point};
    };
    const aim=async (eye,target)=>{
      await page.evaluate(([eye,target])=>{
        const {camera,controls,invalidate}=window.office();
        camera.position.fromArray(eye);controls.target.fromArray(target);controls.update();invalidate(.45);
      },[eye,target]);await wait(410);
    };
    const clickAt=async target=>tap(await page.evaluate(target=>{
      const {camera}=window.office();
      const v=camera.position.clone().fromArray(target).project(camera);
      return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
    },target));
    const visit=async (name,prepare)=>{
      await navigate('/');
      await preset('Front');
      if(name==='Front')return;
      if(name==='Walk'){
        await page.keyboard.down('KeyW');await wait(420);await page.keyboard.up('KeyW');await wait(700);return;
      }
      if(name==='High aim'||name==='Low aim'){
        await aim([0,1.6,.6],[0,name==='Low aim'?.35:2.85,-.75]);return;
      }
      if(name==='Window'){
        const point=phone?[-.69,2.11,-3.36]:[2.76,1.85,-.62];
        await aim([0,1.62,.9],point);await clickAt(point);await wait(790);return;
      }
      if(name==='sofa'||name==='chair'){
        if(prepare)await wait(2050);
        if(phone)await aim([-1.27,1.49,2.38],name==='chair'?[1.46,.66,1.34]:[0,.66,.41]);
        if(prepare)await prepare();
        const coords=await page.evaluate(name=>{
          const {camera,scene,gl,raycaster}=window.office();
          const node=scene.getObjectByName(name==='chair'?'Guest armchair':'Sit sofa');
          const targets=[scene.getObjectByName('Sit sofa'),scene.getObjectByName('Guest armchair'),scene.getObjectByName('Lounge cabinet')];
          const ray=new raycaster.constructor();
          for(let y=innerHeight*.73;y>innerHeight*.22;y-=12)for(let x=innerWidth*.15;x<innerWidth*.94;x+=12){
            if(document.elementFromPoint(x,y)!==gl.domElement)continue;
            ray.setFromCamera({x:x/innerWidth*2-1,y:1-y/innerHeight*2},camera);
            let hit=ray.intersectObjects(targets,true)[0]?.object;
            while(hit&&hit!==node)hit=hit.parent;
            if(hit)return [x,y];
          }
        },name);
        if(!coords)throw Error('Seat not visible '+name);
        await tap(coords);await wait(1050);return coords;
      }
      if(name==='Mini click'||name==='Return'){
        const mini=[0,.76,-1.684];
        await aim([0,1.4,-2.50],mini);await clickAt(mini);await wait(830);
        if(name==='Return'){await page.keyboard.press('Escape');await wait(620)}
        return;
      }
      if(name.startsWith('object '))return navigate('/?exhibit='+name.slice(7)+'&stage=approach');
      return preset(name);
    };
    if(seatZoom){
      await seatZoomCheck(page,cdp,device,visit);
      await page.close();
      continue;
    }
    const cases=['Front','Overview','Low aim','High aim','Research','CV','Talks','UBE & Teaching','Mini click','Return',
      ...phone?[]:['Walk'],'Window','sofa',...['ai','education','family','research','projects','bjj','spine','award','award-photo','surfing','books','bookshelf'].map(id=>'object '+id)];
    for(const name of cases){
      if(process.env.ONLY&&!new RegExp(process.env.ONLY).test(name))continue;
      for(const dy of [200,-200]){
        await visit(name);
        const from=await page.evaluate(readPose);
        if((name==='sofa')&&from.state.seat!==name || name==='Window'&&from.state.inspecting!=='window'
          || name==='Mini click'&&from.state.selected!=='projects' || name==='Return'&&from.state.selected
          || name.startsWith('object ')&&from.state.selected!==(name==='object award'?'award-photo':name.slice(7)))errors.push([device,name,from.state]);
        const event=await drag(dy);
        const to=await page.evaluate(readPose);
        const angle=to.ray-from.ray;
        const travel=Math.hypot(...to.eye.map((x,i)=>x-from.eye[i]));
        const release=event?Math.abs(to.ray-event.last.ray):0;
        // The phone CV is a full-screen HTML reader, with no exposed canvas.
        // Its scroll gestures must never move the camera.
        const readerOnly=!event && phone && name==='CV' && from.state.reading==='ai'
          && await page.locator('.monitor-screen-reader[data-active=true]').last().isVisible();
        const ok=readerOnly?travel<.001&&Math.abs(angle)<.01:event&&angle*Math.sign(dy)<-1&&travel<.001&&release<.25&&(Math.abs(to.axis)>1e-5||to.tilt<=.5);
        rows.push({device,name,dy,angle,travel,release,from,to,event,readerOnly,ok});
        console.log(device,name,dy,from.state.selected??from.state.inspecting??'-',from.locked,event?'canvas':'overlay',
          angle.toFixed(2),travel.toFixed(4),release.toFixed(2),ok?'ok':'check');
        await writeFile(out+'/poses.json',JSON.stringify(rows,null,2));
        if(['Low aim','Research','Mini click','Window','Overview'].includes(name))
          await page.screenshot({path:out+'/'+device+'-'+name.replace(' ','-')+'-'+dy+'.jpg',quality:91,scale:'css'});
        if(from.state.inspecting) {await page.keyboard.press('Escape');await wait(470)}
      }
    }
    await page.close();
  }
}finally{await browser.close();await preview.close()}
console.log('Errors',errors,'Rows',rows.length);
if(!process.argv.includes('--baseline')&&(errors.length||rows.some(r=>!r.ok)))process.exitCode=1;

async function seatZoomCheck(page, cdp, device, visit) {
  const phone = device === 'iphone';
  const { width, height } = page.viewportSize();
  const wait = ms => page.waitForTimeout(ms);
  const pose = () => page.evaluate(readPose);
  const distance = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));
  const x = Math.round(width * .61), y = Math.round(height * .46);
  const wheel = async (direction, ctrl = false) => {
    await page.mouse.move(x,y);
    for(let i=0;i<12;i++) {
      if(ctrl) await cdp.send('Input.dispatchMouseEvent',{
        type:'mouseWheel', x, y, deltaX:0, deltaY:direction*17, modifiers:2,
      });
      else await page.mouse.wheel(0,direction*144);
    }
    await wait(550);
  };
  const pinch = async (start, end, travel=0) => {
    const points = t => [-1,1].map((sign,i)=>({
      id:i+1, x:width*.5+sign*(start+(end-start)*t), y:y+travel*t,
    }));
    const touch = (type,t) => cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:t===undefined?[]:points(t),
    });
    await touch('touchStart',0);
    for(let i=1;i<=14;i++) {
      await touch('touchMove',i/14);
      await wait(18);
    }
    await wait(70);
    await touch('touchEnd');
    await wait(530);
  };
  const pan = async button => {
    if (button==='left') await page.keyboard.down('Shift');
    await page.mouse.move(x,y);
    await page.mouse.down({button});
    await page.mouse.move(x-125,y+70,{steps:10});
    await page.mouse.up({button});
    if (button==='left') await page.keyboard.up('Shift');
    await wait(260);
  };
  for(const name of ['sofa','chair']){
    if(process.env.ONLY && !new RegExp(process.env.ONLY).test(name))continue;
    const row = {device,name,checks:[],ok:false};
    const check = (condition,reason) => { if(!condition)row.checks.push(reason); };
    const shot = state => page.screenshot({path:out+'/'+device+'-'+name+'-'+state+'.jpg',quality:94,scale:'css'});
    try{
      const prepare = async () => {
        // A non-default starting lens detects a reset that only looks like a restore.
        if(phone) await pinch(86,102);
        else { await page.mouse.move(x,y); await page.mouse.wheel(0,-90); await wait(520); }
        row.before=await pose();
        check(Math.abs(row.before.fov-(phone?68:60))>.5,'free lens did not change');
      };
      row.tap=await visit(name,prepare);
      await page.locator('.studio[data-seat="'+name+'"]').waitFor({timeout:4000});
      await wait(1600);
      const base=row.base=await pose();
      check(base.locked && base.state.seat===name,'seat entry');
      if(name==='chair'){
        check(distance(base.eye,[1.4645,1.0635,1.33740455])<.003,'armchair eye');
        check(Math.abs(base.target[2]-base.eye[2])<.001 && base.target[0]<base.eye[0]-.99,'armchair must face -X');
        const info=page.getByRole('button',{name:'Chair details',exact:true});
        if(phone)await info.tap();else await info.click();
        await page.locator('#armchair-info:popover-open').waitFor({timeout:3000});
        await shot('details');
        await page.keyboard.press('Escape');
        await page.locator('#armchair-info').waitFor({state:'hidden',timeout:3000});
        check((await pose()).state.seat===name,'details must close without standing');
      }
      const expected=70;
      check(Math.abs(base.fov-expected)<.05,'default seat lens '+base.fov+' vs '+expected);
      const minFov=row.minFov=Math.min(24,base.fov*.78);
      const verify=(p,expected,label)=>{
        check(Math.abs(p.fov-expected)<.08,label+' FOV '+p.fov+' vs '+expected);
        check(p.state.seat===name && p.locked,label+' seat state');
        check(distance(p.eye,base.eye)<.001 && distance(p.target,base.target)<.001,label+' eye or pivot moved');
        check(p.tilt<=.5 && Math.abs(p.axis)<1e-5,label+' verticals');
      };
      await shot('default');
      await page.evaluate(({eye,target})=>{
        const {camera,controls}=window.office();
        const anchor=camera.position.clone().fromArray(eye), pivot=anchor.clone().fromArray(target);
        const trace=window.seatZoomTrace={frame:0,eye:0,target:0,min:Infinity,max:0};
        function sample(){
          trace.eye=Math.max(trace.eye,camera.position.distanceTo(anchor));
          trace.target=Math.max(trace.target,controls.target.distanceTo(pivot));
          trace.min=Math.min(trace.min,camera.fov);
          trace.max=Math.max(trace.max,camera.fov);
          trace.frame=requestAnimationFrame(sample);
        }
        sample();
      },base);
      if(phone){
        await pinch(75,75,90);
        row.pan=await pose();verify(row.pan,base.fov,'two-finger pan');
        await pinch(29,145);
      } else await wheel(-1);
      row.in=await pose();verify(row.in,minFov,phone?'pinch in':'wheel in');
      await shot('in');
      if(!phone){
        await page.keyboard.down('KeyW');await page.keyboard.down('KeyD');
        await wait(480);await page.keyboard.up('KeyW');await page.keyboard.up('KeyD');await wait(380);
        row.walk=await pose();verify(row.walk,minFov,'walk');
        await pan('left');
        row.pan=await pose();verify(row.pan,minFov,'Shift pan');
        await pan('right');
        row.right=await pose();verify(row.right,minFov,'secondary pan');
        await wheel(1);
      } else await pinch(145,29);
      row.out=await pose();verify(row.out,70,phone?'pinch out':'wheel out');
      await shot('out');
      if(!phone){
        await wheel(-1,true);row.ctrlIn=await pose();verify(row.ctrlIn,minFov,'ctrl wheel in');
        await wheel(1,true);row.ctrlOut=await pose();verify(row.ctrlOut,70,'ctrl wheel out');
      }
      row.drift=await page.evaluate(()=>{
        const {frame,...result}=window.seatZoomTrace;
        cancelAnimationFrame(frame);
        return result;
      });
      check(row.drift.eye<.001&&row.drift.target<.001,'transient movement');
      check(row.drift.min>=minFov-.08&&row.drift.max<=70.08,'FOV overshoot');
      const button=page.getByRole('button',{name:'Stand up',exact:true});
      if(phone)await button.tap();else await button.click();
      await page.locator('.studio:not([data-seat])').waitFor({timeout:4000});
      await wait(2450);
      row.after=await pose();
      check(!row.after.locked && Math.abs(row.after.fov-row.before.fov)<.08,'Stand up FOV');
      check(distance(row.after.eye,row.before.eye)<.003 && distance(row.after.target,row.before.target)<.003,'Stand up pose');
    }catch(e){
      row.checks.push(e.message);
      await page.evaluate(()=>cancelAnimationFrame(window.seatZoomTrace?.frame)).catch(()=>{});
      await shot('error').catch(()=>{});
      await page.keyboard.press('Escape').catch(()=>{});
      await wait(700);
    }
    row.ok=!row.checks.length;
    rows.push(row);
    console.log(device,name,'seat zoom',row.base?.fov,row.in?.fov,row.out?.fov,row.drift,row.ok?'ok':row.checks);
    await writeFile(out+'/seat-zoom.json',JSON.stringify({rows,errors},null,2));
  }
}
