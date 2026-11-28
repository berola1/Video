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
  if (['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)) return 'video';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'heif'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) return 'audio';
  if (!file.type) return 'image';
  return null;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}: Zeitüberschreitung`)), ms)),
  ]);
}

function probeImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve({ width: i.naturalWidth, height: i.naturalHeight });
    i.onerror = () => reject(new Error('Bild konnte nicht dekodiert werden'));
    i.src = url;
  });
}

const MAX_DIM = 2560;

async function normalizeImage(url: string): Promise<{ url: string; width: number; height: number }> {
  let info: { width: number; height: number };
  try {
    info = await withTimeout(probeImage(url), 10_000, 'Bild laden');
  } catch {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob).catch(() => {
      throw new Error('HEIC wird von diesem iOS nicht unterstützt (iOS 17+ nötig)');
    });
    info = { width: bmp.width, height: bmp.height };
    if (Math.max(bmp.width, bmp.height) > MAX_DIM) {
      const scale = MAX_DIM / Math.max(bmp.width, bmp.height);
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * scale);
      c.height = Math.round(bmp.height * scale);
      c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
      const converted = c.toDataURL('image/jpeg', 0.9);
      bmp.close();
      return { url: converted, ...{ width: c.width, height: c.height } };
    }
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')?.drawImage(bmp, 0, 0);
    const converted = c.toDataURL('image/jpeg', 0.92);
    bmp.close();
    return { url: converted, width: c.width, height: c.height };
  }
  if (Math.max(info.width, info.height) > MAX_DIM) {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob);
    const scale = MAX_DIM / Math.max(bmp.width, bmp.height);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
    const converted = c.toDataURL('image/jpeg', 0.9);
    bmp.close();
    return { url: converted, width: c.width, height: c.height };
  }
  return { url, ...info };
}

async function computePeaksFromUrl(url: string): Promise<number[] | undefined> {
  try {
    const data = await (await fetch(url)).arrayBuffer();
    const octx = new OfflineAudioContext(1, 1, 44100);
    const buffer = await octx.decodeAudioData(data);
    const ch = buffer.getChannelData(0);
    const count = 400;
    const block = Math.floor(ch.length / count) || 1;
    const peaks: number[] = [];
    let max = 0.0001;
    for (let i = 0; i < count; i++) {
      let peak = 0;
      for (let j = i * block; j < Math.min((i + 1) * block, ch.length); j += 16) {
        const v = Math.abs(ch[j]);
        if (v > peak) peak = v;
      }
      if (peak > max) max = peak;
      peaks.push(peak);
    }
    return peaks.map((p) => p / max);
  } catch {
    return undefined;
  }
}

async function probeVideo(
  url: string
): Promise<{ duration: number; width: number; height: number; thumbnail?: string; peaks?: number[] }> {
  const info = await withTimeout(
    new Promise<{
      duration: number;
      width: number;
      height: number;
      thumbnail?: string;
    }>((resolve, reject) => {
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
        v.onerror = () => reject(new Error('Video konnte nicht dekodiert werden'));
      };
      v.onerror = () => reject(new Error('Video konnte nicht dekodiert werden'));
    }),
    15_000,
    'Video laden'
  );
  const peaks = await computePeaksFromUrl(url);
  return { ...info, peaks };
}

function probeAudio(url: string): Promise<{ duration: number }> {
  return withTimeout(
    new Promise<{ duration: number }>((resolve, reject) => {
      const a = document.createElement('audio');
      a.src = url;
      a.onloadedmetadata = () => resolve({ duration: a.duration || 1 });
      a.onerror = () => reject(new Error('Audio konnte nicht gelesen werden'));
    }),
    10_000,
    'Audio laden'
  );
}

export async function loadAssetMeta(file: File): Promise<AssetMeta> {
  const kind = kindFromFile(file);
  if (!kind) throw new Error('Dateityp nicht unterstützt');
  const url = URL.createObjectURL(file);
  const base = { id: uid(), name: file.name, kind, url };
  if (kind === 'video') {
    const info = await probeVideo(url);
    return { ...base, ...info, duration: info.duration || 1 };
  }
  if (kind === 'image') {
    const norm = await normalizeImage(url);
    const thumbnail = await makeThumb(norm.url);
    return {
      ...base,
      url: norm.url,
      width: norm.width,
      height: norm.height,
      duration: 4,
      thumbnail: thumbnail || undefined,
    };
  }
  const [meta, peaks] = await Promise.all([probeAudio(url), computePeaksFromUrl(url)]);
  return { ...base, ...meta, width: 0, height: 0, peaks };
}

function makeThumb(url: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 90;
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = () => resolve('');
    img.src = url;
  });
}
