export const dials = {
  bass: { label: 'Bass', min: -10, max: 10, x: -46 },
  treble: { label: 'Treble', min: -10, max: 10, x: -8 },
  balance: { label: 'Balance', min: -100, max: 100, x: 30 },
  volume: { label: 'Volume', min: 0, max: 90, x: 85 },
};
export type Dial = keyof typeof dials;
export const dialNames = Object.keys(dials) as Dial[];
export const defaults = { bass: 0, treble: 0, balance: 0, volume: 32, loudness: false };
export type Settings = typeof defaults;
export const storageKey = 'office.fisher.v1';

export function clampDial(name: Dial, value: number) {
  const { min, max } = dials[name];
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function readSettings(): Settings {
  const settings = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    for (const key of dialNames) {
      if (Number.isFinite(saved[key])) settings[key] = clampDial(key, saved[key]);
    }
    settings.loudness = saved.loudness === true;
  } catch { return settings; }
  return settings;
}

export function dialText(name: Dial, value: number) {
  if (name === 'volume') return Math.round(value / 90 * 100) + '%';
  if (name === 'balance') return value === 0 ? 'Center' : (value < 0 ? 'L ' : 'R ') + Math.abs(value) + '%';
  return (value > 0 ? '+' : '') + value + ' dB';
}

export function dialAngle(name: Dial, value: number) {
  const { min, max } = dials[name];
  return (0.5 - (value - min) / (max - min)) * 4.3;
}

export function receiverGraph(context: AudioContext, audio: HTMLAudioElement, envelope: GainNode, volume: GainNode) {
  const bass = context.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 100;
  const treble = context.createBiquadFilter();
  treble.type = 'highshelf';
  treble.frequency.value = 10000;
  const balance = context.createStereoPanner();
  context.createMediaElementSource(audio).connect(envelope).connect(bass).connect(treble)
    .connect(balance).connect(volume).connect(context.destination);

  const targets = new Map<AudioParam, number>();
  return (settings: Settings, initial = false) => {
    const boost = settings.loudness ? Math.max(0, 1 - settings.volume / 65) : 0;
    const set = (param: AudioParam, target: number) => {
      if (!initial && targets.get(param) === target) return;
      targets.set(param, target);
      if (initial) param.value = target;
      else param.setTargetAtTime(target, context.currentTime, .012);
    };
    set(bass.gain, settings.bass + boost * 6);
    set(treble.gain, settings.treble + boost * 3);
    set(balance.pan, settings.balance / 100);
    set(volume.gain, settings.volume / 90);
  };
}
