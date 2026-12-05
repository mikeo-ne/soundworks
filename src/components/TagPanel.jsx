// Voice tag settings. Producers: upload their own tag and choose how it's used. Admin: the store-wide (universal) tag.
import { useEffect, useRef, useState } from 'react';
import { supabase, errText, publicUrl } from '../lib/supabase';
import { builtInTag, decodeAudio, playBuffer } from '../lib/tagger';
import { useStore } from '../lib/store';
import { DropHint, DropZone, ErrLine, Ic, Panel, PickButton, Spin, inputCls, lbl } from './ui';

const ACCEPT = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg';
const EVERY = [10, 15, 20, 30, 45, 60];
const MODES = [['store', 'Store tag only', 'The Kampala Soundworks tag'], ['own', 'My tag only', 'Your own voice tag replaces the store tag'], ['both', 'Store tag + my tag', 'They take turns through the preview']];

function TagPlayer({ path, label, builtIn }) {
  const [state, setState] = useState('idle'), stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  const play = async () => {
    if (state === 'playing') { stop.current?.(); setState('idle'); return; }
    setState('loading');
    try {
      const buf = path ? await decodeAudio(await (await fetch(publicUrl('previews', path), { cache: 'no-store' })).arrayBuffer()) : await builtInTag();
      stop.current = playBuffer(buf); setState('playing'); setTimeout(() => setState('idle'), buf.duration * 1000 + 100);
    } catch (e) { setState('error'); }
  };
  return (<div className="flex items-center gap-3 rounded bg-ink p-3">
    <button type="button" onClick={play} aria-label={'Play ' + label} className="w-11 h-11 rounded-full bg-yel text-ink flex items-center justify-center shrink-0">{state === 'loading' ? <Spin /> : <Ic n={state === 'playing' ? 'Pause' : 'Play'} size={18} />}</button>
    <div className="min-w-0"><p className="font-bold">{label}</p><p className="text-[13px] text-mut2">{state === 'error' ? 'Could not play this tag.' : builtIn ? 'Built-in sting until a recorded store tag is uploaded.' : 'Tap to hear it.'}</p></div>
  </div>);
}

async function checkTag(file) {
  if (file.size > 3 * 1048576) throw new Error('Keep the tag under 3 MB.');
  const b = await decodeAudio(file).catch(() => { throw new Error('That file could not be read as audio.'); });
  if (b.duration > 10) throw new Error('Keep the tag under 10 seconds. Most tags are 1–4 seconds.');
  return b;
}

/** Producer: own tag + mode + interval, saved on their profile. */
export function ProducerTagPanel() {
  const { profile, settings, refreshMe, notify, uid } = useStore();
  const [mode, setMode] = useState(profile.tag_mode || 'store'), [every, setEvery] = useState(profile.tag_every || 20);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const own = !!profile.tag_path;
  const save = async patch => { const { error } = await supabase.from('profiles').update(patch).eq('id', profile.id); if (error) throw error; await refreshMe(); };
  const upload = async ([file]) => {
    setErr(''); setBusy(true);
    try {
      await checkTag(file);
      const ext = (file.name.split('.').pop() || 'mp3').toLowerCase(), path = `${uid}/_tag/tag-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('previews').upload(path, file, { contentType: file.type || undefined, upsert: true });
      if (error) throw error;
      const old = profile.tag_path; const m = mode === 'store' ? 'own' : mode;
      await save({ tag_path: path, tag_mode: m }); setMode(m);
      if (old) supabase.storage.from('previews').remove([old]);
      notify('Your voice tag is saved. New uploads will carry it.');
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const remove = async () => { setBusy(true); try { const old = profile.tag_path; await save({ tag_path: null, tag_mode: 'store' }); setMode('store'); if (old) supabase.storage.from('previews').remove([old]); notify('Removed. Your previews will use the store tag.'); } catch (e) { setErr(errText(e)); } finally { setBusy(false); } };
  const saveOpts = async () => { setBusy(true); try { await save({ tag_mode: own ? mode : 'store', tag_every: +every }); notify('Tag settings saved'); } catch (e) { setErr(errText(e)); } finally { setBusy(false); } };

  return (<Panel title="Voice tag on your previews">
    <div className="grid gap-4 max-w-[720px]">
      <p className="text-[14px] text-mut2">Every beat preview gets a voice tag mixed in, so nobody can rip it from the store. Buyers get clean, untagged files. Use the store tag, upload your own, or run both.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <TagPlayer path={settings.store_tag_path} label="Kampala Soundworks tag" builtIn={!settings.store_tag_path} />
        {own ? <div className="grid gap-2"><TagPlayer path={profile.tag_path} label="Your tag" />
          <button type="button" onClick={remove} disabled={busy} className="text-[13px] underline text-mut2 justify-self-start">Remove my tag</button></div>
          : <DropZone inputId="tag-up" accept={ACCEPT} onFiles={upload} onReject={() => setErr('Use an audio file: MP3, WAV or M4A.')}>
            <p className="font-bold">Your own tag</p><p className="text-[13px] text-mut2 mt-0.5">A short voice drop, e.g. “Ssali on the beat”. Under 10 seconds.</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">{busy ? <Spin /> : <PickButton htmlFor="tag-up" strong>Upload tag</PickButton>}<DropHint what="your tag" /></div></DropZone>}
      </div>
      {own && <div className="flex flex-wrap gap-3 items-center"><DropZone inputId="tag-re" accept={ACCEPT} onFiles={upload} className="!p-2 !border-solid"><div className="flex items-center gap-3"><PickButton htmlFor="tag-re">Replace my tag</PickButton><DropHint what="a new tag" /></div></DropZone></div>}
      <ErrLine>{err}</ErrLine>
      {own && <fieldset><legend className={lbl}>Which tag goes on your previews</legend>
        <div className="grid sm:grid-cols-3 gap-2">{MODES.map(([v, l, d]) => <button type="button" key={v} aria-pressed={mode === v} onClick={() => setMode(v)} className={'text-left rounded border-2 p-3 ' + (mode === v ? 'border-yel bg-yel text-ink' : 'border-ln')}>
          <span className="block font-bold">{l}</span><span className="block text-[13px]">{d}</span></button>)}</div></fieldset>}
      {own && mode !== 'store' && <label className="block max-w-[260px]"><span className={lbl}>How often</span><select id="tag-every" className={inputCls} value={every} onChange={e => setEvery(e.target.value)}>{EVERY.map(n => <option key={n} value={n}>Every {n} seconds</option>)}</select></label>}
      {!own && <p className="text-[13px] text-mut2">With the store tag, it plays every {settings.tag_every || 20} seconds.</p>}
      {own && <button type="button" onClick={saveOpts} disabled={busy} className="h-11 px-4 rounded bg-yel text-ink font-extrabold w-max">Save tag settings</button>}
      <p className="text-[13px] text-mut2">New settings apply to beats you upload from now on. To update an older beat, open it under My listings and tick “Re-tag the preview”.</p>
    </div>
  </Panel>);
}

/** Admin: the universal store tag. */
export function StoreTagPanel() {
  const { settings, notify } = useStore();
  const [path, setPath] = useState(settings.store_tag_path || null), [every, setEvery] = useState(settings.tag_every || 20);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async patch => { const { error } = await supabase.from('settings').update(patch).eq('id', 1); if (error) throw error; Object.assign(settings, patch); };
  const upload = async ([file]) => {
    setErr(''); setBusy(true);
    try {
      await checkTag(file);
      const ext = (file.name.split('.').pop() || 'mp3').toLowerCase(), p = `_store/tag-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('previews').upload(p, file, { contentType: file.type || undefined, upsert: true });
      if (error) throw error;
      const old = path; await save({ store_tag_path: p }); setPath(p); if (old) supabase.storage.from('previews').remove([old]);
      notify('Store tag saved. Every new beat preview will carry it.');
    } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const reset = async () => { setBusy(true); try { const old = path; await save({ store_tag_path: null }); setPath(null); if (old) supabase.storage.from('previews').remove([old]); notify('Back to the built-in sting'); } catch (e) { setErr(errText(e)); } finally { setBusy(false); } };
  return (<Panel title="Universal store tag">
    <div className="grid gap-3 max-w-[720px]">
      <p className="text-[14px] text-mut2">Mixed into every beat preview, like the BeatStars tag, unless the producer chose their own. Record a 1–4 second voice drop such as “Kampala Soundworks”.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <TagPlayer path={path} label={path ? 'Current store tag' : 'Built-in sting'} builtIn={!path} />
        <DropZone inputId="store-tag" accept={ACCEPT} onFiles={upload} onReject={() => setErr('Use an audio file: MP3, WAV or M4A.')}>
          <p className="font-bold">{path ? 'Replace the store tag' : 'Upload the store tag'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">{busy ? <Spin /> : <PickButton htmlFor="store-tag" strong>Choose audio</PickButton>}<DropHint what="the tag" /></div></DropZone>
      </div>
      <ErrLine>{err}</ErrLine>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block"><span className={lbl}>Plays every</span><select id="store-every" className={inputCls} value={every} onChange={e => setEvery(e.target.value)}>{EVERY.map(n => <option key={n} value={n}>{n} seconds</option>)}</select></label>
        <button type="button" disabled={busy} onClick={async () => { try { await save({ tag_every: +every }); notify('Saved'); } catch (e) { setErr(errText(e)); } }} className="h-11 px-4 rounded bg-yel text-ink font-extrabold">Save</button>
        {path && <button type="button" onClick={reset} disabled={busy} className="h-11 px-3 text-[13px] underline text-mut2">Use the built-in sting instead</button>}
      </div>
    </div>
  </Panel>);
}
