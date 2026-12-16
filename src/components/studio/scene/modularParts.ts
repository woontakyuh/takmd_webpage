import { artDisplay } from './officeFinishes';
import { artBay, awardBay, certificateBay, divisions, niche, printLevel, shelfParts } from './shelfLayout';
import { floorHeight } from './officePlan';
import type { Part } from './shelfLayout';
import type { Point } from './config';

export const faceOut = (id: string) => id === 'csrs' || id === 'emory';

export function modularParts() {
  const top = floorHeight + 2.2;
  const timber: Part[] = [];
  const chrome = '#dddcd6';
  const wood = '#897462';
  const parts: ReturnType<typeof shelfParts> = { panels: [], rods: [], joints: [], strips: [], backs: [] };
  const { panels, rods, joints, strips, backs } = parts;
  const board = (position: Point, size: Point, color = wood, tilt = 0) =>
    timber.push({position, size, color, tilt});
  const tube = (position: Point, r: number, length: number, axis?: Part['axis']) =>
    rods.push({position, size: [r,length,r], axis, color: chrome});
  function shelf(x: number, w: number, y: number, depth = .36) {
    board([x,y-.014,3.08],[w,.028,depth]);
    strips.push({position:[x,y-.031,2.957],size:[w-.075,.006,.014],color:'#eee8da'});
    for (const side of [-1,1]) tube([x+side*(w/2-.024),y-.047,3.081],.007,.337,'z');
  }

  // Two equal display bays share their rear post. A single case spans
  // both, so no upright or front mullion cuts through the spine model.
  const posts = [divisions[6],niche.center,divisions[3],divisions[2],divisions[1]];
  for (const x of posts) {
    if (x === niche.center) {
      tube([x,.42,3.204],.014,.75);
      tube([x,(top+1.51)/2,3.204],.014,top-1.51);
    } else tube([x,(top+.049)/2,3.204],.014,top-.049);
    tube([x,.055,3.073],.018,.393,'z');
    for (const z of [2.905,3.239]) tube([x,.032,z],.023,.025);
    for (const y of [.252,.782,1.46,printLevel-.047,top-.047]) {
      if (x === niche.center && y === 1.46) continue;
      tube([x,y,3.204],.024,.045);
      joints.push({position:[x,y,3.179],size:[.007,.007,.007],color:chrome});
    }
  }
  for (const x of [certificateBay,artBay]) {
    shelf(x,1.216,top,.31);
    if (x === certificateBay) shelf(x,1.216,printLevel,.31);
  }
  const closet = (divisions[3]+divisions[2])/2;
  shelf(closet,1.03,top);
  shelf(closet,1.03,2);
  shelf(closet,1.03,.252);
  for (const x of [divisions[3],divisions[2]]) {
    tube([x,1.718,3.09],.012,.245,'z');
    tube([x,1.718,2.976],.014,.055,'x');
  }
  for (const h of [.82,1.302,1.7,printLevel,top]) shelf(awardBay,.842,h);
  for (const [x,w] of [[certificateBay,1.215],[awardBay,.842],[artBay,1.215]]) {
    board([x,.248,3.079],[w,.026,.397]);
    board([x,.526,3.255],[w,.536,.022],'#736256');
    for (const s of [-1,1]) {
      board([x+s*(w/2-.012),.526,3.079],[.024,.536,.397]);
      if (x !== artBay) {
        board([x+s*(w/4-.006),.527,2.887],[w/2-.032,.52,.024]);
        panels.push({position:[x+s*(w/4-.006),.762,2.872],size:[w/2-.039,.04,.009],color:'#493831'});
      }
    }
  }
  shelf(niche.center,niche.width-.033,niche.base,.42);
  shelf(niche.center,niche.width-.033,niche.top,.42);
  backs.push({position:[niche.center,1.15,3.282],size:[niche.width-.06,.66,.012],color:'#aa9784'});
  if (artDisplay === 'ledge') {
    board([artBay,1.522,3.073],[1.12,.044,.195]);
    board([artBay,1.562,2.984],[1.12,.036,.017]);
  }


  // Clothbound reference volumes and flat archival cases share the open base.
  const bindings = ['#4f4842', '#b3a494', '#e0d5c0', '#6b747c', '#b99672'];
  board([artBay, .527, 3.08], [.023, .532, .385]);
  for (let i = 0; i < 8; i++) {
    const h = [.318, .292, .334, .347][i % 4];
    const x = artBay + .091 + i * .052;
    board([x, .261 + h / 2, 3.043], [.049, h, .257], bindings[i % bindings.length]);
    panels.push({position:[x, .261 + h * .76, 2.914], size:[.036, .009, .002], color:'#b8aa91'});
  }
  for (let i = 0; i < 3; i++) {
    board([artBay - .302, .3 + i * .079, 3.057], [.45, .078, .30], bindings[2 - i]);
    panels.push({position:[artBay - .302, .3 + i * .079, 2.906], size:[.084, .024, .002], color:'#e8dcc4'});
  }
  for (const side of [-1,1]) {
    const x=niche.center+side*(niche.width/2-.026);
    board([x,1.15,3.068],[.023,.656,.415]);
    panels.push({position:[niche.center,1.149+side*.319,2.857],size:[2.47,.013,.026],color:'#8e928a'});
    panels.push({position:[niche.center+side*.014,1.149,2.86+side*.005],size:[.004,.622,.004],color:'#939f9a'});
    tube([niche.center+side*1.142,1.14,2.843],.008,.128);
    for (const h of [1.08,1.20]) tube([niche.center+side*1.142,h,2.85],.006,.019,'z');
  }
  // Back-leaning cradle with a shallow folded return. Adjacent spines stay accessible.
  board([awardBay+.129,1.486,3.069],[.47,.34,.018],wood,.34);
  board([awardBay+.129,1.313,2.974],[.47,.021,.167]);
  board([awardBay+.129,1.339,2.897],[.47,.04,.015]);
  return { ...parts, timber };
}
