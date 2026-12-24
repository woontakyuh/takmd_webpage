import { BufferGeometry, Float32BufferAttribute, Matrix4 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { startPublicPreview } from './preview-public-build.mjs';
import { observeScene } from './office-test-scene.mjs';

// Keep original meshes (including the hidden sources of static batches), not
// the aggregate draw boxes. Test actual transformed vertices of each instance.
function inspectFurniture() {
  const { scene, camera } = window.office();
  scene.updateMatrixWorld(true);
  const lcd = scene.getObjectByName('Desk monitor screen');
  const normal = camera.position.clone().set(0,0,1).transformDirection(lcd.matrixWorld);
  const merged = new Set(scene.userData.staticMerge?.members.flat());
  const geometry = [], boxes = [], v = camera.position.clone(), m = camera.matrix.clone();
  function visit(node, path) {
    if (node.name === 'Banpo diorama' || node.userData.staticMerge === 'merged') return;
    if (node.name) path = [...path,node.name];
    for (const child of node.children) visit(child,path);
    if (!node.isMesh || (!node.visible && !merged.has(node.uuid))) return;
    const mat = Array.isArray(node.material) ? node.material : [node.material];
    // Only the indirect light and shadow projections are non-physical.
    // Keep the diffuser channels, display glass and actual stands in the BVH.
    if (/^(Shelf indirect wash|Display glow|Screen spill on (desktop|keys)|AR-3a (contact|wall) shadow)$/.test(node.name)
      && mat.every(a => a.transparent && !a.depthWrite)) return;
    if (!/window glass/i.test(node.name) && !mat.some(a=>a.visible && a.colorWrite && a.opacity >= .12)) return;
    const name = path.join('/');
    if (name.includes('Corner office') && !/window glass|Window glass|Library end entrance/.test(name)) return;
    const owner = path.find(s=>/^(Monitor arm assembly|Desk mat|Wireless keyboard)$/.test(s)) ?? path.find(s=>/^(Olive tree|Custom chrome|Linen floor|Exhibit |Monitor display|ScreenBar Halo 2 wireless|DESKER DSDDM|Logitech MX|Calendar flip|Room lights wall|Sheer shades wall|AR-3a (left|right)|Guest armchair|Book spirits|Wine Cellar|Furniture layout (chair|sofa|table)|shelf-book-|Inspect LP|Personal painting|SZQ Gallery|KOSESS Best|Award photo interaction|control-gi|physician-coat|Library end entrance|Window glass|Desk window glass|CGBIO standing|Fender music|Vintage stereo|Freestanding walnut|Workshop )/.test(s) || s.endsWith(' inspection target'))
      ?? (name.includes('Furniture layout desk')?'keyboard':path.at(-1));
    const g = node.geometry, p = g.attributes.position;
    if (!p) return;
    for(let index=0;index<(node.isInstancedMesh?node.count:1);index++){
      if(node.isInstancedMesh){node.getMatrixAt(index,m);m.premultiply(node.matrixWorld)}
      else m.copy(node.matrixWorld);
      // A rack is one draw with bottles at different heights. Bounding it
      // per bottle keeps the supporting shelf at the base of each solid.
      const spans = node.userData.spans ?? [{start:0,end:p.count}];
      for (const {start,end,firstIndex=0,count=g.index?.count} of spans) {
        let near=Infinity, far=-Infinity;
        const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
        for(let i=start;i<end;i++){
          v.fromBufferAttribute(p,i).applyMatrix4(m);
          if(owner === "Exhibit ai" || owner === "Monitor arm assembly") {
            const depth = v.dot(normal);
            near = Math.min(near, depth); far = Math.max(far, depth);
          }
          lo[0]=Math.min(lo[0],v.x);lo[1]=Math.min(lo[1],v.y);lo[2]=Math.min(lo[2],v.z);
          hi[0]=Math.max(hi[0],v.x);hi[1]=Math.max(hi[1],v.y);hi[2]=Math.max(hi[2],v.z);
        }
        geometry.push({g, matrix:m.clone(), start, end, firstIndex, count});
        boxes.push({id:boxes.length, ...Number.isFinite(near) ? {normalRange:[near,far]} : {},owner:owner==='Linen floor lamp'?owner+(lo[0]<0?' L':' R'):owner,part:path.at(-1)+(node.isInstancedMesh?' '+index:''),lo,hi});
      }
    }
  }
  visit(scene,[]);
  const overlaps=[];
  let tested=0;
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
    const a=boxes[i],b=boxes[j];
    if(a.owner===b.owner)continue;
    tested++;
    // A plane has zero volume. Use the depth of the smaller protrusion
    // on either side so crossing a pane is still a broad-phase candidate.
    const mm=a.lo.map((x,k)=>{
      if(a.hi[k]-x<1e-6) return 1000*Math.min(x-b.lo[k],b.hi[k]-x);
      if(b.hi[k]-b.lo[k]<1e-6) return 1000*Math.min(b.lo[k]-x,a.hi[k]-b.hi[k]);
      return 1000*(Math.min(a.hi[k],b.hi[k])-Math.max(x,b.lo[k]));
    });
    if(mm.every(d=>d>.5))overlaps.push({a,b,mm});
  }
  // Pass only broad-phase candidates out of the browser, once per mesh.
  const candidates = new Set(overlaps.flatMap(({a,b})=>[a.id,b.id]));
  const shapes = {};
  for(const id of candidates){
    const {g,matrix,start,end,firstIndex,count}=geometry[id];
    const p=g.attributes.position;
    const points=[];
    for(let i=start;i<end;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(matrix);
      points.push(v.x,v.y,v.z);
    }
    const indices = g.index ? Array.from(g.index.array.subarray(firstIndex, firstIndex+count), i=>i-start) : null;
    shapes[id]={points,indices};
  }
  return {shapes,count:boxes.length,owners:[...new Set(boxes.map(b=>b.owner))],tested,overlaps};
}

// A common box is expected for a folded album, a rail in its sockets and
// power leads routed behind the Mac. Check mesh surfaces before reporting.
function contacts(report) {
  const geometries = new Map();
  function geometry(id){
    if(!geometries.has(id)){
      const {points,indices}=report.shapes[id];
      const g=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(points,3));
      if(indices)g.setIndex(indices);
      geometries.set(id,g);
    }
    return geometries.get(id);
  }
  const identity=new Matrix4(), clashes=[];
  for(const row of report.overlaps){
    const {a,b}=row;
    const x=geometry(a.id),y=geometry(b.id);
    x.boundsTree??=new MeshBVH(x);
    y.boundsTree??=new MeshBVH(y);
    if(!x.boundsTree.intersectsGeometry(y,identity)) continue;
    const pair=[a.owner,b.owner].sort().join('|');
    // The tilted plate, connectors and housing touch on their mounting
    // plane. A world AABB and triangle contact alone cannot distinguish
    // that contact from penetration. Check depth along the panel normal.
    if (a.normalRange && b.normalRange) {
      const depth = Math.min(a.normalRange[1], b.normalRange[1]) - Math.max(a.normalRange[0], b.normalRange[0]);
      if (depth < 1e-6) { row.flushDepth = depth; continue; }
    }
    // These are physical joints between independently selectable subparts.
    if (/^CGBIO standing bifold certificate[|]workshop-certificate-cgbio-/.test(pair)
      || /^(Wardrobe rail[|]control-gi|Wardrobe rail[|]physician-coat)$/.test(pair)
      || (pair==='Custom chrome and white display shelves|Wardrobe rail' && [a,b].some(part=>part.part.startsWith('Chrome uprights')))) {
      row.joint=true;
    } else clashes.push(row);
  }
  delete report.shapes;
  return clashes;
}

const dir=process.argv[2]??'.omo/evidence/office-collisions';
await mkdir(dir,{recursive:true});
const preview=await startPublicPreview('dist',Number(process.argv[3] ?? 4398));
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu']});
try{
  for(const library of ['A','S0','stand']){
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    await page.addInitScript(observeScene);
    if(library==='stand')await page.addInitScript(()=>sessionStorage.setItem('office.desk.stand','1'));
    await page.route('**/api/visits',r=>r.fulfill({status:204}));
    await page.goto(preview.origin+(library==='S0'?'/?library=S0':'/'));
    await page.waitForFunction(()=>window.office()?.controls && performance.getEntriesByName('han-detail-complete').length);
    await page.waitForTimeout(3200);
    const report=await page.evaluate(inspectFurniture);
    report.clashes=contacts(report);
    await writeFile(dir+'/'+library+'.json',JSON.stringify(report,null,2));
    console.log(library, report.count, report.owners.length, report.tested, report.overlaps.length,report.clashes.length);
    if(report.count<400 || report.clashes.length || !report.owners.some(n=>n.includes('Olive')))process.exitCode=1;
    await page.close();
  }
}finally{await browser.close();await preview.close()}
