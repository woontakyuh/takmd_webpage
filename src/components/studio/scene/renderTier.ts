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

export function detectTier() {
  const param = new URLSearchParams(location.search).get('tier');
  const forced = param === 'low' || param === 'mid' || param === 'high';
  let renderer = '';
  if (!forced) {
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2', { powerPreference: 'high-performance' });
    const info = context?.getExtension('WEBGL_debug_renderer_info');
    if (context && info) renderer = String(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  }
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
  let warmup = true;
  let fast = 0, slow = 0, elapsed = 0;
  const times: number[] = [];
  return (ms: number, moving: boolean) => {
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
      current = slow >= 2 ? (current === 'high' ? 'mid' : 'low') : (current === 'low' ? 'mid' : 'high');
      slow = fast = 0;
    }
    warmup = false;
    times.length = 0;
    elapsed = 0;
    return current;
  };
}

export function tierDensity(tier: RenderTier, pixels: number, dpr: number, moving: boolean) {
  if (tier === 'high') return dpr;
  const budget = tier === 'low' ? (moving ? 96_000 : Infinity) : (moving ? 620_000 : 1_400_000);
  return Math.min(dpr, tier === 'low' ? 1 : 1.15, Math.sqrt(budget / pixels));
}
