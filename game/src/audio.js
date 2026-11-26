// Sound, all synthesised with Web Audio (no sound files): a flat-four engine from detuned
// sawtooth and square oscillators through a low-pass that opens with rpm, propeller thrum,
// wind that rises with airspeed, a stall horn, a chime for each ring, crate and touchdown
// thumps, tyre chirps and the crash. It starts on the first key or click, as browsers require.

export function createAudio() {
  let context = null;
  let master = null;
  let engine = null;
  let wind = null;
  let horn = null;
  let muted = false;

  function noiseBuffer(ctx, seconds) {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.04;
      data[i] = last * 6;
    }
    return buffer;
  }

  function start() {
    if (context) { if (context.state === 'suspended') context.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    context = new Ctx();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(context.destination);

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    filter.Q.value = 2;
    const engineGain = context.createGain();
    engineGain.gain.value = 0;
    filter.connect(engineGain).connect(master);
    const oscillators = [
      ['sawtooth', 1, 0.5], ['sawtooth', 1.007, 0.4], ['square', 0.5, 0.35], ['triangle', 2, 0.2],
    ].map(([type, ratio, level]) => {
      const osc = context.createOscillator();
      osc.type = type;
      const gain = context.createGain();
      gain.gain.value = level;
      osc.connect(gain).connect(filter);
      osc.start();
      return { osc, ratio };
    });
    const thrum = context.createOscillator();
    thrum.type = 'sine';
    const thrumGain = context.createGain();
    thrumGain.gain.value = 0.0;
    thrum.connect(thrumGain).connect(master);
    thrum.start();
    engine = { filter, engineGain, oscillators, thrum, thrumGain };

    const source = context.createBufferSource();
    source.buffer = noiseBuffer(context, 3);
    source.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.6;
    const windGain = context.createGain();
    windGain.gain.value = 0;
    source.connect(windFilter).connect(windGain).connect(master);
    source.start();
    wind = { windFilter, windGain };

    const hornOsc = context.createOscillator();
    hornOsc.type = 'square';
    hornOsc.frequency.value = 520;
    const hornGain = context.createGain();
    hornGain.gain.value = 0;
    hornOsc.connect(hornGain).connect(master);
    hornOsc.start();
    horn = { hornGain };
  }

  /** Follow the aircraft: rpm, airspeed (m/s) and whether the stall horn should sound. */
  function update(rpm, airspeed, stalled, active) {
    if (!context) return;
    const t = context.currentTime;
    const base = 22 + (rpm / 2700) * 88;
    for (const o of engine.oscillators) o.osc.frequency.setTargetAtTime(base * o.ratio, t, 0.08);
    engine.thrum.frequency.setTargetAtTime(base * 0.5, t, 0.08);
    engine.filter.frequency.setTargetAtTime(220 + rpm * 0.55, t, 0.1);
    engine.engineGain.gain.setTargetAtTime(active ? Math.min(0.5, rpm / 2600 * 0.45 + (rpm > 100 ? 0.05 : 0)) : 0, t, 0.15);
    engine.thrumGain.gain.setTargetAtTime(active ? Math.min(0.25, rpm / 2600 * 0.2) : 0, t, 0.15);
    wind.windGain.gain.setTargetAtTime(active ? Math.min(0.5, (airspeed / 80) ** 2 * 0.5) : 0, t, 0.2);
    wind.windFilter.frequency.setTargetAtTime(300 + airspeed * 14, t, 0.2);
    horn.hornGain.gain.setTargetAtTime(active && stalled && Math.floor(t * 4) % 2 === 0 ? 0.12 : 0, t, 0.02);
  }

  function blip(frequency, duration, type = 'sine', level = 0.25, delay = 0) {
    if (!context) return;
    const t = context.currentTime + delay;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  function burst(duration, level, frequency) {
    if (!context) return;
    const t = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(context, duration);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t);
  }

  return {
    start,
    update,
    chime() { blip(784, 0.35, 'sine', 0.3); blip(1175, 0.45, 'sine', 0.25, 0.09); blip(1568, 0.5, 'sine', 0.2, 0.18); },
    touchdown(hard) { burst(hard ? 0.5 : 0.2, hard ? 0.9 : 0.4, hard ? 500 : 2200); blip(hard ? 90 : 1400, 0.12, 'triangle', 0.15); },
    crash() { burst(1.8, 1.2, 700); blip(60, 1.2, 'sawtooth', 0.4); },
    drop() { blip(220, 0.2, 'triangle', 0.25); blip(160, 0.3, 'triangle', 0.2, 0.08); },
    click() { blip(1200, 0.05, 'square', 0.08); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
  };
}
