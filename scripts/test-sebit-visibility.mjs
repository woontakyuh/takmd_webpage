// A real entry pose only. First isolate depth-tested island fragments, then
// cast independent camera rays through them against the actual room meshes.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import sharp from 'sharp';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const dir = process.argv[2] || '.omo/evidence/arch-release/sebit/live';
await mkdir(dir,{recursive:true});
const server = await startPublicPreview('dist',4398);
const browser = await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const rows=[];
try {
  for (const [width,height] of [[1280,800],[1440,900],[1920,1080],[393,852]]) {
    const page=await browser.newPage({...width===393?devices['iPhone 15']:{},viewport:{width,height}, timezoneId:'Asia/Seoul'});
    await page.addInitScript(observeScene);
    await page.addInitScript(() => {
      const NativeDate=Date;
      window.Date=class extends NativeDate {
        constructor(...args){super(...(args.length?args:['2026-12-16T16:00:00+09:00']));}
        static now(){return NativeDate.parse('2026-12-16T16:00:00+09:00');}
      };
    });
    await page.route('**/api/visits',r=>r.fulfill({status:204}));
    await page.goto(server.origin);
    await page.waitForFunction(()=>document.querySelector('[data-room-ready=true]')&&
      performance.getEntriesByName('han-detail-complete').length&&window.office()?.controls);
    await page.waitForTimeout(1300);
    await page.screenshot({path:dir+'/'+width+'.jpg',quality:94,scale:'css'});
    const pose=await page.evaluate(()=>{
      const {scene,camera,controls,invalidate}=window.office();
      const island=scene.getObjectByName('Sebitseom');
      const mat=island.material.clone();
      mat.uniforms=island.material.uniforms;
      mat.fragmentShader=mat.fragmentShader.replace(/}\s*$/,'gl_FragColor=vec4(1.,0.,1.,1.); }');
      island.material=mat;
      invalidate(.8);
      return {eye:camera.position.toArray(),target:controls.target.toArray(),fov:camera.fov};
    });
    await page.waitForTimeout(450);
    const bytes=await page.screenshot({path:dir+'/'+width+'-mask.png',scale:'css'});
    const buf=await sharp(bytes).removeAlpha().raw().toBuffer();
    const pixels=[];
    for(let i=0;i<buf.length;i+=3)if(buf[i]>217&&buf[i+1]<59&&buf[i+2]>217)
      pixels.push([(i/3)%width,Math.floor(i/(3*width))]);
    const rays=await page.evaluate(coords=>{
      const {scene,camera,raycaster}=window.office();
      const ray=new raycaster.constructor();
      ray.camera=camera;
      ray.far=12;
      const obstacles=[];
      scene.traverseVisible(o=>{
        if(!o.isMesh||![o.material].flat().some(m=>m.visible&&m.colorWrite&&m.opacity>.2))return;
        for(let p=o;p;p=p.parent)if(p.name==='Banpo diorama')return;
        obstacles.push(o);
      });
      const result={clear:0,tested:coords.length,hits:{},sample:null};
      for (const [x,y] of coords){
        if(!(document.elementFromPoint(x,y) instanceof HTMLCanvasElement))continue;
        ray.setFromCamera({x:(x+.5)/innerWidth*2-1,y:1-(y+.5)/innerHeight*2},camera);
        const hits=[];
        for(const object of obstacles){
          if(object.userData.staticMerge==='merged')object.constructor.prototype.raycast.call(object,ray,hits);
          else object.raycast(ray,hits);
        }
        if(hits.length) {
          const key=hits[0].object.name||hits[0].object.parent?.name||'mesh';
          result.hits[key]=(result.hits[key]||0)+1;
        }else{
          result.clear++;
          result.sample??=[x,y];
        }
      }
      return result;
    },pixels.filter((_,i)=>i%Math.max(1,Math.ceil(pixels.length/96))===0));
    const row={width,height,...pose,visiblePixels:pixels.length,...rays};
    console.log(JSON.stringify(row));
    rows.push(row);
    await writeFile(dir+'/results.json',JSON.stringify(rows,null,2));
    await page.close();
  }
  assert.ok(rows.every(r=>r.visiblePixels>0&&r.clear>0));
} finally { await browser.close(); await server.close(); }
