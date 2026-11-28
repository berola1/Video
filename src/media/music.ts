import { AssetMeta, uid } from '../types';

interface Preset {
  id: string;
  name: string;
  seconds: number;
  render: (ctx: OfflineAudioContext) => void;
}

const note = (
  ctx: OfflineAudioContext,
  freq: number,
  t: number,
  dur: number,
  type: OscillatorType,
  vol: number
): void => {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
};

const chord = (
  ctx: OfflineAudioContext,
  freqs: number[],
  t: number,
  dur: number,
  type: OscillatorType,
  vol: number
): void => {
  for (const f of freqs) note(ctx, f, t, dur, type, vol / Math.sqrt(freqs.length));
};

const kick = (ctx: OfflineAudioContext, t: number, vol = 0.9): void => {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.3);
};

const hat = (ctx: OfflineAudioContext, t: number, vol = 0.22): void => {
  const len = Math.floor(ctx.sampleRate * 0.05);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(hp).connect(g).connect(ctx.destination);
  src.start(t);
};

const F = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

const renderLofi = (ctx: OfflineAudioContext): void => {
  const beat = 60 / 84;
  const barLen = beat * 4;
  const prog = [
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [55, 59, 62, 66],
    [52, 55, 59, 62],
  ];
  for (let bar = 0; bar < 4; bar++) {
    const t0 = bar * barLen;
    chord(ctx, prog[bar].map((n) => F(n)), t0, barLen * 0.95, 'triangle', 0.16);
    chord(ctx, prog[bar].map((n) => F(n - 24)), t0, barLen * 0.9, 'sine', 0.2);
    for (let b = 0; b < 4; b++) {
      kick(ctx, t0 + b * beat, 0.55);
      hat(ctx, t0 + (b + 0.5) * beat, 0.14);
    }
    const arp = prog[bar];
    for (let s = 0; s < 8; s++) {
      note(ctx, F(arp[s % arp.length] + 12), t0 + s * (beat / 2), beat * 0.45, 'sine', 0.1);
    }
  }
};

const renderUpbeat = (ctx: OfflineAudioContext): void => {
  const beat = 0.5;
  const bass = [45, 45, 52, 52, 48, 48, 50, 50];
  for (let bar = 0; bar < 8; bar++) {
    const t0 = bar * beat * 4;
    for (let b = 0; b < 4; b++) {
      kick(ctx, t0 + b * beat, 0.85);
      hat(ctx, t0 + (b + 0.5) * beat, 0.25);
    }
    note(ctx, F(bass[bar] - 12), t0, beat * 3.6, 'sawtooth', 0.16);
    const root = bass[bar] + 12;
    for (let s = 0; s < 8; s++) {
      note(ctx, F(root + [0, 7, 12, 7, 0, 7, 12, 16][s]), t0 + s * (beat / 2), beat * 0.4, 'square', 0.07);
    }
  }
};

const renderCinematic = (ctx: OfflineAudioContext): void => {
  chord(ctx, [F(33), F(45), F(48)], 0, 16, 'sawtooth', 0.1);
  chord(ctx, [F(57), F(60), F(64)], 2, 6, 'triangle', 0.1);
  chord(ctx, [F(55), F(59), F(62)], 8, 6, 'triangle', 0.12);
  note(ctx, F(33), 0.5, 1.2, 'sine', 0.5);
  note(ctx, F(28), 8, 1.6, 'sine', 0.6);
  note(ctx, F(40), 12.5, 2.5, 'sine', 0.35);
};

const renderAmbient = (ctx: OfflineAudioContext): void => {
  const chords = [
    [57, 60, 64],
    [55, 59, 62],
    [53, 57, 60],
    [52, 55, 59],
  ];
  for (let i = 0; i < 8; i++) {
    chord(ctx, chords[i % 4].map((n) => F(n)), i * 2, 2.6, 'sine', 0.13);
  }
};

const PRESETS: Preset[] = [
  { id: 'lofi', name: 'Lo-Fi Beat', seconds: 11.3, render: renderLofi },
  { id: 'upbeat', name: 'Upbeat Pop', seconds: 16, render: renderUpbeat },
  { id: 'cinematic', name: 'Cinematic', seconds: 16, render: renderCinematic },
  { id: 'ambient', name: 'Ambient', seconds: 16, render: renderAmbient },
];

function encodeWav(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const len = buffer.length;
  const bytes = 44 + len * numCh * 2;
  const view = new DataView(new ArrayBuffer(bytes));
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, bytes - 8, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len * numCh * 2, true);
  const chans: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) chans.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}

function computePeaks(buffer: AudioBuffer, count: number): number[] {
  const data = buffer.getChannelData(0);
  const block = Math.floor(data.length / count) || 1;
  const peaks: number[] = [];
  let max = 0.0001;
  for (let i = 0; i < count; i++) {
    let peak = 0;
    for (let j = i * block; j < Math.min((i + 1) * block, data.length); j += 8) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    if (peak > max) max = peak;
    peaks.push(peak);
  }
  return peaks.map((p) => p / max);
}

export async function generateMusicAsset(presetId: string): Promise<AssetMeta | null> {
  const preset = PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  const sampleRate = 44100;
  const octx = new OfflineAudioContext(2, Math.ceil(sampleRate * preset.seconds), sampleRate);
  preset.render(octx);
  const buffer = await octx.startRendering();
  const url = URL.createObjectURL(encodeWav(buffer));
  return {
    id: uid(),
    name: preset.name,
    kind: 'audio',
    url,
    duration: buffer.duration,
    width: 0,
    height: 0,
    peaks: computePeaks(buffer, 400),
  };
}

export const MUSIC_PRESETS = PRESETS.map(({ id, name }) => ({ id, name }));
