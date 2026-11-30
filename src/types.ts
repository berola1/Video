export type AssetKind = 'video' | 'image' | 'audio';
export type TrackKind = 'video' | 'text' | 'audio';
export type ClipType = 'video' | 'image' | 'audio' | 'text';

export interface FilterSettings {
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  blur: number;
  sepia: number;
  grayscale: number;
}

export const defaultFilter = (): FilterSettings => ({
  brightness: 1,
  contrast: 1,
  saturation: 1,
  hue: 0,
  blur: 0,
  sepia: 0,
  grayscale: 0,
});

export interface AssetMeta {
  id: string;
  name: string;
  kind: AssetKind;
  url: string;
  duration: number;
  width: number;
  height: number;
  thumbnail?: string;
  peaks?: number[];
}

export interface ClipBase {
  id: string;
  trackId: string;
  start: number;
  duration: number;
  speed: number;
  volume: number;
  filter: FilterSettings;
  fadeIn: boolean;
  fadeOut: boolean;
}

export interface MediaClip extends ClipBase {
  type: 'video' | 'image' | 'audio';
  assetId: string;
  offset: number;
  scale: number;
  rotate: number;
  flipH: boolean;
  flipV: boolean;
}

export interface TextClip extends ClipBase {
  type: 'text';
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  bg: string;
  animation: 'none' | 'fade' | 'slide-up';
}

export type Clip = MediaClip | TextClip;

export interface Track {
  id: string;
  kind: TrackKind;
  label: string;
}

export type Aspect = '16:9' | '9:16' | '1:1';

export function projectDims(aspect: Aspect): { width: number; height: number } {
  switch (aspect) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 960, height: 960 };
    default:
      return { width: 1280, height: 720 };
  }
}

export interface EditorState {
  assets: AssetMeta[];
  tracks: Track[];
  clips: Clip[];
  playing: boolean;
  zoom: number;
  selectedId: string | null;
  exporting: boolean;
  exportProgress: number;
  aspect: Aspect;
}

export const PROJECT_WIDTH = 1280;
export const PROJECT_HEIGHT = 720;
export const IMAGE_DEFAULT_DURATION = 4;
export const FADE_DURATION = 0.5;

export function projectDuration(clips: Clip[]): number {
  return clips.reduce((max, c) => Math.max(max, c.start + c.duration), 0);
}

export function formatTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const t = Math.floor((s % 1) * 10);
  return `${m}:${String(sec).padStart(2, '0')}.${t}`;
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}
