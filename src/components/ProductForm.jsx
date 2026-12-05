import { useEffect, useMemo, useState } from 'react';
import { supabase, errText, publicUrl } from '../lib/supabase';
import { GENRES, KEYS_ALL, KIT_KINDS, PACK_KINDS, LICENSES, MOODS, ORDER, fmtSize, GROUP_LABEL, isPack } from '../lib/catalog';
import { loadTags, tagBeat, tagSummary, toMp3, untaggedSource } from '../lib/tagger';
import { useStore } from '../lib/store';
import { fileStore, putDeliverable, removeDeliverables } from '../lib/files';
import { clearCoverCache } from '../lib/covers';
import { DropHint, DropZone, ErrLine, Ic, PickButton, Spin, inputCls, lbl } from './ui';

const MAX_PREVIEW = 25 * 1048576, MAX_SOURCE = 400 * 1048576, MAX_COVER = 5 * 1048576;
const clean = n => n.normalize('NFKD').replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_').slice(-80) || 'file';
const GROUPS_FOR = type => type === 'kit' ? ['kit'] : ['mp3', 'wav', 'stems'];
const NEEDS = { basic: 'mp3', wav: 'wav', stems: 'stems', unl: 'stems', excl: 'stems' };
const ACCEPT = { mp3: 'audio/mpeg,audio/mp3,.mp3', wav: 'audio/wav,audio/x-wav,audio/wave,.wav', stems: '.zip,.rar,.7z,audio/*,.wav,.mp3,.aif,.aiff,.flac', kit: '.zip,.rar,.7z' };
const ACCEPT_PREVIEW = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg', ACCEPT_COVER = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
const HINT = {
  mp3: 'The untagged MP3 every licence includes.',
  wav: 'Untagged WAV for the WAV Lease and up.',
  stems: 'A ZIP of every stem (or several files). Unlocks Trackout, Unlimited and Exclusive.',
  kit: 'A ZIP with every sound in it.',
};

export function ProductForm({ existing, onDone, onCancel }) {
  const { uid, account, profile, notify, settings } = useStore();
  const edit = !!existing;
  const [kind, setKind] = useState(existing ? (existing.type === 'beat' ? 'beat' : isPack(existing) ? 'pack' : 'kit') : 'beat');
  const type = kind === 'beat' ? 'beat' : 'kit', kitWord = kind === 'pack' ? 'pack' : 'kit';
  const defaults = account?.default_prices || {};
  const [f, setF] = useState(() => ({
    title: existing?.title || '', genre: existing?.genre || 'Afrobeat', bpm: existing?.bpm ? String(existing.bpm) : '', key: existing?.musical_key || 'A min',
    mood: existing?.mood || 'Energetic', kit_kind: existing?.kit_kind || 'Drum kit', tags: (existing?.tags || []).join(', '), description: existing?.description || '',
    contents: existing?.contents || '', offers: existing ? existing.offers_on : profile?.accept_offers !== false,
    co: existing?.split?.name || '', coPct: existing?.split?.pct ? String(existing.split.pct) : '', rights: edit,
    prices: Object.fromEntries([...ORDER, 'kit'].map(t => [t, String(existing ? (existing.prices?.[t] || '') : (t === 'kit' ? 90000 : defaults[t] || ''))])),
    on: Object.fromEntries(ORDER.map(t => [t, existing ? (Number(existing.prices?.[t]) || 0) > 0 : true])),
  }));
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const [preview, setPreview] = useState(null), [prevDur, setPrevDur] = useState(null), [cover, setCover] = useState(null);
  const [files, setFiles] = useState({ mp3: [], wav: [], stems: [], kit: [] });
  const [links, setLinks] = useState({ mp3: '', wav: '', stems: '', kit: '' });
  const [useLink, setUseLink] = useState({ mp3: false, wav: false, stems: false, kit: false });
  const [err, setErr] = useState({}), [busy, setBusy] = useState(false), [progress, setProgress] = useState('');
  const canRetag = edit && type === 'beat' && (!!existing.files?.mp3?.length || !existing.preview_tagged);
  const [retag, setRetag] = useState(false);
  // Every beat preview carries the voice tags: new beats, new previews and untagged previews are always tagged.
  const mustTag = type === 'beat' && (!edit || !!preview || !existing?.preview_tagged);
  const addTag = mustTag || retag;
  const pickKind = k => { setKind(k); setErr({}); setNotes({}); if (k !== 'beat') set('kit_kind', (k === 'pack' ? PACK_KINDS : KIT_KINDS)[0]); };
  const coverPreview = useMemo(() => cover ? URL.createObjectURL(cover) : (existing?.cover_path ? publicUrl('covers', existing.cover_path) : null), [cover, existing]);

  useEffect(() => { if (!edit) return; supabase.from('product_links').select('*').eq('product_id', existing.id).then(({ data }) => {
    const l = {}, u = {}; (data || []).forEach(r => { l[r.grp] = r.url; u[r.grp] = true; }); setLinks(p => ({ ...p, ...l })); setUseLink(p => ({ ...p, ...u })); }); }, [edit, existing]);

  const [MAX_DELIVER, setMaxDeliver] = useState(50 * 1048576);
  useEffect(() => { fileStore().then(st => setMaxDeliver(st.max)); }, []);
  const maxLabel = MAX_DELIVER >= 1024 * 1048576 ? Math.floor(MAX_DELIVER / (1024 * 1048576)) + ' GB' : Math.round(MAX_DELIVER / 1048576) + ' MB';

  const existingFiles = g => existing?.files?.[g] || [];
  const has = g => (useLink[g] ? /^https:\/\/\S+$/.test(links[g].trim()) : (files[g].length > 0 || existingFiles(g).length > 0));
  const locked = t => !hasEff(NEEDS[t]);
  // Beats: the preview is always built by the site. Source = the audio dropped on the preview, else the WAV, else the MP3.
  const isMp3 = x => /mpeg|mp3/i.test((x?.type || '') + (x?.name || ''));
  const isWav = x => /wav|wave/i.test((x?.type || '') + (x?.name || ''));
  const beatSource = type === 'beat' ? (preview || (!useLink.wav && files.wav[0]) || (!useLink.mp3 && files.mp3[0]) || null) : null;
  // Buyers' MP3: made automatically from the WAV (or the preview audio) when the producer didn't add one.
  const mp3From = type === 'beat' && !has('mp3') && !useLink.mp3 ? ((!useLink.wav && files.wav[0]) || preview || null) : null;
  // A WAV dropped on the preview also becomes the WAV Lease file, if it fits.
  const wavFromPreview = type === 'beat' && preview && isWav(preview) && preview.size <= MAX_DELIVER && !useLink.wav && !files.wav.length && !existingFiles('wav').length;
  const hasEff = g => has(g) || (g === 'mp3' && !!mp3From) || (g === 'wav' && wavFromPreview);

  const pickPreview = async file => {
    if (!file) return; setPreview(file); setPrevDur(null);
    try { const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; const b = await new AC(1, 44100, 44100).decodeAudioData(await file.arrayBuffer()); setPrevDur(b.duration); } catch (e) { setPrevDur(-1); }
  };
  const addFiles = (g, list) => { setErr(e => ({ ...e, ['f_' + g]: undefined })); setNotes(x => ({ ...x, ['f_' + g]: undefined })); setFiles(p => ({ ...p, [g]: g === 'stems' ? [...p[g], ...[...list].filter(x => !p[g].some(y => y.name === x.name))] : [...list].slice(0, 1) })); };
  const [notes, setNotes] = useState({});
  const reject = key => n => setNotes(x => ({ ...x, [key]: n + (n > 1 ? ' files weren’t the right type and were' : ' file wasn’t the right type and was') + ' skipped.' }));
  const note = key => err[key] || notes[key];

  const validate = () => {
    const er = {};
    if (!f.title.trim()) er.title = 'Give it a title.';
    if (type === 'beat' && !(+f.bpm >= 50 && +f.bpm <= 220)) er.bpm = 'BPM between 50 and 220.';
    if (!edit && !preview && !beatSource) er.preview = type === 'beat' ? 'Drop your beat here (WAV or MP3). We make the tagged preview from it.' : 'Add a preview so people can listen.';
    if (preview && prevDur === -1) er.preview = 'That file could not be read as audio.';
    if (preview && preview.size > MAX_SOURCE) er.preview = 'That file is over 400 MB. Export the beat as a WAV or MP3 and try again.';
    if (cover && cover.size > MAX_COVER) er.cover = 'Cover art must be under 5 MB.';
    if (cover && !/^image\/(jpeg|png|webp)$/.test(cover.type)) er.cover = 'Use a JPG, PNG or WebP image.';
    for (const g of GROUPS_FOR(type)) {
      if (useLink[g] && links[g].trim() && !/^https:\/\/\S+$/.test(links[g].trim())) er['f_' + g] = 'Paste a full https:// link.';
      const big = files[g].find(x => x.size > MAX_DELIVER); if (big && !useLink[g]) er['f_' + g] = big.name + ' is over ' + maxLabel + '. Use a Google Drive or Dropbox link instead.';
    }
    if (type === 'beat') {
      if (!hasEff('mp3')) er.f_mp3 = 'Add the untagged MP3 buyers get, or a WAV and we make the MP3 from it.';
      const on = ORDER.filter(t => t === 'basic' || (f.on[t] && !locked(t)));
      if (+f.prices.basic < 20000) er.prices = 'MP3 Lease from UGX 20,000.';
      for (let i = 1; i < on.length && !er.prices; i++) if (+f.prices[on[i]] <= +f.prices[on[i - 1]]) er.prices = LICENSES.find(l => l.id === on[i]).label + ' should cost more than the ' + LICENSES.find(l => l.id === on[i - 1]).label + '.';
    } else {
      if (!has('kit')) er.f_kit = 'Add the ' + kitWord + ' ZIP or a download link.';
      if (+f.prices.kit < 10000) er.prices = (kind === 'pack' ? 'Sound packs' : 'Kits') + ' from UGX 10,000.';
    }
    if (f.co.trim() && !(+f.coPct > 0 && +f.coPct < 100)) er.co = 'Co-producer share as a percentage, 1–99.';
    if (!f.rights) er.rights = 'Confirm you own this and any samples are cleared.';
    setErr(er);
    if (Object.keys(er).length) setTimeout(() => document.querySelector('[data-err]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    return !Object.keys(er).length;
  };

  const submit = async e => {
    e.preventDefault(); if (!validate()) return; setBusy(true);
    const pid = existing?.id || crypto.randomUUID(); const uploaded = [], newFiles = [];
    const put = async (bucket, path, file) => {
      setProgress('Uploading ' + file.name + '…');
      const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type || undefined, cacheControl: '3600' });
      if (error) throw new Error(file.name + ': ' + error.message); uploaded.push([bucket, path]);
    };
    try {
      const row = {
        id: pid, producer_id: uid, type, title: f.title.trim(), genre: f.genre, bpm: type === 'beat' || f.bpm ? (+f.bpm || null) : null, musical_key: type === 'beat' ? f.key : null,
        mood: f.mood, kit_kind: type === 'kit' ? f.kit_kind : null, tags: f.tags.split(',').map(t => t.trim()).filter(Boolean).slice(0, 8),
        description: f.description.trim().slice(0, 600), contents: f.contents.trim().slice(0, 200), offers_on: type === 'beat' && f.offers,
        split: f.co.trim() ? { name: f.co.trim().slice(0, 60), pct: +f.coPct } : null,
        prices: type === 'kit' ? { kit: Math.round(+f.prices.kit) } : Object.fromEntries(ORDER.map(t => [t, t === 'basic' || (f.on[t] && !locked(t)) ? Math.round(+f.prices[t]) : 0])),
      };
      let pv = type === 'beat' ? null : preview;
      // Kits and packs: big or non-MP3 demos are turned into a light MP3 for streaming.
      if (pv && (!isMp3(pv) || pv.size > MAX_PREVIEW)) pv = await toMp3(pv, 128, p => setProgress('Making the preview MP3… ' + Math.round(p * 100) + '%'));
      const extra = {};
      if (mp3From) extra.mp3 = [await toMp3(mp3From, 320, p => setProgress('Making the MP3 buyers get… ' + Math.round(p * 100) + '%'))];
      if (wavFromPreview) extra.wav = [preview];
      if (type === 'beat' && (beatSource || (addTag && canRetag))) {
        setProgress('Preparing your voice tags…');
        const tags = await loadTags({ settings, profile });
        const source = beatSource || await untaggedSource(existing);
        if (!source) throw new Error('No untagged audio to tag. Drop your beat on the preview box.');
        pv = await tagBeat(source, tags, (beatSource?.name) || existing.title, p => setProgress('Making the tagged preview… ' + Math.round(p * 100) + '%'));
        row.preview_tagged = true;
      }
      if (pv) { const ext = (pv.name.split('.').pop() || 'mp3').toLowerCase(); const path = `${uid}/${pid}/preview-${Date.now()}.${ext}`; await put('previews', path, pv); row.preview_path = path; }
      if (cover) { const ext = cover.type.split('/')[1].replace('jpeg', 'jpg'); const path = `${uid}/${pid}/cover-${Date.now()}.${ext}`; await put('covers', path, cover); row.cover_path = path; }
      const fileMeta = { ...(existing?.files || {}) };
      for (const g of GROUPS_FOR(type)) {
        if (useLink[g]) { fileMeta[g] = []; continue; }
        const list = files[g].length ? files[g] : (extra[g] || []);
        if (!list.length) continue;
        fileMeta[g] = [];
        for (const file of list) { const path = `${uid}/${pid}/${g}/${clean(file.name)}`; setProgress('Uploading ' + file.name + '…'); const rec = await putDeliverable(path, file, p => setProgress('Uploading ' + file.name + '… ' + Math.round(p * 100) + '%')); newFiles.push(rec); fileMeta[g].push(rec); }
      }
      row.files = fileMeta;
      setProgress('Saving the listing…');
      const q = edit ? supabase.from('products').update(row).eq('id', pid) : supabase.from('products').insert({ ...row, status: 'live' });
      const { error } = await q; if (error) throw error;
      for (const g of GROUPS_FOR(type)) {
        if (useLink[g] && links[g].trim()) await supabase.from('product_links').upsert({ product_id: pid, producer_id: uid, grp: g, url: links[g].trim() }, { onConflict: 'product_id,grp' });
        else await supabase.from('product_links').delete().eq('product_id', pid).eq('grp', g);
      }
      if (edit && pv && existing.preview_path) supabase.storage.from('previews').remove([existing.preview_path]);
      if (edit && cover && existing.cover_path) supabase.storage.from('covers').remove([existing.cover_path]);
      clearCoverCache(); notify(edit ? 'Listing updated' : row.title + ' is live in the store'); onDone?.(pid);
    } catch (x) {
      if (!edit && uploaded.length) for (const [b, p] of uploaded) supabase.storage.from(b).remove([p]);
      if (!edit && newFiles.length) removeDeliverables(newFiles);
      setErr({ form: errText(x) });
    } finally { setBusy(false); setProgress(''); }
  };

  const checks = type === 'beat'
    ? [['Preview to listen to', edit || (!!beatSource && prevDur !== -1)], ['Untagged MP3', hasEff('mp3')], ['WAV for WAV Lease', hasEff('wav')], ['Stems for Trackout and up', has('stems')], ['Rights confirmed', f.rights]]
    : [['Preview to listen to', edit || (!!preview && prevDur !== -1)], [kind === 'pack' ? 'Pack files' : 'Kit files', has('kit')], ['Rights confirmed', f.rights]];
  if (type === 'beat') checks.splice(1, 0, ['Voice tags on the preview', !!beatSource || addTag || (edit && existing.preview_tagged)]);

  return (<form onSubmit={submit} noValidate className="grid gap-6">
    {!edit && <div className="grid grid-cols-3 gap-2 max-w-[720px]">{[['beat', 'Beat', 'Leases and exclusives, with MP3, WAV and stems', 'Disc3'], ['kit', 'Kit', 'Drum kits, one-shots, loop kits, MIDI, presets', 'Package'], ['pack', 'Sound pack', 'Sample, vocal, FX and instrument packs', 'Music']].map(([v, l, d, ic]) =>
      <button type="button" key={v} aria-pressed={kind === v} onClick={() => pickKind(v)} className={'text-left rounded-md border-2 p-3 ' + (kind === v ? 'border-yel bg-yel text-ink' : 'border-ln')}>
        <Ic n={ic} size={22} /><span className="block font-extrabold mt-1">{l}</span><span className="block text-[13px] leading-snug">{d}</span></button>)}</div>}

    <div className="grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-6">
      <div className="grid gap-5 content-start">
        <section className="grid gap-3"><p className="font-extrabold">1 · Preview and artwork</p>
          <DropZone inputId="pf-prev" accept={ACCEPT_PREVIEW} onFiles={fs => { setErr(e => ({ ...e, preview: undefined })); setNotes(x => ({ ...x, preview: undefined })); pickPreview(fs[0]); }} onReject={reject('preview')}>
            {preview ? <div className="flex items-center gap-3"><span className="text-grn"><Ic n="FileAudio" size={26} /></span><div className="flex-1 min-w-0"><p className="font-bold truncate">{preview.name}</p>
              <p className="text-[13px] text-mut2 font-mono">{fmtSize(preview.size)}{prevDur > 0 ? ' · ' + Math.round(prevDur) + 's' : prevDur === -1 ? ' · unreadable' : ' · reading…'}</p></div>
              <button type="button" onClick={() => { setPreview(null); setPrevDur(null); }} className="text-[13px] underline text-mut2">Change</button></div>
              : <><p className="font-bold">{type === 'beat' ? 'Your beat' : 'Preview'} {edit ? '(keep current or replace)' : ''}</p><p className="text-[13px] text-mut2 mt-1">{type === 'beat' ? 'Drop the clean WAV or MP3, any size. We make the light MP3 preview with voice tags for you.' : 'A short demo of what’s inside. Any audio file: big WAVs are turned into an MP3 for you.'}</p>
                {type === 'beat' && beatSource && <p className="text-[13px] text-grn mt-1 flex gap-1.5 items-center"><Ic n="Check" size={14} />Preview will be made from {beatSource.name}.</p>}
                <div className="mt-3 flex flex-wrap items-center gap-3"><PickButton htmlFor="pf-prev" strong>Choose audio</PickButton><DropHint what="your audio" /></div></>}
            <ErrLine>{note('preview')}</ErrLine>
            {type === 'beat' && <div className="mt-3 rounded bg-ink p-3 text-[14px]">
              {mustTag ? <p className="flex gap-2 items-start"><Ic n="Mic" size={16} className="mt-0.5 shrink-0 text-[#FFD21F]" />
                <span><b>Voice tags are added automatically</b>
                  <span className="block text-mut2 text-[13px]">{tagSummary({ settings, profile })}{edit && !preview ? (existing.files?.mp3?.length ? ' Made from your untagged MP3 when you save.' : ' Made from the current preview when you save.') : ''} Buyers’ files stay clean. Change your tag under Profile.</span></span></p>
                : canRetag ? <label className="flex gap-2 items-start"><input type="checkbox" id="pf-tag" checked={retag} onChange={e => setRetag(e.target.checked)} className="w-5 h-5 mt-0.5 accent-[#FFD21F]" />
                <span><b>Re-tag the preview</b>
                  <span className="block text-mut2 text-[13px]">Preview already carries voice tags. Tick this to remix it with the current tags. {tagSummary({ settings, profile })}</span></span></label>
                : <p className="flex gap-2 items-center text-grn"><Ic n="CheckCircle2" size={16} />Preview carries your voice tags. To re-tag it, upload a new preview or add the untagged MP3 below.</p>}
            </div>}
          </DropZone>
          <DropZone inputId="pf-cover" accept={ACCEPT_COVER} onFiles={fs => { setErr(e => ({ ...e, cover: undefined })); setNotes(x => ({ ...x, cover: undefined })); setCover(fs[0]); }} onReject={reject('cover')} className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-sm bg-ink overflow-hidden shrink-0 flex items-center justify-center">{coverPreview ? <img src={coverPreview} alt="" className="w-full h-full object-cover" /> : <Ic n="Image" size={26} className="text-mut2" />}</div>
            <div className="flex-1"><p className="font-bold">Cover art (optional)</p><p className="text-[13px] text-mut2">Square JPG or PNG, under 5 MB. Without one we paint a signboard sleeve.</p>
              <div className="mt-2 flex flex-wrap items-center gap-3"><PickButton htmlFor="pf-cover">{coverPreview ? 'Replace' : 'Add artwork'}</PickButton><DropHint what="an image" /></div>
              <ErrLine>{note('cover')}</ErrLine></div>
          </DropZone>
        </section>

        <section className="grid gap-3"><p className="font-extrabold">2 · Files buyers get</p>
          <p className="text-[13px] text-mut2 -mt-1">Kept private. Each buyer can only download the files their licence covers, after payment. Uploads up to {maxLabel} each{MAX_DELIVER < 1024 * 1048576 ? '; for bigger files paste a Google Drive or Dropbox link' : ''}.</p>
          {GROUPS_FOR(type).map(g => <DropZone key={g} inputId={useLink[g] ? undefined : 'pf-file-' + g} accept={ACCEPT[g]} multiple={g === 'stems'} onFiles={fs => { if (useLink[g]) setUseLink(p => ({ ...p, [g]: false })); addFiles(g, fs); }} onReject={reject('f_' + g)}>
            <div className="flex items-center gap-2 flex-wrap"><p className="font-bold mr-auto">{g === 'kit' && kind === 'pack' ? 'Pack files' : GROUP_LABEL[g]}{g === 'mp3' || g === 'kit' ? '' : ' (optional)'}</p>
              <div className="flex text-[13px] font-bold border-2 border-ln rounded overflow-hidden">{[['file', 'Upload'], ['link', 'Link']].map(([v, l]) =>
                <button type="button" key={v} aria-pressed={(v === 'link') === useLink[g]} onClick={() => setUseLink(p => ({ ...p, [g]: v === 'link' }))} className={'px-3 h-8 ' + ((v === 'link') === useLink[g] ? 'bg-crm text-ink' : 'text-mut2')}>{l}</button>)}</div></div>
            <p className="text-[13px] text-mut2 mt-1">{HINT[g]}</p>
            {g === 'mp3' && mp3From && !files.mp3.length && <p className="mt-2 text-[13px] text-grn flex gap-1.5 items-center"><Ic n="Check" size={14} />We’ll make a 320 kbps MP3 from {mp3From.name} when you publish.</p>}
            {g === 'wav' && wavFromPreview && <p className="mt-2 text-[13px] text-grn flex gap-1.5 items-center"><Ic n="Check" size={14} />Using {preview.name} from the beat box.</p>}
            {g === 'wav' && type === 'beat' && preview && isWav(preview) && preview.size > MAX_DELIVER && !useLink.wav && !files.wav.length && !existingFiles('wav').length &&
              <p className="mt-2 text-[13px] text-mut2">{preview.name} is over {maxLabel}, so it can’t be stored here. To sell the WAV Lease, paste a Google Drive or Dropbox link to it.</p>}
            {useLink[g] ? <input id={'pf-link-' + g} className={inputCls + ' mt-2'} placeholder="https://drive.google.com/…" value={links[g]} onChange={e => setLinks(p => ({ ...p, [g]: e.target.value }))} />
              : <div className="mt-2 grid gap-1.5">
                {files[g].map(x => <div key={x.name} className="flex items-center gap-2 text-[13px] bg-ink rounded px-2 py-1.5"><Ic n="FileAudio" size={15} /><span className="flex-1 truncate font-mono">{x.name}</span><span className="font-mono text-mut2">{fmtSize(x.size)}</span>
                  <button type="button" aria-label={'Remove ' + x.name} onClick={() => setFiles(p => ({ ...p, [g]: p[g].filter(y => y !== x) }))} className="text-mut2 hover:text-red"><Ic n="X" size={15} /></button></div>)}
                {!files[g].length && existingFiles(g).map(x => <div key={x.path} className="flex items-center gap-2 text-[13px] bg-ink rounded px-2 py-1.5 text-grn"><Ic n="Check" size={15} /><span className="flex-1 truncate font-mono">{x.name}</span><span className="font-mono">{fmtSize(x.size)}</span></div>)}
                <div className="flex flex-wrap items-center gap-3"><PickButton htmlFor={'pf-file-' + g}>{files[g].length || existingFiles(g).length ? (g === 'stems' ? 'Add more' : 'Replace') : g === 'stems' ? 'Choose stems' : 'Choose file'}</PickButton>
                  <DropHint what={g === 'stems' ? 'all your stems' : 'the file'} /></div></div>}
            <ErrLine>{note('f_' + g)}</ErrLine>
          </DropZone>)}
        </section>

        <section className="grid gap-3"><p className="font-extrabold">3 · Details</p>
          <label className="block"><span className={lbl}>Title</span><input id="pf-title" maxLength={80} className={inputCls} value={f.title} onChange={e => set('title', e.target.value)} placeholder={type === 'beat' ? 'e.g. Bugolobi Lights' : kind === 'pack' ? 'e.g. Nakasero Vocal Chops' : 'e.g. Kampala Drum Kit Vol. 2'} /><ErrLine>{err.title}</ErrLine></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className={lbl}>Genre</span><select id="pf-genre" className={inputCls} value={f.genre} onChange={e => set('genre', e.target.value)}>{GENRES.map(g => <option key={g}>{g}</option>)}</select></label>
            {type === 'kit' ? <label className="block"><span className={lbl}>Kind</span><select id="pf-kind" className={inputCls} value={f.kit_kind} onChange={e => set('kit_kind', e.target.value)}>{(kind === 'pack' ? PACK_KINDS : KIT_KINDS).map(g => <option key={g}>{g}</option>)}</select></label>
              : <label className="block"><span className={lbl}>BPM</span><input id="pf-bpm" inputMode="numeric" className={inputCls + ' font-mono'} value={f.bpm} onChange={e => set('bpm', e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="104" /><ErrLine>{err.bpm}</ErrLine></label>}
            {type === 'beat' && <label className="block"><span className={lbl}>Key</span><select id="pf-key" className={inputCls} value={f.key} onChange={e => set('key', e.target.value)}>{KEYS_ALL.map(k => <option key={k}>{k}</option>)}</select></label>}
            <label className="block"><span className={lbl}>Mood</span><select id="pf-mood" className={inputCls} value={f.mood} onChange={e => set('mood', e.target.value)}>{MOODS.map(m => <option key={m}>{m}</option>)}</select></label>
          </div>
          {type === 'kit' && <label className="block"><span className={lbl}>What's inside</span><input id="pf-contents" maxLength={200} className={inputCls} value={f.contents} onChange={e => set('contents', e.target.value)} placeholder="e.g. 140 one-shots · 30 drum loops · 12 MIDI files" /></label>}
          <label className="block"><span className={lbl}>Tags (comma separated)</span><input id="pf-tags" className={inputCls} value={f.tags} onChange={e => set('tags', e.target.value)} placeholder="log drum, guitar, wedding" /></label>
          <label className="block"><span className={lbl}>Description (optional)</span><textarea id="pf-desc" rows="3" maxLength={600} className={inputCls + ' h-auto py-2'} value={f.description} onChange={e => set('description', e.target.value)} /></label>
        </section>
      </div>

      <div className="grid gap-4 content-start">
        <p className="font-extrabold">4 · Prices</p>
        {type === 'beat' ? <div className="grid gap-2">{LICENSES.map(l => { const lock = locked(l.id), on = l.id === 'basic' || (f.on[l.id] && !lock);
          return (<div key={l.id} className={'grid grid-cols-[auto_minmax(0,1fr)_120px] gap-2 items-center rounded border-2 p-2 ' + (on ? 'border-ln' : 'border-ln/40')}>
            <input type="checkbox" aria-label={'Sell the ' + l.label} disabled={l.id === 'basic' || lock} checked={on} onChange={e => setF(p => ({ ...p, on: { ...p.on, [l.id]: e.target.checked } }))} className="w-5 h-5 accent-[#FFD21F]" />
            <span className={on ? '' : 'opacity-60'}><span className="font-bold text-[14px] block">{l.label}</span><span className="text-[12px] text-mut2 block">{lock ? 'Add ' + GROUP_LABEL[NEEDS[l.id]] + ' to sell this' : l.limit}</span></span>
            <input id={'pf-p-' + l.id} inputMode="numeric" aria-label={l.label + ' price in UGX'} disabled={!on} className={inputCls + ' font-mono h-10 text-[15px]'} value={f.prices[l.id]} onChange={e => setF(p => ({ ...p, prices: { ...p.prices, [l.id]: e.target.value.replace(/\D/g, '') } }))} />
          </div>); })}
          <p className="text-[12px] text-mut2">UGX. Each licence must cost more than the one above it.</p></div>
          : <label className="block"><span className={lbl}>{kind === 'pack' ? 'Pack' : 'Kit'} price (UGX)</span><input id="pf-p-kit" inputMode="numeric" className={inputCls + ' font-mono'} value={f.prices.kit} onChange={e => setF(p => ({ ...p, prices: { ...p.prices, kit: e.target.value.replace(/\D/g, '') } }))} /></label>}
        <ErrLine>{err.prices}</ErrLine>
        {type === 'beat' && (f.on.excl && !locked('excl')) && <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" id="pf-off" checked={f.offers} onChange={e => set('offers', e.target.checked)} className="w-5 h-5 accent-[#FFD21F]" />Accept offers from 70% of the exclusive price</label>}
        <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-2"><label className="block"><span className={lbl}>Co-producer (optional)</span><input id="pf-co" className={inputCls} value={f.co} onChange={e => set('co', e.target.value)} placeholder="Name" /></label>
          <label className="block"><span className={lbl}>Share %</span><input id="pf-copct" inputMode="numeric" className={inputCls + ' font-mono'} value={f.coPct} onChange={e => set('coPct', e.target.value.replace(/\D/g, '').slice(0, 2))} /></label></div>
        <ErrLine>{err.co}</ErrLine>
        <div className="rounded bg-ink p-3 grid gap-1.5">{checks.map(([l, ok]) => <p key={l} className={'flex items-center gap-2 text-[14px] ' + (ok ? 'text-grn' : 'text-mut2')}><Ic n={ok ? 'CheckCircle2' : 'Circle'} size={16} />{l}</p>)}</div>
        <label className="flex gap-2 items-start text-[14px]"><input type="checkbox" id="pf-rights" checked={f.rights} onChange={e => set('rights', e.target.checked)} className="w-5 h-5 mt-0.5 accent-[#FFD21F]" />
          <span>I made this, I own it, and any samples in it are cleared.<ErrLine>{err.rights}</ErrLine></span></label>
        {Object.entries(err).filter(([k, v]) => k !== 'form' && v).length > 0 && <div className="rounded border-2 border-red p-3 text-[14px]"><p className="font-bold text-red">Fix these before publishing:</p><ul className="list-disc pl-5 mt-1">{Object.entries(err).filter(([k, v]) => k !== 'form' && v).map(([k, v]) => <li key={k}>{v}</li>)}</ul></div>}
        {err.form && <p className="text-[14px] text-red font-bold">{err.form}</p>}
        <div className="flex gap-2">{onCancel && <button type="button" onClick={onCancel} className="h-12 px-4 rounded border-2 border-ln">Cancel</button>}
          <button type="submit" disabled={busy} className="flex-1 h-12 rounded bg-yel text-ink font-extrabold flex items-center justify-center gap-2">{busy ? <><Spin />{progress || 'Working…'}</> : edit ? 'Save changes' : 'Publish to the store'}</button></div>
      </div>
    </div>
  </form>);
}
