import { cellarWidth, clearWidth } from './cellarWidth';
import { chilled, dimensions, profile, riserHeight, slot, spiritLevels, spirits, wineLevels } from './cellarLayout';
import { shelfLighting } from './shelfLighting';
import { galleryWidth, galleryX, divider, documentWidth, documentCenter, pictureX, awardBay, awardLevel, cellarX, divisions, niche, printLevel } from './shelfLayout';
import { floorHeight } from './officePlan';
import type { Part } from './shelfLayout';
import type { Point } from './config';

export const faceOut = (id: string) => id === 'csrs' || id === 'emory';

export function modularParts() {
  const top = floorHeight + 2.2;
  const timber: Part[] = [];
  const chrome = '#dddcd6';
  const wood = '#897462';
  const panels: Part[] = [], rods: Part[] = [], joints: Part[] = [], backs: Part[] = [];
  const { strips, washes, trim, channel, pool } = shelfLighting();
  const board = (position: Point, size: Point, color = wood, tilt = 0) =>
    timber.push({position, size, color, tilt});
  const tube = (position: Point, r: number, length: number, axis?: Part['axis']) =>
    rods.push({position, size: [r,length,r], axis, color: chrome});
  function shelf(x: number, w: number, y: number, below: number | null, depth = .36, back = 3.30) {
    board([x,y-.014,3.08],[w,.028,depth]);
    if (below !== null) {
      channel(x, w-.075, y-.028, 3.08-depth/2, wood, .006);
      pool(x, w-.04, below, y-.028, back, depth);
    }
    for (const side of [-1,1]) tube([x+side*(w/2-.024),y-.047,3.081],.007,.337,'z');
  }

  const posts = [divisions[6],divider,divisions[3],divisions[2],divisions[1]];
  for (const x of posts) {
    tube([x,(top+.049)/2,3.204],niche.postRadius,top-.049);
    tube([x,.055,3.073],.018,.393,'z');
    for (const z of [2.905,3.239]) tube([x,.032,z],.023,.025);
    for (const y of [.252,.782,1.46,printLevel-.047,top-.047]) {
      tube([x,y,3.204],.024,.045);
      joints.push({position:[x,y,3.179],size:[.007,.007,.007],color:chrome});
    }
  }
  shelf(galleryX,galleryWidth,top,null,.31);
  channel(galleryX,galleryWidth-.075,top-.028,2.925,wood,.006);
  pool(documentCenter,documentWidth-.02,printLevel,top-.028,3.30,.31);
  pool(pictureX,.5,niche.top,top-.028,3.30,.31);
  shelf(documentCenter,documentWidth,printLevel,niche.top,.31);
  board([cellarX,1.52,3.258],[clearWidth,1.39,.024],'#55321e');
  for (const sign of [-1,1]) {
    board([cellarX+sign*(clearWidth/2+.012),1.52,3.079],[.024,1.392,.397],'#69452f');
  }
  for (const y of spiritLevels.slice(1)) board([cellarX,y-.012,3.08],[clearWidth,.024,.389],'#765037');
  // A recessed walnut block under each rear bottle, batched with the shelves.
  spirits.forEach((b, i) => {
    const [x,y,z] = slot(i,false);
    if (z > 0) return;
    const width = dimensions(b)[0] * 1.7;
    board([cellarX-x,y-riserHeight/2,3.08-z],[width,riserHeight,width*profile(b).depth],'#926244');
  });
  const closet = (divisions[3]+divisions[2])/2;
  const closetWidth = divisions[3] - divisions[2] - .055;
  shelf(closet,closetWidth,top,2);
  shelf(closet,closetWidth,2,.252);
  shelf(closet,closetWidth,.252,floorHeight);
  for (const x of [divisions[3],divisions[2]]) {
    tube([x,1.718,3.09],.012,.245,'z');
    tube([x,1.718,2.976],.014,.055,'x');
  }
  const levels = [niche.base,1.302,awardLevel,printLevel,top];
  levels.forEach((h, i) => shelf(awardBay,.842,h,levels[i-1] ?? null));
  // Recess the thinner gallery back behind the 380 mm workshop model.
  const galleryBack = 3.264;
  for (const [x,w] of [[cellarX,cellarWidth],[awardBay,.842],[galleryX,galleryWidth]]) {
    board([x,.248,3.079],[w,.026,.397]);
    if (x === galleryX) board([x,.526,galleryBack+.006],[w,.536,.012],'#736256');
    else board([x,.526,3.255],[w,.536,.022],'#736256');
    for (const s of [-1,1]) {
      board([x+s*(w/2-.012),.526,3.079],[.024,.536,.397]);
      if (x === awardBay) {
        board([x+s*(w/4-.006),.527,2.887],[w/2-.032,.52,.024]);
        panels.push({position:[x+s*(w/4-.006),.762,2.872],size:[w/2-.039,.04,.009],color:'#493831'});
      }
    }
  }
  for (const y of wineLevels) {
    for (const z of [3.015,3.184]) board([cellarX,y-.058,z],[clearWidth-.01,.025,.044],'#ac8056');
    board([cellarX,y-.062,2.949],[clearWidth-.014,.036,.022],'#c29768');
  }
  chilled.forEach((b,i)=>{
    const [cx,y] = slot(i,true);
    const [r] = dimensions(b);
    for (const sign of [-1,1]) {
      const x = cellarX - cx + sign * (r*.72 + .005);
      board([x,y-r*.694-.012,3.102],[.010,.024,.268],'#c29a6f');
    }
  });
  shelf(niche.center,niche.width-.033,niche.base,null,.42);
  channel(galleryX,galleryWidth-.075,niche.base-.028,3.08-.42/2,wood,.006);
  pool(galleryX,galleryWidth-.055,.261,niche.base-.028,galleryBack,.397);
  shelf(galleryX,galleryWidth,niche.top,niche.base,.42,3.276);
  const height = niche.top - .028 - niche.base;
  const mid = niche.base + height / 2;
  tube([divider,mid,2.892],niche.postRadius,height);
  board([divider,mid,3.048],[niche.sideThickness,height,.284]);
  backs.push({position:[galleryX,1.15,3.282],size:[galleryWidth-.015,.66,.012],color:'#aa9784'});
  board([niche.center-niche.width/2+.026,mid,niche.depth],[niche.sideThickness,height,.415]);
  for (const side of [-1,1]) {
    panels.push({position:[galleryX,1.149+side*.319,2.857],size:[galleryWidth-.009,.013,.026],color:'#8e928a'});
  }
  const handleX=divisions[3]+.13;
  tube([handleX,1.14,2.843],.008,.128);
  for (const h of [1.08,1.20]) tube([handleX,h,2.85],.006,.019,'z');
  // Back-leaning cradle with a shallow folded return. Adjacent spines stay accessible.
  board([awardBay+.129,1.472,3.064],[.47,.31,.018],wood,.34);
  board([awardBay+.129,1.313,2.974],[.47,.021,.167]);
  board([awardBay+.129,1.339,2.897],[.47,.04,.015]);
  return { panels, rods, joints, strips, backs, trim, washes, timber };
}
