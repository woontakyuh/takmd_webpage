export function observeScene() {
  const roots = new Set();
  let id = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), inject: () => ++id,
    onCommitFiberRoot: (_, root) => roots.add(root), onCommitFiberUnmount() {}, checkDCE() {},
  };
  window.office = () => {
    function visit(fiber) {
      if (!fiber) return;
      const state = fiber.memoizedProps?.value?.getState?.();
      if (state?.gl && state.scene && state.camera) return state;
      return visit(fiber.child) || visit(fiber.sibling);
    }
    for (const root of roots) {
      const state = visit(root.current);
      if (state) return state;
    }
  };
  window.taps = [];
  addEventListener('pointerdown', event => {
    if (event.isTrusted && event.target instanceof HTMLCanvasElement) {
      window.taps.push({ type: event.pointerType, x: event.clientX, y: event.clientY });
    }
  }, true);

  window.openingSight = subject => {
    const { scene, camera, raycaster, controls } = window.office();
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const ray = new raycaster.constructor();
    ray.camera = camera;
    const near = [], lamps = [], table = [];
    // The foreground edge extends beyond the 1.6 m near check at the door.
    if (subject === 'Front' || subject === 'Entry') {
      scene.getObjectByName('Noguchi coffee table')?.traverseVisible(m => { if (m.isMesh) table.push(m); });
    }
    scene.traverseVisible(mesh => {
      if (mesh.name === 'Linen floor lamp') {
        mesh.traverse(child => { if (child.isMesh) lamps.push(child); });
      }
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!materials.some(m => m.visible && m.colorWrite && m.opacity >= .2)) return;
      for (let node = mesh; node; node = node.parent) if (node.name === 'Banpo diorama') return;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      if (!mesh.isInstancedMesh && mesh.geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)
        .distanceToPoint(camera.position) > 1.6) return;
      near.push(mesh);
    });
    const blocked = new Set();
    const visibleLamps = lamps.filter(m => m.visible && m.material.opacity >= .2);
    let samples = 0;
    for (let x = 0; x <= 32; x++) for (let y = 0; y <= 24; y++) {
      ray.setFromCamera({ x: x / 16 - 1, y: y / 12 - 1 }, camera);
      samples++;
      const hits = [];
      ray.far = 1.6;
      for (const mesh of near) {
        if (mesh.userData.staticMerge === 'merged') mesh.constructor.prototype.raycast.call(mesh, ray, hits);
        else mesh.raycast(ray, hits);
      }
      for (const hit of hits) {
        let owner = hit.object;
        while (!owner.name && owner.parent) owner = owner.parent;
        blocked.add(owner.name || hit.object.type);
      }
      // A distant lamp beside the window belongs in the room view. Only near obstructions count.
      if (ray.intersectObjects(visibleLamps, false).length) blocked.add('Linen floor lamp');
      ray.far = Infinity;
      if (ray.intersectObjects(table, false).length) blocked.add('Noguchi coffee table');
    }
    return { subject, eye: camera.position.toArray(), target: controls.target.toArray(), fov: camera.getEffectiveFOV(),
      samples, lamps: lamps.length, blocked: [...blocked] };
  };
  window.deskSight = (viewpoint = [0, 1.20, -2.59]) => {
    const { scene, camera, raycaster } = window.office();
    scene.updateMatrixWorld(true);
    const screen = scene.getObjectByName('Wall TV screen');
    screen.geometry.computeBoundingBox();
    const { min, max } = screen.geometry.boundingBox;
    const eye = camera.position.clone().fromArray(viewpoint);
    const ray = new raycaster.constructor();
    ray.camera = camera;
    const blockers = [];
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh === screen) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (materials.some(m => m.visible && m.colorWrite && m.opacity >= .2)) blockers.push(mesh);
    });
    const blocked = [];
    for (let i = 0; i <= 100; i++) {
      const point = screen.localToWorld(min.clone().setX(min.x + (max.x-min.x)*i/100));
      const delta = point.clone().sub(eye);
      ray.far = delta.length() - .005;
      ray.set(eye, delta.normalize());
      const hits = [];
      for (const mesh of blockers) {
        if (mesh.userData.staticMerge === 'merged') mesh.constructor.prototype.raycast.call(mesh, ray, hits);
        else mesh.raycast(ray, hits);
      }
      if (hits.length) blocked.push([i, hits[0].object.name || hits[0].object.parent.name]);
    }
    const bar = scene.getObjectByName('dark-grey aluminium cylindrical lamp head');
    const top = bar.localToWorld(eye.clone().set(.018, 0, 0));
    const bottom = screen.localToWorld(min.clone().setX(0));
    const atBar = eye.clone().lerp(bottom, (top.z-eye.z)/(bottom.z-eye.z));
    const display = scene.getObjectByName('Desk monitor screen').getWorldPosition(eye.clone());
    const seat = scene.getObjectByName('Desk chair').getWorldPosition(eye.clone());
    const centerError = Math.max(Math.abs(display.x-seat.x), Math.abs(display.x-bottom.x), Math.abs(display.x-top.x));
    return { subject: 'TV lower edge from seated desk', eye: eye.toArray(), samples: 101, blocked,
      display: display.toArray(), barTop: top.toArray(), tvBottom: bottom.toArray(), clearance: atBar.y-top.y, centerError };
  };
  window.officeSight = (subject, instance) => {
    const { scene, camera, raycaster } = window.office();
    const node = scene.getObjectByName(subject);
    if (!node) throw new Error('Missing target ' + subject);
    const meshes = [], targets = new Set();
    const points = [];
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    // PhoneMerge batches switch primitives and leaves their original pick geometry in place.
    const traverse = subject.endsWith('wall switch') ? 'traverse' : 'traverseVisible';
    node[traverse](child => {
      if (!child.isMesh) return;
      targets.add(child);
      child.geometry.computeBoundingBox();
      const box = child.geometry.boundingBox;
      const matrix = child.matrixWorld.clone();
      if (instance !== undefined) {
        child.getMatrixAt(instance, matrix);
        matrix.premultiply(child.matrixWorld);
      }
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) points.push(camera.position.clone().set(x, y, z).applyMatrix4(matrix).project(camera));
      }
    });
    scene.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (targets.has(mesh)) return;
      if (materials.some(m => m.visible && m.colorWrite && m.opacity >= .2)) meshes.push(mesh);
    });
    meshes.push(...targets);
    const box = axis => {
      if (subject === 'Window glass' || subject === 'Desk window glass') return [-1, 1];
      const values = points.map(p => p[axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    const [left, right] = box('x'), [bottom, top] = box('y');
    const rays = new raycaster.constructor();
    rays.camera = camera;
    const blocked = new Set();
    let samples = 0;
    for (const u of [.12, .5, .88]) for (const v of [.12, .5, .88]) {
      rays.setFromCamera({ x: left + (right - left) * u, y: bottom + (top - bottom) * v }, camera);
      const hits = [];
      for (const mesh of meshes) {
        // Merged render batches opt out of pointer hits. They still occlude the view.
        if (mesh.userData.staticMerge === 'merged') mesh.constructor.prototype.raycast.call(mesh, rays, hits);
        else mesh.raycast(rays, hits);
      }
      hits.sort((a, b) => a.distance - b.distance);
      const target = hits.find(h => targets.has(h.object) && (instance === undefined || h.instanceId === instance));
      if (!target) continue;
      samples++;
      for (const hit of hits) {
        if (hit.distance >= target.distance - .0001) break;
        let owner = hit.object;
        while (!owner.name && owner.parent) owner = owner.parent;
        blocked.add(owner.name || hit.object.type);
      }
    }
    return { subject, instance, samples, blocked: [...blocked],
      rect: [(1 + left) * innerWidth / 2, (1 - top) * innerHeight / 2, (1 + right) * innerWidth / 2, (1 - bottom) * innerHeight / 2] };
  };
}
