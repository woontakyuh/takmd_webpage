import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { MeshoptDecoder } from 'meshoptimizer';
import { Box3, DoubleSide, Line3, Matrix4, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { AMP_LOCAL } from './shelfLayout';
import { ampPlug, ampSocket, guitarHardware, inputHardware, leadCurve, leadRadius, stratAxis, stratSocket } from './guitarLead';

const lead = guitarHardware();
const amp = new Vector3(...AMP_LOCAL);
const plug = new MeshBVH(lead.plug), cable = new MeshBVH(lead.cable);
const contact = { intersectsTriangles: (a,b) => a.intersectsTriangle(b) };
const standOffset = -.006582;

// Remove image bindings only in memory so this also exercises the real
// meshopt-decoded inspection models without a browser or an image decoder.
async function loadStrat(variant) {
  const path = new URL('../../../../public/studio/lounge/stratocaster-' + variant + '.glb', import.meta.url);
  const bytes = await readFile(path);
  const length = bytes.readUInt32LE(12);
  const data = JSON.parse(bytes.subarray(20, 20+length));
  data.images = data.textures = [];
  data.extensionsRequired = data.extensionsRequired.filter(s => s !== 'EXT_texture_webp');
  for (const m of data.materials) {
    delete m.normalTexture;
    delete m.occlusionTexture;
    delete m.pbrMetallicRoughness.baseColorTexture;
    delete m.pbrMetallicRoughness.metallicRoughnessTexture;
  }
  bytes.fill(32,20,20+length);
  bytes.write(JSON.stringify(data),20);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  scene.position.set(.676*.24, .54*.24+standOffset, -1.138*.24);
  scene.rotation.x = Math.PI/2;
  scene.scale.setScalar(.24);
  scene.updateMatrixWorld(true);
  return scene;
}

for (const variant of ['room','detail-phone','detail']) test('plug seats in the ' + variant + ' Strat jack without piercing the body', async () => {
  const guitar = await loadStrat(variant);
  const mouth = new Vector3(), point = new Vector3(), meshes = [];
  const identity = new Matrix4();
  let count = 0, positiveControl = false;
  guitar.traverse(node => {
    if (!node.isMesh) return;
    meshes.push(node);
    node.material.side = DoubleSide;
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    const positions = geometry.attributes.position;
    const rim = new Set();
    for (let i=0; i<positions.count; i++) {
      point.fromBufferAttribute(positions,i).sub(stratSocket);
      if (Math.abs(point.dot(stratAxis)) > .00002 || point.length() > .0063) continue;
      const key = point.toArray().map(v => v.toFixed(5)).join(',');
      if (!rim.has(key)) {
        rim.add(key);
        mouth.add(point.add(stratSocket));
        count++;
      }
    }
    const bvh = new MeshBVH(geometry);
    assert.equal(bvh.bvhcast(plug,identity,contact),false,'plug to ' + node.name);
    assert.equal(bvh.bvhcast(cable,identity,contact),false,'cable to ' + node.name);
    positiveControl ||= bvh.bvhcast(plug,new Matrix4().makeTranslation(0,0,-.003),contact);
  });
  assert.ok(positiveControl,'a 3 mm push into the cup must register a collision');
  assert.equal(count,40);
  assert.ok(mouth.divideScalar(count).distanceTo(stratSocket)<.00002);
  const ray = new Raycaster(stratSocket.clone().addScaledVector(stratAxis,.08),stratAxis.clone().negate());
  const depth = ray.intersectObjects(meshes,false)[0].distance-.08;
  assert.ok(depth > .0078 && depth < .0085);
});

test('6.4 mm cable stays above the floor and outside the padded feet and amplifier', () => {
  const curve = leadCurve();
  const start = curve.getPoint(0), end = curve.getPoint(1);
  assert.ok(start.distanceTo(stratSocket.clone().addScaledVector(stratAxis,.074))<1e-6);
  assert.ok(end.distanceTo(ampSocket.clone().add(amp).add(new Vector3(0,0,.074)))<1e-6);
  const local = (x,y,z) => new Vector3(x,y+standOffset,z);
  const feet = [-1,1].flatMap(s => [
    [new Line3(local(s*.112,.018,-.09), local(s*.18,.018,.11)),.009],
    [new Line3(local(s*.112,.018,-.09), local(s*.052,.43,-.055)),.008],
    [new Line3(local(s*.09,.12215,-.052), local(s*.09,.12215,.044)),.012],
    [new Line3(local(s*.09,.12215,.044), local(s*.09,.15,.044)),.012],
  ]);
  const cabinet = new Box3(new Vector3(-.311,0,-.121),new Vector3(.311,.445,.155)).translate(amp);
  let floor = Infinity, stand = Infinity, ampClearance = Infinity;
  const nearest = new Vector3();
  for (const point of curve.getPoints(4096)) {
    floor = Math.min(floor,point.y-leadRadius);
    ampClearance = Math.min(ampClearance,cabinet.distanceToPoint(point)-leadRadius);
    for (const [line,r] of feet) {
      stand = Math.min(stand,line.closestPointToPoint(point,true,nearest).distanceTo(point)-r-leadRadius);
    }
  }
  console.log('Lead clearance mm', {floor:floor*1e3, stand:stand*1e3, amp:ampClearance*1e3});
  assert.ok(floor>=0 && floor<.0008 && stand>.005 && ampClearance>.01);
  assert.ok(new Box3().setFromBufferAttribute(lead.cable.attributes.position).min.y>=0);
  const panel = inputHardware(true);
  panel.computeBoundingBox();
  assert.ok(Math.abs(panel.boundingBox.max.z-ampSocket.z-.0508)<1e-6);
});

test('Normal 1 plug fits through all three rings without piercing the panel', () => {
  const pin = ampPlug(), inputs = new MeshBVH(inputHardware(false));
  const plug = new MeshBVH(pin);
  assert.equal(inputs.bvhcast(plug,new Matrix4(),contact),false);
  assert.equal(inputs.bvhcast(plug,new Matrix4().makeTranslation(.001,0,0),contact),true);
  pin.computeBoundingBox();
  assert.ok(pin.boundingBox.min.z > .13215 && pin.boundingBox.min.z < .1325);
  assert.ok(Math.abs(pin.boundingBox.max.x - ampSocket.x - .0066)<1e-6);
});
