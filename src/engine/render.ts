import { Clip, FADE_DURATION, FilterSettings, MediaClip, PROJECT_HEIGHT, PROJECT_WIDTH, TextClip } from '../types';
import { getEl } from '../media/registry';

export function filterToCss(f: FilterSettings): string {
  const parts = [
    `brightness(${f.brightness})`,
    `contrast(${f.contrast})`,
    `saturate(${f.saturation})`,
  ];
  if (f.hue !== 0) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.blur > 0) parts.push(`blur(${f.blur}px)`);
  if (f.sepia > 0) parts.push(`sepia(${f.sepia})`);
  if (f.grayscale > 0) parts.push(`grayscale(${f.grayscale})`);
  return parts.join(' ');
}

function edgeAlpha(clip: Clip, time: number): number {
  let alpha = 1;
  if (clip.fadeIn) alpha = Math.min(alpha, Math.min(1, (time - clip.start) / FADE_DURATION));
  const end = clip.start + clip.duration;
  if (clip.fadeOut) alpha = Math.min(alpha, Math.min(1, (end - time) / FADE_DURATION));
  return Math.max(0, alpha);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  alpha: number,
  filter: string
): void {
  if (!sw || !sh) return;
  const scale = Math.max(PROJECT_WIDTH / sw, PROJECT_HEIGHT / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.globalAlpha = alpha;
  ctx.filter = filter;
  ctx.drawImage(src, (PROJECT_WIDTH - dw) / 2, (PROJECT_HEIGHT - dh) / 2, dw, dh);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
}

function drawMedia(ctx: CanvasRenderingContext2D, clip: MediaClip, time: number): void {
  const el = getEl(clip.assetId);
  if (!el) return;
  if (clip.type === 'image') {
    const img = el as HTMLImageElement;
    if (!img.complete) return;
    drawCover(ctx, img, img.naturalWidth, img.naturalHeight, edgeAlpha(clip, time), filterToCss(clip.filter));
    return;
  }
  const v = el as HTMLVideoElement;
  if (!v.videoWidth) return;
  drawCover(ctx, v, v.videoWidth, v.videoHeight, edgeAlpha(clip, time), filterToCss(clip.filter));
}

function textStyle(clip: TextClip, time: number): { alpha: number; dy: number } {
  const t = time - clip.start;
  const ramp = Math.min(Math.min(1, t / 0.4), Math.min(1, (clip.duration - t) / 0.4));
  if (clip.animation === 'none') return { alpha: edgeAlpha(clip, time), dy: 0 };
  if (clip.animation === 'fade') return { alpha: edgeAlpha(clip, time) * ramp, dy: 0 };
  return { alpha: edgeAlpha(clip, time) * ramp, dy: (1 - ramp) * 40 };
}

function drawText(ctx: CanvasRenderingContext2D, clip: TextClip, time: number): void {
  const { alpha, dy } = textStyle(clip, time);
  if (alpha <= 0) return;
  const scale = PROJECT_HEIGHT / 720;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${clip.fontSize * scale}px Inter, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = clip.color;
  ctx.fillText(clip.text, clip.x * PROJECT_WIDTH, clip.y * PROJECT_HEIGHT + dy, PROJECT_WIDTH * 0.92);
  ctx.restore();
}

export function renderFrame(ctx: CanvasRenderingContext2D, clips: Clip[], time: number): void {
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PROJECT_WIDTH, PROJECT_HEIGHT);
  for (const clip of clips) {
    const active = time >= clip.start && time < clip.start + clip.duration;
    if (!active) continue;
    if (clip.type === 'video' || clip.type === 'image') drawMedia(ctx, clip, time);
  }
  for (const clip of clips) {
    const active = time >= clip.start && time < clip.start + clip.duration;
    if (!active || clip.type !== 'text') continue;
    drawText(ctx, clip, time);
  }
}

export function syncMedia(clips: Clip[], time: number, playing: boolean): void {
  for (const clip of clips) {
    if (clip.type !== 'video' && clip.type !== 'audio') continue;
    const el = getEl(clip.assetId) as HTMLVideoElement | HTMLAudioElement | undefined;
    if (!el) continue;
    const active = time >= clip.start && time < clip.start + clip.duration;
    if (!active) {
      if (!el.paused) el.pause();
      continue;
    }
    const local = (time - clip.start) * clip.speed + clip.offset;
    const target = Math.min(Math.max(local, 0), Math.max(el.duration - 0.05, 0));
    if (Math.abs(el.playbackRate - clip.speed) > 0.01) el.playbackRate = clip.speed;
    el.volume = Math.min(1, Math.max(0, clip.volume));
    if (playing) {
      if (el.paused) {
        el.currentTime = target;
        void el.play().catch(() => {});
      } else if (Math.abs(el.currentTime - target) > 0.3) {
        el.currentTime = target;
      }
    } else {
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - target) > 0.05) el.currentTime = target;
    }
  }
}

export function pauseAllMedia(clips: Clip[]): void {
  for (const clip of clips) {
    if (clip.type !== 'video' && clip.type !== 'audio') continue;
    const el = getEl(clip.assetId) as HTMLVideoElement | HTMLAudioElement | undefined;
    if (el && !el.paused) el.pause();
  }
}
