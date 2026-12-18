export type RenderTier = 'low' | 'mid' | 'high';

type Capabilities = {
  readonly renderer: string;
  readonly cores: number;
  readonly memory?: number;
  readonly pixels: number;
  readonly touch: boolean;
  readonly platform?: string;
  readonly userAgent?: string;
};

const SOFTWARE = /swiftshader|llvmpipe|softpipe|microsoft basic render|software rasterizer|\bwarp\b/i;
const INTEL = /intel|\buhd\b|\biris\b/i;
// Graphics built into the processor, named by Direct3D. Discrete Arc and Radeon RX cards keep their tier.
const INTEGRATED = /\b(?:u?hd|iris(?:\(r\))?(?: xe| plus| pro)?) graphics\b|\bradeon(?:\(tm\))?(?: vega \d+| \d+m)? graphics\b/i;

function appleGraphics({ renderer, platform = '', userAgent = '', touch }: Capabilities) {
  if (SOFTWARE.test(renderer) || INTEL.test(renderer)) return false;
  if (/\bapple (?:[am]\d|gpu|metal)/i.test(renderer)) return true;
  // WebKit may mask the GPU, and iPadOS can present itself as a desktop Mac.
  return /iPhone|iPad|iPod/i.test(platform + ' ' + userAgent)
    || (touch && /MacIntel|Macintosh/i.test(platform + ' ' + userAgent))
    || /Mac.*arm/i.test(platform);
}

export function selectTier(device: Capabilities): RenderTier {
  const { renderer, cores, memory, pixels, touch } = device;
  if (SOFTWARE.test(renderer)) return 'low';
  if (appleGraphics(device)) return 'high';
  // The medium tier costs nearly as much as the high one, and leaving it later translates a second set of shaders.
  if (/direct3d/i.test(renderer) && INTEGRATED.test(renderer)) return 'low';
  if (INTEL.test(renderer) || (memory && memory <= 4) || touch || cores <= 6 || (pixels > 5_000_000 && cores < 12)) return 'mid';
  return 'high';
}

let cachedRenderer: string | undefined;

function rendererName() {
  if (cachedRenderer !== undefined) return cachedRenderer;
  const options: WebGLContextAttributes = { powerPreference: 'high-performance' };
  let context: WebGL2RenderingContext | null = null;
  if (typeof OffscreenCanvas === 'function') {
    try {
      context = new OffscreenCanvas(1, 1).getContext('webgl2', options);
    } catch {
      context = null;
    }
  }
  context ??= document.createElement('canvas').getContext('webgl2', options);
  const info = context?.getExtension('WEBGL_debug_renderer_info');
  cachedRenderer = context && info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  return cachedRenderer;
}

export function detectTier(): {
  tier: RenderTier; forced: boolean; software: boolean; minimum: 'low' | 'mid';
} {
  const param = new URLSearchParams(location.search).get('tier');
  const forced = param === 'low' || param === 'mid' || param === 'high';
  if (forced) return { tier: param, forced, software: false, minimum: 'low' };
  const renderer = rendererName();
  const memory = 'deviceMemory' in navigator && typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : undefined;
  const device = {
    renderer, cores: navigator.hardwareConcurrency, memory,
    pixels: screen.width * screen.height * devicePixelRatio ** 2,
    touch: navigator.maxTouchPoints > 0, platform: navigator.platform, userAgent: navigator.userAgent,
  };
  const minimum = appleGraphics(device) ? 'mid' : 'low';
  return { tier: selectTier(device), forced, software: SOFTWARE.test(renderer), minimum };
}

export function trackTier(initial: RenderTier, minimum: 'low' | 'mid' = 'low') {
  let current = initial;
  let pending: RenderTier | undefined;
  let warmup = true;
  let fast = 0, slow = 0, elapsed = 0;
  const times: number[] = [];
  return (ms: number, moving: boolean, busy = false) => {
    if (pending) {
      if (!busy) {
        current = pending;
        pending = undefined;
      }
      return current;
    }
    if ((!warmup && !moving) || ms <= 0) return current;
    elapsed += ms;
    times.push(ms);
    if (elapsed < (warmup ? 2500 : 1250) || times.length < 12) return current;
    times.sort((a, b) => a - b);
    const p90 = times[Math.ceil(times.length * .9) - 1];
    const over = p90 > 33;
    slow = over ? slow + (warmup && p90 > 50 ? 2 : 1) : 0;
    fast = p90 < 18 && !warmup ? fast + 1 : 0;
    if (slow >= 2 || fast >= 5) {
      const next = slow >= 2 ? (current === 'high' ? 'mid' : minimum) : (current === 'low' ? 'mid' : 'high');
      if (busy && next !== current) pending = next;
      else current = next;
      slow = fast = 0;
    }
    warmup = false;
    times.length = 0;
    elapsed = 0;
    return current;
  };
}

export function tierDensity(tier: RenderTier, _pixels: number, dpr: number, moving: boolean) {
  // Keep low-density software canvases at 1x, then ramp up to full Retina resolution.
  const resting = tier === 'low'
    ? Math.max(1, Math.min(2, 1 + (dpr - 1.25) / .75))
    : Math.max(1, Math.min(2, dpr));
  return moving ? Math.min(resting, tier === 'high' ? 1.5 : tier === 'mid' ? 1.375 : 1.25) : resting;
}

// Three floors each backing dimension. Round the ratio up enough for both axes on odd phone sizes.
export function bufferDensity(width: number, height: number, density: number) {
  if (width <= 0 || height <= 0) return density;
  if (Number.isInteger(width * density) && Number.isInteger(height * density)) return density;
  const ratio = Math.max(Math.ceil(width * density) / width, Math.ceil(height * density) / height);
  return Math.min(2, ratio + Number.EPSILON);
}
