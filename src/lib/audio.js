// One shared player: streams the producer's preview (good on mobile data), feeds an analyser for the 3D desk,
// and can lay the artist's own voice note over the beat ("vocal check").
import { useEffect, useState, useSyncExternalStore } from 'react';
import { supabase, publicUrl } from './supabase';

const subs = new Set();
let ver = 0;
const emit = () => { ver++; subs.forEach(f => f()); };
const st = { item: null, id: null, loading: false, error: null };
let audio = null, ctx = null, analyser = null, master = null, voxG = null, vox = null, voxSrc = null;
const vc = { on: true, vol: 0.9, off: 0, name: null };
const fr = new Uint8Array(128), tw = new Uint8Array(256);
const counted = new Set();

function ensure() {
  if (audio) return;
  audio = new Audio();
  audio.crossOrigin = 'anonymous';
  audio.preload = 'none';
  audio.loop = true;
  audio.addEventListener('playing', () => { st.loading = false; emit(); });
  audio.addEventListener('waiting', () => { st.loading = true; emit(); });
  audio.addEventListener('pause', emit);
  audio.addEventListener('error', () => { if (st.id) { st.error = 'This preview could not be played.'; st.loading = false; st.id = null; emit(); } });
  audio.addEventListener('seeked', () => syncVox());
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    const src = ctx.createMediaElementSource(audio);
    analyser = ctx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.75;
    master = ctx.createGain(); voxG = ctx.createGain(); voxG.gain.value = vc.vol;
    src.connect(master); voxG.connect(master); master.connect(analyser); analyser.connect(ctx.destination);
  } catch (e) { ctx = null; }
}
function stopVox() { if (voxSrc) { try { voxSrc.stop(); } catch (e) { /* already stopped */ } voxSrc = null; } }
function syncVox() {
  stopVox();
  if (!vox || !vc.on || !ctx || !audio || audio.paused) return;
  const pos = audio.currentTime, from = Math.max(0, pos - vc.off);
  if (from >= vox.duration) return;
  voxSrc = ctx.createBufferSource(); voxSrc.buffer = vox; voxSrc.connect(voxG);
  voxSrc.start(ctx.currentTime + Math.max(0, vc.off - pos), from);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && audio && !audio.paused) Engine.stop(); });

export const Engine = {
  subscribe: f => { subs.add(f); return () => subs.delete(f); },
  getVer: () => ver,
  getId: () => st.id,
  item: () => st.item,
  isLoading: id => st.id === id && st.loading,
  error: () => st.error,
  async play(item, frac = 0) {
    const url = publicUrl('previews', item?.preview_path);
    if (!url) { st.error = 'No preview uploaded for this item yet.'; emit(); return; }
    ensure(); st.error = null;
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (st.item?.id !== item.id) { audio.src = url; st.item = item; }
    st.id = item.id; st.loading = true; emit();
    try {
      if (frac && isFinite(audio.duration)) audio.currentTime = frac * audio.duration;
      await audio.play(); syncVox();
      if (!counted.has(item.id)) { counted.add(item.id); supabase.rpc('count_play', { pid: item.id }).then(() => {}, () => {}); }
    } catch (e) { if (e?.name !== 'AbortError') { st.error = 'Tap play again to start the preview.'; st.id = null; st.loading = false; emit(); } }
  },
  stop() { if (audio) audio.pause(); stopVox(); st.id = null; st.loading = false; emit(); },
  toggle(item) { st.id === item.id ? Engine.stop() : Engine.play(item); },
  seek(item, f) {
    if (st.id === item.id && audio && isFinite(audio.duration)) { audio.currentTime = f * audio.duration; syncVox(); emit(); }
    else Engine.play(item, f);
  },
  progress() { return audio && isFinite(audio.duration) && audio.duration ? audio.currentTime / audio.duration : 0; },
  time() { return audio ? [audio.currentTime || 0, isFinite(audio.duration) ? audio.duration : 0] : [0, 0]; },
  levels() { if (!analyser || !st.id || !audio || audio.paused) return null; analyser.getByteFrequencyData(fr); analyser.getByteTimeDomainData(tw); return { fr, tw }; },
  vox: () => vc, hasVox: () => !!vox,
  async loadVox(file) {
    ensure(); if (!ctx) throw new Error('Your browser cannot mix audio here.');
    vox = await ctx.decodeAudioData(await file.arrayBuffer()); vc.name = file.name; vc.on = true; syncVox(); emit();
  },
  clearVox() { stopVox(); vox = null; vc.name = null; emit(); },
  setVox(p) { Object.assign(vc, p); if (voxG && ctx) voxG.gain.setTargetAtTime(vc.vol, ctx.currentTime, 0.02); if ('on' in p || 'off' in p) syncVox(); emit(); },
};

export const usePlaying = () => useSyncExternalStore(Engine.subscribe, Engine.getId);
export const useAudioVer = () => useSyncExternalStore(Engine.subscribe, Engine.getVer);
export function useProgress(active) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!active) { setP(0); return undefined; }
    let r; const loop = () => { setP(Engine.progress()); r = requestAnimationFrame(loop); }; loop();
    return () => cancelAnimationFrame(r);
  }, [active]);
  return p;
}
// A stable waveform-looking strip per item (real peaks would need the whole file downloaded first).
export function fakePeaks(id, n) {
  let s = [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1;
  const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  return Array.from({ length: n }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.45 + r() * 2)) * (i < n * 0.12 ? 0.6 : 1) + 0.2 * r());
}
