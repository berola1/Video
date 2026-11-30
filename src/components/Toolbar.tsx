import pkg from '../../package.json';
import { Aspect } from '../types';
import { getState, makeTextClip, useEditor } from '../store';
import { exportTimeline } from '../engine/export';
import { exportMp4 } from '../engine/export-mp4';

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

  const duplicate = () => {
    const id = state.selectedId;
    if (!id) return;
    dispatch({ type: 'duplicate-clip', id });
  };

  const runExport = async (kind: 'mp4' | 'webm') => {
    if (state.exporting) return;
    dispatch({ type: 'set-exporting', exporting: true, progress: 0 });
    try {
      const s = getState();
      const blob =
        kind === 'mp4'
          ? await exportMp4(s, (p) => dispatch({ type: 'set-export-progress', progress: p }))
          : await exportTimeline(s, (p) => dispatch({ type: 'set-export-progress', progress: p }));
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      a.download = `clipstudio-export-${Date.now()}.${ext}`;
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
      <span className="logo">
        🎬 ClipStudio <span className="version-badge">v{pkg.version}</span>
      </span>
      <div className="aspect-switch" role="group" aria-label="Format">
        {(['16:9', '9:16', '1:1'] as Aspect[]).map((a) => (
          <button
            key={a}
            className={state.aspect === a ? 'active' : ''}
            onClick={() => dispatch({ type: 'set-aspect', aspect: a })}
            disabled={state.exporting}
            title={`Seitenverh\u00e4ltnis ${a}`}
          >
            {a}
          </button>
        ))}
      </div>
      <div className="toolbar-actions">
        <button className="btn" onClick={addText}>
          + Text
        </button>
        <button className="btn" onClick={split} disabled={!state.selectedId || state.exporting} title="S">
          ✂ Schneiden
        </button>
        <button className="btn" onClick={duplicate} disabled={!state.selectedId || state.exporting} title="Strg+D">
          ⧉ Duplizieren
        </button>
        <button
          className="btn"
          onClick={() => dispatch({ type: 'apply-transitions' })}
          disabled={state.exporting}
          title="Blendet jeden Clip sanft ein und aus (Übergänge zwischen allen Clips)"
        >
          ✨ Blenden
        </button>
        <button className="btn danger" onClick={remove} disabled={!state.selectedId || state.exporting} title="Entf">
          🗑 Löschen
        </button>
        <button className="btn" onClick={() => dispatch({ type: 'undo' })} disabled={state.exporting} title="Strg+Z">
          ↶ Undo
        </button>
        <button className="btn" onClick={() => dispatch({ type: 'redo' })} disabled={state.exporting} title="Strg+Y">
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
          <>
            <button className="btn accent" onClick={() => void runExport('mp4')} title="WebCodecs, Chrome/Edge">
              ⬇ MP4
            </button>
            <button className="btn" onClick={() => void runExport('webm')}>
              ⬇ WebM
            </button>
          </>
        )}
      </div>
    </header>
  );
}
