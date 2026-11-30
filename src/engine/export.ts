import { EditorState, projectDims, projectDuration } from '../types';
import { allElements } from '../media/registry';
import { getSharedAudioContext, sourceFor } from '../media/audioContext';
import { pauseAllMedia, renderFrame, syncMedia } from './render';

export async function exportTimeline(
  state: EditorState,
  onProgress: (p: number) => void
): Promise<Blob> {
  const duration = projectDuration(state.clips);
  if (duration <= 0) throw new Error('Timeline ist leer.');
  pauseAllMedia(state.clips);

  const { width: W, height: H } = projectDims(state.aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas nicht verfügbar.');

  const stream = canvas.captureStream(30);
  const audioCtx = getSharedAudioContext();
  await audioCtx.resume();
  const dest = audioCtx.createMediaStreamDestination();
  for (const el of allElements()) {
    if (!(el instanceof HTMLVideoElement) && !(el instanceof HTMLAudioElement)) continue;
    try {
      const node = sourceFor(audioCtx, el as HTMLMediaElement);
      node.connect(audioCtx.destination);
      node.connect(dest);
    } catch {
      /* element already connected elsewhere */
    }
  }
  for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);

  const mime = [
    'video/mp4;codecs=avc1.4d002a,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error('MediaRecorder wird von diesem Browser nicht unterstützt.');
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(200);
  const mimeType = recorder.mimeType;

  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= duration) {
        resolve();
        return;
      }
      renderFrame(ctx, state.clips, t, W, H);
      syncMedia(state.clips, t, true);
      onProgress(t / duration);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  renderFrame(ctx, state.clips, Math.max(duration - 0.01, 0), W, H);
  syncMedia(state.clips, duration, false);
  recorder.stop();
  await stopped;
  for (const track of stream.getTracks()) track.stop();
  return new Blob(chunks, { type: mimeType || 'video/webm' });
}
