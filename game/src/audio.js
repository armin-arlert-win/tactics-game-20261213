// Inkbound Atlas — tiny WebAudio bleeps. No audio files: every sound is a
// short oscillator phrase, synthesised on the spot.

let ctx = null;
let muted = false;

function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.12, when = 0) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  move() { tone(420, 0.08, 'sine', 0.08); },
  select() { tone(660, 0.05, 'sine', 0.06); },
  attack() { tone(180, 0.12, 'sawtooth', 0.1); tone(90, 0.16, 'square', 0.07, 0.02); },
  hit() { tone(240, 0.1, 'triangle', 0.12); tone(160, 0.14, 'triangle', 0.1, 0.05); },
  miss() { tone(320, 0.18, 'sine', 0.08); tone(210, 0.22, 'sine', 0.06, 0.08); },
  heal() { tone(520, 0.12, 'sine', 0.09); tone(780, 0.18, 'sine', 0.08, 0.08); },
  ability() { tone(500, 0.1, 'triangle', 0.1); tone(750, 0.12, 'triangle', 0.1, 0.07); tone(1000, 0.16, 'triangle', 0.09, 0.14); },
  turn() { tone(330, 0.07, 'sine', 0.07); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.12)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'sine', 0.09, i * 0.14)); },
};

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }
