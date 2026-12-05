// Store rules shared by every screen. Studio prices must match supabase/functions/_shared/store.ts.
export const RATE = 3700; // indicative UGX per USD, display only
export const GENRES = ['Afrobeat', 'Kidandali', 'Dancehall', 'Hip Hop', 'Amapiano', 'RnB', 'Gospel', 'Other'];
export const MOODS = ['Romantic', 'Energetic', 'Party', 'Dark', 'Uplifting', 'Chill', 'Spiritual', 'Aggressive'];
export const KIT_KINDS = ['Drum kit', 'One-shots', 'Loop kit', 'MIDI pack', 'Preset bank'];
export const PACK_KINDS = ['Sound pack', 'Sample pack', 'Vocal pack', 'FX pack', 'Instrument pack'];
/** Kits and sound packs are both stored as type 'kit'; the kind decides which shelf tab they sit on. */
export const isPack = p => p?.type === 'kit' && PACK_KINDS.includes(p.kit_kind);
export const shelfKind = p => p?.type === 'beat' ? 'beat' : isPack(p) ? 'pack' : 'kit';
const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEYS_ALL = NOTES.flatMap(k => [k + ' maj', k + ' min']);

export const PAL = {
  Afrobeat: { bg: '#FFD21F', a: '#E3261B', p: '#0E0E0E' }, Kidandali: { bg: '#E3261B', a: '#FFD21F', p: '#0E0E0E' },
  Dancehall: { bg: '#12A150', a: '#FFD21F', p: '#0E0E0E' }, 'Hip Hop': { bg: '#1F3FD1', a: '#FFD21F', p: '#FFF6DF' },
  Amapiano: { bg: '#FF8A1F', a: '#1F3FD1', p: '#0E0E0E' }, RnB: { bg: '#B23A8E', a: '#FFD21F', p: '#FFF6DF' },
  Gospel: { bg: '#FFF6DF', a: '#E3261B', p: '#0E0E0E' }, Other: { bg: '#A7A091', a: '#E3261B', p: '#0E0E0E' },
};
export const pal = g => PAL[g] || PAL.Other;

/* Licence tiers in BeatStars' usual shape. SAMPLE TERMS: an advocate must review before real use. */
export const LICENSES = [
  { id: 'basic', label: 'MP3 Lease', files: 'Untagged MP3', limit: '2,500 copies · 50,000 streams', good: 'Demos, mixtapes, Audiomack and Boomplay drops', needs: 'mp3' },
  { id: 'wav', label: 'WAV Lease', files: 'MP3 + WAV', limit: '5,000 copies · 100,000 streams', good: 'Proper single releases on every platform', needs: 'wav' },
  { id: 'stems', label: 'Trackout Lease', files: 'MP3 + WAV + all stems', limit: '10,000 copies · 250,000 streams', good: 'Releases your engineer will mix properly', needs: 'stems' },
  { id: 'unl', label: 'Unlimited Lease', files: 'MP3 + WAV + all stems', limit: 'No caps · still non-exclusive', good: 'Songs you expect to blow, without owning the beat', needs: 'stems' },
  { id: 'excl', label: 'Exclusive', files: 'Every file + project notes', limit: 'Full rights · the beat leaves the store', good: 'Campaigns, albums, brand deals', needs: 'stems' },
];
export const ORDER = LICENSES.map(l => l.id);
export const L = id => LICENSES.find(l => l.id === id) || { id, label: id === 'kit' ? 'Kit licence' : id, files: '', limit: '' };
export const TERMS = {
  basic: { kind: 'Non-exclusive', term: 'Until the song passes a limit below', sales: '2,500 copies (downloads or physical)', streams: '50,000 audio streams', video: '1 music video', radio: '2 radio or TV stations', live: 'Paid live shows allowed', files: 'Untagged MP3' },
  wav: { kind: 'Non-exclusive', term: 'Until the song passes a limit below', sales: '5,000 copies', streams: '100,000 audio streams', video: '1 music video', radio: '2 radio or TV stations', live: 'Paid live shows allowed', files: 'Untagged MP3 and WAV' },
  stems: { kind: 'Non-exclusive', term: 'Until the song passes a limit below', sales: '10,000 copies', streams: '250,000 audio streams', video: '3 music videos', radio: 'Unlimited radio and TV stations', live: 'Paid live shows allowed', files: 'MP3, WAV and every stem' },
  unl: { kind: 'Non-exclusive', term: 'No expiry', sales: 'Unlimited', streams: 'Unlimited', video: 'Unlimited', radio: 'Unlimited', live: 'Unlimited', files: 'MP3, WAV and every stem' },
  excl: { kind: 'Exclusive', term: 'No expiry', sales: 'Unlimited', streams: 'Unlimited', video: 'Unlimited', radio: 'Radio, TV, film and ads', live: 'Unlimited', files: 'All files and project notes' },
};
export const CAPS = { basic: { streams: 50000, sales: 2500, videos: 1, radio: 2 }, wav: { streams: 100000, sales: 5000, videos: 1, radio: 2 }, stems: { streams: 250000, sales: 10000, videos: 3, radio: Infinity } };
export const GRANTS = { basic: ['mp3'], wav: ['mp3', 'wav'], stems: ['mp3', 'wav', 'stems'], unl: ['mp3', 'wav', 'stems'], excl: ['mp3', 'wav', 'stems'], kit: ['kit'] };
export const GROUP_LABEL = { mp3: 'MP3', wav: 'WAV', stems: 'Stems', kit: 'Kit files' };

export const priceOf = (p, t) => Math.round(Number(p?.prices?.[t]) || 0);
export const tiersFor = p => p.type === 'beat' ? LICENSES.filter(l => priceOf(p, l.id) > 0) : [];
export const fromPrice = p => p.type === 'kit' ? priceOf(p, 'kit') : Math.min(...tiersFor(p).map(l => priceOf(p, l.id)).concat([Infinity]));
export const nextTier = (p, t) => { for (let i = ORDER.indexOf(t) + 1; i < ORDER.length; i++) if (priceOf(p, ORDER[i]) > 0) return ORDER[i]; return null; };

export const SERVICES = {
  mixing: { name: 'Mixing', icon: 'SlidersHorizontal', tierLabel: 'Stem count', includedRev: 2,
    tiers: [['m1', 'Up to 16 stems', 250000], ['m2', '17–32 stems', 400000], ['m3', '33–64 stems', 650000]],
    deliverables: ['Stereo mix, WAV 24-bit', 'MP3 for phone checks', 'Instrumental + acapella'],
    addons: [['tune', 'Vocal tuning and timing', 80000], ['clean', 'Clean radio edit', 60000]] },
  mastering: { name: 'Mastering', icon: 'Gauge', tierLabel: 'Project size', includedRev: 1,
    tiers: [['s1', 'Single', 120000], ['s2', 'EP, up to 6', 550000], ['s3', 'Album, up to 14', 1100000]],
    deliverables: ['Streaming master, about −14 LUFS', 'Loud club master', 'MP3 320 for radio and WhatsApp'],
    addons: [['stemm', 'Stem mastering', 150000], ['cleanm', 'Clean master', 40000]] },
  remake: { name: 'Beat Remake', icon: 'Wand2', tierLabel: 'Remake depth', includedRev: 2,
    tiers: [['r1', 'From reference', 350000], ['r2', '+ new arrangement', 600000], ['r3', '+ stems + vocal production', 950000]],
    deliverables: ['Beat WAV + MP3', 'Trackout stems', 'Key and tempo matched to your vocal'],
    addons: [['gtr', 'Live guitar session', 120000], ['perc', 'Live ngoma and shakers', 100000]] },
};
export const SVC_LABEL = { mixing: 'Mixing', mastering: 'Mastering', remake: 'Beat remake' };
export const SPEEDS = [['std', '7 days', 1], ['exp', '72 hours', 1.35], ['rush', '24 hours', 1.75]];
export const EXTRA_REV = 40000;
export function quote(c) {
  const S = SERVICES[c.service], tier = S.tiers.find(t => t[0] === c.tier) || S.tiers[0], sp = SPEEDS.find(s => s[0] === c.speed) || SPEEDS[0];
  const base = tier[2], rush = Math.round(base * (sp[2] - 1) / 1000) * 1000, adds = S.addons.filter(a => (c.addons || []).includes(a[0]));
  const extra = c.extra || 0, total = base + rush + adds.reduce((t, a) => t + a[2], 0) + extra * EXTRA_REV;
  return { S, tier, sp, base, rush, adds, extra, total, revisions: S.includedRev + extra };
}

export const money = (ugx, cur) => cur === 'USD' ? '$' + Math.round(ugx / RATE).toLocaleString('en-US') : 'UGX ' + Math.round(ugx).toLocaleString('en-US');
export const kUGX = (ugx, cur) => cur === 'USD' ? money(ugx, cur) : ugx >= 1e6 ? (ugx / 1e6).toFixed(1).replace('.0', '') + 'M' : Math.round(ugx / 1000) + 'k';
export const mmss = s => (isFinite(s) ? Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') : '0:00');
export const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1;
export const normPhone = v => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('256')) d = '0' + d.slice(3); return d; };
export const MTN = ['076', '077', '078', '079'], AIRTEL = ['070', '074', '075'];
export const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
export const ago = d => { const h = Math.round((Date.now() - new Date(d)) / 36e5); return h < 1 ? 'just now' : h < 24 ? h + 'h ago' : Math.round(h / 24) + 'd ago'; };
export const dateGB = (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString('en-GB', o);
export const ls = {
  get(k, d) { try { const v = localStorage.getItem('ksw-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ksw-' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};
