import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, MeshStandardMaterial, Texture } from 'three';
import { eamesFinish } from './EamesLounge';
import { chocolate, leatherRim } from './sofaFinish';

for (const ottoman of [false, true]) {
  test((ottoman ? 'ottoman' : 'lounge') + ' uses leather and walnut without mutating shared GLB materials', () => {
    const fabric = new MeshStandardMaterial({ name: 'Warm beige woven fabric' });
    const oak = new MeshStandardMaterial({ name: 'Pale oak veneer', map: new Texture() });
    const metal = new MeshStandardMaterial({ name: 'Polished aluminium' });
    const finish = eamesFinish(ottoman);
    const [pad, shell, leg] = [fabric, oak, metal].map(source => {
      const mesh = new Mesh(undefined, source);
      const geometry = mesh.geometry;
      finish.apply(mesh);
      assert.equal(mesh.geometry, geometry);
      geometry.dispose();
      return mesh.material;
    });
    assert.equal(leg, metal);
    assert.notEqual(shell, oak);
    assert.equal(shell.map, oak.map);
    assert.equal(shell.color.getHexString(), '765f59');
    assert.equal(pad, finish.cushion);
    assert.equal('#' + pad.color.getHexString(), chocolate.color);
    assert.equal(pad.onBeforeCompile, leatherRim);
    assert.ok(pad.map && pad.normalMap);
    assert.equal(fabric.map, null);
    assert.equal(oak.color.getHex(), 0xffffff);
    finish.dispose();
    oak.map?.dispose();
    for (const material of [fabric, oak, metal]) material.dispose();
  });
}
