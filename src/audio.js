// Synthesized sound: a space ambience and effects. WebAudio only, no files, so there is
// nothing to license. The AudioContext starts on the first user gesture (autoplay rules).
// Muted by default: a visitor turns sound on once and the choice is remembered.
// At most MAX_VOICES effects play at once, so busy years don't clip.
//
// Ambience: brown-noise "solar wind" through a slowly breathing low-pass, a soft pad
// whose voices swell at different rates, and an occasional distant telemetry ping,
// all through a long generated reverb.

const MAX_VOICES = 14;
const MASTER = 0.7;

export function createAudio() {
  let ctx = null;
  let master = null;
  let reverb = null; // send bus
  let brown = null;
  let muted = true;
  let voices = 0;
  let lastAmbient = 0;
  let pingTimer = null;

  try { muted = localStorage.getItem('swd-muted') !== '0'; } catch { /* storage blocked */ }

  function ensure() {
    if (ctx) return;
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      const comp = ctx.createDynamicsCompressor(); // glues many overlapping rumbles together
      comp.threshold.value = -18;
      comp.ratio.value = 3;
      master.connect(comp).connect(ctx.destination);
      brown = brownNoise(4);
      reverb = makeReverb(4.5);
      ambience();
      if (!muted) fadeTo(MASTER, 2.5);
    } catch { ctx = null; }
  }

  function fadeTo(v, s) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(v, t + s);
  }

  /** Looping brown noise: deep and soft, unlike hissy white noise. */
  function brownNoise(seconds) {
    const buf = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c);
      let last = 0;
      for (let i = 0; i < ch.length; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        ch[i] = last * 3.5;
      }
    }
    return buf;
  }

  /** Convolution reverb from a generated, exponentially decaying stereo impulse. */
  function makeReverb(seconds) {
    const len = ctx.sampleRate * seconds;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2;
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const ret = ctx.createGain();
    ret.gain.value = 0.55;
    conv.connect(ret).connect(master);
    return conv;
  }

  const lfo = (freq, depth, target) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
  };

  function ambience() {
    // Solar wind: brown noise, low-passed, slowly breathing.
    const wind = ctx.createBufferSource();
    wind.buffer = brown;
    wind.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.Q.value = 0.7;
    lfo(0.045, 220, lp.frequency);
    const wg = ctx.createGain();
    wg.gain.value = 0.12;
    lfo(0.03, 0.05, wg.gain);
    wind.connect(lp).connect(wg).connect(master);
    wg.connect(reverb);
    wind.start();

    // Pad: an open A chord (A1 E2 B2 E3 F#3), each voice swelling on its own slow cycle.
    const padLp = ctx.createBiquadFilter();
    padLp.type = 'lowpass';
    padLp.frequency.value = 900;
    lfo(0.02, 500, padLp.frequency);
    const pad = ctx.createGain();
    pad.gain.value = 0.05;
    padLp.connect(pad);
    pad.connect(master);
    pad.connect(reverb);
    [55, 82.41, 123.47, 164.81, 185].forEach((f, i) => {
      for (const detune of [-6, 6]) {
        const o = ctx.createOscillator();
        o.type = i < 2 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = 0.5;
        lfo(0.013 + i * 0.007, 0.45, g.gain);
        o.connect(g).connect(padLp);
        o.start();
      }
    });
    schedulePing();
  }

  // A distant, high telemetry blip every 7–16 s, mostly reverb.
  function schedulePing() {
    clearTimeout(pingTimer);
    pingTimer = setTimeout(() => {
      if (ctx && !muted && ctx.state === 'running') {
        const t = ctx.currentTime;
        const f = [1318.5, 1760, 1975.5, 2637][Math.floor(Math.random() * 4)];
        [0, 0.16].forEach((d, k) => {
          const o = ctx.createOscillator();
          o.frequency.value = f * (k ? 1.5 : 1);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t + d);
          g.gain.exponentialRampToValueAtTime(0.022, t + d + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
          const pan = ctx.createStereoPanner();
          pan.pan.value = Math.random() * 1.6 - 0.8;
          o.connect(g).connect(pan).connect(reverb);
          o.start(t + d);
          o.stop(t + d + 0.55);
        });
      }
      schedulePing();
    }, 7000 + Math.random() * 9000);
  }

  const unlock = () => { ensure(); if (ctx?.state === 'suspended') ctx.resume(); };
  addEventListener('pointerdown', unlock);
  addEventListener('keydown', unlock);

  /** Runs fn(t0) with a voice slot if one is free; releases it after `seconds`. */
  function voice(seconds, fn, delay = 0) {
    if (!ctx || ctx.state !== 'running' || muted || voices >= MAX_VOICES) return;
    voices++;
    fn(ctx.currentTime + delay);
    setTimeout(() => voices--, (seconds + delay) * 1000);
  }

  /** Brown noise through a moving low-pass, with an envelope, a pan and a reverb send. */
  function rumble(t0, dur, { from, to, gain, attack = 0.12, pan = 0, wet = 0.4 }) {
    const src = ctx.createBufferSource();
    src.buffer = brown;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + dur * 0.35);
    f.frequency.exponentialRampToValueAtTime(from * 0.8, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(gain * 0.5, t0 + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const send = ctx.createGain();
    send.gain.value = wet;
    src.connect(f).connect(g).connect(p).connect(master);
    p.connect(send).connect(reverb);
    src.start(t0, Math.random() * 3);
    src.stop(t0 + dur);
  }

  function tone(t0, freq, dur, gain = 0.2, type = 'sine', wet = 0.3) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const send = ctx.createGain();
    send.gain.value = wet;
    o.connect(g).connect(master);
    g.connect(send).connect(reverb);
    o.start(t0);
    o.stop(t0 + dur);
  }

  const api = {
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      if (!m) ensure();
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        fadeTo(m ? 0 : MASTER, m ? 0.4 : 2);
      }
      try { localStorage.setItem('swd-muted', m ? '1' : '0'); } catch { /* storage blocked */ }
    },
    /** A rocket lifting off: a deep rumble that swells and fades, panned by `pan`. */
    launch(gain = 0.5, pan = 0) {
      voice(1.8, (t) => {
        rumble(t, 1.8, { from: 90, to: 520, gain, attack: 0.18, pan });
        tone(t, 46, 0.9, gain * 0.35, 'sine', 0.1); // body you feel more than hear
      });
    },
    explode(delay = 0, gain = 0.5, pan = 0) {
      voice(1.4, (t) => {
        rumble(t, 1.3, { from: 900, to: 140, gain: gain * 1.3, attack: 0.01, pan, wet: 0.7 });
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(90, t);
        o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain * 0.7, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + 0.75);
      }, delay);
    },
    reveal() { voice(1.2, (t) => { tone(t, 523.25, 0.6, 0.12, 'sine', 0.6); tone(t + 0.16, 783.99, 0.9, 0.12, 'sine', 0.6); }); },
    tick() { voice(0.06, (t) => tone(t, 1400, 0.04, 0.035, 'sine', 0.1)); },
    unlock() { voice(1.4, (t) => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(t + i * 0.08, f, 0.7, 0.09, 'triangle', 0.7))); },
    miss() { voice(1, (t) => { tone(t, 392, 0.4, 0.1, 'triangle', 0.5); tone(t + 0.18, 329.63, 0.6, 0.1, 'triangle', 0.5); }); },
    /**
     * Called for every rocket that fires. Player rockets always sound; background
     * rockets are thinned out to at most one per 180 ms, play quietly and are panned
     * randomly, so busy years become a wide, soft roar.
     */
    rocket({ kind, fail, failAt, duration }) {
      const player = kind === 1;
      if (!player) {
        const now = performance.now();
        if (now - lastAmbient < 180) return;
        lastAmbient = now;
      }
      const pan = player ? 0 : Math.random() * 1.4 - 0.7;
      api.launch(player ? 0.5 : 0.16, pan);
      if (fail) api.explode(failAt * duration, player ? 0.5 : 0.16, pan);
    },
  };
  return api;
}
