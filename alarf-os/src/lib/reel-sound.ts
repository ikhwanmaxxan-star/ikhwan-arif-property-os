import { reelPlan, type Reel } from "./reel";

const RATE = 48_000, songs = new WeakMap<File, Promise<AudioBuffer>>();
const song = (f: File) => { let s = songs.get(f); if (!s) { s = f.arrayBuffer().then((b) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(b)); songs.set(f, s); } return s; };
/** Opens a song once, so a file that cannot be played is refused when it is attached. */
export const checkSong = async (f: File) => (await song(f)).duration;

/** The whole sound of a video: the clips that keep their sound, over the music, which drops while they play. Null when it is silent. */
export async function mixSound(o: Reel): Promise<AudioBuffer | null> {
  const { scenes, length } = reelPlan(o), loud = scenes.flatMap((s) => (s.kind === "clip" && o.clips[s.clip].sound ? [{ start: s.start, length: s.length, clip: o.clips[s.clip] }] : []));
  if (!loud.length && !o.music) return null;
  const { ALL_FORMATS, AudioBufferSink, BlobSource, Input } = await import("mediabunny");
  const c = new OfflineAudioContext(2, Math.ceil(length * RATE), RATE);
  for (const { start, length: long, clip } of loud) {
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(clip.file) });
    try {
      const track = await input.getPrimaryAudioTrack(); if (!track) continue;
      const gain = c.createGain(), g = gain.gain; gain.connect(c.destination);
      g.setValueAtTime(0, start); g.linearRampToValueAtTime(1, start + 0.05); g.setValueAtTime(1, start + long - 0.08); g.linearRampToValueAtTime(0, start + long);
      for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(clip.from, clip.from + long)) {
        const at = timestamp - clip.from, skip = Math.max(0, -at), node = c.createBufferSource();
        if (skip >= buffer.duration) continue;
        node.buffer = buffer; node.connect(gain); node.start(start + Math.max(0, at), skip);
      }
    } finally { input.dispose(); }
  }
  if (o.music) {
    const buffer = await song(o.music.file), node = c.createBufferSource(), gain = c.createGain(), g = gain.gain, full = o.music.volume, low = full * 0.25, end = length - 1.2;
    node.buffer = buffer; node.loop = true; node.connect(gain).connect(c.destination);
    g.setValueAtTime(full, 0);
    loud.forEach((s, i) => {
      const before = loud[i - 1], after = loud[i + 1], stop = s.start + s.length;
      if (!before || s.start - before.start - before.length > 0.5) { const from = Math.max(0, s.start - 0.25); g.setValueAtTime(full, from); g.linearRampToValueAtTime(low, from + 0.25); }
      if (!after || after.start - stop > 0.5) { g.setValueAtTime(low, stop); g.linearRampToValueAtTime(full, Math.min(stop + 0.4, end)); }
    });
    g.setValueAtTime(full, end); g.linearRampToValueAtTime(0, length);
    node.start(0, Math.min(o.music.from, Math.max(0, buffer.duration - 1)));
  }
  return c.startRendering();
}
