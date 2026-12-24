export type SpeakerBands = { bass: number; treble: number };

// Only a side tap on the Fisher's final gain. Nothing feeds back into the output.
export function speakerBass(output: GainNode) {
  const context = output.context;
  const split = context.createChannelSplitter(2);
  output.connect(split);
  const channels = [0, 1].map(index => {
    const analyser = context.createAnalyser();
    analyser.fftSize = context.sampleRate > 64000 ? 4096 : 2048;
    analyser.smoothingTimeConstant = 0;
    split.connect(analyser, index);
    return { analyser, bands: { bass: 0, treble: 0 } };
  });
  const binHz = context.sampleRate / channels[0].analyser.fftSize;
  const first = Math.ceil(30 / binHz), last = Math.floor(150 / binHz);
  const high = Math.ceil(3500 / binHz);
  const bins = new Float32Array(Math.min(channels[0].analyser.fftSize / 2, Math.floor(8000 / binHz) + 1));
  return (channel: number) => {
    const { analyser, bands } = channels[channel];
    analyser.getFloatFrequencyData(bins);
    // Sum linear power before compressing the visual response. Both bands
    // come from one FFT. Keep actual silence at zero and retain headroom.
    let bass = 0, treble = 0;
    for (let i = first; i <= last; i++) bass += 10 ** (bins[i] / 10);
    for (let i = high; i < bins.length; i++) treble += 10 ** (bins[i] / 10);
    bands.bass = 1 - Math.exp(-95 * Math.sqrt(bass));
    bands.treble = 1 - Math.exp(-140 * Math.sqrt(treble));
    return bands;
  };
}

export function followBass(previous: number, sample: number, seconds: number) {
  const tau = sample > previous ? .018 : .16;
  return sample + (previous - sample) * Math.exp(-seconds / tau);
}
