// Sound: every effect and both music beds are synthesized in the browser with
// the Web Audio API — no audio files, nothing to download, and the whole
// soundtrack is a few hundred lines of nodes and envelopes.
//
// The mixer keeps a master gain, a music bus and an effects bus, so the pause
// menu's two sliders do something real. Nothing starts until the first user
// gesture, which browsers require.

const NOTE = (name) => {
  // 'A4' → 440. Covers the four octaves this soundtrack uses.
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) return 440;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const midi = (Number(m[3]) + 1) * 12 + base + accidental;
  return 440 * Math.pow(2, (midi - 69) / 12);
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.musicLevel = 0.5;
    this.sfxLevel = 0.85;
    this.muted = false;
    this.started = false;
    this.musicTimer = null;
    this.track = null;
    this.trackStep = 0;
    this.nextNoteAt = 0;
    this.scarf = null;
  }

  /** Create the graph. Safe to call repeatedly; the first call does the work. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    // A gentle limiter keeps a burst of effects from clipping the mix.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 22;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicLevel;
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxLevel;
    this.musicBus.connect(comp);
    this.sfxBus.connect(comp);
    comp.connect(this.master);
    this.master.connect(ctx.destination);
    this.started = true;
    return ctx;
  }

  setMusic(level) {
    this.musicLevel = Math.max(0, Math.min(1, level));
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicLevel, this.ctx.currentTime, 0.05);
  }

  setSfx(level) {
    this.sfxLevel = Math.max(0, Math.min(1, level));
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.05);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.06);
  }

  /** One enveloped oscillator: the workhorse of every effect. */
  tone({ freq = 440, to = null, type = 'sine', attack = 0.006, decay = 0.18, gain = 0.4, bus = null, detune = 0, glide = 0.12 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + glide);
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    osc.connect(g);
    g.connect(bus ?? this.sfxBus);
    osc.start(now);
    osc.stop(now + attack + decay + 0.05);
  }

  /** Filtered noise: dust, impacts, whooshes, fire. */
  noise({ duration = 0.2, gain = 0.25, filter = 'bandpass', freq = 900, q = 1, sweepTo = null, bus = null, delay = 0 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i += 1) {
      // Brown-ish noise reads as physical impact better than white noise.
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.55 + last * 2.4;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, now);
    if (sweepTo !== null) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), now + duration);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(f);
    f.connect(g);
    g.connect(bus ?? this.sfxBus);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** A short sung vowel, used for the gobble and the fanfare. */
  voice({ base = 320, dur = 0.16, gain = 0.3, formants = [720, 1240], wobble = 26 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(base * 0.86, now);
    src.frequency.linearRampToValueAtTime(base, now + 0.02);
    src.frequency.exponentialRampToValueAtTime(base * 1.22, now + dur * 0.6);
    src.frequency.exponentialRampToValueAtTime(base * 0.8, now + dur);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 26;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = wobble;
    lfo.connect(lfoGain);
    lfoGain.connect(src.frequency);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    for (let i = 0; i < formants.length; i += 1) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = formants[i];
      bp.Q.value = 5 + i * 2;
      const fg = ctx.createGain();
      fg.gain.value = 1.1 / (i + 1);
      src.connect(bp);
      bp.connect(fg);
      fg.connect(out);
    }
    out.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.03);
    lfo.start(now);
    lfo.stop(now + dur + 0.03);
  }

  // --- The effects the game calls by name -----------------------------------

  gobble() {
    if (!this.ctx) return;
    this.voice({ base: 210, dur: 0.17, gain: 0.3, formants: [680, 1180, 2400], wobble: 34 });
    this.voice({ base: 165, dur: 0.12, gain: 0.16, formants: [520, 980], wobble: 20 });
  }

  jump() {
    if (!this.ctx) return;
    this.tone({ freq: 300, to: 760, type: 'triangle', attack: 0.004, decay: 0.13, gain: 0.2, glide: 0.1 });
    this.noise({ duration: 0.1, gain: 0.07, filter: 'highpass', freq: 1400 });
  }

  doubleJump() {
    if (!this.ctx) return;
    this.tone({ freq: 520, to: 1080, type: 'triangle', attack: 0.004, decay: 0.14, gain: 0.18, glide: 0.12 });
    this.tone({ freq: 780, to: 1420, type: 'sine', attack: 0.004, decay: 0.11, gain: 0.1, glide: 0.1 });
  }

  land() {
    if (!this.ctx) return;
    this.noise({ duration: 0.16, gain: 0.16, filter: 'lowpass', freq: 620, sweepTo: 180 });
  }

  slide() {
    if (!this.ctx) return;
    this.noise({ duration: 0.42, gain: 0.13, filter: 'bandpass', freq: 900, sweepTo: 320, q: 0.8 });
  }

  coin(pitch = 0) {
    if (!this.ctx) return;
    const f = NOTE('E6') * Math.pow(2, pitch / 12);
    this.tone({ freq: f, type: 'triangle', attack: 0.003, decay: 0.1, gain: 0.17 });
    this.tone({ freq: f * 1.5, type: 'sine', attack: 0.003, decay: 0.14, gain: 0.1 });
  }

  acorn() {
    if (!this.ctx) return;
    const notes = ['C6', 'E6', 'G6', 'C7'];
    notes.forEach((n, i) => {
      this.tone({ freq: NOTE(n), type: 'triangle', attack: 0.003, decay: 0.18, gain: 0.14, });
      if (i) return;
    });
    for (let i = 1; i < 4; i += 1) {
      window.setTimeout(() => this.tone({ freq: NOTE(notes[i]), type: 'triangle', attack: 0.003, decay: 0.2, gain: 0.12 }), i * 55);
    }
  }

  powerup() {
    if (!this.ctx) return;
    const seq = ['G4', 'B4', 'D5', 'G5'];
    seq.forEach((n, i) => {
      window.setTimeout(() => {
        this.tone({ freq: NOTE(n), type: 'square', attack: 0.004, decay: 0.16, gain: 0.07 });
        this.tone({ freq: NOTE(n) * 2, type: 'sine', attack: 0.004, decay: 0.12, gain: 0.05 });
      }, i * 62);
    });
  }

  shockwave() {
    if (!this.ctx) return;
    this.noise({ duration: 0.5, gain: 0.3, filter: 'lowpass', freq: 2600, sweepTo: 180 });
    this.tone({ freq: 190, to: 52, type: 'sawtooth', attack: 0.006, decay: 0.42, gain: 0.22, glide: 0.4 });
    this.voice({ base: 130, dur: 0.3, gain: 0.22, formants: [420, 900], wobble: 60 });
  }

  hit() {
    if (!this.ctx) return;
    this.noise({ duration: 0.3, gain: 0.3, filter: 'lowpass', freq: 900, sweepTo: 120 });
    this.tone({ freq: 220, to: 70, type: 'square', attack: 0.004, decay: 0.24, gain: 0.16, glide: 0.2 });
  }

  shieldBreak() {
    if (!this.ctx) return;
    this.noise({ duration: 0.24, gain: 0.2, filter: 'highpass', freq: 2200 });
    this.tone({ freq: 900, to: 320, type: 'triangle', attack: 0.003, decay: 0.2, gain: 0.14 });
  }

  nearMiss() {
    if (!this.ctx) return;
    this.noise({ duration: 0.18, gain: 0.09, filter: 'bandpass', freq: 1800, sweepTo: 700, q: 2.4 });
  }

  uiMove() {
    if (!this.ctx) return;
    this.tone({ freq: 660, type: 'sine', attack: 0.003, decay: 0.07, gain: 0.1 });
  }

  uiSelect() {
    if (!this.ctx) return;
    this.tone({ freq: 880, type: 'triangle', attack: 0.003, decay: 0.1, gain: 0.14 });
    window.setTimeout(() => this.tone({ freq: 1320, type: 'sine', attack: 0.003, decay: 0.12, gain: 0.1 }), 45);
  }

  caught() {
    if (!this.ctx) return;
    const seq = ['G4', 'F4', 'D#4', 'C4'];
    seq.forEach((n, i) => {
      window.setTimeout(() => {
        this.tone({ freq: NOTE(n), type: 'sawtooth', attack: 0.006, decay: 0.36, gain: 0.11 });
        this.tone({ freq: NOTE(n) / 2, type: 'triangle', attack: 0.006, decay: 0.4, gain: 0.08 });
      }, i * 170);
    });
    window.setTimeout(() => this.noise({ duration: 0.5, gain: 0.14, filter: 'lowpass', freq: 420 }), 620);
  }

  escaped() {
    if (!this.ctx) return;
    const seq = ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'];
    seq.forEach((n, i) => {
      window.setTimeout(() => {
        this.tone({ freq: NOTE(n), type: 'triangle', attack: 0.004, decay: 0.4, gain: 0.13 });
        this.tone({ freq: NOTE(n) * 1.25, type: 'sine', attack: 0.004, decay: 0.3, gain: 0.07 });
      }, i * 118);
    });
    window.setTimeout(() => this.voice({ base: 240, dur: 0.34, gain: 0.16, formants: [700, 1300], wobble: 40 }), 420);
  }

  /** A one-shot jingle for the end screen's buttons-free pause. */
  heartbeat() {
    if (!this.ctx) return;
    this.tone({ freq: 68, to: 44, type: 'sine', attack: 0.01, decay: 0.22, gain: 0.3, glide: 0.16 });
  }

  fire() {
    if (!this.ctx) return;
    this.noise({ duration: 0.5, gain: 0.1, filter: 'bandpass', freq: 420, q: 0.7, sweepTo: 260 });
  }

  // --- Music ----------------------------------------------------------------

  /**
   * Start a music bed. Each track is a chord progression plus a melody
   * pattern, sequenced on a lookahead scheduler so notes land on time even if a
   * frame is long.
   */
  startMusic(trackName) {
    if (!this.ctx || this.track === trackName) return;
    this.stopMusic();
    this.track = trackName;
    this.trackStep = 0;
    this.nextNoteAt = this.ctx.currentTime + 0.06;
    const seq = TRACKS[trackName] ?? TRACKS.menu;
    this.sequence = seq;
    this.musicTimer = window.setInterval(() => this.pump(), 55);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.track = null;
    this.sequence = null;
  }

  /** Schedule every note due in the next 120 ms. */
  pump() {
    const ctx = this.ctx;
    const seq = this.sequence;
    if (!ctx || !seq) return;
    const horizon = ctx.currentTime + 0.14;
    while (this.nextNoteAt < horizon) {
      const step = this.trackStep;
      const chord = seq.chords[Math.floor(step / seq.stepsPerChord) % seq.chords.length];
      const at = this.nextNoteAt;
      const lead = seq.lead[(step % seq.lead.length)];
      const beat = { 0: 1, 1: 0, 2: 0, 3: 1 }[step % 4];
      if (lead !== null) this.musicNote(NOTE(lead) * (seq.octave ?? 1), at, seq.leadDur, 0.075, 'triangle');
      if (beat) this.musicNote(NOTE(chord) / 2, at, seq.bassDur, 0.1, 'sine');
      const arp = seq.arp[(step % seq.arp.length)];
      if (arp !== null && step % 2 === 0) this.musicNote(NOTE(arp) * (seq.arpOctave ?? 2), at, 0.14, 0.035, 'sine');
      if (step % 8 === 0) this.musicKick(at);
      if (step % 8 === 4) this.musicShaker(at);
      this.nextNoteAt += 60 / seq.bpm / 2;
      this.trackStep = (step + 1) % 4096;
    }
  }

  musicNote(freq, at, dur, gain, type) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  musicKick(at) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, at);
    osc.frequency.exponentialRampToValueAtTime(44, at + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(at);
    osc.stop(at + 0.24);
  }

  musicShaker(at) {
    const ctx = this.ctx;
    const frames = Math.floor(ctx.sampleRate * 0.06);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.musicBus);
    src.start(at);
  }
}

/**
 * Four beds: a warm menu theme, and one per stage, each a step faster and a
 * little darker, all in C or A minor so the transitions never clash.
 */
const TRACKS = {
  menu: {
    bpm: 96,
    octave: 1,
    stepsPerChord: 8,
    chords: ['C4', 'A3', 'F3', 'G3'],
    lead: ['E5', 'G5', 'A5', 'G5', 'E5', 'D5', 'C5', null, 'D5', 'E5', 'G5', null, 'A5', 'G5', 'E5', null],
    arp: ['C5', 'E5', 'G5', 'E5', 'A4', 'C5', 'E5', 'C5', 'F4', 'A4', 'C5', 'A4', 'G4', 'B4', 'D5', 'B4'],
    arpOctave: 1,
    leadDur: 0.34,
    bassDur: 0.42,
  },
  farm: {
    bpm: 112,
    octave: 1,
    stepsPerChord: 8,
    chords: ['C4', 'G3', 'A3', 'F3'],
    lead: ['G5', 'E5', 'C5', 'E5', 'G5', 'A5', 'G5', null, 'E5', 'C5', 'D5', 'E5', 'F5', 'E5', 'D5', null],
    arp: ['C5', 'G5', 'E5', 'G5', 'G4', 'D5', 'B4', 'D5', 'A4', 'E5', 'C5', 'E5', 'F4', 'C5', 'A4', 'C5'],
    arpOctave: 1,
    leadDur: 0.24,
    bassDur: 0.3,
  },
  barn: {
    bpm: 122,
    octave: 1,
    stepsPerChord: 8,
    chords: ['A3', 'F3', 'G3', 'E3'],
    lead: ['A5', 'C6', 'A5', 'G5', 'E5', 'G5', 'A5', null, 'F5', 'A5', 'G5', 'F5', 'E5', 'D5', 'E5', null],
    arp: ['A4', 'E5', 'C5', 'E5', 'F4', 'C5', 'A4', 'C5', 'G4', 'D5', 'B4', 'D5', 'E4', 'B4', 'G4', 'B4'],
    arpOctave: 1,
    leadDur: 0.2,
    bassDur: 0.26,
  },
  kitchen: {
    bpm: 132,
    octave: 1,
    stepsPerChord: 8,
    chords: ['D4', 'A3', 'Bb3', 'A3'],
    lead: ['D5', 'F5', 'A5', 'F5', 'D5', 'C5', 'D5', null, 'A5', 'G5', 'F5', 'E5', 'D5', 'C5', 'A4', null],
    arp: ['D5', 'A5', 'F5', 'A5', 'A4', 'E5', 'C5', 'E5', 'Bb4', 'F5', 'D5', 'F5', 'A4', 'E5', 'C#5', 'E5'],
    arpOctave: 1,
    leadDur: 0.17,
    bassDur: 0.24,
  },
  freedom: {
    bpm: 140,
    octave: 1,
    stepsPerChord: 8,
    chords: ['C4', 'F3', 'G3', 'C4'],
    lead: ['C6', 'E6', 'G6', 'E6', 'C6', 'G5', 'A5', null, 'F5', 'A5', 'C6', 'A5', 'G5', 'B5', 'D6', null],
    arp: ['C5', 'G5', 'E5', 'G5', 'F4', 'C5', 'A4', 'C5', 'G4', 'D5', 'B4', 'D5', 'C5', 'G5', 'E5', 'G5'],
    arpOctave: 1,
    leadDur: 0.16,
    bassDur: 0.22,
  },
};

/** The audio singleton the whole game shares. */
export const audio = new Audio();
export { NOTE };
