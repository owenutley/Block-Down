/**
 * Block Down sound effects: a working space dock. Magnetic clamps, thrusters, hull impacts, hydraulic
 * docking clamps and ship computers, all synthesized live with Web Audio (no audio files to load).
 * Every sound goes through one master bus with a compressor, so overlapping sounds stay even.
 */

let audioCtx: AudioContext | null = null;
let master: AudioNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let isMuted = false;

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

/** Tug latches onto a block: magnetic clamp click and thunk, then a tiny servo chirp. */
export const playLatch = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const j = jitter();
  noise(ctx, out, { filter: 'highpass', freq: 3200, at: t, dur: 0.02, peak: 0.22 });
  tone(ctx, out, { type: 'sine', freq: 150 * j, to: 70 * j, at: t + 0.012, dur: 0.09, peak: 0.32 });
  tone(ctx, out, { type: 'square', freq: 900 * j, to: 1400 * j, at: t + 0.05, dur: 0.045, peak: 0.025, lowpass: 2200 });
};

/**
 * Thruster ignition: a spark, a whoosh that falls away over the slide, and a low engine rumble.
 * `slideMs` is how long the block travels, so longer launches burn longer.
 */
export const playThrust = (slideMs: number) => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const dur = Math.max(0.12, Math.min(1.1, slideMs / 1000)) + 0.08;
  noise(ctx, out, { filter: 'highpass', freq: 2500, at: t, dur: 0.03, peak: 0.14 });
  noise(ctx, out, { filter: 'bandpass', freq: 1900, to: 380, q: 0.9, at: t + 0.01, dur, peak: 0.2, attack: 0.02 });
  tone(ctx, out, { type: 'sawtooth', freq: 58, to: 44, at: t, dur, peak: 0.16, attack: 0.02, lowpass: 320 });
};

/** A block stops against an asteroid or another block: a deep hull thud with a short metal clang. */
export const playImpact = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  const j = jitter();
  tone(ctx, out, { type: 'sine', freq: 115 * j, to: 42, at: t, dur: 0.16, peak: 0.42 });
  noise(ctx, out, { filter: 'lowpass', freq: 900, at: t, dur: 0.06, peak: 0.2 });
  // Two inharmonic partials read as struck metal rather than a musical note.
  tone(ctx, out, { type: 'sine', freq: 523 * j, at: t + 0.004, dur: 0.22, peak: 0.05 });
  tone(ctx, out, { type: 'sine', freq: 797 * j, at: t + 0.004, dur: 0.16, peak: 0.035 });
};

/** Power-up pitch steps for each block docked so far: root, third, fifth, octave. */
const DOCK_STEPS = [0, 4, 7, 12];

/**
 * A port catches its block: four docking clamps latch in quick succession (the four clamp tabs in
 * the animation), hydraulics hiss, and a power-up tone rises. Each further block docked powers up
 * a step higher, so a solve climbs toward completion.
 */
export const playDock = (dockedIndex = 0) => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  for (let i = 0; i < 4; i++) {
    const at = t + i * 0.045;
    noise(ctx, out, { filter: 'highpass', freq: 2600, at, dur: 0.015, peak: 0.26 });
    tone(ctx, out, { type: 'sine', freq: 190 - i * 12, to: 90, at, dur: 0.045, peak: 0.18 });
  }
  noise(ctx, out, { filter: 'highpass', freq: 4200, to: 6000, at: t + 0.16, dur: 0.32, peak: 0.08, attack: 0.02 });
  const step = DOCK_STEPS[((dockedIndex % DOCK_STEPS.length) + DOCK_STEPS.length) % DOCK_STEPS.length]!;
  const base = 220 * 2 ** (step / 12);
  tone(ctx, out, { type: 'sine', freq: base, to: base * 1.5, at: t + 0.2, dur: 0.38, peak: 0.08, attack: 0.03 });
  tone(ctx, out, { type: 'triangle', freq: base * 2, to: base * 3, at: t + 0.2, dur: 0.32, peak: 0.03, attack: 0.03 });
};

/** A docked block is launched back out: the clamps release with a hiss and an unlatch. */
export const playUndock = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  noise(ctx, out, { filter: 'highpass', freq: 5000, to: 3000, at: t, dur: 0.12, peak: 0.07 });
  tone(ctx, out, { type: 'sine', freq: 90, to: 180, at: t, dur: 0.06, peak: 0.16 });
  noise(ctx, out, { filter: 'highpass', freq: 2600, at: t + 0.05, dur: 0.012, peak: 0.16 });
};

/** The block can't move that way: a servo straining against something, two low buzzes. */
export const playStuck = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  tone(ctx, out, { type: 'square', freq: 82, at: t, dur: 0.06, peak: 0.07, lowpass: 600 });
  tone(ctx, out, { type: 'square', freq: 78, at: t + 0.09, dur: 0.07, peak: 0.07, lowpass: 600 });
};

/** A block drifts off into space: the engine fades away, power drops, and the radio crackles. */
export const playLost = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  noise(ctx, out, { filter: 'bandpass', freq: 900, to: 180, q: 1.2, at: t, dur: 0.9, peak: 0.12, attack: 0.05 });
  tone(ctx, out, { type: 'sine', freq: 660, to: 110, at: t + 0.05, dur: 1.0, peak: 0.07, attack: 0.04 });
  noise(ctx, out, { filter: 'bandpass', freq: 2600, q: 5, at: t + 0.45, dur: 0.35, peak: 0.05 });
};

/** Undo: a servo whirring in reverse. */
export const playRewind = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out, t } = b;
  tone(ctx, out, { type: 'sawtooth', freq: 320, to: 960, at: t, dur: 0.13, peak: 0.05, lowpass: 1600 });
  noise(ctx, out, { filter: 'highpass', freq: 2800, at: t + 0.13, dur: 0.015, peak: 0.12 });
};

/**
 * Puzzle solved, "systems online": ship-computer chirps, then a reactor hum swells up under a soft
 * chime. Starts a beat after the last dock so the two don't pile up.
 */
export const playSystemsOnline = () => {
  const b = bus();
  if (!b) return;
  const { ctx, out } = b;
  const t = b.t + 0.35;
  [880, 1174.66, 1318.51, 1760].forEach((freq, i) => {
    tone(ctx, out, { type: 'square', freq, at: t + i * 0.07, dur: 0.06, peak: 0.035, lowpass: 3200 });
  });
  const hum = t + 0.3;
  tone(ctx, out, { type: 'sine', freq: 110, at: hum, dur: 1.1, peak: 0.1, attack: 0.25 });
  tone(ctx, out, { type: 'sine', freq: 165, at: hum, dur: 1.0, peak: 0.06, attack: 0.25 });
  tone(ctx, out, { type: 'triangle', freq: 220, at: hum, dur: 0.9, peak: 0.04, attack: 0.25 });
  tone(ctx, out, { type: 'sine', freq: 1760, at: hum + 0.15, dur: 0.8, peak: 0.035, attack: 0.01 });
};
