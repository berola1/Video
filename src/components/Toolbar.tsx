import { getState, makeTextClip, useEditor } from '../store';
import { exportTimeline } from '../engine/export';

export function Toolbar(): React.ReactElement {
  const { state, dispatch, timeRef } = useEditor();

  const addText = () => {
    dispatch({ type: 'add-clip', clip: makeTextClip('track-text', timeRef.current) });
  };

  const split = () => {
    const id = state.selectedId;
    if (!id) return;
    dispatch({ type: 'split-clip', id, time: timeRef.current });
  };

  const remove = () => {
    const id = state.selectedId;
    if (!id) return;
    dispatch({ type: 'delete-clip', id });
  };

  const doExport = async () => {
    if (state.exporting) return;
    dispatch({ type: 'set-exporting', exporting: true, progress: 0 });
    try {
      const blob = await exportTimeline(getState(), (p) =>
        dispatch({ type: 'set-export-progress', progress: p })
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clipstudio-export-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      alert(`Export fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      dispatch({ type: 'set-exporting', exporting: false, progress: 0 });
    }
  };

  return (
    <header className="toolbar">
      <span className="logo">🎬 ClipStudio</span>
      <div className="toolbar-actions">
        <button className="btn" onClick={addText}>
          + Text
        </button>
        <button className="btn" onClick={split} disabled={!state.selectedId || state.exporting}>
          ✂ Schneiden
        </button>
        <button className="btn danger" onClick={remove} disabled={!state.selectedId || state.exporting}>
          🗑 Löschen
        </button>
        <button
          className="btn"
          onClick={() => dispatch({ type: 'undo' })}
          disabled={state.exporting}
          title="Strg+Z"
        >
          ↶ Undo
        </button>
        <button
          className="btn"
          onClick={() => dispatch({ type: 'redo' })}
          disabled={state.exporting}
          title="Strg+Y"
        >
          ↷ Redo
        </button>
      </div>
      <div className="export-area">
        {state.exporting ? (
          <div className="export-progress">
            <div className="export-bar">
              <div style={{ width: `${Math.round(state.exportProgress * 100)}%` }} />
            </div>
            <span>{Math.round(state.exportProgress * 100)}%</span>
          </div>
        ) : (
          <button className="btn accent" onClick={() => void doExport()}>
            ⬇ Export (WebM)
          </button>
        )}
      </div>
    </header>
  );
}
