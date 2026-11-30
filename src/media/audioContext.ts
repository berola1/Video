let ctx: AudioContext | null = null;
const nodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
const gains = new WeakMap<HTMLMediaElement, GainNode>();

export function getSharedAudioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

/** Reaktiviert die Audio-Ausgabe (muss aus einer Nutzergeste heraus passieren, z. B. Play-Button). */
export function resumeAudio(): void {
  try {
    const c = getSharedAudioContext();
    if (c.state !== 'running') void c.resume().catch(() => {});
  } catch {
    /* ignore */
  }
}

export function sourceFor(
  audioCtx: AudioContext,
  el: HTMLMediaElement
): MediaElementAudioSourceNode {
  let node = nodes.get(el);
  if (!node) {
    node = audioCtx.createMediaElementSource(el);
    nodes.set(el, node);
  }
  return node;
}

/**
 * Lautstärke über WebAudio-Gain steuern — nötig auf iOS, wo HTMLMediaElement.volume
 * read-only ist. Gibt null zurück, falls WebAudio nicht verfügbar ist.
 */
export function gainFor(audioCtx: AudioContext, el: HTMLMediaElement): GainNode | null {
  try {
    let g = gains.get(el);
    if (!g) {
      const src = sourceFor(audioCtx, el);
      g = audioCtx.createGain();
      src.connect(g);
      g.connect(audioCtx.destination);
      gains.set(el, g);
    }
    return g;
  } catch {
    return null;
  }
}
