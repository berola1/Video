import React, { createContext, useContext, useMemo, useReducer, useRef } from 'react';
import {
  Aspect,
  AssetMeta,
  Clip,
  EditorState,
  MediaClip,
  TextClip,
  Track,
  TrackKind,
  defaultFilter,
  uid,
} from './types';
import { ProjectSnapshot } from './media/storage';

export interface Action {
  type: string;
  [key: string]: unknown;
}

interface Wrapped {
  past: EditorState[];
  present: EditorState;
  future: EditorState[];
}

const HISTORY_LIMIT = 50;
const MUTATING = new Set(['add-clip', 'update-clip', 'split-clip', 'delete-clip', 'add-track', 'duplicate-clip', 'delete-asset', 'add-music-clip', 'apply-transitions', 'set-aspect']);

export const clipKind = (clip: Clip): TrackKind =>
  clip.type === 'text' ? 'text' : clip.type === 'audio' ? 'audio' : 'video';

function baseReducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'add-assets': {
      const newAssets = action.assets as AssetMeta[];
      // Format automatisch am ersten importierten Medium orientieren (Hochformat → 9:16)
      let aspect = state.aspect;
      if (state.assets.length === 0 && state.clips.length === 0) {
        const first = newAssets.find((a) => a.width > 0 && a.height > 0);
        if (first) aspect = first.height > first.width ? '9:16' : '16:9';
      }
      return { ...state, assets: [...state.assets, ...newAssets], aspect };
    }
    case 'set-aspect':
      return { ...state, aspect: action.aspect as Aspect };
    case 'add-clip':
      return {
        ...state,
        clips: [...state.clips, action.clip as Clip],
        selectedId: (action.clip as Clip).id,
      };
    case 'update-clip':
      return {
        ...state,
        clips: state.clips.map((c) =>
          c.id === action.id ? ({ ...c, ...(action.patch as object) } as Clip) : c
        ),
      };
    case 'split-clip': {
      const id = action.id as string;
      const time = action.time as number;
      const target = state.clips.find((c) => c.id === id);
      if (!target) return state;
      if (time <= target.start + 0.05 || time >= target.start + target.duration - 0.05) return state;
      const local = time - target.start;
      const left = { ...target, duration: local, fadeOut: false } as Clip;
      const rightBase = {
        ...target,
        id: uid(),
        start: time,
        duration: target.duration - local,
        fadeIn: false,
      };
      const right: Clip =
        target.type === 'text'
          ? (rightBase as TextClip)
          : ({ ...rightBase, offset: (target as MediaClip).offset + local * target.speed } as MediaClip);
      return { ...state, clips: [...state.clips.filter((c) => c.id !== id), left, right] };
    }
    case 'delete-clip':
      return {
        ...state,
        clips: state.clips.filter((c) => c.id !== action.id),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      };
    case 'duplicate-clip': {
      const target = state.clips.find((c) => c.id === action.id);
      if (!target) return state;
      const copy = { ...target, id: uid(), start: target.start + target.duration, fadeIn: false } as Clip;
      return { ...state, clips: [...state.clips, copy], selectedId: copy.id };
    }
    case 'restore-project': {
      const assets = (action.assets as AssetMeta[]) ?? [];
      const project = action.project as ProjectSnapshot | null;
      return {
        ...state,
        assets,
        clips: project?.clips ?? [],
        tracks: project?.tracks && project.tracks.length ? project.tracks : state.tracks,
        zoom: project?.zoom ?? state.zoom,
        aspect: project?.aspect ?? state.aspect,
      };
    }
    case 'delete-asset': {
      const id = action.id as string;
      return {
        ...state,
        assets: state.assets.filter((a) => a.id !== id),
        clips: state.clips.filter((c) => c.type === 'text' || (c as MediaClip).assetId !== id),
        selectedId: state.selectedId === id ? null : state.selectedId,
      };
    }
    case 'add-music-clip': {
      const asset = action.asset as AssetMeta;
      let tracks = state.tracks;
      let audioTrack = tracks.find((t) => t.kind === 'audio');
      if (!audioTrack) {
        const track: Track = { id: uid(), kind: 'audio', label: `A${tracks.filter((t) => t.kind === 'audio').length + 1}` };
        const order: Record<TrackKind, number> = { text: 0, video: 1, audio: 2 };
        const sorted = [...tracks].sort((a, b) => order[a.kind] - order[b.kind]);
        const insertAt = sorted.findIndex((t) => t.kind === 'audio');
        sorted.splice(insertAt === -1 ? sorted.length : insertAt, 0, track);
        tracks = sorted;
        audioTrack = track;
      }
      const end = state.clips
        .filter((c) => c.trackId === audioTrack.id)
        .reduce((max, c) => Math.max(max, c.start + c.duration), 0);
      const clip = makeMediaClip(asset, audioTrack.id, end);
      return {
        ...state,
        tracks,
        assets: [...state.assets, asset],
        clips: [...state.clips, clip],
        selectedId: clip.id,
      };
    }
    case 'apply-transitions': {
      const byTrack = new Map<string, Clip[]>();
      for (const c of state.clips) {
        const list = byTrack.get(c.trackId);
        if (list) list.push(c);
        else byTrack.set(c.trackId, [c]);
      }
      const updated = new Map<string, { fadeIn: boolean; fadeOut: boolean }>();
      for (const list of byTrack.values()) {
        const sorted = [...list].sort((a, b) => a.start - b.start);
        sorted.forEach((c, i) => {
          updated.set(c.id, { fadeIn: i > 0, fadeOut: i < sorted.length - 1 });
        });
      }
      return {
        ...state,
        clips: state.clips.map((c) => {
          const patch = updated.get(c.id);
          return patch ? ({ ...c, ...patch } as Clip) : c;
        }),
      };
    }
    case 'select':
      return { ...state, selectedId: action.id as string | null };
    case 'set-playing':
      return { ...state, playing: action.playing as boolean };
    case 'set-zoom':
      return { ...state, zoom: action.zoom as number };
    case 'add-track': {
      const kind = action.kind as TrackKind;
      const sameKind = state.tracks.filter((t) => t.kind === kind).length;
      const label =
        kind === 'video' ? `V${sameKind + 1}` : kind === 'audio' ? `A${sameKind + 1}` : `T${sameKind + 1}`;
      const track: Track = { id: uid(), kind, label };
      const order: Record<TrackKind, number> = { text: 0, video: 1, audio: 2 };
      const sorted = [...state.tracks].sort((a, b) => order[a.kind] - order[b.kind]);
      const insertAt =
        kind === 'text' ? 0 : sorted.findIndex((t) => t.kind === 'audio');
      sorted.splice(insertAt === -1 ? sorted.length : insertAt, 0, track);
      return { ...state, tracks: sorted };
    }
    case 'set-exporting':
      return {
        ...state,
        exporting: action.exporting as boolean,
        exportProgress: (action.progress as number) ?? 0,
      };
    case 'set-export-progress':
      return { ...state, exportProgress: action.progress as number };
    default:
      return state;
  }
}

function reducer(wrapped: Wrapped, action: Action): Wrapped {
  if (action.type === 'undo') {
    if (!wrapped.past.length) return wrapped;
    const past = [...wrapped.past];
    const present = past.pop() as EditorState;
    return { past, present, future: [wrapped.present, ...wrapped.future].slice(0, HISTORY_LIMIT) };
  }
  if (action.type === 'redo') {
    if (!wrapped.future.length) return wrapped;
    const [present, ...future] = wrapped.future;
    return { past: [...wrapped.past, wrapped.present].slice(-HISTORY_LIMIT), present, future };
  }
  const present = baseReducer(wrapped.present, action);
  if (present === wrapped.present) return wrapped;
  if (!MUTATING.has(action.type)) return { ...wrapped, present };
  return {
    past: [...wrapped.past, wrapped.present].slice(-HISTORY_LIMIT),
    present,
    future: [],
  };
}

const initialTracks: Track[] = [
  { id: 'track-text', kind: 'text', label: 'Text' },
  { id: 'track-video', kind: 'video', label: 'V1' },
  { id: 'track-audio', kind: 'audio', label: 'A1' },
];

const initialState: EditorState = {
  assets: [],
  tracks: initialTracks,
  clips: [],
  playing: false,
  zoom: 60,
  selectedId: null,
  exporting: false,
  exportProgress: 0,
  aspect: '16:9',
};

let snapshot: EditorState = initialState;
export function getState(): EditorState {
  return snapshot;
}

interface EditorContextValue {
  state: EditorState;
  dispatch: React.Dispatch<Action>;
  timeRef: React.MutableRefObject<number>;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export function EditorProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [wrapped, dispatch] = useReducer(reducer, { past: [], present: initialState, future: [] });
  const timeRef = useRef(0);
  snapshot = wrapped.present;
  const value = useMemo(() => ({ state: wrapped.present, dispatch, timeRef }), [wrapped.present]);
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorContextValue {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used within EditorProvider');
  return ctx;
}

export function findClip(state: EditorState, id: string | null): Clip | undefined {
  return state.clips.find((c) => c.id === id);
}

export function makeMediaClip(asset: AssetMeta, trackId: string, start: number): MediaClip {
  return {
    id: uid(),
    type: asset.kind === 'image' ? 'image' : asset.kind,
    assetId: asset.id,
    trackId,
    start: Math.max(0, start),
    duration: asset.duration,
    offset: 0,
    speed: 1,
    volume: 1,
    filter: defaultFilter(),
    fadeIn: false,
    fadeOut: false,
    scale: 1,
    rotate: 0,
    flipH: false,
    flipV: false,
  };
}

export function makeTextClip(trackId: string, start: number): TextClip {
  return {
    id: uid(),
    type: 'text',
    trackId,
    start: Math.max(0, start),
    duration: 3,
    speed: 1,
    volume: 1,
    filter: defaultFilter(),
    fadeIn: false,
    fadeOut: false,
    text: 'Dein Text',
    x: 0.5,
    y: 0.8,
    fontSize: 48,
    color: '#ffffff',
    bg: 'transparent',
    animation: 'fade',
  };
}
