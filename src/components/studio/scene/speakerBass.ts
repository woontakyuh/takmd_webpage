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
    return analyser;
  });
  const binHz = context.sampleRate / channels[0].fftSize;
  const first = Math.ceil(30 / binHz);
  const bins = new Float32Array(Math.round(150 / binHz) + 1);
  return (channel: number) => {
    channels[channel].getFloatFrequencyData(bins);
    // Sum linear power, not decibels. Only copy the bottom of the spectrum.
    let power = 0;
    for (let i = first; i < bins.length; i++) power += 10 ** (bins[i] / 10);
    return Math.min(.0008, Math.sqrt(power) * .008);
  };
}

export function followBass(previous: number, sample: number, seconds: number) {
  const tau = sample > previous ? .018 : .16;
  return sample + (previous - sample) * Math.exp(-seconds / tau);
}
