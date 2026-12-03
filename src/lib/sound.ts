// Sonidos sintetizados con WebAudio (sin archivos binarios).

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

type ToneOptions = {
  freq: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  slide?: number;
};

function tone({ freq, dur, type = 'sine', gain = 0.15, delay = 0, slide }: ToneOptions): void {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur: number, gain = 0.12, delay = 0): void {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sounds = {
  move: () => tone({ freq: 220, dur: 0.07, type: 'triangle', gain: 0.18, slide: 160 }),
  capture: () => {
    tone({ freq: 330, dur: 0.06, type: 'square', gain: 0.12 });
    tone({ freq: 180, dur: 0.1, type: 'triangle', gain: 0.16, delay: 0.04 });
  },
  crown: () => {
    tone({ freq: 523, dur: 0.12, gain: 0.12 });
    tone({ freq: 659, dur: 0.12, gain: 0.12, delay: 0.09 });
    tone({ freq: 784, dur: 0.16, gain: 0.12, delay: 0.18 });
  },
  soplo: () => noise(0.25, 0.16),
  select: () => tone({ freq: 440, dur: 0.04, type: 'sine', gain: 0.06 }),
  win: () => {
    tone({ freq: 392, dur: 0.14, gain: 0.12 });
    tone({ freq: 494, dur: 0.14, gain: 0.12, delay: 0.12 });
    tone({ freq: 587, dur: 0.22, gain: 0.14, delay: 0.24 });
  },
  lose: () => {
    tone({ freq: 330, dur: 0.16, gain: 0.12 });
    tone({ freq: 262, dur: 0.22, gain: 0.12, delay: 0.14 });
  },
  draw: () => {
    tone({ freq: 392, dur: 0.18, gain: 0.1 });
    tone({ freq: 392, dur: 0.18, gain: 0.1, delay: 0.2 });
  },
  lowTime: () => tone({ freq: 880, dur: 0.05, type: 'square', gain: 0.06 }),
  message: () => tone({ freq: 660, dur: 0.06, gain: 0.08 }),
};

export type SoundName = keyof typeof sounds;

export function playSound(name: SoundName, enabled: boolean): void {
  if (!enabled) return;
  try {
    sounds[name]();
  } catch {
    // ignore
  }
}
