import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Engine, useAudioVer, usePlaying } from '../lib/audio';
import { GENRES, L, LICENSES, MOODS, ORDER, SERVICES, SPEEDS, EXTRA_REV, TERMS, fromPrice, kUGX, money, pal, priceOf, quote, shelfKind, tiersFor } from '../lib/catalog';
import { useStore } from '../lib/store';
import { CrateLite } from './CrateLite';
const Crate3D = lazy(() => import('./Crate3D'));
import { Cover, Ic, Spin, go } from './ui';

/* ───────── hero crate ───────── */
function Hero({ items, sel, setSel, lowData, setLowData, openPanel, sellBeats }) {
  const { cur, productsState } = useStore(); const playing = usePlaying(); useAudioVer();
  const it = items[sel];
  if (!it) return (<section id="top" className="relative bg-ink gut py-16 md:py-24 overflow-hidden">
    <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(60% 55% at 70% 40%,rgba(255,210,31,.16),transparent 70%)' }} />
    <div className="relative max-w-[720px]">
      <h1 className="sign text-yel text-[clamp(34px,6vw,76px)] drop-shadow-[4px_4px_0_#E3261B]">{productsState === 'loading' ? 'Opening the crate…' : productsState === 'error' ? 'Can’t reach the crate right now.' : 'The crate is empty. For now.'}</h1>
      {productsState === 'error' && <p className="mt-5 text-[18px] text-crm/85">Check your connection and reload the page.</p>}
      {productsState === 'ready' && <><p className="mt-5 text-[18px] text-crm/85 max-w-[560px]">Kampala Soundworks is open for producers. Upload your beats, stems and kits, set your prices, and get paid to MoMo when artists buy.</p>
        <button onClick={sellBeats} className="mt-6 h-12 px-5 rounded bg-yel text-ink font-extrabold flex items-center gap-2 shadow-[3px_3px_0_#E3261B]"><Ic n="Upload" />Be the first to sell here</button></>}
      {productsState === 'loading' && <div className="mt-6 text-yel"><Spin size={28} /></div>}
    </div></section>);
  const on = playing === it.id, loading = Engine.isLoading(it.id), N = items.length, step = d => setSel((sel + d + N) % N);
  return (<section id="top" className="relative h-[calc(100svh-59px)] min-h-[620px] max-h-[980px] overflow-hidden bg-ink">
    <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(60% 55% at 70% 40%,rgba(255,210,31,.16),transparent 70%)' }} />
    {lowData ? <CrateLite items={items} sel={sel} onPick={setSel} /> : <Suspense fallback={<CrateLite items={items} sel={sel} onPick={setSel} />}><Crate3D items={items} sel={sel} onPick={setSel} onFail={() => setLowData(true)} /></Suspense>}
    <div className="relative z-10 h-full gut flex flex-col justify-end md:justify-center pb-6 md:pb-0 pointer-events-none">
      <div className="max-w-[540px] pointer-events-auto">
        <h1 className="sign text-yel text-[clamp(30px,5.2vw,68px)] drop-shadow-[4px_4px_0_#E3261B]">Dig the crate.<br />Find your beat.</h1>
        <div className="mt-5 md:mt-7 bg-ink/85 md:bg-transparent backdrop-blur md:backdrop-blur-0 rounded-lg p-3 md:p-0 border-2 border-ln md:border-0">
          <div className="flex items-center gap-2 font-mono text-[13px]">
            <span className="px-2 py-0.5 rounded-sm" style={{ background: pal(it.genre).bg, color: pal(it.genre).p }}>{it.genre}</span>
            <span className="text-mut2">{it.type === 'beat' ? 'Beat' : it.kit_kind || 'Kit'} {sel + 1}/{N}</span></div>
          <h2 className="mt-2 text-[clamp(26px,3.6vw,44px)] font-extrabold leading-[1.02] tracking-tight break-words">{it.title}</h2>
          <p className="mt-1 text-mut2 font-mono text-[14px] num">{[it.producer?.name, it.bpm && it.bpm + ' BPM', it.musical_key, it.mood].filter(Boolean).join(' · ')}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button onClick={() => step(-1)} aria-label="Previous record" className="w-12 h-12 rounded-full border-2 border-crm/40 hover:border-yel flex items-center justify-center"><Ic n="ChevronLeft" size={22} /></button>
            <button onClick={() => Engine.toggle(it)} className="h-12 px-5 rounded-full bg-yel text-ink font-extrabold flex items-center gap-2 shadow-[3px_3px_0_#E3261B]">
              {loading ? <Spin size={20} /> : <Ic n={on ? 'Pause' : 'Play'} size={20} />}{on ? 'Pause' : 'Play preview'}</button>
            <button onClick={() => step(1)} aria-label="Next record" className="w-12 h-12 rounded-full border-2 border-crm/40 hover:border-yel flex items-center justify-center"><Ic n="ChevronRight" size={22} /></button>
            <button onClick={() => openPanel(it)} className="h-12 px-5 rounded-full bg-crm text-ink font-extrabold ml-auto md:ml-2 whitespace-nowrap">{it.type === 'beat' ? 'From ' : ''}{money(fromPrice(it), cur)}</button>
          </div>
          <p className="mt-3 text-[13px] text-mut2 hidden md:block">Drag or tap the crate, or use ← → keys. Records keep playing as you flip.</p>
        </div>
      </div>
    </div>
  </section>);
}

/* ───────── shelf ───────── */
function TapTempo({ tapped, setTapped }) {
  const taps = useRef([]);
  const tap = () => { const now = performance.now(); taps.current = taps.current.filter(t => now - t < 3000); taps.current.push(now);
    if (taps.current.length >= 4) { const d = taps.current.slice(1).map((t, i) => t - taps.current[i]); const bpm = Math.round(60000 / (d.reduce((a, b) => a + b, 0) / d.length)); if (bpm >= 50 && bpm <= 200) setTapped(bpm); } };
  return (<div className="flex items-center gap-2">
    <button onClick={tap} className="h-11 px-4 rounded bg-red text-crm font-extrabold active:translate-y-[2px] plate" style={{ boxShadow: '3px 3px 0 #0E0E0E' }}><span className="sign text-[14px]">TAP TEMPO</span></button>
    <span className="text-[14px] font-semibold num">{tapped ? <>Tapped <span className="font-mono">{tapped} BPM</span> <button onClick={() => { setTapped(null); taps.current = []; }} className="underline ml-1">clear</button></> : 'Tap the rhythm in your head 4+ times'}</span>
  </div>);
}
function Tile({ it, selected, onSelect, openPanel }) {
  const { cur } = useStore(); const playing = usePlaying(), on = playing === it.id; useAudioVer();
  return (<article className={'bg-crm text-ink rounded-md plate lift flex flex-col ' + (selected ? 'outline outline-4 outline-red' : '')}>
    <div className="relative">
      <button onClick={() => openPanel(it)} className="block w-full" aria-label={'Open ' + it.title}><Cover it={it} className="rounded-t-[4px]" /></button>
      <button onClick={() => onSelect(it, true)} aria-label={(on ? 'Pause ' : 'Play ') + it.title}
        className={'absolute right-2.5 top-2.5 w-12 h-12 rounded-full flex items-center justify-center border-2 border-ink shadow-[2px_2px_0_#0E0E0E] ' + (on ? 'bg-red text-crm' : 'bg-ink text-yel')}>
        {Engine.isLoading(it.id) ? <Spin size={22} /> : <Ic n={on ? 'Pause' : 'Play'} size={22} />}</button>
    </div>
    <div className="p-3 flex flex-col gap-2 flex-1">
      <div><h3 className="font-extrabold text-[17px] leading-tight break-words">{it.title}</h3><p className="text-[13px] text-mut">{it.producer?.name}</p></div>
      <p className="font-mono text-[12px] text-mut num">{it.type === 'beat' ? [it.bpm && it.bpm + ' BPM', it.musical_key, it.mood].filter(Boolean).join(' · ') : [it.kit_kind, it.genre].filter(Boolean).join(' · ')}</p>
      {it.type === 'kit' && it.contents && <p className="text-[13px]">{it.contents}</p>}
      <div className="mt-auto flex items-center gap-2 pt-1">
        <span className="font-extrabold num whitespace-nowrap mr-auto"><span className="text-[12px] font-semibold text-mut">{it.type === 'beat' && tiersFor(it).length > 1 ? 'from ' : ''}</span>{money(fromPrice(it), cur)}</span>
        <button onClick={() => openPanel(it)} className="h-9 px-3 rounded bg-ink text-yel font-bold text-sm">Buy</button>
      </div>
    </div>
  </article>);
}
function Shelf({ items, selId, onSelect, openPanel, sellBeats, producerFilter, setProducerFilter }) {
  const { products, profile } = useStore();
  const [g, setG] = useState('All'), [type, setType] = useState('All'), [mood, setMood] = useState('Any'), [q, setQ] = useState(''), [tapped, setTapped] = useState(null), [sort, setSort] = useState('new');
  const fit = b => !tapped || (b && [b, b * 2, b / 2].some(x => Math.abs(x - tapped) <= 6));
  const prodName = producerFilter && products.find(p => p.producer_id === producerFilter)?.producer?.name;
  let list = products.filter(it => (g === 'All' || it.genre === g) && (type === 'All' || shelfKind(it) === type) && (mood === 'Any' || it.mood === mood) && fit(it.bpm)
    && (!producerFilter || it.producer_id === producerFilter)
    && (!q || [it.title, it.producer?.name, it.genre, it.kit_kind, ...(it.tags || [])].join(' ').toLowerCase().includes(q.toLowerCase())));
  if (sort === 'price') list = [...list].sort((a, b) => fromPrice(a) - fromPrice(b));
  if (sort === 'plays') list = [...list].sort((a, b) => (b.plays || 0) - (a.plays || 0));
  const genres = GENRES.filter(x => products.some(p => p.genre === x));
  const chip = on => 'h-10 px-3.5 rounded font-bold text-[14px] border-2 border-ink whitespace-nowrap ' + (on ? 'bg-ink text-yel' : 'bg-yel text-ink hover:bg-ink/10');
  const sel2 = 'h-10 px-2 rounded border-2 border-ink bg-crm text-ink font-semibold';
  return (<section id="shelf" className="relative z-10 bg-yel text-ink gut pt-14 pb-16 noise">
    <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
      <h2 className="sign text-[clamp(40px,6vw,80px)] mr-auto">The shelf</h2>
      <div className="bg-red text-crm plate px-4 py-2 rotate-[-2deg] max-w-[300px]"><p className="sign text-[18px] leading-tight">Package deals</p><p className="text-[13px] font-semibold">Producers set their own buy-X-get-Y-free. Applied in your bag.</p></div>
    </div>
    {products.length > 0 && <div className="mt-6 flex flex-col gap-3">
      {producerFilter && <p className="flex items-center gap-2 font-bold">Showing {prodName || 'one producer'} <button onClick={() => setProducerFilter(null)} className="h-8 px-2 rounded border-2 border-ink text-[13px]">Show everyone</button></p>}
      <div className="flex flex-wrap gap-2">
        <button className={chip(g === 'All')} onClick={() => setG('All')}>All</button>
        {genres.map(x => <button key={x} className={chip(g === x)} onClick={() => setG(x)}>{x}</button>)}
        <span className="w-[2px] bg-ink/30 mx-1 hidden sm:block" />
        {[['All', 'Everything'], ['beat', 'Beats'], ['kit', 'Kits'], ['pack', 'Sound packs']].map(([v, l]) => <button key={v} className={chip(type === v)} onClick={() => setType(v)}>{l}<span className="ml-1.5 font-mono text-[12px] opacity-70">{v === 'All' ? products.length : products.filter(p => shelfKind(p) === v).length}</span></button>)}
      </div>
      <div className="flex flex-wrap gap-3 items-center">
        <TapTempo tapped={tapped} setTapped={setTapped} />
        <select id="f-mood" aria-label="Mood" className={sel2} value={mood} onChange={e => setMood(e.target.value)}><option value="Any">Any mood</option>{MOODS.map(m => <option key={m}>{m}</option>)}</select>
        <select id="f-sort" aria-label="Sort" className={sel2} value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest</option><option value="plays">Most played</option><option value="price">Lowest price</option></select>
        <div className="relative flex-1 min-w-[200px]"><span className="absolute left-3 top-1/2 -translate-y-1/2"><Ic n="Search" size={16} /></span>
          <input id="f-q" value={q} onChange={e => setQ(e.target.value)} placeholder="Search title, producer, tag" className="w-full h-10 pl-9 pr-3 rounded border-2 border-ink bg-crm text-ink placeholder:text-mut font-semibold" /></div>
        <span className="font-mono text-[13px] num" aria-live="polite">{list.length}/{products.length}</span>
      </div>
    </div>}
    {list.length ? <div className="mt-7 grid gap-5 grid-cols-2 md:grid-cols-3 xl:grid-cols-5">{list.map(it => <Tile key={it.id} it={it} selected={selId === it.id} onSelect={onSelect} openPanel={openPanel} />)}</div>
      : <div className="mt-7 bg-crm plate rounded-md p-10 text-center"><p className="font-extrabold text-lg">{products.length ? (type === 'kit' && !products.some(p => shelfKind(p) === 'kit') ? 'No kits yet. Producers: upload yours from the dashboard.' : type === 'pack' && !products.some(p => shelfKind(p) === 'pack') ? 'No sound packs yet. Producers: upload yours from the dashboard.' : 'Nothing on this shelf matches.') : 'No beats or kits yet.'}</p>
        <p className="text-mut mt-1">{products.length ? (tapped ? 'Try tapping again a little faster or slower.' : 'Clear a filter or two.') : 'Producers are setting up. Check back soon.'}</p></div>}
    {profile?.role !== 'producer' && <div className="mt-10 bg-ink text-crm rounded-md p-5 sm:p-6 grid md:grid-cols-[minmax(0,1fr)_auto] gap-4 items-center" style={{ boxShadow: '6px 6px 0 #E3261B' }}>
      <div><p className="sign text-yel text-[clamp(24px,3vw,34px)]">Producer? Sell here.</p>
        <p className="mt-1 text-[15px] text-crm/85">Upload beats with MP3, WAV and stems, drum kits, or sound packs. Set a price per licence, run your own package deals and get paid to MoMo. Buyers only get your files after paying.</p></div>
      <button onClick={sellBeats} className="h-12 px-5 rounded bg-yel text-ink font-extrabold flex items-center gap-2 justify-center"><Ic n="Upload" size={18} />Start selling</button>
    </div>}
  </section>);
}

/* ───────── licence finder ───────── */
const QS = [
  { id: 'where', q: 'Where will the song go?', a: [['online', 'Streaming and socials'], ['radio', 'Also a few radio or TV stations'], ['wide', 'Wide radio and TV rotation'], ['brand', 'An ad, campaign or film']] },
  { id: 'streams', q: 'How many streams do you expect?', a: [['a', 'Under 50,000'], ['b', '50,000 – 100,000'], ['c', '100,000 – 250,000'], ['d', 'More than 250,000']] },
  { id: 'quality', q: 'What files do you need?', a: [['mp3', 'MP3 is fine'], ['wav', 'WAV for a clean release'], ['stems', 'Stems for my engineer']] },
  { id: 'own', q: 'Does it matter if other artists use the same beat?', a: [['ok', 'That’s fine'], ['mine', 'Yes, it must be only mine']] },
];
function recommend(a) {
  const need = [[0, 'online release under 50,000 streams fits the MP3 Lease']]; const at = (t, w) => need.push([ORDER.indexOf(t), w]);
  if (a.streams === 'b') at('wav', '50,000 to 100,000 streams needs the WAV Lease');
  if (a.streams === 'c') at('stems', 'up to 250,000 streams needs the Trackout Lease');
  if (a.streams === 'd') at('unl', 'more than 250,000 streams needs the Unlimited Lease');
  if (a.quality === 'wav') at('wav', 'you want WAV files'); if (a.quality === 'stems') at('stems', 'your engineer needs the stems');
  if (a.where === 'wide') at('stems', 'more than 2 radio or TV stations needs Trackout or higher');
  if (a.where === 'brand') at('excl', 'ads and campaigns need full rights'); if (a.own === 'mine') at('excl', 'only an exclusive stops other artists leasing it');
  const top = Math.max(...need.map(n => n[0])); return { t: ORDER[top], why: top === 0 ? [need[0][1]] : need.filter(n => n[0] > 0).map(n => n[1]) };
}
function LicenceFinder({ pref, setPref, openDoc }) {
  const { products, cur } = useStore();
  const [a, setA] = useState({ where: 'online', streams: 'a', quality: 'mp3', own: 'ok' }); const r = recommend(a), lic = L(r.t);
  const prices = products.filter(p => p.type === 'beat').map(p => priceOf(p, r.t)).filter(Boolean);
  const sample = products.find(p => p.type === 'beat' && priceOf(p, r.t) > 0);
  return (<section id="licence" className="relative z-10 bg-crm text-ink gut py-16">
    <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-8 items-start">
      <div><h2 className="sign text-[clamp(36px,5vw,64px)]">Which licence<br />do you need?</h2>
        <p className="mt-3 text-[17px] max-w-[520px]">Four questions, no legal jargon. The answer is preselected when you open a beat.</p>
        <div className="mt-6 grid gap-5">{QS.map(x => <fieldset key={x.id}><legend className="font-extrabold mb-2">{x.q}</legend>
          <div className="flex flex-wrap gap-2">{x.a.map(([v, l]) => <button key={v} onClick={() => setA(p => ({ ...p, [x.id]: v }))} aria-pressed={a[x.id] === v}
            className={'min-h-[44px] px-3.5 py-2 rounded border-2 border-ink text-left font-semibold ' + (a[x.id] === v ? 'bg-ink text-yel' : 'bg-crm hover:bg-yel')}>{l}</button>)}</div></fieldset>)}</div></div>
      <div className="lg:sticky lg:top-24 grid gap-4">
        <div className="bg-ink text-crm rounded-md p-6 plate" style={{ boxShadow: '6px 6px 0 #E3261B' }}>
          <p className="font-mono text-[13px] text-yel">YOU NEED</p><p className="sign text-[clamp(34px,4.6vw,56px)] text-yel mt-1 leading-none">{lic.label}</p>
          {prices.length > 0 && <p className="mt-2 font-mono num text-[15px]">{money(Math.min(...prices), cur)}{Math.min(...prices) !== Math.max(...prices) ? ' – ' + money(Math.max(...prices), cur) : ''} on this store</p>}
          <ul className="mt-4 grid gap-1.5 text-[15px]">{r.why.map(w => <li key={w} className="flex gap-2"><span className="text-yel mt-0.5"><Ic n="Check" size={16} /></span>Because {w}.</li>)}</ul>
          <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-ln pt-4 text-[14px]"><div><dt className="text-mut2">Files</dt><dd className="font-semibold">{TERMS[r.t].files}</dd></div><div><dt className="text-mut2">Limits</dt><dd className="font-semibold">{lic.limit}</dd></div></dl>
          <div className="mt-5 grid sm:grid-cols-2 gap-2">
            <button onClick={() => { setPref(r.t); go('shelf'); }} className="h-12 rounded bg-yel text-ink font-extrabold">{pref === r.t ? 'Default set · browse' : 'Make it my default'}</button>
            <button onClick={() => openDoc({ it: sample || { id: 'sample', type: 'beat', title: 'Sample beat', genre: 'Afrobeat', prices: { [r.t]: 0 }, producer: { name: 'The producer' } }, tier: r.t })}
              className="h-12 rounded border-2 border-yel text-yel font-extrabold flex items-center justify-center gap-2"><Ic n="FileText" size={17} />Read this licence</button></div>
        </div>
        <div className="bg-yel rounded-md p-5 plate"><p className="sign text-[22px] flex items-center gap-2"><Ic n="TrendingUp" size={22} />Outgrow it? Upgrade it.</p>
          <p className="text-[15px] mt-1">Every lease has limits. When your song passes one, come back and upgrade before you keep using the beat. You only pay the difference.</p></div>
      </div>
    </div>
  </section>);
}

/* ───────── studio ───────── */
function Studio() {
  const { addService, cur } = useStore();
  const [c, setC] = useState({ service: 'mixing', tier: 'm1', speed: 'std', extra: 0, addons: [] }); const q = quote(c), S = q.S;
  const [counts, setCounts] = useState(null);
  useEffect(() => { supabase.rpc('service_counts').then(({ data }) => data && setCounts(data)); }, []);
  const opt = on => 'min-h-[48px] px-3 py-2 rounded border-2 text-left font-semibold transition ' + (on ? 'border-yel bg-yel text-ink' : 'border-ln hover:border-crm/60');
  return (<section id="studio" className="relative z-10 bg-ink gut py-16">
    <div className="flex flex-wrap items-end gap-4"><h2 className="sign text-yel text-[clamp(36px,5vw,64px)] mr-auto">Studio work</h2>
      <p className="max-w-[460px] text-[16px] text-crm/85">Mixing, mastering and beat remakes, quoted live. When you pay, the job goes to a producer who offers that service, matched automatically.</p></div>
    <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
      <div className="grid gap-6">
        <div className="grid grid-cols-3 gap-2">{Object.entries(SERVICES).map(([k, s]) => <button key={k} aria-pressed={c.service === k} onClick={() => setC({ service: k, tier: s.tiers[0][0], speed: c.speed, extra: 0, addons: [] })}
          className={'rounded-md border-2 p-3 text-left ' + (c.service === k ? 'bg-red border-red text-crm' : 'border-ln hover:border-crm/60')}><Ic n={s.icon} size={24} /><span className="block sign text-[15px] sm:text-[18px] mt-2">{s.name}</span></button>)}</div>
        <fieldset><legend className="font-bold mb-2 text-mut2">{S.tierLabel}</legend><div className="grid sm:grid-cols-3 gap-2">{S.tiers.map(t => <button key={t[0]} aria-pressed={c.tier === t[0]} onClick={() => setC(p => ({ ...p, tier: t[0] }))} className={opt(c.tier === t[0])}>{t[1]}<span className="block font-mono text-[13px] num opacity-75">{money(t[2], cur)}</span></button>)}</div></fieldset>
        <fieldset><legend className="font-bold mb-2 text-mut2">Turnaround</legend><div className="grid grid-cols-3 gap-2">{SPEEDS.map(s => <button key={s[0]} aria-pressed={c.speed === s[0]} onClick={() => setC(p => ({ ...p, speed: s[0] }))} className={opt(c.speed === s[0])}>{s[1]}<span className="block font-mono text-[13px] opacity-75">{s[2] > 1 ? '+' + Math.round((s[2] - 1) * 100) + '%' : 'standard'}</span></button>)}</div></fieldset>
        <div className="grid sm:grid-cols-2 gap-5">
          <fieldset><legend className="font-bold mb-2 text-mut2">Revision rounds</legend>
            <div className="flex items-center gap-3"><div className="flex items-center border-2 border-ln rounded">
              <button aria-label="Fewer revisions" onClick={() => setC(p => ({ ...p, extra: Math.max(0, p.extra - 1) }))} className="w-11 h-11 flex items-center justify-center"><Ic n="Minus" size={16} /></button>
              <span className="w-10 text-center font-mono num">{q.revisions}</span>
              <button aria-label="More revisions" onClick={() => setC(p => ({ ...p, extra: Math.min(5, p.extra + 1) }))} className="w-11 h-11 flex items-center justify-center"><Ic n="Plus" size={16} /></button></div>
              <span className="text-[13px] text-mut2">{S.includedRev} free, then {kUGX(EXTRA_REV, cur)} each</span></div></fieldset>
          <fieldset><legend className="font-bold mb-2 text-mut2">Add-ons</legend><div className="grid gap-2">{S.addons.map(a => <label key={a[0]} className="flex items-center gap-2 text-[15px] cursor-pointer">
            <input type="checkbox" id={'ad-' + a[0]} checked={c.addons.includes(a[0])} onChange={() => setC(p => ({ ...p, addons: p.addons.includes(a[0]) ? p.addons.filter(x => x !== a[0]) : [...p.addons, a[0]] }))} className="w-5 h-5 accent-[#FFD21F]" />
            <span className="flex-1">{a[1]}</span><span className="font-mono text-[13px] text-mut2 num">+{kUGX(a[2], cur)}</span></label>)}</div></fieldset>
        </div>
      </div>
      <aside className="bg-crm text-ink rounded-md p-5 plate lg:sticky lg:top-24" style={{ boxShadow: '6px 6px 0 #FFD21F' }}>
        <p className="text-[14px] font-semibold text-mut">{S.name} · {q.tier[1]} · {q.sp[1]}</p>
        {counts && <p className="text-[13px] text-mut">{counts[c.service] ? counts[c.service] + ' producer' + (counts[c.service] > 1 ? 's' : '') + ' on call' : 'Handled by the Kampala Soundworks studio'}</p>}
        <p className="sign text-[clamp(34px,4.4vw,52px)] num mt-1 whitespace-nowrap">{money(q.total, cur)}</p>
        <dl className="mt-3 text-[14px] divide-y divide-ink/15 border-y border-ink/15">
          <div className="flex justify-between py-1.5"><dt>Base</dt><dd className="font-mono num">{money(q.base, cur)}</dd></div>
          {q.rush > 0 && <div className="flex justify-between py-1.5"><dt>Faster turnaround</dt><dd className="font-mono num">+{money(q.rush, cur)}</dd></div>}
          {q.adds.map(a => <div key={a[0]} className="flex justify-between py-1.5"><dt>{a[1]}</dt><dd className="font-mono num">+{money(a[2], cur)}</dd></div>)}
          {q.extra > 0 && <div className="flex justify-between py-1.5"><dt>{q.extra} extra revision{q.extra > 1 ? 's' : ''}</dt><dd className="font-mono num">+{money(q.extra * EXTRA_REV, cur)}</dd></div>}
        </dl>
        <ul className="mt-4 grid gap-1 text-[14px]">{S.deliverables.map(d => <li key={d} className="flex gap-2"><span className="text-grn"><Ic n="Check" size={16} /></span>{d}</li>)}</ul>
        <p className="mt-3 text-[13px] text-mut">You add your files link and notes at checkout.</p>
        <button onClick={() => addService(c, S.name + ' quote')} className="mt-4 w-full h-12 rounded bg-ink text-yel font-extrabold">Add to bag</button>
      </aside>
    </div>
  </section>);
}

function PayBand({ test }) {
  const cards = [['MTN MoMo', '#FFCC00', '#0E0E0E', 'A prompt pops up on your phone. Approve with your PIN.', 'Smartphone'], ['Airtel Money', '#E3261B', '#FFF6DF', 'Same flow on Airtel lines 070, 074 and 075.', 'Smartphone'], ['Visa / Mastercard', '#1F3FD1', '#FFF6DF', 'Pay on a secure card page with your bank’s one-time code.', 'CreditCard']];
  return (<section id="pay" className="relative z-10 bg-ink gut pt-4 pb-20">
    <div className="border-t-2 border-ln pt-14 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-8 items-start">
      <div><h2 className="sign text-[clamp(34px,4.6vw,58px)]">Pay in<br /><span className="text-yel">shillings.</span></h2>
        <ul className="mt-5 grid gap-2 text-[16px] text-crm/90">{['Every price is set in UGX. USD is only a guide.', 'Downloads unlock in My library the moment payment clears.', 'Keep things in your bag and check out later, on any device.', 'Make an offer on any exclusive. Pay only if it’s accepted.'].map(t => <li key={t} className="flex gap-2"><span className="text-yel mt-1"><Ic n="Check" size={16} /></span>{t}</li>)}</ul>
        {test && <p className="mt-4 text-[14px] rounded bg-red text-crm p-3 font-bold">Payments are in test mode: checkout completes without charging anyone.</p>}</div>
      <div className="grid sm:grid-cols-3 gap-4">{cards.map(([n, bg, fg, d, ic], i) => <div key={n} className="rounded-md p-5 plate" style={{ background: bg, color: fg, transform: `rotate(${[-1.5, 1, -0.5][i]}deg)`, boxShadow: '5px 5px 0 #FFF6DF', borderColor: '#FFF6DF' }}>
        <Ic n={ic} size={28} /><p className="sign text-[22px] mt-3 leading-tight">{n}</p><p className="text-[14px] mt-2 font-semibold">{d}</p></div>)}</div>
    </div>
  </section>);
}

export function StorePage({ sel, setSel, lowData, setLowData, openPanel, openDoc, sellBeats, pref, setPref, producerFilter, setProducerFilter }) {
  const { products, settings } = useStore();
  const crate = useMemo(() => products.slice(0, 24), [products]);
  const onSelect = (it, toggle) => { const i = crate.indexOf(it); if (i >= 0) setSel(i); if (toggle) Engine.toggle(it); };
  return (<main>
    <Hero items={crate} sel={Math.min(sel, Math.max(0, crate.length - 1))} setSel={setSel} lowData={lowData} setLowData={setLowData} openPanel={openPanel} sellBeats={sellBeats} />
    <Shelf items={crate} selId={crate[sel]?.id} onSelect={onSelect} openPanel={openPanel} sellBeats={sellBeats} producerFilter={producerFilter} setProducerFilter={setProducerFilter} />
    <LicenceFinder pref={pref} setPref={setPref} openDoc={openDoc} />
    <Studio />
    <PayBand test={settings.payments_mode !== 'live'} />
  </main>);
}
export { LICENSES };
