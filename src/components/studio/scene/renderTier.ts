export type RenderTier = 'low' | 'mid' | 'high';

type Capabilities = {
  readonly renderer: string;
  readonly cores: number;
  readonly memory?: number;
  readonly pixels: number;
  readonly touch: boolean;
};

export function selectTier({ renderer, cores, memory, pixels, touch }: Capabilities): RenderTier {
  if (/swiftshader|llvmpipe|microsoft basic render|intel|\buhd\b|\biris\b/i.test(renderer)) return 'low';
  if (/apple (?:m\d|gpu)/i.test(renderer) && !touch) return 'high';
  if ((cores > 0 && cores <= 4) || (memory && memory <= 4)) return 'low';
  if (touch || cores <= 6 || (pixels > 5_000_000 && cores < 12)) return 'mid';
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

export function detectTier() {
  const param = new URLSearchParams(location.search).get('tier');
  const forced = param === 'low' || param === 'mid' || param === 'high';
  const renderer = forced ? '' : rendererName();
  const memory = 'deviceMemory' in navigator && typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : undefined;
  const tier: RenderTier = forced ? param : selectTier({
    renderer, cores: navigator.hardwareConcurrency, memory,
    pixels: screen.width * screen.height * devicePixelRatio ** 2,
    touch: navigator.maxTouchPoints > 0,
  });
  return { tier, forced, software: /swiftshader|llvmpipe|microsoft basic render/i.test(renderer) };
}

export function trackTier(initial: RenderTier) {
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
      const next = slow >= 2 ? (current === 'high' ? 'mid' : 'low') : (current === 'low' ? 'mid' : 'high');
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

export function tierDensity(tier: RenderTier, pixels: number, dpr: number, moving: boolean) {
  if (moving) return Math.min(dpr, tier === 'low' ? .5 : tier === 'mid' ? .625 : .75);
  if (tier === 'high') return Math.max(.75, dpr);
  if (tier === 'low') return Math.max(.75, Math.min(1, dpr));
  return Math.max(.75, Math.min(dpr, 1.15, Math.sqrt(1_400_000 / pixels)));
}
