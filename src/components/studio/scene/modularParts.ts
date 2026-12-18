import { bookBar } from './officeFinishes';
import { chilled, dimensions, slot } from './cellarLayout';
import { shelfLighting } from './shelfLighting';
import { artDisplay } from './officeFinishes';
import { artBay, awardBay, awardLevel, certificateBay, divisions, niche, printLevel } from './shelfLayout';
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

  const posts = [divisions[6],niche.center,divisions[3],divisions[2],divisions[1]];
  for (const x of posts) {
    tube([x,(top+.049)/2,3.204],niche.postRadius,top-.049);
    tube([x,.055,3.073],.018,.393,'z');
    for (const z of [2.905,3.239]) tube([x,.032,z],.023,.025);
    for (const y of [.252,.782,1.46,printLevel-.047,top-.047]) {
      tube([x,y,3.204],.024,.045);
      joints.push({position:[x,y,3.179],size:[.007,.007,.007],color:chrome});
    }
  }
  if (bookBar) {
    shelf(artBay,1.216,top,printLevel,.31);
    shelf(artBay,1.216,printLevel,niche.top,.31);
    // Walnut carcass shares the wine bay's posts and its front plane.
    board([certificateBay,1.52,3.258],[1.168,1.39,.024],'#55321e');
    for (const sign of [-1,1]) board([certificateBay+sign*.595,1.52,3.079],[.024,1.392,.397],'#69452f');
    for (const y of [1.267,1.712,top]) board([certificateBay,y-.012,3.08],[1.168,.024,.389],'#765037');
  } else for (const x of [certificateBay,artBay]) {
    shelf(x,1.216,top,x === artBay ? niche.top : printLevel,.31);
    if (x === certificateBay) shelf(x,1.216,printLevel,niche.top,.31);
  }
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
  for (const [x,w] of [[certificateBay,1.215],[awardBay,.842],[artBay,1.215]]) {
    board([x,.248,3.079],[w,.026,.397]);
    board([x,.526,3.255],[w,.536,.022],'#736256');
    for (const s of [-1,1]) {
      board([x+s*(w/2-.012),.526,3.079],[.024,.536,.397]);
      if (x === awardBay) {
        board([x+s*(w/4-.006),.527,2.887],[w/2-.032,.52,.024]);
        panels.push({position:[x+s*(w/4-.006),.762,2.872],size:[w/2-.039,.04,.009],color:'#493831'});
      }
    }
  }
  // Bay 01 keeps its carcass. Recess the bottle cradles behind the glass.
  for (const y of [.405,.619]) {
    for (const z of [3.015,3.184]) board([certificateBay,y-.055,z],[1.157,.025,.044],'#ac8056');
    // Twin oak lips meet the lower quadrant of each bottle at its own radius.
    for (let i = 0; i < 10; i++) {
      const id = (y > .5 ? 0 : 10) + i;
      const r = chilled[id] ? dimensions(chilled[id])[0] : .04;
      for (const side of [-1,1]) {
        const x = certificateBay - slot(id,true)[0] + side * (r*.72 + .006);
        board([x,y-r*.694-.008,3.102],[.012,.016,.268],'#c29a6f');
      }
    }
    board([certificateBay,y-.058,2.949],[1.153,.041,.022],'#c29768');
  }
  shelf(niche.center,niche.width-.033,niche.base,null,.42);
  // The wine rack has its own lighting. Only the open
  // middle compartment needs a channel under the continuous display base.
  channel(artBay,1.14,niche.base-.028,3.08-.42/2,wood,.006);
  pool(artBay,1.16,.261,niche.base-.028,3.244,.397);
  // Each upper panel and light ends at the shared upright. The front
  // post sits behind the glass joint, clear of both doors and their tracks.
  const half = (niche.width - .033) / 2;
  for (const side of bookBar ? [-1] : [-1,1]) shelf(niche.center + side * half / 2, half, niche.top, niche.base, .42, 3.276);
  const height = niche.top - .028 - niche.base;
  const mid = niche.base + height / 2;
  tube([niche.center,mid,2.892],niche.postRadius,height);
  board([niche.center,mid,3.048],[niche.sideThickness,height,.284]);
  backs.push({position:[bookBar ? artBay : niche.center,1.15,3.282],size:[bookBar ? 1.20 : niche.width-.06,.66,.012],color:'#aa9784'});
  if (!bookBar && artDisplay === 'ledge') {
    board([artBay,1.522,3.073],[1.12,.044,.195]);
    board([artBay,1.562,2.984],[1.12,.036,.017]);
  }

  for (const side of [-1,1]) {
    const x=niche.center+side*(niche.width/2-.026);
    if (!bookBar || side<0) board([x,mid,niche.depth],[niche.sideThickness,height,.415]);
    panels.push({position:[bookBar ? artBay : niche.center,1.149+side*.319,2.857],size:[bookBar ? 1.206 : 2.47,.013,.026],color:'#8e928a'});
    if (bookBar && side===1) continue;
    tube([niche.center+side*1.142,1.14,2.843],.008,.128);
    for (const h of [1.08,1.20]) tube([niche.center+side*1.142,h,2.85],.006,.019,'z');
  }
  // Back-leaning cradle with a shallow folded return. Adjacent spines stay accessible.
  board([awardBay+.129,1.472,3.064],[.47,.31,.018],wood,.34);
  board([awardBay+.129,1.313,2.974],[.47,.021,.167]);
  board([awardBay+.129,1.339,2.897],[.47,.04,.015]);
  return { panels, rods, joints, strips, backs, trim, washes, timber };
}
