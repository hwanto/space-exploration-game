// KESTREL Deep Survey — tiny synthesized sound effects. One job: short WebAudio blips for
// scan, discovery, impact and win/lose. Everything is guarded: no audio context exists until
// the player first interacts, and a failure to make sound never breaks the game.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx || muted) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        muted = true;
        return null;
      }
      ctx = new AC();
    } catch {
      muted = true;
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac) return;
    try {
      const t0 = ac.currentTime + when;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Sound is garnish; never let it break the game.
    }
  }

  return {
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    scanPing() {
      tone(880, 0.18, 'sine', 0.08);
    },
    discovery() {
      tone(523, 0.16, 'sine', 0.1);
      tone(659, 0.16, 'sine', 0.1, 0.1);
      tone(784, 0.3, 'sine', 0.12, 0.2);
    },
    hit() {
      tone(110, 0.25, 'square', 0.12);
      tone(70, 0.3, 'sawtooth', 0.1, 0.02);
    },
    dock() {
      tone(440, 0.12, 'sine', 0.08);
      tone(587, 0.2, 'sine', 0.08, 0.1);
    },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, i * 0.13));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sine', 0.09, i * 0.16));
    },
  };
}
