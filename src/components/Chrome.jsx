import { useEffect, useRef, useState } from 'react';
import { Engine, useAudioVer, usePlaying, useProgress } from '../lib/audio';
import { fromPrice, kUGX, mmss } from '../lib/catalog';
import { useStore } from '../lib/store';
import { Cover, Ic, Spin, Wave, go } from './ui';

const NAV = [['shelf', 'Shelf'], ['licence', 'Licence'], ['studio', 'Studio'], ['pay', 'Pay']];

export function Header({ view, nav, openAuth, openBag, sellBeats, barRef }) {
  const { uid, profile, isAdmin, cart, cur, setCur, signOut } = useStore();
  const [menu, setMenu] = useState(false); const mref = useRef(null);
  useEffect(() => { if (!menu) return undefined; const c = e => { if (mref.current && !mref.current.contains(e.target)) setMenu(false); }; document.addEventListener('pointerdown', c); return () => document.removeEventListener('pointerdown', c); }, [menu]);
  const prod = profile?.role === 'producer', item = 'w-full text-left px-3 h-11 rounded hover:bg-ink flex items-center gap-2 font-semibold';
  const initials = (profile?.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (<header className="sticky top-0 z-40 bg-ink border-b-2 border-yel" style={{ paddingTop: 'env(safe-area-inset-top,0px)' }}>
    <div className="gut h-14 flex items-center gap-2 sm:gap-3">
      <a href="#/" onClick={e => { e.preventDefault(); view === 'store' ? go('top') : nav(''); }} className="mr-auto flex items-center">
        <span className="sign bg-yel text-ink px-2 py-1 text-[15px] sm:text-[18px] -rotate-1 shadow-[3px_3px_0_#E3261B]">KAMPALA</span>
        <span className="sign text-yel text-[15px] sm:text-[18px] ml-2 hidden min-[430px]:inline">SOUNDWORKS</span></a>
      {view === 'store' ? <nav className="hidden lg:flex gap-1 text-sm font-semibold">{NAV.map(([id, l]) => <button key={id} onClick={() => go(id)} className="px-3 h-9 rounded hover:bg-char">{l}</button>)}
        {!prod && <button onClick={sellBeats} className="px-3 h-9 rounded text-yel hover:bg-char">Sell beats</button>}</nav>
        : <button onClick={() => nav('')} className="h-9 px-3 rounded border-2 border-ln font-semibold text-[14px] flex items-center gap-1.5"><Ic n="ArrowLeft" size={16} />Store</button>}
      <div className="hidden sm:flex border-2 border-ln rounded overflow-hidden font-mono text-[13px]" role="group" aria-label="Currency">
        {['UGX', 'USD'].map(c => <button key={c} onClick={() => setCur(c)} aria-pressed={cur === c} className={'px-2 h-8 ' + (cur === c ? 'bg-crm text-ink' : 'text-mut2')}>{c}</button>)}</div>
      {prod && view !== 'dashboard' && <button onClick={() => nav('dashboard')} className="h-9 px-3 rounded bg-yel text-ink font-extrabold text-[14px] hidden sm:flex items-center gap-1.5"><Ic n="LayoutDashboard" size={16} />Dashboard</button>}
      {uid ? <div className="relative" ref={mref}>
        <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Account menu" className="h-9 pl-1 pr-2 rounded border-2 border-ln flex items-center gap-2 font-semibold text-[14px]">
          <span className="w-7 h-7 rounded-sm bg-yel text-ink sign text-[12px] flex items-center justify-center">{initials}</span>
          <span className="hidden md:inline max-w-[120px] truncate">{profile?.name}</span></button>
        {menu && <div className="absolute right-0 top-11 w-64 bg-char border-2 border-yel rounded p-1.5 z-50" onClick={() => setMenu(false)}>
          <p className="px-3 py-2 text-[13px] text-mut2">{prod ? 'Producer' : 'Artist'} account</p>
          {prod && <button className={item} onClick={() => nav('dashboard')}><Ic n="LayoutDashboard" size={16} />Producer dashboard</button>}
          {prod && <button className={item} onClick={() => nav('dashboard')}><Ic n="Upload" size={16} />Upload a beat or kit</button>}
          <button className={item} onClick={() => nav('library')}><Ic n="Library" size={16} />My library and downloads</button>
          {!prod && <button className={item} onClick={sellBeats}><Ic n="Upload" size={16} />Start selling</button>}
          {isAdmin && <button className={item} onClick={() => nav('admin')}><Ic n="Users" size={16} />Store admin</button>}
          <button className={item} onClick={signOut}><Ic n="LogOut" size={16} />Sign out</button></div>}
      </div> : <><button onClick={() => openAuth('in')} className="h-9 px-3 rounded border-2 border-ln hover:border-crm font-semibold text-[14px]">Log in</button>
        <button onClick={() => openAuth('up')} className="h-9 px-3 rounded bg-yel text-ink font-extrabold text-[14px] hidden sm:block">Sign up</button></>}
      <button onClick={openBag} className="h-9 px-3 rounded bg-red text-crm font-bold flex items-center gap-2" aria-label={'Open bag, ' + cart.length + ' items'}>
        <Ic n="ShoppingBag" size={16} /><span className="font-mono num">{cart.length}</span></button>
    </div>
    <div className="h-[3px]"><div ref={barRef} className="h-full bg-red origin-left" style={{ transform: 'scaleX(0)' }} /></div>
  </header>);
}

export function Deck({ fallback, openPanel, step }) {
  const { cur } = useStore(); const playing = usePlaying(); useAudioVer();
  const it = Engine.item() || fallback;
  const [panel, setPanel] = useState(false), [msg, setMsg] = useState(null);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 3000); return () => clearTimeout(t); } return undefined; }, [msg]);
  useProgress(playing === it?.id);
  if (!it) return null;
  const on = playing === it.id, loading = Engine.isLoading(it.id), vc = Engine.vox(), [t, d] = on ? Engine.time() : [0, 0];
  const loadVox = async f => { try { await Engine.loadVox(f); } catch (e) { setMsg('Could not read that file as audio.'); } };
  return (<div className="fixed z-40 left-0 right-0 bottom-0 bg-ink border-t-2 border-yel" style={{ paddingBottom: 'env(safe-area-inset-bottom,0px)' }}>
    {panel && <div className="gut py-4 border-b-2 border-ln">
      <p className="font-extrabold flex items-center gap-2"><Ic n="Mic" size={16} />Vocal check</p>
      <p className="text-[13px] text-mut2 mt-0.5">Load a voice note or acapella and hear it over the beat before you pay. It never leaves your phone.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="h-11 px-3 rounded bg-red text-crm font-bold flex items-center gap-2 cursor-pointer"><Ic n="Upload" size={16} />{vc.name ? 'Replace' : 'Load voice'}
          <input type="file" id="vox-up" accept="audio/*,.ogg,.opus,.m4a" className="sr-only" onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadVox(f); }} /></label>
        {vc.name && <><button onClick={() => Engine.setVox({ on: !vc.on })} aria-pressed={vc.on} className={'h-11 px-3 rounded border-2 font-bold ' + (vc.on ? 'border-yel text-yel' : 'border-ln text-mut2')}>{vc.on ? 'Vocal on' : 'Vocal off'}</button>
          <button onClick={() => Engine.clearVox()} className="h-11 px-2 text-mut2 underline">Remove</button>
          <span className="text-[13px] font-mono text-mut2 truncate basis-full">{vc.name}</span>
          <label className="flex items-center gap-2 text-[13px] flex-1 min-w-[140px]">Level<input type="range" id="vox-vol" min="0" max="1.5" step=".05" value={vc.vol} onChange={e => Engine.setVox({ vol: +e.target.value })} /></label>
          <label className="flex items-center gap-2 text-[13px] flex-1 min-w-[160px]">Starts at <span className="font-mono num w-8">{vc.off}s</span><input type="range" id="vox-off" min="0" max="30" step="1" value={vc.off} onChange={e => Engine.setVox({ off: +e.target.value })} /></label></>}
      </div>{msg && <p className="text-red text-[13px] mt-1">{msg}</p>}
    </div>}
    <div className="gut py-2.5 grid grid-cols-[44px_minmax(0,1fr)_auto] md:grid-cols-[48px_minmax(0,220px)_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
      <button onClick={() => openPanel(it)} className="w-11 md:w-12" aria-label={'Open ' + it.title}><Cover it={it} className="rounded-sm" /></button>
      <div className="min-w-0"><p className="font-extrabold text-[15px] truncate">{it.title}</p><p className="font-mono text-[12px] text-mut2 truncate num">{[it.producer?.name, it.bpm && it.bpm + ' BPM', it.musical_key].filter(Boolean).join(' · ')}</p></div>
      <div className="flex items-center gap-1">
        <button onClick={() => step(-1)} aria-label="Previous" className="w-10 h-10 hidden sm:flex items-center justify-center text-mut2 hover:text-crm"><Ic n="SkipBack" size={18} /></button>
        <button onClick={() => Engine.toggle(it)} aria-label={on ? 'Pause' : 'Play'} className="w-11 h-11 rounded-full bg-yel text-ink flex items-center justify-center">{loading ? <Spin size={20} /> : <Ic n={on ? 'Pause' : 'Play'} size={20} />}</button>
        <button onClick={() => step(1)} aria-label="Next" className="w-10 h-10 flex items-center justify-center text-mut2 hover:text-crm"><Ic n="SkipForward" size={18} /></button>
      </div>
      <div className="col-span-3 md:col-span-1 flex items-center gap-2 order-last md:order-none">
        <span className="font-mono text-[12px] text-mut2 num w-9 text-right">{mmss(t)}</span><Wave it={it} active={on} h={30} /><span className="font-mono text-[12px] text-mut2 num w-9">{mmss(d)}</span></div>
      <div className="hidden md:flex items-center gap-2">
        <button onClick={() => setPanel(!panel)} aria-expanded={panel} className={'h-10 px-3 rounded border-2 font-bold text-[14px] flex items-center gap-1.5 ' + (panel ? 'border-yel text-yel' : 'border-ln')}><Ic n="Mic" size={15} />Vocal check</button>
        <button onClick={() => openPanel(it)} className="h-10 px-3 rounded bg-crm text-ink font-extrabold whitespace-nowrap">Buy · {kUGX(fromPrice(it), cur)}</button></div>
      <div className="md:hidden col-span-3 flex gap-2 order-last">
        <button onClick={() => setPanel(!panel)} aria-expanded={panel} className={'h-10 flex-1 rounded border-2 font-bold text-[14px] ' + (panel ? 'border-yel text-yel' : 'border-ln')}>Vocal check</button>
        <button onClick={() => openPanel(it)} className="h-10 flex-1 rounded bg-crm text-ink font-extrabold">Buy · {kUGX(fromPrice(it), cur)}</button></div>
    </div>
    {Engine.error() && <p className="gut pb-2 text-[13px] text-red font-bold">{Engine.error()}</p>}
  </div>);
}
