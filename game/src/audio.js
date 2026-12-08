// audio.js — synthesised WebAudio sounds for Golden Boot Derby.
// Whistle, kick thump and goal cheer are all built from oscillators and
// filtered noise: no audio files, no network, nothing to download.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0, slideTo = null) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + when;
    const len = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    kick() {
      tone(140, 0.09, 'sine', 0.5, 0, 55);
      noise(0.06, 0.25, 900);
    },
    whistle(long = false) {
      tone(2350, long ? 0.7 : 0.28, 'square', 0.12);
      tone(2350, long ? 0.7 : 0.28, 'square', 0.12, long ? 0.85 : 0.36);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.7);
    },
    goalCheer() {
      // The crowd rises: noise swell plus a little rising arpeggio.
      noise(1.4, 0.5, 1200);
      noise(1.1, 0.35, 2400, 0.1);
      tone(523, 0.35, 'triangle', 0.22, 0.05);
      tone(659, 0.35, 'triangle', 0.22, 0.18);
      tone(784, 0.6, 'triangle', 0.25, 0.31);
    },
    save() {
      tone(330, 0.12, 'triangle', 0.25, 0, 220);
      noise(0.15, 0.2, 1600);
    },
  };
}
