/**
 * Block Down sound effects: a working space dock. Magnetic clamps, thrusters, hull impacts, hydraulic
 * docking clamps and ship computers, all synthesized live with Web Audio (no audio files to load).
 * Every sound goes through one master bus with a compressor, so overlapping sounds stay even.
 */

export type SoundTheme = 'space' | 'green';

let audioCtx: AudioContext | null = null;
let master: AudioNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let isMuted = false;
let soundTheme: SoundTheme = 'space';

const MUTE_KEY = 'block_down_muted';

if (typeof window !== 'undefined') {
  try {
    isMuted = localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    // storage can be blocked in the Reddit iframe; sound stays on
  }
}

export const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      // @ts-expect-error webkitAudioContext is a legacy Safari feature
      window.webkitAudioContext;
    if (AudioContextClass) audioCtx = new AudioContextClass();
  }
  return audioCtx;
};

export const getMuted = (): boolean => isMuted;

export const getSoundTheme = (): SoundTheme => soundTheme;

export const setSoundTheme = (theme: SoundTheme) => {
  soundTheme = theme;
};

export const setMuted = (muted: boolean) => {
  isMuted = muted;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // storage can be blocked in the Reddit iframe
    }
  }
};

/** The context and the master bus input, or null when muted or audio isn't available. */
const bus = (): { ctx: AudioContext; out: AudioNode; t: number } | null => {
  if (isMuted) return null;
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === 'suspended') void ctx.resume();
  if (!master) {
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    gain.connect(comp);
    comp.connect(ctx.destination);
    master = gain;
  }
  return { ctx, out: master, t: ctx.currentTime };
};

/** One second of white noise, made once: the raw material for hiss, whoosh and static. */
const getNoise = (ctx: AudioContext): AudioBuffer => {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
};

/** Quick attack, exponential decay. */
const envelope = (gain: AudioParam, t: number, peak: number, attack: number, decay: number) => {
  gain.setValueAtTime(0.0001, t);
  gain.linearRampToValueAtTime(peak, t + attack);
  gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
};

type ToneOpts = {
  type: OscillatorType;
  freq: number;
  /** Glide to this frequency over the sound. */
  to?: number;
  at: number;
  dur: number;
  peak: number;
  attack?: number;
  /** Lowpass cutoff, to take the edge off square and sawtooth waves. */
  lowpass?: number;
};

const tone = (ctx: AudioContext, out: AudioNode, o: ToneOpts) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.freq, o.at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  envelope(gain.gain, o.at, o.peak, o.attack ?? 0.004, o.dur);
  let node: AudioNode = osc;
  if (o.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lowpass;
    osc.connect(f);
    node = f;
  }
  node.connect(gain);
  gain.connect(out);
  osc.start(o.at);
  osc.stop(o.at + (o.attack ?? 0.004) + o.dur + 0.05);
};

type NoiseOpts = {
  filter: BiquadFilterType;
  freq: number;
  /** Sweep the filter to this frequency over the sound. */
  to?: number;
  q?: number;
  at: number;
  dur: number;
  peak: number;
  attack?: number;
};

const noise = (ctx: AudioContext, out: AudioNode, o: NoiseOpts) => {
  const src = ctx.createBufferSource();
  src.buffer = getNoise(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.freq, o.at);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  f.Q.value = o.q ?? 0.7;
  const gain = ctx.createGain();
  envelope(gain.gain, o.at, o.peak, o.attack ?? 0.003, o.dur);
  src.connect(f);
  f.connect(gain);
  gain.connect(out);
  src.start(o.at, Math.random() * 0.5);
  src.stop(o.at + (o.attack ?? 0.003) + o.dur + 0.05);
};

/** Small random pitch variation so repeated sounds don't feel canned. */
const jitter = () => 0.96 + Math.random() * 0.08;

/** Tug latches onto a block: magnetic clamp in space, or glass-capsule tap on Green Planet. */
export const playLatch = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const j = jitter();
  if (soundTheme === 'green') {
    noise(ctx, out, { filter: 'bandpass', freq: 2200, q: 1.5, at: t, dur: 0.018, peak: 0.14 });
    tone(ctx, out, { type: 'sine', freq: 240 * j, to: 140 * j, at: t + 0.008, dur: 0.06, peak: 0.2 });
    tone(ctx, out, { type: 'triangle', freq: 660 * j, to: 880 * j, at: t + 0.025, dur: 0.055, peak: 0.06 });
    return;
  }
  noise(ctx, out, { filter: 'highpass', freq: 3200, at: t, dur: 0.02, peak: 0.22 });
  tone(ctx, out, { type: 'sine', freq: 150 * j, to: 70 * j, at: t + 0.012, dur: 0.09, peak: 0.32 });
  tone(ctx, out, { type: 'square', freq: 900 * j, to: 1400 * j, at: t + 0.05, dur: 0.045, peak: 0.025, lowpass: 2200 });
};

/**
 * Thruster ignition (space) or breezy air-cushion glide (Green Planet).
 * `slideMs` is how long the block travels, so longer launches burn/glide longer.
 */
export const playThrust = (slideMs: number) => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const dur = Math.max(0.12, Math.min(1.1, slideMs / 1000)) + 0.08;
  if (soundTheme === 'green') {
    noise(ctx, out, { filter: 'bandpass', freq: 1200, to: 480, q: 1.4, at: t, dur, peak: 0.14, attack: 0.025 });
    tone(ctx, out, { type: 'triangle', freq: 110, to: 78, at: t, dur, peak: 0.1, attack: 0.02, lowpass: 280 });
    return;
  }
  noise(ctx, out, { filter: 'highpass', freq: 2500, at: t, dur: 0.03, peak: 0.14 });
  noise(ctx, out, { filter: 'bandpass', freq: 1900, to: 380, q: 0.9, at: t + 0.01, dur, peak: 0.2, attack: 0.02 });
  tone(ctx, out, { type: 'sawtooth', freq: 58, to: 44, at: t, dur, peak: 0.16, attack: 0.02, lowpass: 320 });
};

/** A block stops against an obstacle or another block. */
export const playImpact = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const j = jitter();
  if (soundTheme === 'green') {
    tone(ctx, out, { type: 'sine', freq: 95 * j, to: 48, at: t, dur: 0.14, peak: 0.3 });
    noise(ctx, out, { filter: 'lowpass', freq: 650, at: t, dur: 0.05, peak: 0.14 });
    tone(ctx, out, { type: 'triangle', freq: 587.33 * j, at: t + 0.005, dur: 0.18, peak: 0.055 });
    tone(ctx, out, { type: 'sine', freq: 880 * j, at: t + 0.005, dur: 0.14, peak: 0.035 });
    return;
  }
  tone(ctx, out, { type: 'sine', freq: 115 * j, to: 42, at: t, dur: 0.16, peak: 0.42 });
  noise(ctx, out, { filter: 'lowpass', freq: 900, at: t, dur: 0.06, peak: 0.2 });
  // Two inharmonic partials read as struck metal rather than a musical note.
  tone(ctx, out, { type: 'sine', freq: 523 * j, at: t + 0.004, dur: 0.22, peak: 0.05 });
  tone(ctx, out, { type: 'sine', freq: 797 * j, at: t + 0.004, dur: 0.16, peak: 0.035 });
};

/** Power-up pitch steps for each block docked so far: root, third, fifth, octave. */
const DOCK_STEPS = [0, 4, 7, 12];

/**
 * A port catches its block: four docking clamps latch in quick succession, followed by a rising chime.
 */
export const playDock = (dockedIndex = 0) => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const step = DOCK_STEPS[((dockedIndex % DOCK_STEPS.length) + DOCK_STEPS.length) % DOCK_STEPS.length]!;
  if (soundTheme === 'green') {
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.04;
      noise(ctx, out, { filter: 'bandpass', freq: 2000 + i * 250, q: 1.6, at, dur: 0.014, peak: 0.14 });
      tone(ctx, out, { type: 'sine', freq: 240 + i * 24, to: 160, at, dur: 0.04, peak: 0.14 });
    }
    const base = 293.66 * 2 ** (step / 12); // D4 major-pentatonic climb
    tone(ctx, out, { type: 'sine', freq: base, at: t + 0.16, dur: 0.36, peak: 0.11, attack: 0.015 });
    tone(ctx, out, { type: 'triangle', freq: base * 1.5, at: t + 0.2, dur: 0.34, peak: 0.06, attack: 0.02 });
    return;
  }
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.045;
    noise(ctx, out, { filter: 'highpass', freq: 2600, at, dur: 0.015, peak: 0.26 });
    tone(ctx, out, { type: 'sine', freq: 190 - i * 12, to: 90, at, dur: 0.045, peak: 0.18 });
  }
  noise(ctx, out, { filter: 'highpass', freq: 4200, to: 6000, at: t + 0.16, dur: 0.32, peak: 0.08, attack: 0.02 });
  const base = 220 * 2 ** (step / 12);
  tone(ctx, out, { type: 'sine', freq: base, to: base * 1.5, at: t + 0.2, dur: 0.38, peak: 0.08, attack: 0.03 });
  tone(ctx, out, { type: 'triangle', freq: base * 2, to: base * 3, at: t + 0.2, dur: 0.32, peak: 0.03, attack: 0.03 });
};

/** A docked block is launched back out: the clamps release with a hiss and an unlatch. */
export const playUndock = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  if (soundTheme === 'green') {
    noise(ctx, out, { filter: 'bandpass', freq: 2400, to: 1200, q: 1.2, at: t, dur: 0.1, peak: 0.06 });
    tone(ctx, out, { type: 'sine', freq: 150, to: 260, at: t, dur: 0.07, peak: 0.12 });
    return;
  }
  noise(ctx, out, { filter: 'highpass', freq: 5000, to: 3000, at: t, dur: 0.12, peak: 0.07 });
  tone(ctx, out, { type: 'sine', freq: 90, to: 180, at: t, dur: 0.06, peak: 0.16 });
  noise(ctx, out, { filter: 'highpass', freq: 2600, at: t + 0.05, dur: 0.012, peak: 0.16 });
};

/** The block can't move that way. */
export const playStuck = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  if (soundTheme === 'green') {
    tone(ctx, out, { type: 'triangle', freq: 140, to: 110, at: t, dur: 0.055, peak: 0.1 });
    tone(ctx, out, { type: 'triangle', freq: 125, to: 98, at: t + 0.08, dur: 0.065, peak: 0.1 });
    return;
  }
  tone(ctx, out, { type: 'square', freq: 82, at: t, dur: 0.06, peak: 0.07, lowpass: 600 });
  tone(ctx, out, { type: 'square', freq: 78, at: t + 0.09, dur: 0.07, peak: 0.07, lowpass: 600 });
};

/** A block drifts off the board. */
export const playLost = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  if (soundTheme === 'green') {
    noise(ctx, out, { filter: 'bandpass', freq: 700, to: 220, q: 1.5, at: t, dur: 0.85, peak: 0.1, attack: 0.05 });
    tone(ctx, out, { type: 'sine', freq: 587.33, to: 146.83, at: t + 0.04, dur: 0.9, peak: 0.08, attack: 0.03 });
    return;
  }
  noise(ctx, out, { filter: 'bandpass', freq: 900, to: 180, q: 1.2, at: t, dur: 0.9, peak: 0.12, attack: 0.05 });
  tone(ctx, out, { type: 'sine', freq: 660, to: 110, at: t + 0.05, dur: 1.0, peak: 0.07, attack: 0.04 });
  noise(ctx, out, { filter: 'bandpass', freq: 2600, q: 5, at: t + 0.45, dur: 0.35, peak: 0.05 });
};

/** Undo: a servo whirring in reverse (space) or gentle rising flute sweep (Green Planet). */
export const playRewind = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  if (soundTheme === 'green') {
    tone(ctx, out, { type: 'triangle', freq: 293.66, to: 739.99, at: t, dur: 0.13, peak: 0.08, lowpass: 1800 });
    noise(ctx, out, { filter: 'bandpass', freq: 2200, q: 1.4, at: t + 0.12, dur: 0.015, peak: 0.08 });
    return;
  }
  tone(ctx, out, { type: 'sawtooth', freq: 320, to: 960, at: t, dur: 0.13, peak: 0.05, lowpass: 1600 });
  noise(ctx, out, { filter: 'highpass', freq: 2800, at: t + 0.13, dur: 0.015, peak: 0.12 });
};

/**
 * Puzzle solved, "systems online": ship-computer chirps (space) or Green Planet harmonic chimes.
 * Starts a beat after the last dock so the two don't pile up.
 */
export const playSystemsOnline = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out } = b;
  const t = b.t + 0.35;
  if (soundTheme === 'green') {
    [587.33, 739.99, 880, 1174.66].forEach((freq, i) => {
      tone(ctx, out, { type: 'sine', freq, at: t + i * 0.08, dur: 0.24, peak: 0.08, attack: 0.01 });
    });
    const pad = t + 0.32;
    tone(ctx, out, { type: 'sine', freq: 146.83, at: pad, dur: 1.1, peak: 0.09, attack: 0.2 });
    tone(ctx, out, { type: 'triangle', freq: 220, at: pad, dur: 1.0, peak: 0.05, attack: 0.2 });
    tone(ctx, out, { type: 'sine', freq: 293.66, at: pad, dur: 0.9, peak: 0.04, attack: 0.2 });
    return;
  }
  [880, 1174.66, 1318.51, 1760].forEach((freq, i) => {
    tone(ctx, out, { type: 'square', freq, at: t + i * 0.07, dur: 0.06, peak: 0.035, lowpass: 3200 });
  });
  const hum = t + 0.3;
  tone(ctx, out, { type: 'sine', freq: 110, at: hum, dur: 1.1, peak: 0.1, attack: 0.25 });
  tone(ctx, out, { type: 'sine', freq: 165, at: hum, dur: 1.0, peak: 0.06, attack: 0.25 });
  tone(ctx, out, { type: 'triangle', freq: 220, at: hum, dur: 0.9, peak: 0.04, attack: 0.25 });
  tone(ctx, out, { type: 'sine', freq: 1760, at: hum + 0.15, dur: 0.8, peak: 0.035, attack: 0.01 });
};
