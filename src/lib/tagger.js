// Voice tags, BeatStars-style. Runs in the producer's browser when they publish a beat:
// the store tag and/or the producer's own tag are mixed into the PUBLIC preview every few seconds,
// and the result is encoded as an MP3. Buyers' files (MP3, WAV, stems) are never touched.
import { Mp3Encoder } from '@breezystack/lamejs';
import { publicUrl } from './supabase';
import { deliverableBlob } from './files';

const SR = 44100;
const Offline = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;
const yieldUi = () => new Promise(r => setTimeout(r, 0));

export async function decodeAudio(src) {
  const ab = src instanceof ArrayBuffer ? src : await src.arrayBuffer();
  const AC = Offline();
  return await new AC(2, SR, SR).decodeAudioData(ab);
}
async function fetchAudio(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('Could not load the tag audio');
  return decodeAudio(await r.arrayBuffer());
}

/** Built-in store sting, used until the admin uploads a recorded store tag: a bright three-note signboard motif with a low knock. */
let stingCache = null;
export async function builtInTag() {
  if (stingCache) return stingCache;
  const AC = Offline(), len = Math.round(SR * 1.5), ctx = new AC(2, len, SR);
  const out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination);
  const note = (f, t, d, vol) => {
    [1, 2.01, 3.98].forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i ? 'sine' : 'triangle'; o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol / (i + 1), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d / (i + 1));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
    });
  };
  const k = ctx.createOscillator(), kg = ctx.createGain();
  k.frequency.setValueAtTime(140, 0.02); k.frequency.exponentialRampToValueAtTime(45, 0.2);
  kg.gain.setValueAtTime(0.0001, 0.02); kg.gain.exponentialRampToValueAtTime(0.9, 0.03); kg.gain.exponentialRampToValueAtTime(0.0001, 0.35);
  k.connect(kg); kg.connect(out); k.start(0.02); k.stop(0.4);
  note(659.25, 0.05, 0.5, 0.35); note(783.99, 0.22, 0.5, 0.35); note(987.77, 0.39, 1.0, 0.4);
  stingCache = await ctx.startRendering();
  return stingCache;
}

/** Load the tags a producer's previews should carry, in the order they alternate. */
export async function loadTags({ settings, profile }) {
  const store = settings?.store_tag_path ? await fetchAudio(publicUrl('previews', settings.store_tag_path)) : await builtInTag();
  const own = profile?.tag_path ? await fetchAudio(publicUrl('previews', profile.tag_path)) : null;
  const mode = own ? (profile.tag_mode || 'store') : 'store';
  const list = mode === 'own' ? [own] : mode === 'both' ? [store, own] : [store];
  const every = mode === 'store' ? (settings?.tag_every || 20) : (profile?.tag_every || 20);
  return { list, every, mode, storeIsBuiltIn: !settings?.store_tag_path };
}
export function tagSummary({ settings, profile }) {
  const own = !!profile?.tag_path, mode = own ? (profile.tag_mode || 'store') : 'store';
  const every = mode === 'store' ? (settings?.tag_every || 20) : (profile?.tag_every || 20);
  const what = mode === 'own' ? 'your voice tag' : mode === 'both' ? 'the Kampala Soundworks tag and your tag, taking turns' : 'the Kampala Soundworks tag';
  return 'Adds ' + what + ' every ' + every + ' seconds.';
}

const peak = b => { let m = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > m) m = v; } } return m || 1; };

/** Mix tags into a beat and return an MP3 File. onProgress gets 0..1. */
export async function tagBeat(source, { list, every }, name = 'preview', onProgress = () => {}) {
  const beat = source instanceof AudioBuffer ? source : await decodeAudio(source);
  onProgress(0.05);
  const AC = Offline(), ctx = new AC(2, beat.length, SR);
  const bus = ctx.createGain(); bus.connect(ctx.destination);
  const src = ctx.createBufferSource(); src.buffer = beat; src.connect(bus); src.start(0);
  const beatPeak = peak(beat);
  let t = Math.min(3, beat.duration / 4), i = 0;
  while (t < beat.duration - 0.8) {
    const tag = list[i % list.length], d = tag.duration;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = tag; g.gain.value = Math.min(2.5, (0.8 * beatPeak) / peak(tag)) + 0.05; s.connect(g); g.connect(ctx.destination); s.start(t);
    // dip the beat a little under the tag so it is always heard
    bus.gain.setValueAtTime(1, Math.max(0, t - 0.08)); bus.gain.linearRampToValueAtTime(0.55, t); bus.gain.setValueAtTime(0.55, t + d); bus.gain.linearRampToValueAtTime(1, t + d + 0.2);
    t += Math.max(every, d + 2); i++;
  }
  const mixed = await ctx.startRendering();
  onProgress(0.35);
  return encodeMp3(mixed, name, p => onProgress(0.35 + p * 0.65));
}

export async function encodeMp3(buf, name, onProgress = () => {}, kbps = 128, suffix = '-tagged') {
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const enc = new Mp3Encoder(2, buf.sampleRate, kbps), block = 1152 * 32, out = [];
  const li = new Int16Array(block), ri = new Int16Array(block);
  const q = v => { v = v > 1 ? 1 : v < -1 ? -1 : v; return v < 0 ? v * 0x8000 : v * 0x7fff; };
  for (let i = 0, n = 0; i < L.length; i += block, n++) {
    const m = Math.min(block, L.length - i);
    for (let j = 0; j < m; j++) { li[j] = q(L[i + j]); ri[j] = q(R[i + j]); }
    const chunk = enc.encodeBuffer(li.subarray(0, m), ri.subarray(0, m)); if (chunk.length) out.push(chunk);
    if (n % 8 === 7) { onProgress(i / L.length); await yieldUi(); }
  }
  const end = enc.flush(); if (end.length) out.push(end);
  onProgress(1);
  return new File(out, name.replace(/\.[^.]+$/, '') + suffix + '.mp3', { type: 'audio/mpeg' });
}

/** Any audio file to a clean MP3 (no tags). Used for the buyers' MP3 and for kit/pack demos. */
export async function toMp3(file, kbps, onProgress = () => {}) {
  const buf = await decodeAudio(file); onProgress(0.2);
  return encodeMp3(buf, file.name, p => onProgress(0.2 + p * 0.8), kbps, '');
}

/** Where to take the untagged audio from when re-tagging an existing beat. */
export async function untaggedSource(existing) {
  const mp3 = existing?.files?.mp3?.[0];
  if (mp3?.path) { try { return await deliverableBlob(mp3); } catch (e) { /* fall back to the preview */ } }
  if (existing?.preview_path && !existing.preview_tagged) { const r = await fetch(publicUrl('previews', existing.preview_path)); if (r.ok) return await r.blob(); }
  return null;
}

/** Play an AudioBuffer once (tag previews). Returns a stop function. */
let pctx = null;
export function playBuffer(buf) {
  const AC = window.AudioContext || window.webkitAudioContext; pctx = pctx || new AC();
  if (pctx.state === 'suspended') pctx.resume();
  const s = pctx.createBufferSource(); s.buffer = buf; s.connect(pctx.destination); s.start();
  return () => { try { s.stop(); } catch (e) { /* done */ } };
}
