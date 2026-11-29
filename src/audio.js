// Synthesized sound effects and an ambient drone. WebAudio only, no files.
// The AudioContext starts on the first user gesture (browser autoplay rules).
// Muted by default: a visitor turns sound on once and the choice is remembered.
// At most MAX_VOICES sounds play at once, so busy years don't clip.

const MAX_VOICES = 12;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = true;
  let voices = 0;
  let lastAmbient = 0;

  try { muted = localStorage.getItem('swd-muted') !== '0'; } catch { /* storage blocked */ }

  function ensure() {
    if (ctx) return ctx.state === 'running';
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.6;
      master.connect(ctx.destination);
      // One second of white noise, reused by every noise-based sound.
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const ch = noise.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      drone();
    } catch { ctx = null; }
    return false;
  }
  // Two detuned low sines through a slowly breathing low-pass: a quiet space hum.
  function drone() {
    const g = ctx.createGain();
    g.gain.value = 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(lp.frequency);
    for (const [f, type] of [[55, 'sine'], [82.6, 'sine'], [110.3, 'triangle']]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(lp);
      o.start();
    }
    lfo.start();
    lp.connect(g).connect(master);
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

  function noiseBurst(t0, dur, { from, to, gain, type = 'bandpass', q = 1 }) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t0);
    f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  function tone(t0, freq, dur, gain = 0.2, type = 'sine') {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(master);
    o.start(t0);
    o.stop(t0 + dur);
  }

  const api = {
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.6;
      try { localStorage.setItem('swd-muted', m ? '1' : '0'); } catch { /* storage blocked */ }
    },
    /** Rising whoosh. `gain` lets background rockets play quieter than the player's. */
    launch(gain = 0.35) { voice(0.6, (t) => noiseBurst(t, 0.6, { from: 300, to: 2400, gain, q: 0.8 })); },
    explode(delay = 0, gain = 0.5) {
      voice(0.55, (t) => {
        noiseBurst(t, 0.5, { from: 1200, to: 80, gain, type: 'lowpass', q: 0.5 });
        tone(t, 70, 0.4, gain * 0.6, 'triangle');
      }, delay);
    },
    reveal() { voice(0.7, (t) => { tone(t, 523, 0.35, 0.18); tone(t + 0.18, 784, 0.5, 0.18); }); },
    tick() { voice(0.06, (t) => tone(t, 1400, 0.05, 0.05, 'square')); },
    unlock() { voice(0.9, (t) => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.09, f, 0.3, 0.15, 'triangle'))); },
    miss() { voice(0.6, (t) => { tone(t, 392, 0.25, 0.15, 'triangle'); tone(t + 0.2, 330, 0.35, 0.15, 'triangle'); }); },
    /**
     * Called for every rocket that fires. Player rockets always sound; background
     * rockets are thinned out to at most one whoosh per 150 ms and play quietly.
     */
    rocket({ kind, fail, failAt, duration }) {
      const player = kind === 1;
      if (!player) {
        const now = performance.now();
        if (now - lastAmbient < 150) return;
        lastAmbient = now;
      }
      api.launch(player ? 0.35 : 0.08);
      if (fail) api.explode(failAt * duration, player ? 0.5 : 0.12);
    },
  };
  return api;
}
