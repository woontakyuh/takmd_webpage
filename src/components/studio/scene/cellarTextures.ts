import { SRGBColorSpace, Texture, type WebGLRenderer } from 'three';
import { atlasUrl, labelUrl } from './cellarPrint';
import { profile, type Bottle } from './cellarLayout';
import { whenMotionIdle } from './motionIdle';

function texture(prime = false) {
  // The empty fallback sampler is linear RGBA. Prime the actual sRGB mip
  // path during room warm-up, before a shelf can enter a software orbit.
  const seed = prime ? document.createElement('canvas') : undefined;
  if (seed) seed.width = seed.height = 2;
  const map = new Texture(seed);
  if (seed) map.needsUpdate = true;
  map.colorSpace = SRGBColorSpace;
  return map;
}

// Decode off the render path. Commit explicitly while idle, even when the
// rack is culled, so its first appearance in an orbit cannot trigger an upload.
export function cellarTextures(gl: WebGLRenderer, invalidate: () => void) {
  const seed = texture(true);
  const preview = texture();
  const detail = texture();
  const detailMap = { value: seed };
  const detailId = { value: -1 };
  let active = true;
  let wanted = -1;
  const pointers = new Set<number>();
  const queued = new Set<() => void>();
  const deferred = new Set<() => void>();
  function idle(work: () => void) {
    const cancel = whenMotionIdle(() => {
      queued.delete(cancel);
      if (pointers.size) deferred.add(work);
      else work();
    });
    queued.add(cancel);
  }
  function release(e: PointerEvent | FocusEvent) {
    if (e instanceof PointerEvent) pointers.delete(e.pointerId);
    else pointers.clear();
    if (pointers.size) return;
    deferred.forEach(idle);
    deferred.clear();
  }
  function press(e: PointerEvent) {
    pointers.add(e.pointerId);
  }
  function load(url: string, commit: (image: HTMLImageElement) => void, failed?: () => void) {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    image.decode().then(
      () => {
        if (active) idle(() => commit(image));
      },
      failed ?? (() => {}),
    );
  }
  function upload(map: Texture, image: HTMLImageElement) {
    map.image = image;
    map.needsUpdate = true;
    gl.initTexture(map);
    invalidate();
  }
  function section(cold: boolean) {
    const atlas = texture();
    const map = { value: seed };
    const quality = { value: 0 };
    let pending = false;
    return {
      atlas,
      map,
      quality,
      detailMap,
      detailId,
      load() {
        if (pending || quality.value === 2) return;
        pending = true;
        load(
          atlasUrl(cold),
          (image) => {
            upload(atlas, image);
            map.value = atlas;
            quality.value = 2;
          },
          () => {
            pending = false;
          },
        );
      },
    };
  }
  const spirits = section(false),
    wine = section(true);
  return {
    spirits,
    wine,
    start() {
      active = true;
      window.addEventListener('pointerdown', press, true);
      window.addEventListener('pointerup', release, true);
      window.addEventListener('pointercancel', release, true);
      window.addEventListener('blur', release);
      return () => {
        active = false;
        window.removeEventListener('pointerdown', press, true);
        window.removeEventListener('pointerup', release, true);
        window.removeEventListener('pointercancel', release, true);
        window.removeEventListener('blur', release);
        queued.forEach((cancel) => cancel());
        queued.clear();
        deferred.clear();
        for (const map of [seed, preview, spirits.atlas, wine.atlas, detail]) map.dispose();
      };
    },
    preload() {
      const run = () =>
        idle(() => {
          if (!active || (spirits.quality.value && wine.quality.value)) return;
          load('/studio/lounge/shelf.webp', (image) => {
            upload(preview, image);
            for (const rack of [spirits, wine]) {
              if (!rack.quality.value) {
                rack.map.value = preview;
                rack.quality.value = 1;
              }
            }
          });
        });
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(run);
        return () => window.cancelIdleCallback(id);
      }
      const id = window.setTimeout(run, 1200);
      return () => window.clearTimeout(id);
    },
    inspect(bottle?: Bottle) {
      wanted = bottle ? profile(bottle).index : -1;
      if (!bottle || detailId.value === wanted) return;
      const id = wanted;
      load(labelUrl(bottle), (image) => {
        if (wanted !== id || detailId.value === id) return;
        upload(detail, image);
        detailMap.value = detail;
        detailId.value = id;
      });
    },
  };
}
export type CellarPrints = ReturnType<typeof cellarTextures>['spirits'];
