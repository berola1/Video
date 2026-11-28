let ctx: AudioContext | null = null;
const nodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

export function getSharedAudioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  return ctx;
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
