import { AssetKind, AssetMeta, uid } from '../types';

export type AnyMediaElement = HTMLVideoElement | HTMLImageElement | HTMLAudioElement;

const elements = new Map<string, AnyMediaElement>();

export let onSeeked: (() => void) | null = null;
export function setOnSeeked(cb: (() => void) | null): void {
  onSeeked = cb;
}

export function getEl(assetId: string): AnyMediaElement | undefined {
  return elements.get(assetId);
}

export function allElements(): AnyMediaElement[] {
  return [...elements.values()];
}

export function ensureEl(asset: AssetMeta): AnyMediaElement {
  const existing = elements.get(asset.id);
  if (existing) return existing;
  let el: AnyMediaElement;
  if (asset.kind === 'video') {
    const v = document.createElement('video');
    v.src = asset.url;
    v.preload = 'auto';
    v.playsInline = true;
    v.crossOrigin = 'anonymous';
    v.onseeked = () => onSeeked?.();
    el = v;
  } else if (asset.kind === 'image') {
    const i = document.createElement('img');
    i.src = asset.url;
    el = i;
  } else {
    const a = document.createElement('audio');
    a.src = asset.url;
    a.preload = 'auto';
    a.onseeked = () => onSeeked?.();
    el = a;
  }
  elements.set(asset.id, el);
  return el;
}

function kindFromFile(file: File): AssetKind | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('audio/')) return 'audio';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (['mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'video';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) return 'audio';
  return null;
}

async function probeVideo(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnail?: string }> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.src = url;
    v.preload = 'auto';
    v.muted = true;
    const finish = (thumbnail?: string) =>
      resolve({ duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight, thumbnail });
    v.onloadeddata = () => {
      v.currentTime = Math.min(0.1, (v.duration || 1) / 2);
      v.onseeked = () => {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 90;
        const ctx = c.getContext('2d');
        if (ctx && v.videoWidth) ctx.drawImage(v, 0, 0, c.width, c.height);
        finish(ctx ? c.toDataURL('image/jpeg', 0.6) : undefined);
      };
      v.onerror = () => finish();
    };
    v.onerror = () => finish();
  });
}

function probeImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const i = document.createElement('img');
    i.src = url;
    i.onload = () => resolve({ width: i.naturalWidth, height: i.naturalHeight });
    i.onerror = () => resolve({ width: 0, height: 0 });
  });
}

export async function loadAssetMeta(file: File): Promise<AssetMeta | null> {
  const kind = kindFromFile(file);
  if (!kind) return null;
  const url = URL.createObjectURL(file);
  const base = { id: uid(), name: file.name, kind, url };
  if (kind === 'video') {
    const info = await probeVideo(url);
    return { ...base, ...info, duration: info.duration || 1 };
  }
  if (kind === 'image') {
    const info = await probeImage(url);
    return { ...base, ...info, duration: 4 };
  }
  return new Promise((resolve) => {
    const a = document.createElement('audio');
    a.src = url;
    a.onloadedmetadata = () => resolve({ ...base, duration: a.duration || 1, width: 0, height: 0 });
    a.onerror = () => resolve({ ...base, duration: 1, width: 0, height: 0 });
  });
}
