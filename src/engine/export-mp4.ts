import { EditorState, PROJECT_HEIGHT, PROJECT_WIDTH, projectDuration } from '../types';
import { allElements } from '../media/registry';
import { getSharedAudioContext, sourceFor } from '../media/audioContext';
import { pauseAllMedia, renderFrame, syncMedia } from './render';

export async function exportMp4(
  state: EditorState,
  onProgress: (p: number) => void
): Promise<Blob> {
  const duration = projectDuration(state.clips);
  if (duration <= 0) throw new Error('Timeline ist leer.');
  if (!('VideoEncoder' in window) || !('AudioEncoder' in window)) {
    throw new Error(
      'WebCodecs wird von diesem Browser nicht unterstützt. Nutze Chrome/Edge oder den WebM-Export.'
    );
  }
  pauseAllMedia(state.clips);

  const canvas = document.createElement('canvas');
  canvas.width = PROJECT_WIDTH;
  canvas.height = PROJECT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas nicht verfügbar.');

  const bitrate = 6_000_000;
  let videoCodec: string | null = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42001f']) {
    const support = await VideoEncoder.isConfigSupported({
      codec,
      width: PROJECT_WIDTH,
      height: PROJECT_HEIGHT,
      bitrate,
      framerate: 30,
    });
    if (support.supported) {
      videoCodec = codec;
      break;
    }
  }
  if (!videoCodec) throw new Error('Kein H.264-Encoder in diesem Browser verfügbar.');

  const audioCtx = getSharedAudioContext();
  await audioCtx.resume();

  let encodeError: Error | null = null;

  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  const target = new ArrayBufferTarget();

  const venc = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => {
      encodeError = e instanceof Error ? e : new Error(String(e));
    },
  });
  venc.configure({
    codec: videoCodec,
    width: PROJECT_WIDTH,
    height: PROJECT_HEIGHT,
    bitrate,
    framerate: 30,
  });

  let aenc: AudioEncoder | null = null;
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: audioCtx.sampleRate,
      numberOfChannels: 2,
      bitrate: 128_000,
    });
    if (support.supported) {
      aenc = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          encodeError = e instanceof Error ? e : new Error(String(e));
        },
      });
      aenc.configure({
        codec: 'mp4a.40.2',
        sampleRate: audioCtx.sampleRate,
        numberOfChannels: 2,
        bitrate: 128_000,
      });
    }
  } catch {
    aenc = null;
  }

  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width: PROJECT_WIDTH, height: PROJECT_HEIGHT },
    ...(aenc
      ? { audio: { codec: 'aac' as const, numberOfChannels: 2, sampleRate: audioCtx.sampleRate } }
      : {}),
    fastStart: 'in-memory',
  });

  const proc = audioCtx.createScriptProcessor(4096, 2, 2);
  const mute = audioCtx.createGain();
  mute.gain.value = 0;
  proc.connect(mute).connect(audioCtx.destination);
  for (const el of allElements()) {
    if (!(el instanceof HTMLVideoElement) && !(el instanceof HTMLAudioElement)) continue;
    try {
      const node = sourceFor(audioCtx, el as HTMLMediaElement);
      node.connect(audioCtx.destination);
      node.connect(proc);
    } catch {
      /* already connected */
    }
  }

  let samples = 0;
  proc.onaudioprocess = (e) => {
    if (!aenc) return;
    const input = e.inputBuffer;
    const ch0 = input.getChannelData(0);
    const ch1 = input.numberOfChannels > 1 ? input.getChannelData(1) : ch0;
    const data = new Float32Array(ch0.length + ch1.length);
    data.set(ch0, 0);
    data.set(ch1, ch0.length);
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate: input.sampleRate,
      numberOfFrames: ch0.length,
      numberOfChannels: 2,
      timestamp: Math.round((samples / input.sampleRate) * 1e6),
      data,
    });
    samples += ch0.length;
    aenc.encode(ad);
    ad.close();
  };

  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= duration || encodeError) {
        resolve();
        return;
      }
      renderFrame(ctx, state.clips, t);
      syncMedia(state.clips, t, true);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(t * 1e6),
        duration: Math.round(1e6 / 30),
      });
      venc.encode(frame);
      frame.close();
      onProgress(t / duration);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  syncMedia(state.clips, duration, false);
  await venc.flush();
  venc.close();
  if (aenc) {
    await aenc.flush();
    aenc.close();
  }
  proc.disconnect();
  mute.disconnect();
  if (encodeError) throw encodeError;
  muxer.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}
