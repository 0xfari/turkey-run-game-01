// All sound is synthesized with WebAudio: no audio files, nothing over the network.
// The context starts on the first user gesture (browsers forbid sound before one), and
// every effect is a short oscillator or filtered-noise envelope. A light plucked melody
// loops underneath while the game runs; M or the speaker button mutes everything.

const MELODY = [523, 659, 784, 659, 880, 784, 659, 587, 523, 587, 659, 784, 1047, 880, 784, 659];
const BASS = [131, 131, 175, 196, 131, 131, 175, 220];
const BEAT = 60 / 132 / 2; // eighth notes at 132 bpm

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let muted = false;
  let musicTimer = null;
  let nextNoteAt = 0;
  let noteIndex = 0;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.14;
      musicGain.connect(master);
      sfxGain = context.createGain();
      sfxGain.gain.value = 0.9;
      sfxGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  /** One oscillator note with a quick attack and an exponential decay. */
  function tone(freq, dur, type, vol, when, slideTo, dest) {
    if (!context) return;
    const start = when ?? context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(dest ?? sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  /** A short burst of filtered noise: the thud of a hit, the rustle of feathers. */
  function noise(dur, vol, freq) {
    if (!context) return;
    const len = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, len, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);
    source.start();
  }

  function scheduleMusic() {
    if (!context) return;
    while (nextNoteAt < context.currentTime + 0.25) {
      const step = noteIndex % 16;
      const bar = Math.floor(noteIndex / 16) % BASS.length;
      if (step % 2 === 0) tone(BASS[bar], BEAT * 1.8, 'triangle', 0.5, nextNoteAt, 0, musicGain);
      if (step % 4 !== 3) tone(MELODY[step], BEAT * 0.9, 'triangle', 0.4, nextNoteAt, 0, musicGain);
      nextNoteAt += BEAT;
      noteIndex += 1;
    }
  }

  return {
    /** Call from any user gesture so sound is allowed from then on. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    startMusic() {
      if (!ensure() || musicTimer) return;
      nextNoteAt = context.currentTime + 0.05;
      noteIndex = 0;
      musicTimer = window.setInterval(scheduleMusic, 90);
    },
    stopMusic() {
      if (musicTimer) {
        window.clearInterval(musicTimer);
        musicTimer = null;
      }
    },
    gobble() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      [0, 0.09, 0.18, 0.3].forEach((off, i) => {
        tone(i === 3 ? 420 : 300, 0.09, 'square', 0.16, t0 + off, i === 3 ? 520 : 240);
      });
    },
    jump() {
      if (!ensure()) return;
      tone(280, 0.16, 'sine', 0.35, undefined, 640);
    },
    land() {
      if (!ensure()) return;
      noise(0.07, 0.2, 500);
    },
    pickup(combo) {
      if (!ensure()) return;
      const t0 = context.currentTime;
      const lift = Math.min(combo, 8) * 30;
      tone(880 + lift, 0.09, 'sine', 0.32, t0);
      tone(1318 + lift, 0.12, 'sine', 0.28, t0 + 0.07);
    },
    gold() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      [880, 1108, 1318, 1760].forEach((f, i) => tone(f, 0.14, 'sine', 0.3, t0 + i * 0.06));
    },
    heal() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'sine', 0.3, t0 + i * 0.08));
    },
    clear() {
      if (!ensure()) return;
      tone(660, 0.08, 'triangle', 0.22, undefined, 990);
    },
    hit() {
      if (!ensure()) return;
      noise(0.22, 0.6, 900);
      tone(110, 0.3, 'sawtooth', 0.4, undefined, 55);
      tone(220, 0.12, 'square', 0.2, undefined, 140);
    },
    farmerClose() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      tone(196, 0.14, 'sawtooth', 0.25, t0, 180);
      tone(185, 0.18, 'sawtooth', 0.25, t0 + 0.15, 165);
    },
    win() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.35, t0 + i * 0.11));
    },
    lose() {
      if (!ensure()) return;
      const t0 = context.currentTime;
      [392, 370, 349, 311].forEach((f, i) => tone(f, 0.32, 'sawtooth', 0.22, t0 + i * 0.22));
    },
    click() {
      if (!ensure()) return;
      tone(700, 0.06, 'sine', 0.25);
    },
  };
}
