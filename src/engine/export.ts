import { EditorState, PROJECT_HEIGHT, PROJECT_WIDTH, projectDuration } from '../types';
import { allElements } from '../media/registry';
import { pauseAllMedia, renderFrame, syncMedia } from './render';

const sourceNodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

export async function exportTimeline(
  state: EditorState,
  onProgress: (p: number) => void
): Promise<Blob> {
  const duration = projectDuration(state.clips);
  if (duration <= 0) throw new Error('Timeline ist leer.');
  pauseAllMedia(state.clips);

  const canvas = document.createElement('canvas');
  canvas.width = PROJECT_WIDTH;
  canvas.height = PROJECT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas nicht verfügbar.');

  const stream = canvas.captureStream(30);
  const audioCtx = new AudioContext();
  await audioCtx.resume();
  const dest = audioCtx.createMediaStreamDestination();
  for (const el of allElements()) {
    if (!(el instanceof HTMLVideoElement) && !(el instanceof HTMLAudioElement)) continue;
    try {
      let node = sourceNodes.get(el as HTMLMediaElement);
      if (!node) {
        node = audioCtx.createMediaElementSource(el as HTMLMediaElement);
        sourceNodes.set(el as HTMLMediaElement, node);
      }
      node.connect(audioCtx.destination);
      node.connect(dest);
    } catch {
      /* element already connected elsewhere */
    }
  }
  for (const track of dest.stream.getAudioTracks()) stream.addTrack(track);

  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(
    (m) => MediaRecorder.isTypeSupported(m)
  );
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

  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= duration) {
        resolve();
        return;
      }
      renderFrame(ctx, state.clips, t);
      syncMedia(state.clips, t, true);
      onProgress(t / duration);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  renderFrame(ctx, state.clips, Math.max(duration - 0.01, 0));
  syncMedia(state.clips, duration, false);
  recorder.stop();
  await stopped;
  void audioCtx.close();
  for (const track of stream.getTracks()) track.stop();
  return new Blob(chunks, { type: 'video/webm' });
}
