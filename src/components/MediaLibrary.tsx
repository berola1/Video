import { useEffect, useRef, useState } from 'react';
import { loadAssetMeta } from '../media/registry';
import { clearStoredAssets, deleteStoredAsset, saveAsset } from '../media/storage';
import { generateMusicAsset, MUSIC_PRESETS } from '../media/music';
import { makeMediaClip, makeTextClip, useEditor } from '../store';
import { AssetMeta, formatTime } from '../types';

const STICKERS = ['😀', '😂', '😍', '🥳', '🤯', '👍', '🙌', '🔥', '💯', '🎉', '❤️', '⭐', '✨', '🎵', '👀', '💀'];

const LOG_KEY = 'clipstudio-import-log';
const PROJECT_KEY = 'clipstudio-project';

function readLog(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

function writeLog(lines: string[]): void {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(lines));
  } catch {
    /* ignore */
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function logClass(line: string): string {
  if (line.startsWith('✓')) return 'log-ok';
  if (line.startsWith('✗')) return 'log-err';
  if (line.startsWith('⚠')) return 'log-warn';
  return 'log-info';
}

const KIND_LABEL: Record<string, string> = {
  video: 'Video',
  image: 'Bild',
  audio: 'Audio',
};

export function MediaLibrary(): React.ReactElement {
  const { state, dispatch } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [log, setLogState] = useState<string[]>(readLog);

  const setLog = (updater: (prev: string[]) => string[]): void => {
    setLogState((prev) => {
      const next = updater(prev).slice(0, 12);
      writeLog(next);
      return next;
    });
  };

  const importFiles = async (files: FileList | File[] | null) => {
    const count = files?.length ?? 0;
    if (!count) {
      setLog((prev) => ['⚠️ Picker lieferte 0 Dateien', ...prev]);
      setLoading(false);
      return;
    }
    setLog((prev) => [`→ ${count} Datei(en) empfangen`, ...prev]);
    setLoading(true);
    const metas: AssetMeta[] = [];
    const msgs: string[] = [];
    for (const file of Array.from(files as FileList)) {
      try {
        const meta = await loadAssetMeta(file);
        metas.push(meta);
        msgs.unshift(`✓ ${file.name} (${meta.kind})`);
      } catch (err) {
        msgs.unshift(`✗ ${file.name}: ${err instanceof Error ? err.message : 'Fehler'}`);
      }
    }
    setLog((prev) => [...msgs, ...prev].slice(0, 8));
    if (metas.length) {
      dispatch({ type: 'add-assets', assets: metas });
      void Promise.all(metas.map((m) => saveAsset(m)));
    }
    setLoading(false);
  };

  useEffect(() => {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const how = nav?.type === 'reload' ? ' (neu geladen)' : nav?.type === 'back_forward' ? ' (zurück)' : '';
    setLog((prev) => [`↻ App gestartet ${nowTime()}${how}`, ...prev]);
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') {
        setLog((prev) => [`↙ Wieder sichtbar ${nowTime()}`, ...prev]);
      }
    };
    const onPaste = (e: ClipboardEvent): void => {
      const files = e.clipboardData?.files;
      if (!files || files.length === 0) return;
      e.preventDefault();
      void importFiles(Array.from(files));
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('paste', onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addTestImage = (): void => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setLog((prev) => ['✗ Testbild: Canvas nicht verfügbar', ...prev]);
      return;
    }
    const grad = ctx.createLinearGradient(0, 0, 640, 360);
    grad.addColorStop(0, '#7c5cff');
    grad.addColorStop(1, '#22d3ee');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Testbild', 320, 190);
    canvas.toBlob((blob) => {
      if (!blob) {
        setLog((prev) => ['✗ Testbild: Blob-Erzeugung fehlgeschlagen', ...prev]);
        return;
      }
      void importFiles([new File([blob], 'testbild.png', { type: 'image/png' })]);
    }, 'image/png');
  };

  const resetAll = (): void => {
    setLog(() => ['↺ Zurücksetzen … Seite wird neu geladen']);
    void clearStoredAssets();
    try {
      localStorage.removeItem(PROJECT_KEY);
      localStorage.removeItem(LOG_KEY);
    } catch {
      /* ignore */
    }
    setTimeout(() => window.location.reload(), 300);
  };

  const [generating, setGenerating] = useState<string | null>(null);

  const addMusic = async (presetId: string) => {
    setGenerating(presetId);
    try {
      const asset = await generateMusicAsset(presetId);
      if (asset) {
        dispatch({ type: 'add-music-clip', asset });
        void saveAsset(asset);
      }
    } catch (err) {
      setLog((prev) => [
        `✗ Musik: ${err instanceof Error ? err.message : 'Generierung fehlgeschlagen'}`,
        ...prev,
      ]);
    }
    setGenerating(null);
  };

  const addSticker = (emoji: string) => {
    const clip = makeTextClip('track-text', 0);
    dispatch({
      type: 'add-clip',
      clip: { ...clip, text: emoji, fontSize: 110, animation: 'slide-up' },
    });
  };

  const removeAsset = (asset: AssetMeta) => {
    dispatch({ type: 'delete-asset', id: asset.id });
    void deleteStoredAsset(asset.id);
  };

  const quickAdd = (asset: AssetMeta) => {
    const trackKind = asset.kind === 'audio' ? 'audio' : 'video';
    const track = state.tracks.find((t) => t.kind === trackKind);
    if (!track) return;
    const end = state.clips
      .filter((c) => c.trackId === track.id)
      .reduce((max, c) => Math.max(max, c.start + c.duration), 0);
    dispatch({ type: 'add-clip', clip: makeMediaClip(asset, track.id, end) });
  };

  return (
    <div className="media-pane">
      <div className="pane-title">Medien</div>
      <label className={`btn primary full import-label${loading ? ' disabled' : ''}`}>
        {loading ? 'Lade…' : '+ Medien importieren'}
        <input
          ref={inputRef}
          type="file"
          accept="video/*,image/*,audio/*"
          multiple
          onChange={(e) => {
            void importFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </label>
      <div className="import-hint">
        Tipp (iPhone): In „Fotos“ über Teilen → „Foto kopieren“, dann hier lange drücken → „Einfügen“.
      </div>
      <div className="media-tools">
        <button className="btn small" onClick={addTestImage} disabled={loading}>
          🧪 Testbild
        </button>
        <button className="btn small" onClick={resetAll}>
          🧹 Zurücksetzen
        </button>
      </div>
      {log.length > 0 && (
        <div className="import-log">
          <div className="import-log-title">Protokoll</div>
          {log.map((line, i) => (
            <div key={i} className={logClass(line)}>{line}</div>
          ))}
        </div>
      )}
      <div className="asset-list">
        {state.assets.length === 0 && (
          <div className="empty-hint">Noch keine Medien. Importiere Videos, Bilder oder Musik.</div>
        )}
        {state.assets.map((asset) => (
          <div
            key={asset.id}
            className="asset-card"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/asset-id', asset.id);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onDoubleClick={() => quickAdd(asset)}
            title="Ziehen auf die Timeline oder Doppelklick zum Einfügen"
          >
            {asset.thumbnail ? (
              <img src={asset.thumbnail} alt="" className="asset-thumb" />
            ) : (
              <div className={`asset-thumb placeholder kind-${asset.kind}`}>
                {KIND_LABEL[asset.kind] ?? asset.kind}
              </div>
            )}
            <div className="asset-info">
              <span className="asset-name">{asset.name}</span>
              <span className="asset-meta">
                {KIND_LABEL[asset.kind]} · {formatTime(asset.duration)}
              </span>
            </div>
            <button
              className="asset-add"
              onClick={(e) => {
                e.stopPropagation();
                quickAdd(asset);
              }}
              title="Zur Timeline hinzufügen"
            >
              +
            </button>
            <button
              className="asset-remove"
              onClick={(e) => {
                e.stopPropagation();
                removeAsset(asset);
              }}
              title="Aus Bibliothek entfernen"
            >
              🗑
            </button>
          </div>
        ))}
      </div>
      <div className="pane-title">Musik</div>
      <div className="music-grid">
        {MUSIC_PRESETS.map((p) => (
          <button
            key={p.id}
            className="btn small"
            disabled={generating === p.id}
            onClick={() => void addMusic(p.id)}
          >
            {generating === p.id ? '…' : `🎵 ${p.name}`}
          </button>
        ))}
      </div>
      <div className="pane-title">Sticker</div>
      <div className="sticker-grid">
        {STICKERS.map((emoji) => (
          <button key={emoji} className="sticker-btn" onClick={() => addSticker(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
