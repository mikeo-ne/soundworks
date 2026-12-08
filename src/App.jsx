import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, callFn, errText } from './lib/supabase';
import { Engine } from './lib/audio';
import { RATE, ls } from './lib/catalog';
import { PRODUCT_SELECT, useStore } from './lib/store';
import { loadFonts, clearCoverCache } from './lib/covers';
import { Header, Deck } from './components/Chrome';
import { StorePage } from './components/StorePage';
import { BeatPanel } from './components/BeatPanel';
import { LicenceDoc } from './components/LicenceDoc';
import { Bag, loadResult } from './components/Bag';
import { Auth, NewPassword } from './components/Auth';
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
import { Library } from './components/Library';
const Admin = lazy(() => import('./components/Admin').then(m => ({ default: m.Admin })));
import { Spin, go } from './components/ui';
import { Boundary } from './components/Boundary';
import { AppBanner, GetAppModal, showGetApp } from './components/GetApp';

const parseHash = () => { const h = location.hash.replace(/^#\/?/, ''); const [a, b] = h.split('/'); return { page: a || '', arg: b || null }; };

export default function App() {
  const { uid, profile, isAdmin, products, toast, notify, refreshMe, authReady } = useStore();
  const saveData = !!(navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || '')));
  const [lowData, setLowDataRaw] = useState(() => ls.get('low', saveData || window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const setLowData = v => { setLowDataRaw(v); ls.set('low', v); };
  const [route, setRoute] = useState(parseHash);
  const [sel, setSelRaw] = useState(0), [panel, setPanel] = useState(null), [doc, setDoc] = useState(null), [bag, setBag] = useState(false), [auth, setAuth] = useState(null);
  const [pref, setPrefRaw] = useState(() => ls.get('pref', null)), [producerFilter, setProducerFilter] = useState(null), [returned, setReturned] = useState(null), [recovery, setRecovery] = useState(false), [fontsOk, setFontsOk] = useState(false), [getApp, setGetApp] = useState(false);
  const barRef = useRef(null);
  const setPref = p => { setPrefRaw(p); ls.set('pref', p); notify('Default licence saved'); };

  useEffect(() => { loadFonts().then(() => { clearCoverCache(); setFontsOk(true); }); }, []);
  useEffect(() => { const h = () => setRoute(parseHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const nav = page => { location.hash = '/' + page; window.scrollTo(0, 0); };

  // deep links to a beat or a producer's shelf
  useEffect(() => {
    if (route.page === 'beat' && route.arg) {
      const p = products.find(x => x.id === route.arg);
      if (p) setPanel(p); else supabase.from('products').select(PRODUCT_SELECT).eq('id', route.arg).maybeSingle().then(({ data }) => data && setPanel(data));
    }
    if (route.page === 'producer' && route.arg) { setProducerFilter(route.arg); setTimeout(() => go('shelf'), 300); }
  }, [route, products.length]); // eslint-disable-line

  // coming back from the Relworx card page, or a password-reset email
  useEffect(() => {
    const q = new URLSearchParams(location.search), order = q.get('order');
    const { data: sub } = supabase.auth.onAuthStateChange(e => { if (e === 'PASSWORD_RECOVERY') setRecovery(true); });
    if (order && authReady) {
      history.replaceState(null, '', location.pathname + location.hash);
      setBag(true);
      (async () => {
        try { await callFn('verify-payment', { order_id: order }); } catch (e) { notify(errText(e), 'err'); }
        setReturned(await loadResult(order));
      })();
    }
    return () => sub.subscription.unsubscribe();
  }, [authReady]); // eslint-disable-line

  useEffect(() => { let raf = 0; const run = () => { raf = 0; const h = document.documentElement.scrollHeight - window.innerHeight; if (barRef.current) barRef.current.style.transform = 'scaleX(' + (h > 0 ? window.scrollY / h : 0).toFixed(4) + ')'; };
    const on = () => { if (!raf) raf = requestAnimationFrame(run); }; window.addEventListener('scroll', on, { passive: true }); run(); return () => { window.removeEventListener('scroll', on); cancelAnimationFrame(raf); }; }, []);

  const crate = useMemo(() => products.slice(0, 24), [products]);
  const setSel = i => { setSelRaw(i); const it = crate[i]; if (it && Engine.getId() && Engine.getId() !== it.id) Engine.play(it); };
  const step = d => { if (!crate.length) return; const cur = Engine.item(); const i = cur ? crate.findIndex(x => x.id === cur.id) : sel; setSel(((i < 0 ? sel : i) + d + crate.length) % crate.length); };
  useEffect(() => { const k = e => { if (route.page || bag || panel || auth || doc) return; if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.getAttribute('role') === 'slider') return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });

  const openAuth = (mode, role) => setAuth({ mode, role });
  const sellBeats = async () => {
    if (!uid) return openAuth('up', 'producer');
    if (profile?.role === 'producer') return nav('dashboard');
    const { error } = await supabase.from('profiles').update({ role: 'producer' }).eq('id', uid);
    if (error) return notify(errText(error), 'err');
    await refreshMe(); notify('Your account can now sell. Welcome to the producer side.'); nav('dashboard');
  };
  const showStore = pid => { setProducerFilter(pid); nav(''); setTimeout(() => go('shelf'), 120); };
  const openPanel = p => setPanel(p);
  const closePanel = () => { setPanel(null); if (route.page === 'beat') history.replaceState(null, '', location.pathname + '#/'); };

  const page = route.page;
  const needUser = (page === 'library' || page === 'dashboard' || page === 'admin') && authReady && !uid;
  let body;
  if (!authReady && page && page !== 'beat' && page !== 'producer') body = <section className="gut py-16 text-yel"><Spin size={28} /></section>;
  else if (needUser) body = <section className="gut py-20 max-w-[560px]"><h1 className="sign text-yel text-[36px]">Log in first</h1><p className="mt-2 text-crm/85">This page needs your account.</p>
    <button onClick={() => openAuth('in')} className="mt-5 h-12 px-5 rounded bg-yel text-ink font-extrabold">Log in</button></section>;
  else if (page === 'dashboard') body = profile && profile.role !== 'producer' ? <section className="gut py-20 max-w-[560px]"><h1 className="sign text-yel text-[36px]">Sell on Kampala Soundworks</h1>
    <p className="mt-2 text-crm/85">Your account is set up to buy. Switch it on for selling and you’ll get a producer dashboard. You can still buy as normal.</p>
    <button onClick={sellBeats} className="mt-5 h-12 px-5 rounded bg-yel text-ink font-extrabold">Start selling</button></section>
    : profile ? <Dashboard openDoc={setDoc} openPanel={openPanel} showStore={showStore} /> : <section className="gut py-16 text-yel"><Spin size={28} /></section>;
  else if (page === 'library') body = <Library openDoc={setDoc} openBag={() => setBag(true)} openPanel={openPanel} />;
  else if (page === 'admin') body = isAdmin ? <Admin /> : <section className="gut py-20"><p>Admins only.</p></section>;
  else body = <StorePage key={fontsOk ? 'f' : 'n'} sel={sel} setSel={setSel} lowData={lowData} setLowData={setLowData} openPanel={openPanel} openDoc={setDoc} sellBeats={sellBeats} pref={pref} setPref={setPref} producerFilter={producerFilter} setProducerFilter={setProducerFilter} />;
  const view = page === 'dashboard' ? 'dashboard' : page === 'library' || page === 'admin' ? page : 'store';

  return (<div className="min-h-screen pb-[132px] md:pb-[72px]">
    <Header view={view} nav={nav} openAuth={openAuth} openBag={() => setBag(true)} sellBeats={sellBeats} barRef={barRef} />
    <AppBanner open={() => setGetApp(true)} />
    <Boundary resetKey={route.page}><Suspense fallback={<section className="gut py-16 text-yel"><Spin size={28} /></section>}>{body}</Suspense></Boundary>
    <footer className="gut bg-ink border-t-2 border-ln py-8 text-[14px] text-mut2 flex flex-wrap gap-x-8 gap-y-2">
      <span className="sign text-crm">KAMPALA SOUNDWORKS</span><span>Kampala, Uganda</span>
      <button onClick={sellBeats} className="underline text-yel">Sell your beats and kits here</button>
      <span>Prices in UGX; USD at about UGX {RATE.toLocaleString('en-US')} is a guide only.</span>
      {showGetApp() && <button onClick={() => setGetApp(true)} className="underline text-yel">Get the app</button>}
      {view === 'store' && <button onClick={() => setLowData(!lowData)} className="underline">{lowData ? 'Show the 3D crate' : 'Light view for slow data'}</button>}
    </footer>
    <Deck fallback={crate[sel]} openPanel={openPanel} step={step} />
    {toast && <div key={toast.id} role="status" className={'fixed z-[70] left-1/2 -translate-x-1/2 top-20 plate rounded px-4 py-2.5 font-bold max-w-[90vw] ' + (toast.tone === 'err' ? 'bg-red text-crm' : 'bg-yel text-ink')}>{toast.m}</div>}
    <BeatPanel it={panel} onClose={closePanel} openDoc={setDoc} openAuth={openAuth} openProducer={pid => { closePanel(); showStore(pid); }} setPanel={setPanel} pref={pref} />
    <Bag open={bag} onClose={() => setBag(false)} openAuth={m => { setBag(false); openAuth(m); }} openDoc={setDoc} returned={returned} clearReturned={() => setReturned(null)} nav={nav} />
    {auth && <Auth mode={auth.mode} role0={auth.role} onClose={() => setAuth(null)} onDone={role => { setAuth(null); if (role === 'producer' && auth.role === 'producer') nav('dashboard'); }} />}
    {recovery && <NewPassword onClose={() => setRecovery(false)} />}
    {getApp && <GetAppModal onClose={() => setGetApp(false)} />}
    {doc && <LicenceDoc key={doc.it.id + (doc.no || doc.tier)} {...doc} onClose={() => setDoc(null)} />}
  </div>);
}
