import { localZone, officeLight } from './localTime';

const retryKey = 'office:recovering';
type OfficeTab = { readonly sessionStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> };

// A new document clears failed module imports and the renderer's rejected loader cache.
// Never reload automatically if the browser blocks per-tab storage.
export function claimOfficeRetry(tab: OfficeTab): boolean {
  try {
    if (tab.sessionStorage.getItem(retryKey)) return false;
    tab.sessionStorage.setItem(retryKey, '1');
    return true;
  } catch (error) {
    if (error instanceof DOMException) return false;
    throw error;
  }
}

export function clearOfficeRetry(tab: OfficeTab) {
  try {
    tab.sessionStorage.removeItem(retryKey);
  } catch (error) {
    if (!(error instanceof DOMException)) throw error;
  }
}

export function posterUrls(night: boolean) {
  const light = night ? 'night' : 'day';
  return {
    mobile: `/studio/academic-office-loading-mobile-${light}.webp`,
    desktop: `/studio/academic-office-loading-desktop-${light}.webp`,
  };
}

export function setOfficePoster(picture: HTMLPictureElement, night: boolean) {
  const source = picture.querySelector('source');
  const image = picture.querySelector('img');
  if (!source || !image) return;
  if (!image.hasAttribute('elementtiming')) image.setAttribute('elementtiming', 'office-poster');
  const urls = posterUrls(night);
  if (source.srcset !== urls.mobile) source.srcset = urls.mobile;
  if (image.getAttribute('src') !== urls.desktop) image.src = urls.desktop;
}

export function officeGesture(start: Pick<PointerEvent, 'clientX' | 'clientY'>, move: Pick<PointerEvent, 'clientX' | 'clientY'>) {
  return Math.hypot(move.clientX - start.clientX, move.clientY - start.clientY) >= 6;
}

function localNight() {
  return officeLight(new Date(), localZone(), 'local').sun.daylight < .35;
}

// Give the decoded poster a compositor frame before creating a WebGL context.
// Imports and texture requests run concurrently. Missing artwork cannot block the scene.
function posterPaint() {
  const image = document.querySelector<HTMLImageElement>('.office-poster-academic img');
  if (!image?.src || document.hidden) return;
  const root = document.documentElement;
  return new Promise<void>(resolve => {
    let observer: PerformanceObserver | undefined;
    const finish = () => {
      window.clearTimeout(deadline);
      observer?.disconnect();
      root.dataset.officePainted = 'true';
      resolve();
    };
    const deadline = window.setTimeout(finish, 450);
    if (window.PerformanceObserver?.supportedEntryTypes.includes('element')) {
      observer = new PerformanceObserver(list => {
        if (list.getEntries().some(entry => 'element' in entry && entry.element === image)) finish();
      });
      observer.observe({ type: 'element', buffered: true });
    } else image.decode().then(() => requestAnimationFrame(() => requestAnimationFrame(finish)), finish);
  });
}

async function loadScene() {
  const paint = posterPaint();
  try {
    const module = await import('./StudioScene');
    module.prepareOffice(window.matchMedia('(max-width: 759px), (pointer: coarse)').matches, localNight());
    await paint;
    return { default: module.StudioScene };
  } catch (error) {
    return { error };
  }
}
let pendingScene: ReturnType<typeof loadScene> | undefined;
export async function officeScene() {
  const result = await (pendingScene ??= loadScene());
  if ('error' in result) throw result.error;
  return result;
}

// This runs before React hydrates. Only the scene surface receives loading gestures.
export function bootOffice() {
  const poster = document.querySelector<HTMLElement>('.office-poster-academic');
  const picture = poster?.querySelector('picture');
  if (!poster || !picture || poster.dataset.ready === 'true') return;
  setOfficePoster(picture, localNight());
  pendingScene ??= loadScene();
  const pointers = new Map<number, PointerEvent>();
  const stop = new AbortController();
  const options = { signal: stop.signal };
  let timer = 0;
  function signalIntent() {
    document.documentElement.dataset.officeLoading = 'true';
    window.clearTimeout(timer);
    timer = window.setTimeout(() => delete document.documentElement.dataset.officeLoading, 1400);
    window.dispatchEvent(new Event('office:invalidate'));
  }
  poster.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target instanceof HTMLButtonElement) return;
    poster.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
  }, options);
  poster.addEventListener('pointermove', event => {
    const start = pointers.get(event.pointerId);
    if (!start || !officeGesture(start, event)) return;
    pointers.delete(event.pointerId);
    signalIntent();
  }, options);
  poster.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId), options);
  poster.addEventListener('wheel', event => {
    if (event.ctrlKey && event.deltaY) signalIntent();
  }, options);
  window.addEventListener('office:revealed', () => {
    stop.abort();
    window.clearTimeout(timer);
    delete document.documentElement.dataset.officeLoading;
  }, { once: true });
}
