import { useEffect, useMemo, useRef } from 'react';
import { Action, makeMediaClip, useEditor } from '../store';
import { AssetMeta, Clip, MediaClip, Track, formatTime, projectDuration } from '../types';
import { getEl } from '../media/registry';

const CLIP_COLORS: Record<string, string> = {
  video: '#6366f1',
  image: '#0ea5e9',
  audio: '#22c55e',
  text: '#f59e0b',
};

function sourceDuration(asset: AssetMeta | undefined): number {
  if (!asset) return Infinity;
  const el = getEl(asset.id);
  if (el && 'duration' in el && Number.isFinite(el.duration) && el.duration > 0) return el.duration;
  return asset.duration || Infinity;
}

function Waveform({ clip, asset }: { clip: Clip; asset: AssetMeta | undefined }): React.ReactElement | null {
  const isMedia = clip.type === 'video' || clip.type === 'audio';
  const points = useMemo(() => {
    const peaks = asset?.peaks;
    if (!isMedia || !peaks) return null;
    const mc = clip as MediaClip;
    const srcDur = asset.duration || 1;
    const startN = Math.floor((mc.offset / srcDur) * peaks.length);
    const lenN = Math.max(1, Math.floor(((mc.duration * mc.speed) / srcDur) * peaks.length));
    const step = Math.max(1, Math.floor(lenN / 140));
    const pts: string[] = [];
    for (let i = 0; i < 140; i++) {
      let v = 0;
      for (let j = startN + i * step; j < Math.min(startN + (i + 1) * step, startN + lenN); j++) {
        v = Math.max(v, peaks[j] ?? 0);
      }
      const x = (i / 140) * 100;
      pts.push(`${x},${50 - v * 46}`, `${x},${50 + v * 46}`);
    }
    return pts.join(' ');
  }, [asset, clip, isMedia]);
  if (!points) return null;
  return (
    <svg className="waveform" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function ClipView({
  clip,
  asset,
  zoom,
  selected,
  dispatch,
}: {
  clip: Clip;
  asset: AssetMeta | undefined;
  zoom: number;
  selected: boolean;
  dispatch: React.Dispatch<Action>;
}): React.ReactElement {
  const isMedia = clip.type === 'video' || clip.type === 'audio';

  const beginDrag = (e: React.PointerEvent, mode: 'move' | 'trim-start' | 'trim-end') => {
    e.stopPropagation();
    dispatch({ type: 'select', id: clip.id });
    const startX = e.clientX;
    const orig = { ...clip };
    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / zoom;
      if (mode === 'move') {
        dispatch({
          type: 'update-clip',
          id: clip.id,
          patch: { start: Math.max(0, orig.start + dt) },
        });
        return;
      }
      if (mode === 'trim-start') {
        let d = dt;
        if (isMedia) {
          const mc = orig as MediaClip;
          d = Math.max(d, -mc.offset / mc.speed);
        }
        d = Math.max(d, -orig.start);
        d = Math.min(d, orig.duration - 0.1);
        const patch: Record<string, number> = {
          start: orig.start + d,
          duration: orig.duration - d,
        };
        if (isMedia) {
          const mc = orig as MediaClip;
          patch.offset = mc.offset + d * mc.speed;
        }
        dispatch({ type: 'update-clip', id: clip.id, patch });
        return;
      }
      let dur = orig.duration + dt;
      if (isMedia) {
        const mc = orig as MediaClip;
        dur = Math.min(dur, (sourceDuration(asset) - mc.offset) / mc.speed);
      }
      dispatch({ type: 'update-clip', id: clip.id, patch: { duration: Math.max(0.1, dur) } });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const label = clip.type === 'text' ? (clip as { text: string }).text : asset?.name ?? clip.type;

  return (
    <div
      className={`timeline-clip ${selected ? 'selected' : ''}`}
      style={{
        left: clip.start * zoom,
        width: Math.max(clip.duration * zoom, 12),
        background: CLIP_COLORS[clip.type],
      }}
      onPointerDown={(e) => beginDrag(e, 'move')}
    >
      <Waveform clip={clip} asset={asset} />
      <span className="clip-label">{label}</span>
      <div className="trim-handle left" onPointerDown={(e) => beginDrag(e, 'trim-start')} />
      <div className="trim-handle right" onPointerDown={(e) => beginDrag(e, 'trim-end')} />
    </div>
  );
}

function Ruler({
  width,
  zoom,
  onSeek,
}: {
  width: number;
  zoom: number;
  onSeek: (t: number) => void;
}): React.ReactElement {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60, 120];
  const step = steps.find((s) => s * zoom >= 70) ?? 300;
  const ticks: number[] = [];
  for (let t = 0; t * zoom <= width; t += step) ticks.push(t);
  return (
    <div
      className="timeline-ruler"
      style={{ width }}
      onPointerDown={(e) => {
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        onSeek(Math.max(0, (e.clientX - rect.left) / zoom));
      }}
    >
      {ticks.map((t) => (
        <div key={t} className="ruler-tick" style={{ left: t * zoom }}>
          <span>{formatTime(t)}</span>
        </div>
      ))}
    </div>
  );
}

function Playhead({ zoom }: { zoom: number }): React.ReactElement {
  const { timeRef } = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (ref.current) ref.current.style.left = `${timeRef.current * zoom}px`;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [timeRef, zoom]);
  return <div ref={ref} className="playhead" />;
}

export function Timeline(): React.ReactElement {
  const { state, dispatch, timeRef } = useEditor();
  const scrollRef = useRef<HTMLDivElement>(null);
  const duration = Math.max(projectDuration(state.clips) + 5, 15);
  const width = duration * state.zoom;
  const assetById = new Map(state.assets.map((a) => [a.id, a]));

  const onDrop = (e: React.DragEvent, track: Track) => {
    e.preventDefault();
    const assetId = e.dataTransfer.getData('text/asset-id');
    const asset = assetById.get(assetId);
    if (!asset) return;
    const needKind = asset.kind === 'audio' ? 'audio' : 'video';
    if (track.kind !== needKind) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const start = Math.max(0, (e.clientX - rect.left) / state.zoom);
    dispatch({ type: 'add-clip', clip: makeMediaClip(asset, track.id, start) });
  };

  return (
    <div className="timeline-pane">
      <div className="timeline-header">
        <span className="timeline-title">Timeline</span>
        <label className="zoom-label">
          Zoom
          <input
            type="range"
            min={12}
            max={240}
            value={state.zoom}
            onChange={(e) => dispatch({ type: 'set-zoom', zoom: Number(e.target.value) })}
          />
        </label>
        <div className="track-actions">
          <button className="btn small" onClick={() => dispatch({ type: 'add-track', kind: 'video' })}>
            + Videospur
          </button>
          <button className="btn small" onClick={() => dispatch({ type: 'add-track', kind: 'audio' })}>
            + Audiospur
          </button>
        </div>
      </div>
      <div className="timeline-scroll" ref={scrollRef}>
        <div className="timeline-content" style={{ width }}>
          <Ruler
            width={width}
            zoom={state.zoom}
            onSeek={(t) => {
              timeRef.current = t;
            }}
          />
          {state.tracks.map((track) => (
            <div key={track.id} className="timeline-row">
              <div className={`track-label kind-${track.kind}`}>{track.label}</div>
              <div
                className={`track-lane kind-${track.kind}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(e, track)}
                onPointerDown={(e) => {
                  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  timeRef.current = Math.max(0, (e.clientX - rect.left) / state.zoom);
                  dispatch({ type: 'select', id: null });
                }}
              >
                {state.clips
                  .filter((c) => c.trackId === track.id)
                  .map((clip) => (
                    <ClipView
                      key={clip.id}
                      clip={clip}
                      asset={clip.type !== 'text' ? assetById.get((clip as MediaClip).assetId) : undefined}
                      zoom={state.zoom}
                      selected={state.selectedId === clip.id}
                      dispatch={dispatch}
                    />
                  ))}
              </div>
            </div>
          ))}
          <Playhead zoom={state.zoom} />
        </div>
      </div>
      <div className="timeline-footer">
        <span>Medien aus der Bibliothek auf eine Spur ziehen · Klick in eine Spur setzt den Abspielkopf</span>
      </div>
    </div>
  );
}
