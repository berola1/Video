import { useRef, useState } from 'react';
import { loadAssetMeta } from '../media/registry';
import { makeMediaClip, useEditor } from '../store';
import { AssetMeta, formatTime } from '../types';

const KIND_LABEL: Record<string, string> = {
  video: 'Video',
  image: 'Bild',
  audio: 'Audio',
};

export function MediaLibrary(): React.ReactElement {
  const { state, dispatch } = useEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const importFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setLoading(true);
    const metas: AssetMeta[] = [];
    for (const file of Array.from(files)) {
      const meta = await loadAssetMeta(file);
      if (meta) metas.push(meta);
    }
    if (metas.length) dispatch({ type: 'add-assets', assets: metas });
    setLoading(false);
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
      <input
        ref={inputRef}
        type="file"
        accept="video/*,image/*,audio/*"
        multiple
        hidden
        onChange={(e) => {
          void importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <button className="btn primary full" onClick={() => inputRef.current?.click()} disabled={loading}>
        {loading ? 'Lade…' : '+ Medien importieren'}
      </button>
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
          </div>
        ))}
      </div>
    </div>
  );
}
