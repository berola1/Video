import { findClip, useEditor } from '../store';
import { FilterSettings, MediaClip, TextClip, defaultFilter, formatTime } from '../types';

const TEXT_TEMPLATES: { name: string; patch: Partial<TextClip> }[] = [
  { name: 'Titel', patch: { fontSize: 72, color: '#ffffff', bg: 'transparent', y: 0.45, animation: 'fade' } },
  { name: 'Untertitel', patch: { fontSize: 36, color: '#ffffff', bg: 'rgba(0,0,0,0.65)', y: 0.88, animation: 'none' } },
  { name: 'Neon', patch: { fontSize: 56, color: '#22d3ee', bg: 'transparent', y: 0.5, animation: 'slide-up' } },
];

const PRESETS: { name: string; filter: FilterSettings }[] = [
  { name: 'Original', filter: defaultFilter() },
  { name: 'Warm', filter: { ...defaultFilter(), brightness: 1.05, saturation: 1.25, sepia: 0.2 } },
  { name: 'Kühl', filter: { ...defaultFilter(), hue: -12, saturation: 1.1 } },
  { name: 'S/W', filter: { ...defaultFilter(), grayscale: 1, contrast: 1.1 } },
  { name: 'Vintage', filter: { ...defaultFilter(), sepia: 0.45, contrast: 0.9, saturation: 0.85 } },
  { name: 'Vivid', filter: { ...defaultFilter(), saturation: 1.5, contrast: 1.15 } },
];

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}): React.ReactElement {
  return (
    <label className="control-row">
      <span className="control-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="control-value">{format ? format(value) : value.toFixed(2)}</span>
    </label>
  );
}

export function Inspector(): React.ReactElement {
  const { state, dispatch } = useEditor();
  const clip = findClip(state, state.selectedId);

  if (!clip) {
    return (
      <div className="inspector-pane">
        <div className="pane-title">Eigenschaften</div>
        <div className="empty-hint">Wähle einen Clip auf der Timeline aus.</div>
      </div>
    );
  }

  const update = (patch: Record<string, unknown>) =>
    dispatch({ type: 'update-clip', id: clip.id, patch });

  const updateFilter = (patch: Partial<FilterSettings>) =>
    update({ filter: { ...clip.filter, ...patch } });

  const isVisual = clip.type === 'video' || clip.type === 'image';
  const isMedia = clip.type !== 'text';
  const text = clip as TextClip;
  const media = clip as MediaClip;

  return (
    <div className="inspector-pane">
      <div className="pane-title">Eigenschaften · {clip.type}</div>
      <div className="control-group">
        <div className="control-row static">
          <span className="control-label">Start</span>
          <span className="control-value">{formatTime(clip.start)}</span>
        </div>
        <div className="control-row static">
          <span className="control-label">Dauer</span>
          <span className="control-value">{formatTime(clip.duration)}</span>
        </div>
      </div>

      {clip.type === 'text' && (
        <div className="control-group">
          <div className="group-title">Text</div>
          <div className="preset-grid">
            {TEXT_TEMPLATES.map((t) => (
              <button key={t.name} className="btn small" onClick={() => update(t.patch)}>
                {t.name}
              </button>
            ))}
          </div>
          <label className="control-row column">
            <span className="control-label">Inhalt</span>
            <textarea value={text.text} rows={2} onChange={(e) => update({ text: e.target.value })} />
          </label>
          <Slider
            label="Größe"
            value={text.fontSize}
            min={12}
            max={160}
            step={1}
            onChange={(v) => update({ fontSize: v })}
            format={(v) => `${v}px`}
          />
          <Slider
            label="X-Position"
            value={text.x}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update({ x: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Y-Position"
            value={text.y}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => update({ y: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <label className="control-row">
            <span className="control-label">Farbe</span>
            <input type="color" value={text.color} onChange={(e) => update({ color: e.target.value })} />
            <span className="control-value" />
          </label>
          <label className="control-row">
            <input
              type="checkbox"
              checked={text.bg !== 'transparent'}
              onChange={(e) => update({ bg: e.target.checked ? 'rgba(0,0,0,0.65)' : 'transparent' })}
            />
            <span className="control-label">Hintergrund</span>
            <input
              type="color"
              value={text.bg === 'transparent' ? '#000000' : '#000000'}
              onChange={(e) => {
                const hex = e.target.value;
                const a = text.bg === 'transparent' ? 0.65 : 0.65;
                const r = parseInt(hex.slice(1, 3), 16);
                const g = parseInt(hex.slice(3, 5), 16);
                const b = parseInt(hex.slice(5, 7), 16);
                update({ bg: `rgba(${r},${g},${b},${a})` });
              }}
            />
          </label>
          <label className="control-row">
            <span className="control-label">Animation</span>
            <select value={text.animation} onChange={(e) => update({ animation: e.target.value })}>
              <option value="none">Keine</option>
              <option value="fade">Fade</option>
              <option value="slide-up">Slide-up</option>
            </select>
            <span className="control-value" />
          </label>
        </div>
      )}

      {isVisual && (
        <div className="control-group">
          <div className="group-title">Filter</div>
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button key={p.name} className="btn small" onClick={() => update({ filter: { ...p.filter } })}>
                {p.name}
              </button>
            ))}
          </div>
          <Slider
            label="Helligkeit"
            value={clip.filter.brightness}
            min={0.2}
            max={2}
            step={0.05}
            onChange={(v) => updateFilter({ brightness: v })}
          />
          <Slider
            label="Kontrast"
            value={clip.filter.contrast}
            min={0.2}
            max={2}
            step={0.05}
            onChange={(v) => updateFilter({ contrast: v })}
          />
          <Slider
            label="Sättigung"
            value={clip.filter.saturation}
            min={0}
            max={2.5}
            step={0.05}
            onChange={(v) => updateFilter({ saturation: v })}
          />
          <Slider
            label="Farbton"
            value={clip.filter.hue}
            min={-180}
            max={180}
            step={1}
            onChange={(v) => updateFilter({ hue: v })}
            format={(v) => `${v}°`}
          />
          <Slider
            label="Weichzeichnen"
            value={clip.filter.blur}
            min={0}
            max={20}
            step={0.5}
            onChange={(v) => updateFilter({ blur: v })}
            format={(v) => `${v}px`}
          />
        </div>
      )}

      {isMedia && (
        <div className="control-group">
          <div className="group-title">Medien</div>
          <Slider
            label="Geschwindigkeit"
            value={media.speed}
            min={0.25}
            max={4}
            step={0.05}
            onChange={(v) => update({ speed: v })}
            format={(v) => `${v.toFixed(2)}×`}
          />
          {(clip.type === 'video' || clip.type === 'audio') && (
            <Slider
              label="Lautstärke"
              value={media.volume}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => update({ volume: v })}
              format={(v) => `${Math.round(v * 100)}%`}
            />
          )}
          {clip.type !== 'image' && (
            <div className="control-row static">
              <span className="control-label">Quelle ab</span>
              <span className="control-value">{formatTime(media.offset)}</span>
            </div>
          )}
          {(clip.type === 'video' || clip.type === 'image') && (
            <>
              <Slider
                label="Skalierung"
                value={media.scale ?? 1}
                min={0.2}
                max={3}
                step={0.05}
                onChange={(v) => update({ scale: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Rotation"
                value={media.rotate ?? 0}
                min={-180}
                max={180}
                step={1}
                onChange={(v) => update({ rotate: v })}
                format={(v) => `${v}°`}
              />
              <div className="control-row">
                <label className="check-inline">
                  <input
                    type="checkbox"
                    checked={media.flipH ?? false}
                    onChange={(e) => update({ flipH: e.target.checked })}
                  />
                  <span>Flip H</span>
                </label>
                <label className="check-inline">
                  <input
                    type="checkbox"
                    checked={media.flipV ?? false}
                    onChange={(e) => update({ flipV: e.target.checked })}
                  />
                  <span>Flip V</span>
                </label>
              </div>
            </>
          )}
        </div>
      )}

      <div className="control-group">
        <div className="group-title">Übergänge</div>
        <label className="control-row">
          <input type="checkbox" checked={clip.fadeIn} onChange={(e) => update({ fadeIn: e.target.checked })} />
          <span className="control-label">Fade-in (0,5s)</span>
        </label>
        <label className="control-row">
          <input
            type="checkbox"
            checked={clip.fadeOut}
            onChange={(e) => update({ fadeOut: e.target.checked })}
          />
          <span className="control-label">Fade-out (0,5s)</span>
        </label>
      </div>
    </div>
  );
}
