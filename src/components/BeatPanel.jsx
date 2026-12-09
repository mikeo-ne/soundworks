import { useEffect, useRef, useState } from 'react';
import { supabase, errText, publicUrl } from '../lib/supabase';
import { Engine, useAudioVer, usePlaying } from '../lib/audio';
import { L, SVC_LABEL, money, priceOf, tiersFor } from '../lib/catalog';
import { useStore } from '../lib/store';
import { Cover, ErrLine, Ic, Spin, TimeLabel, Wave, inputCls } from './ui';
import { ContactProducer } from './PayDirect';

export function BeatPanel({ it, onClose, openDoc, openAuth, openProducer, setPanel, pref }) {
  const { uid, cart, addProduct, products, notify, cur } = useStore();
  const [offer, setOffer] = useState(false), [amt, setAmt] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const closeRef = useRef(null); const playing = usePlaying(); useAudioVer();
  useEffect(() => {
    if (!it) return undefined; setOffer(false); setAmt(''); setErr(''); setTimeout(() => closeRef.current?.focus(), 40);
    const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [it]); // eslint-disable-line
  if (!it) return null;
  const P = it.producer || {}, isBeat = it.type === 'beat', on = playing === it.id, own = uid && it.producer_id === uid;
  const tiers = isBeat ? tiersFor(it) : [];
  const inCart = t => cart.find(c => c.kind === 'product' && c.product_id === it.id && (it.type === 'kit' || c.tier === t));
  const excl = priceOf(it, 'excl'), min = Math.ceil(excl * 0.7 / 1000) * 1000;
  const more = products.filter(x => x.producer_id === it.producer_id && x.id !== it.id).slice(0, 4);
  const sendOffer = async () => {
    if (!uid) { openAuth('up'); return; }
    const v = parseInt(String(amt).replace(/\D/g, ''), 10);
    if (!v || v < min) { setErr('Offers start at ' + money(min, 'UGX') + ', 70% of the exclusive price.'); return; }
    setBusy(true); const { error } = await supabase.rpc('make_offer', { pid: it.id, amt: v }); setBusy(false);
    if (error) { setErr(errText(error)); return; }
    setOffer(false); setAmt(''); notify('Offer sent to ' + (P.name || 'the producer') + '. Follow it in My library.');
  };
  const share = async () => {
    const url = location.origin + '/#/beat/' + it.id;
    try { if (navigator.share) await navigator.share({ title: it.title, url }); else { await navigator.clipboard.writeText(url); notify('Link copied'); } } catch (e) { /* closed */ }
  };
  const row = 'flex items-center gap-3 py-3 border-t-2 border-ln';
  return (<div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={it.title}>
    <div className="absolute inset-0 bg-black/60" onClick={onClose} />
    <aside className="absolute right-0 top-0 h-full w-full max-w-[520px] bg-char border-l-2 border-yel overflow-y-auto" style={{ paddingTop: 'env(safe-area-inset-top,0px)', paddingBottom: 'calc(env(safe-area-inset-bottom,0px) + 90px)' }}>
      <div className="sticky top-0 z-10 bg-char flex items-center gap-2 px-4 h-14 border-b-2 border-ln">
        <p className="font-extrabold truncate mr-auto">{it.title}</p>
        <button ref={closeRef} onClick={onClose} aria-label="Close" className="w-10 h-10 rounded hover:bg-ink flex items-center justify-center"><Ic n="X" /></button></div>
      <div className="p-4 grid gap-5">
        <div className="grid grid-cols-[120px_minmax(0,1fr)] sm:grid-cols-[150px_minmax(0,1fr)] gap-4">
          <button onClick={() => Engine.toggle(it)} className="relative" aria-label={(on ? 'Pause ' : 'Play ') + it.title}><Cover it={it} className="rounded-sm plate-l" />
            <span className={'absolute inset-0 m-auto w-14 h-14 rounded-full flex items-center justify-center border-2 border-ink ' + (on ? 'bg-red text-crm' : 'bg-yel text-ink')}>{Engine.isLoading(it.id) ? <Spin size={24} /> : <Ic n={on ? 'Pause' : 'Play'} size={24} />}</span></button>
          <div className="min-w-0">
            <p className="sign text-[clamp(20px,3vw,26px)] text-yel leading-tight break-words">{it.title}</p>
            <button onClick={() => openProducer(it.producer_id)} className="mt-1 font-bold underline decoration-2 decoration-yel underline-offset-4">{P.name || 'Producer'}</button>
            {isBeat && P.deal_on && <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-bold bg-red text-crm px-2 py-1 rounded-sm"><Ic n="Tag" size={14} />Buy {P.deal_buy} leases, get {P.deal_free} free</p>}
            <div className="mt-3 flex items-center gap-4 text-[14px]"><span className="font-mono num text-mut2">{(it.plays || 0).toLocaleString('en-US')} plays</span>
              <button onClick={share} className="flex items-center gap-1 font-bold"><Ic n="Share2" size={17} />Share</button></div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 text-[13px]">{[['Genre', it.genre], ['Tempo', it.bpm && it.bpm + ' BPM'], ['Key', it.musical_key], ['Mood', it.mood], ['Kind', it.kit_kind]].filter(x => x[1]).map(([a, b]) =>
          <span key={a} className="px-2.5 py-1.5 rounded bg-ink"><span className="text-mut2">{a}: </span><span className="font-bold">{b}</span></span>)}
          {(it.tags || []).map(t => <span key={t} className="px-2.5 py-1.5 rounded bg-ink text-mut2">#{t}</span>)}</div>
        <div className="grid gap-1"><Wave it={it} active={on} h={44} /><div className="text-right"><TimeLabel active={on} /></div></div>
        {(it.contents || it.description) && <div className="text-[14px] text-crm/85 grid gap-1">{it.contents && <p className="font-bold">{it.contents}</p>}{it.description && <p className="whitespace-pre-line">{it.description}</p>}</div>}
        <section><h3 className="sign text-[20px] mb-1">{isBeat ? 'Pricing and licences' : 'Price'}</h3>
          {isBeat && P.free_dl && it.preview_path && <div className={row}><div className="flex-1"><p className="font-bold">Free preview download</p><p className="text-[13px] text-mut2">The tagged preview, for writing and demos. Not for release.</p></div>
            <a href={publicUrl('previews', it.preview_path) + '?download=' + encodeURIComponent(it.title + '.mp3')} className="w-12 h-11 rounded bg-cob text-crm flex items-center justify-center" aria-label="Download tagged preview"><Ic n="Download" size={18} /></a></div>}
          {isBeat ? tiers.map(l => { const c = inCart(l.id); return <div key={l.id} className={row}>
            <div className="flex-1 min-w-0"><p className="font-bold">{l.label}{pref === l.id && <span className="ml-2 text-[11px] font-mono bg-yel text-ink px-1.5 rounded-sm align-middle">YOUR PICK</span>}</p>
              <p className="text-[13px] text-mut2">{l.files} · {l.limit}</p>
              <button onClick={() => openDoc({ it, tier: l.id })} className="text-[13px] font-bold text-yel underline">Licence terms</button>
              <p className="font-extrabold num mt-0.5">{money(priceOf(it, l.id), cur)}</p></div>
            <button disabled={own} onClick={() => addProduct(it, l.id)} aria-label={'Add ' + l.label + ' to bag'} className={'w-12 h-11 rounded flex items-center justify-center disabled:opacity-30 ' + (c ? 'bg-grn text-crm' : 'bg-yel text-ink')}><Ic n={c ? 'Check' : 'ShoppingCart'} size={18} /></button></div>; })
            : <div className={row}><div className="flex-1"><p className="font-bold">Royalty-free kit licence</p><p className="text-[13px] text-mut2">Use the sounds in your releases. No splits, no caps.</p>
              <button onClick={() => openDoc({ it, tier: 'kit' })} className="text-[13px] font-bold text-yel underline">Licence terms</button><p className="font-extrabold num mt-0.5">{money(priceOf(it, 'kit'), cur)}</p></div>
              <button disabled={own} onClick={() => addProduct(it, 'kit')} aria-label="Add kit to bag" className={'w-12 h-11 rounded flex items-center justify-center disabled:opacity-30 ' + (inCart('kit') ? 'bg-grn text-crm' : 'bg-yel text-ink')}><Ic n={inCart('kit') ? 'Check' : 'ShoppingCart'} size={18} /></button></div>}
          {own && <p className="text-[13px] text-mut2 mt-2">This is your listing. Edit it from your dashboard.</p>}
          {isBeat && excl > 0 && it.offers_on && P.accept_offers && !own && <div className="border-t-2 border-ln pt-3">
            {!offer ? <button onClick={() => (uid ? setOffer(true) : openAuth('up'))} className="font-bold underline flex items-center gap-1.5"><Ic n="HandCoins" size={16} />Make an offer on the exclusive</button>
              : <div className="grid gap-2"><label className="font-bold text-[14px]" htmlFor="offer-amt">Your offer in UGX (from {min.toLocaleString('en-US')})</label>
                <div className="flex gap-2"><input id="offer-amt" inputMode="numeric" value={amt} onChange={e => { setAmt(e.target.value.replace(/\D/g, '')); setErr(''); }} className={inputCls + ' font-mono'} />
                  <button onClick={sendOffer} disabled={busy} className="h-11 px-4 rounded bg-yel text-ink font-extrabold whitespace-nowrap">{busy ? <Spin /> : 'Send offer'}</button></div>
                <p className="text-[13px] text-mut2">{P.name || 'The producer'} accepts or declines in their dashboard. If accepted, you order it from My library and pay them directly.</p><ErrLine>{err}</ErrLine></div>}
          </div>}
        </section>
        {!own && <section className="rounded bg-ink p-3 text-[14px] grid gap-2"><div><p className="font-bold">{P.name}</p>{P.bio && <p className="text-crm/80">{P.bio}</p>}
          {P.services?.length > 0 && <p className="text-[13px] text-mut2">Also takes {P.services.map(x => SVC_LABEL[x]?.toLowerCase()).filter(Boolean).join(', ')} jobs.</p>}</div>
          <ContactProducer pid={it.producer_id} name={P.name} about={it.title} openAuth={openAuth} />
          <p className="text-[12px] text-mut2">Order here, then pay {P.name || 'the producer'} directly by MoMo or bank. Your files unlock when they confirm.</p></section>}
        {more.length > 0 && <section><h3 className="sign text-[18px] mb-2">More from {P.name}</h3>
          <div className="grid grid-cols-4 gap-2">{more.map(m => <button key={m.id} onClick={() => setPanel(m)} className="text-left"><Cover it={m} className="rounded-sm" /><span className="block text-[12px] font-bold mt-1 truncate">{m.title}</span></button>)}</div></section>}
      </div>
    </aside>
  </div>);
}
export { L };
