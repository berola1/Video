import { useEffect, useRef, useState } from 'react';
import { findClip, useEditor } from '../store';
import { TextClip, formatTime, projectDims, projectDuration } from '../types';
import { pauseAllMedia, renderFrame, syncMedia, unlockMedia } from '../engine/render';
import { resumeAudio } from '../media/audioContext';
import { setOnSeeked } from '../media/registry';

function TimeDisplay(): React.ReactElement {
  const { timeRef } = useEditor();
  const [text, setText] = useState('0:00.0');
  useEffect(() => {
    let raf = 0;
    let last = '';
    const loop = () => {
      const t = formatTime(timeRef.current);
      if (t !== last) {
        last = t;
        setText(t);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [timeRef, setText]);
  return <span className="time-display">{text}</span>;
}

export function Preview(): React.ReactElement {
  const { state, dispatch, timeRef } = useEditor();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const dimsOf = () => projectDims(stateRef.current.aspect);
    const draw = () => {
      const { width, height } = dimsOf();
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      renderFrame(ctx, stateRef.current.clips, timeRef.current, width, height);
    };
    const loop = (ts: number) => {
      const dt = Math.min((ts - last) / 1000, 0.1);
      last = ts;
      const s = stateRef.current;
      if (!s.exporting && s.playing) {
        timeRef.current += dt;
        const dur = projectDuration(s.clips);
        if (timeRef.current >= dur) {
          timeRef.current = dur;
          dispatch({ type: 'set-playing', playing: false });
          pauseAllMedia(s.clips);
        }
      }
      draw();
      syncMedia(s.clips, timeRef.current, s.playing && !s.exporting);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setOnSeeked(() => draw());
    return () => {
      cancelAnimationFrame(raf);
      setOnSeeked(null);
    };
  }, [dispatch, timeRef]);

  const selected = findClip(state, state.selectedId);
  const selectedText = selected?.type === 'text' ? (selected as TextClip) : null;

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedText) return;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    dragRef.current = { x: selectedText.x, y: selectedText.y, cx: e.clientX, cy: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d || !selectedText) return;
    const rect = (e.target as HTMLCanvasElement).getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, d.x + (e.clientX - d.cx) / rect.width));
    const ny = Math.min(1, Math.max(0, d.y + (e.clientY - d.cy) / rect.height));
    dispatch({ type: 'update-clip', id: selectedText.id, patch: { x: nx, y: ny } });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="preview-pane">
      <canvas
        ref={canvasRef}
        className={selectedText ? 'preview-canvas text-drag' : 'preview-canvas'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      />
      <div className="preview-controls">
        <button
          className="btn primary"
          onClick={() => {
            if (!state.playing) {
              resumeAudio();
              unlockMedia(stateRef.current.clips);
            }
            dispatch({ type: 'set-playing', playing: !state.playing });
          }}
          disabled={state.exporting}
        >
          {state.playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button
          className="btn"
          onClick={() => {
            timeRef.current = 0;
          }}
          disabled={state.exporting}
        >
          ⏮ Anfang
        </button>
        <TimeDisplay />
        <span className="hint">
          {selectedText ? 'Text ziehen zum Verschieben' : 'Leertaste: Play/Pause · S: Schneiden'}
        </span>
      </div>
    </div>
  );
}
