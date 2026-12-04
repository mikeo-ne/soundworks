// Hand-painted signboard sleeves for items without uploaded artwork.
import { pal, hash } from './catalog';
import { publicUrl } from './supabase';

const cache = new Map();
let fontsReady = null;
export const loadFonts = () => fontsReady || (fontsReady = Promise.all([
  document.fonts.load('40px Bungee'), document.fonts.load('20px "DM Mono"'),
]).catch(() => null));

function wrap(g, text, maxW, size) {
  g.font = size + 'px Bungee';
  const words = String(text).toUpperCase().split(' '), lines = []; let line = '';
  words.forEach(w => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
  lines.push(line); return lines;
}
export { wrap };

export function drawCover(it, S = 512) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), P = pal(it.genre);
  let seed = hash(it.id + 'cv'); const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  g.fillStyle = P.bg; g.fillRect(0, 0, S, S); const motif = hash(it.id) % 4; g.save();
  if (motif === 0) { g.translate(S * 0.74, S * 0.28); for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); if (i % 2) { g.fillStyle = P.a; g.beginPath(); g.moveTo(0, 0); g.lineTo(S, -S * 0.1); g.lineTo(S, S * 0.1); g.fill(); } } g.fillStyle = P.p; g.beginPath(); g.arc(0, 0, S * 0.13, 0, 7); g.fill(); }
  else if (motif === 1) { g.translate(S / 2, S * 0.3); g.rotate(-0.45); g.fillStyle = P.a; for (let i = -8; i < 8; i += 2) g.fillRect(-S, i * S * 0.045, S * 2, S * 0.045); }
  else if (motif === 2) { for (let k = 9; k > 0; k--) { g.fillStyle = k % 2 ? P.a : P.bg; g.beginPath(); g.arc(S * 0.7, S * 0.3, S * 0.045 * k, 0, 7); g.fill(); } }
  else { const n = 8, w = S / n; g.fillStyle = P.p; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * w, S * 0.06 + j * w * 0.62, w, w * 0.62); }
  g.restore();
  g.fillStyle = '#0E0E0E'; g.fillRect(0, S * 0.56, S, S * 0.44);
  g.font = `${Math.round(S * 0.045)}px "DM Mono"`; const tag = (it.genre || '').toUpperCase() + (it.type === 'kit' ? ' · ' + (it.kit_kind || 'KIT').toUpperCase() : '');
  const tw = g.measureText(tag).width; g.fillStyle = '#0E0E0E'; g.fillRect(S * 0.06, S * 0.06, tw + S * 0.06, S * 0.075); g.fillStyle = P.bg === '#0E0E0E' ? '#FFF6DF' : P.bg; g.fillText(tag, S * 0.09, S * 0.115);
  let size = S * 0.12, lines = wrap(g, it.title, S * 0.86, size); while (lines.length > 2 && size > S * 0.07) { size -= S * 0.01; lines = wrap(g, it.title, S * 0.86, size); }
  const y0 = S * 0.58 + size;
  lines.slice(0, 3).forEach((l, i) => { g.font = size + 'px Bungee'; g.fillStyle = P.a; g.fillText(l, S * 0.078, y0 + i * size * 1.02 + S * 0.008); g.fillStyle = '#FFF6DF'; g.fillText(l, S * 0.07, y0 + i * size * 1.02); });
  g.font = `${Math.round(S * 0.042)}px "DM Mono"`; g.fillStyle = '#FFF6DF'; g.globalAlpha = 0.85;
  const meta = [it.bpm ? it.bpm + ' BPM' : null, it.musical_key, it.producer?.name].filter(Boolean).join(' · ').toUpperCase();
  g.fillText(meta.slice(0, 40), S * 0.07, S * 0.93); g.globalAlpha = 1;
  for (let i = 0; i < S * 1.6; i++) { g.fillStyle = `rgba(${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${r() > 0.5 ? 255 : 0},${0.04 + r() * 0.05})`; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
  return c;
}

// URL for an <img>: the producer's upload if there is one, else a painted sleeve.
export function coverUrl(it) {
  if (it.cover_path) return publicUrl('covers', it.cover_path);
  const key = it.id + '|' + it.title + '|' + it.genre + '|' + (it.producer?.name || '');
  if (!cache.has(key)) cache.set(key, drawCover(it, 384).toDataURL('image/jpeg', 0.85));
  return cache.get(key);
}
export const clearCoverCache = () => cache.clear();
