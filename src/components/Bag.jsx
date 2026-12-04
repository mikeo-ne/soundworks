import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, callFn, errText } from '../lib/supabase';
import { AIRTEL, L, MTN, money, normPhone, priceOf, quote } from '../lib/catalog';
import { PRODUCT_SELECT, useStore } from '../lib/store';
import { Cover, ErrLine, Ic, Spin, go, inputCls, lbl } from './ui';

const METHODS = [['mtn', 'MTN MoMo', '#FFCC00', '#0E0E0E', 'Smartphone'], ['airtel', 'Airtel Money', '#E3261B', '#FFF6DF', 'Smartphone'], ['card', 'Visa / Mastercard', '#1F3FD1', '#FFF6DF', 'CreditCard']];
const LIMITS = { mtn: [500, 5000000], airtel: [500, 5000000], card: [2000, 5000000] };
const WAIT_SECS = 180;

// Turn saved cart rows into display lines with prices (the server re-prices everything at checkout).
function useLines(cart, products) {
  const [extra, setExtra] = useState({ products: {}, items: {}, offers: {} });
  useEffect(() => {
    const known = new Set(products.map(p => p.id));
    const missing = cart.filter(c => c.product_id && !known.has(c.product_id)).map(c => c.product_id);
    const ups = cart.filter(c => c.kind === 'upgrade').map(c => c.ref_id), ofs = cart.filter(c => c.kind === 'offer').map(c => c.ref_id);
    (async () => {
      const out = { products: {}, items: {}, offers: {} };
      if (ofs.length) { const { data } = await supabase.from('offers').select('*').in('id', ofs); (data || []).forEach(o => { out.offers[o.id] = o; if (!known.has(o.product_id)) missing.push(o.product_id); }); }
      if (ups.length) { const { data } = await supabase.from('order_items').select('*').in('id', ups); (data || []).forEach(i => { out.items[i.id] = i; if (!known.has(i.product_id)) missing.push(i.product_id); }); }
      if (missing.length) { const { data } = await supabase.from('products').select(PRODUCT_SELECT).in('id', [...new Set(missing)]); (data || []).forEach(p => { out.products[p.id] = p; }); }
      setExtra(out);
    })();
  }, [cart, products]);
  return useMemo(() => {
    const P = id => products.find(p => p.id === id) || extra.products[id];
    return cart.map(c => {
      if (c.kind === 'product') { const p = P(c.product_id); if (!p) return { c, title: 'Item no longer available', sub: '', price: 0, gone: true };
        return { c, p, title: p.title, sub: p.type === 'kit' ? (p.kit_kind || 'Kit') : L(c.tier).label + (p.bpm ? ' · ' + p.bpm + ' BPM' : ''), price: priceOf(p, c.tier), lease: p.type === 'beat' && c.tier !== 'excl', gone: p.status !== 'live' }; }
      if (c.kind === 'service') { const q = quote(c.config); return { c, title: q.S.name, sub: q.tier[1] + ' · ' + q.sp[1] + ' · ' + q.revisions + ' revisions', price: q.total, svc: c.config.service, q }; }
      if (c.kind === 'upgrade') { const it = extra.items[c.ref_id], p = it && P(it.product_id); if (!it || !p) return { c, title: 'Licence upgrade', sub: 'Loading…', price: 0 };
        return { c, p, title: p.title, sub: 'Upgrade ' + L(it.tier).label + ' → ' + L(c.config?.to).label, price: Math.max(0, priceOf(p, c.config?.to) - priceOf(p, it.tier)) }; }
      if (c.kind === 'offer') { const o = extra.offers[c.ref_id], p = o && P(o.product_id); if (!o || !p) return { c, title: 'Accepted offer', sub: 'Loading…', price: 0 };
        return { c, p, title: p.title, sub: 'Exclusive · your accepted offer', price: o.amount }; }
      return { c, title: '?', sub: '', price: 0 };
    });
  }, [cart, products, extra]);
}
function estimateDeal(lines) {
  const by = {}; lines.filter(l => l.lease && !l.gone).forEach(l => { const k = l.p.producer_id; (by[k] = by[k] || { P: l.p.producer, prices: [] }).prices.push(l.price); });
  let discount = 0, hint = null;
  Object.values(by).forEach(({ P, prices }) => { if (!P?.deal_on) return; const g = P.deal_buy + P.deal_free; prices.sort((a, b) => a - b);
    discount += prices.slice(0, Math.floor(prices.length / g) * P.deal_free).reduce((a, v) => a + v, 0);
    const rem = prices.length % g; if (!hint && rem >= P.deal_buy) hint = 'Add ' + (g - rem) + ' more ' + (P.name || '') + ' lease' + (g - rem > 1 ? 's' : '') + ' and the cheapest ' + (P.deal_free > 1 ? P.deal_free + ' are' : 'one is') + ' free.'; });
  return { discount, hint };
}

export function Bag({ open, onClose, openAuth, openDoc, returned, clearReturned, nav }) {
  const { uid, user, profile, account, cart, products, removeItem, loadCart, cur, settings, notify } = useStore();
  const lines = useLines(cart, products);
  const [view, setView] = useState('cart'), [busy, setBusy] = useState(false), [err, setErr] = useState({}), [done, setDone] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', email: '', method: 'mtn', agree: false });
  const [briefs, setBriefs] = useState({});
  const [wait, setWait] = useState(null); // { orderId, phone, total, left, timedOut }
  const panel = useRef(null), closeBtn = useRef(null);
  const { discount, hint } = estimateDeal(lines);
  const subtotal = lines.reduce((t, l) => t + (l.gone ? 0 : l.price), 0), total = subtotal - discount;
  const svcs = lines.filter(l => l.svc), hasBeats = lines.some(l => l.c.kind === 'product' || l.c.kind === 'offer'), hasGone = lines.some(l => l.gone);
  const test = settings.payments_mode !== 'live';
  const set = (k, v) => setF(p => ({ ...p, [k]: v })); const setB = (id, k, v) => setBriefs(b => ({ ...b, [id]: { ...(b[id] || {}), [k]: v } }));

  useEffect(() => { if (open && uid) setF(p => ({ ...p, name: p.name || profile?.name || '', phone: p.phone || account?.phone || '', email: p.email || user?.email || '' })); }, [open, uid, profile, account, user]);
  useEffect(() => { if (panel.current) panel.current.toggleAttribute('inert', !open); document.documentElement.style.overflow = open ? 'hidden' : '';
    if (open) { setTimeout(() => closeBtn.current?.focus(), 50); const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); } return undefined; }, [open]); // eslint-disable-line
  useEffect(() => { if (returned) { setDone(returned); setView('done'); } }, [returned]);
  useEffect(() => { if (!cart.length && (view === 'details' || view === 'pay')) setView('cart'); }, [cart.length, view]);

  const today = new Date().toISOString().slice(0, 10);
  const checkDetails = () => {
    const er = {}, ph = normPhone(f.phone);
    if (f.name.trim().length < 2) er.name = hasBeats ? 'Enter the name to print on your licences.' : 'Enter your name.';
    if (!/^07\d{8}$/.test(ph)) er.phone = 'Use a Ugandan mobile number, e.g. 0772 123 456.';
    svcs.forEach(l => { const b = briefs[l.c.id] || {};
      if ((l.svc === 'mixing' || l.svc === 'mastering') && !/^https:\/\/\S+$/.test(b.stems || '')) er[l.c.id + 'stems'] = 'Paste a https:// link to your ' + (l.svc === 'mastering' ? 'final mix' : 'stems') + ' (Google Drive, Dropbox, WeTransfer).';
      if (l.svc === 'remake' && !(b.ref || '').trim()) er[l.c.id + 'ref'] = 'Name the song to remake, or paste a link.';
      if (!b.date) er[l.c.id + 'date'] = 'Pick a start date.'; });
    if (!f.agree) er.agree = 'Please accept the terms to continue.';
    setErr(er); return !Object.keys(er).length;
  };
  const pay = async () => {
    const ph = normPhone(f.phone);
    if (f.method === 'mtn' && !MTN.includes(ph.slice(0, 3))) { setErr({ pay: 'Your number isn’t an MTN line (076, 077, 078, 079). Pick Airtel Money or change the number.' }); return; }
    if (f.method === 'airtel' && !AIRTEL.includes(ph.slice(0, 3))) { setErr({ pay: 'Your number isn’t an Airtel line (070, 074, 075). Pick MTN MoMo or change the number.' }); return; }
    const [min, max] = LIMITS[f.method];
    if (!test && total > 0 && total < min) { setErr({ pay: 'The smallest ' + (f.method === 'card' ? 'card' : 'mobile money') + ' payment is ' + money(min, 'UGX') + '.' }); return; }
    if (!test && total > max) { setErr({ pay: 'This total is over the ' + money(max, 'UGX') + ' limit for one payment. Remove an item and check out in two orders.' }); return; }
    setBusy(true); setErr({});
    try {
      const r = await callFn('create-order', { buyer: { name: f.name.trim(), phone: ph, email: f.email.trim() }, method: f.method, briefs, return_url: location.origin + '/' });
      if (r.link) { location.href = r.link; return; }
      if (r.prompt) { setWait({ orderId: r.order_id, phone: ph, total: r.total, left: WAIT_SECS, timedOut: false }); setView('wait'); return; }
      await finish(r.order_id, r.test);
    } catch (x) { setErr({ pay: errText(x) }); } finally { setBusy(false); }
  };
  const finish = async (orderId, isTest) => { const res = await loadResult(orderId); setDone({ ...res, test: isTest }); setView('done'); setWait(null); setBriefs({}); await loadCart(); };
  const checkNow = async () => {
    if (!wait) return;
    try {
      const r = await callFn('verify-payment', { order_id: wait.orderId });
      if (r.status === 'paid') await finish(wait.orderId, false);
      else if (r.status === 'failed') { setWait(null); setView('pay'); setErr({ pay: 'The payment was declined or cancelled on your phone. Nothing was charged. Try again when you’re ready.' }); }
      else return 'pending';
    } catch (x) { return 'pending'; }
    return 'done';
  };
  // while the PIN prompt is on the buyer's phone, ask Relworx every 5 seconds for up to 3 minutes
  useEffect(() => {
    if (view !== 'wait' || !wait || wait.timedOut) return undefined;
    let alive = true;
    const tick = setInterval(() => setWait(w => w && ({ ...w, left: Math.max(0, w.left - 1), timedOut: w.left <= 1 })), 1000);
    const poll = setInterval(() => { if (alive) checkNow(); }, 5000);
    return () => { alive = false; clearInterval(tick); clearInterval(poll); };
  }, [view, wait?.orderId, wait?.timedOut]); // eslint-disable-line

  const Row = ({ l, v, strong, neg }) => <div className={'flex justify-between gap-3 ' + (strong ? 'font-extrabold text-[17px]' : 'text-[14px]')}><span>{l}</span><span className={'font-mono num whitespace-nowrap ' + (neg ? 'text-grn' : '')}>{neg ? '−' : ''}{money(v, cur)}</span></div>;
  const M = METHODS.find(m => m[0] === f.method), steps = [['cart', 'Bag'], ['details', svcs.length ? 'Details + brief' : 'Details'], ['pay', 'Pay']], si = { cart: 0, details: 1, pay: 2, wait: 2, done: 3 }[view];
  return (<div className={'fixed inset-0 z-50 ' + (open ? '' : 'pointer-events-none')} aria-hidden={!open}>
    <div onClick={onClose} className={'absolute inset-0 bg-black/70 transition-opacity ' + (open ? 'opacity-100' : 'opacity-0')} />
    <aside ref={panel} role="dialog" aria-modal="true" aria-label="Bag and checkout" className={'absolute right-0 top-0 h-full w-full max-w-[500px] bg-char border-l-2 border-yel flex flex-col transition-transform duration-300 ' + (open ? 'translate-x-0' : 'translate-x-full')}
      style={{ paddingTop: 'env(safe-area-inset-top,0px)', paddingBottom: 'env(safe-area-inset-bottom,0px)' }}>
      <div className="flex items-center px-5 h-16 border-b-2 border-ln"><h2 className="sign text-yel text-[24px] mr-auto">{view === 'done' ? 'Order' : view === 'cart' ? 'Your bag' : 'Checkout'}</h2>
        <button ref={closeBtn} onClick={onClose} aria-label="Close" className="w-10 h-10 rounded hover:bg-ink flex items-center justify-center"><Ic n="X" /></button></div>
      {view !== 'done' && <ol className="px-5 py-3 flex gap-4 text-[13px] border-b-2 border-ln">{steps.map(([id, l], i) => <li key={id} className={'flex items-center gap-1.5 ' + (si >= i ? 'text-crm' : 'text-mut2')}>
        <span className={'w-5 h-5 rounded-full text-[12px] flex items-center justify-center ' + (si >= i ? 'bg-yel text-ink' : 'border border-ln')}>{i + 1}</span>{l}</li>)}</ol>}

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {view === 'cart' && (!cart.length ? <div className="text-center py-16"><p className="sign text-[22px] text-mut2">Empty crate</p><p className="text-mut2 text-sm mt-2">Add a beat, a kit or a studio job. It stays here until you check out.</p>
          <button onClick={() => { onClose(); nav(''); setTimeout(() => go('shelf'), 60); }} className="mt-5 h-11 px-4 rounded bg-yel text-ink font-extrabold">Go to the shelf</button></div>
          : <><ul className="grid gap-3">{lines.map(l => <li key={l.c.id} className={'rounded border-2 p-3 flex gap-3 ' + (l.gone ? 'border-red' : 'border-ln')}>
            {l.p ? <div className="w-12 shrink-0"><Cover it={l.p} className="rounded-sm" /></div> : <span className="w-12 h-12 rounded bg-red flex items-center justify-center shrink-0"><Ic n="SlidersHorizontal" /></span>}
            <div className="flex-1 min-w-0"><p className="font-bold leading-snug break-words">{l.title}</p><p className="text-[13px] text-mut2">{l.gone ? 'No longer for sale. Remove it to check out.' : l.sub}</p>
              {l.c.kind === 'product' && l.p && !l.gone && <button onClick={() => openDoc({ it: l.p, tier: l.c.tier })} className="text-[12px] underline text-yel mt-0.5">Licence terms</button>}</div>
            <div className="text-right"><p className="font-mono num text-[14px] whitespace-nowrap">{money(l.price, cur)}</p>
              <button onClick={() => removeItem(l.c.id)} className="mt-2 text-[13px] text-mut2 hover:text-red" aria-label={'Remove ' + l.title}>Remove</button></div></li>)}</ul>
            {hint && <p className="mt-4 rounded bg-yel text-ink p-3 font-bold text-[14px]">{hint}</p>}
            {!uid && <p className="mt-4 rounded border-2 border-ln p-3 text-[14px]">Your bag is saved on this device. Log in or create an account to check out; your bag comes with you and your licences and downloads stay in your library.</p>}</>)}

        {view === 'details' && <div className="grid gap-5">
          <section className="grid gap-3"><h3 className="font-extrabold">You</h3>
            <label className="block"><span className={lbl}>{hasBeats ? 'Name on your licences' : 'Your name'}</span><input id="co-name" className={inputCls} value={f.name} onChange={e => set('name', e.target.value)} autoComplete="name" maxLength={60} /><ErrLine>{err.name}</ErrLine></label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>WhatsApp number</span><input id="co-phone" inputMode="tel" className={inputCls} value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="0772 123 456" autoComplete="tel" /><ErrLine>{err.phone}</ErrLine></label>
              <label className="block"><span className={lbl}>Email for receipts</span><input id="co-email" type="email" className={inputCls} value={f.email} onChange={e => set('email', e.target.value)} autoComplete="email" /></label></div>
            {!svcs.length && <p className="text-[14px] rounded bg-ink p-3"><span className="font-bold text-yel">No brief needed.</span> Your files and licence documents unlock in My library as soon as payment clears.</p>}
          </section>
          {svcs.map(l => { const b = briefs[l.c.id] || {}; return <section key={l.c.id} className="grid gap-3 rounded-md border-2 border-yel p-3">
            <div><h3 className="font-extrabold">Brief for your {l.title.toLowerCase()} job</h3><p className="text-[13px] text-mut2">{l.sub}. Only the producer we assign sees this.</p></div>
            <label className="block"><span className={lbl}>{l.svc === 'mastering' ? 'Link to your final mix' : l.svc === 'remake' ? 'Your vocal or demo (optional)' : 'Link to your stems'}</span>
              <input id={'b-stems-' + l.c.id} className={inputCls} value={b.stems || ''} onChange={e => setB(l.c.id, 'stems', e.target.value)} placeholder="https://drive.google.com/…" /><ErrLine>{err[l.c.id + 'stems']}</ErrLine></label>
            <label className="block"><span className={lbl}>{l.svc === 'remake' ? 'Song to remake' : 'Reference track (optional)'}</span>
              <input id={'b-ref-' + l.c.id} className={inputCls} value={b.ref || ''} onChange={e => setB(l.c.id, 'ref', e.target.value)} placeholder="Song name or YouTube / Audiomack link" /><ErrLine>{err[l.c.id + 'ref']}</ErrLine></label>
            <label className="block"><span className={lbl}>Notes for the producer</span><textarea id={'b-notes-' + l.c.id} rows="3" className={inputCls + ' h-auto py-2'} value={b.notes || ''} onChange={e => setB(l.c.id, 'notes', e.target.value)}
              placeholder={l.svc === 'remake' ? 'Key, tempo, what to keep and what to change' : 'e.g. keep the Luganda ad-libs upfront, hook doubles at 2:10'} /></label>
            <label className="block"><span className={lbl}>Start date</span><input id={'b-date-' + l.c.id} type="date" min={today} className={inputCls} value={b.date || ''} onChange={e => setB(l.c.id, 'date', e.target.value)} /><ErrLine>{err[l.c.id + 'date']}</ErrLine></label>
          </section>; })}
          <label className="flex gap-3 items-start text-[14px]"><input id="co-agree" type="checkbox" checked={f.agree} onChange={e => set('agree', e.target.checked)} className="w-5 h-5 mt-0.5 accent-[#FFD21F]" />
            <span>I accept {[hasBeats && 'the licence terms for my beats and kits', svcs.length && 'the scope of my studio jobs', lines.some(l => l.c.kind === 'upgrade') && 'the upgraded licence terms'].filter(Boolean).join(', ') || 'the store terms'}.<ErrLine>{err.agree}</ErrLine></span></label>
        </div>}

        {view === 'pay' && <div className="grid gap-4">
          {test && <p className="rounded bg-red text-crm p-3 text-[14px] font-bold">Test mode: this completes instantly and nobody is charged.</p>}
          <fieldset><legend className="font-extrabold mb-2">How do you want to pay?</legend>
            <div className="grid grid-cols-3 gap-2">{METHODS.map(([v, l, bg, fg, ic]) => <label key={v} className={'rounded border-2 p-3 cursor-pointer flex flex-col items-center text-center gap-2 ' + (f.method === v ? 'border-yel' : 'border-ln')}>
              <input type="radio" name="pm" id={'pm-' + v} checked={f.method === v} onChange={() => { set('method', v); setErr({}); }} className="sr-only" />
              <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: bg, color: fg }}><Ic n={ic} size={17} /></span><span className="font-bold text-[14px] leading-tight">{l}</span></label>)}</div></fieldset>
          <div className="rounded-md p-3 text-[14px]" style={{ background: M[2], color: M[3] }}>
            {f.method === 'mtn' || f.method === 'airtel' ? <p>We’ll send a payment prompt straight to <b>{normPhone(f.phone)}</b>. Keep your phone close and enter your {M[1]} PIN to approve. You stay on this page.</p>
              : <p>You’ll pay on Relworx’s secure card page with your bank’s one-time code, then come straight back here. Kampala Soundworks never sees your card number.</p>}</div>
          {err.pay && <p className="text-[14px] text-red font-bold">{err.pay}</p>}
        </div>}

        {view === 'wait' && wait && <div className="grid gap-4 text-center py-4" aria-live="polite">
          <span className="mx-auto w-20 h-20 rounded-full flex items-center justify-center" style={{ background: M[2], color: M[3] }}><Ic n="Smartphone" size={36} /></span>
          <p className="sign text-[26px] text-yel leading-tight">{wait.timedOut ? 'Still waiting' : 'Check your phone'}</p>
          {!wait.timedOut ? <><p className="text-[15px]">A {M[1]} prompt for <b className="font-mono num">{money(wait.total, 'UGX')}</b> is on its way to <b>{wait.phone}</b>. Enter your PIN to approve.</p>
            <p className="flex items-center justify-center gap-2 text-[14px] text-mut2"><Spin size={16} />Waiting for approval · {Math.floor(wait.left / 60)}:{String(wait.left % 60).padStart(2, '0')}</p>
            <p className="text-[13px] text-mut2">No prompt after a minute? Check your signal and that the line has enough balance, then cancel and try again.</p></>
            : <p className="text-[15px]">We haven’t heard back from {M[1]} yet. If you approved it, tap <b>Check again</b>. If the prompt never came or you cancelled it, tap <b>Try again</b>.</p>}
        </div>}

        {view === 'done' && done && <Done done={done} openDoc={openDoc} nav={nav} onClose={onClose} />}
      </div>

      <div className="border-t-2 border-ln px-5 py-4 grid gap-1.5">
        {view !== 'done' && cart.length > 0 && <>{discount > 0 && <Row l="Package deal" v={discount} neg />}<Row l="Total" v={total} strong />
          <p className="text-[12px] text-mut2">Final price is confirmed when you pay.{cur === 'USD' ? ' You pay in UGX.' : ''}</p></>}
        {view === 'cart' && (uid ? <button disabled={!cart.length || hasGone} onClick={() => { setErr({}); setView('details'); }} className="mt-2 h-12 rounded bg-yel text-ink font-extrabold disabled:opacity-40">Checkout</button>
          : <button disabled={!cart.length} onClick={() => openAuth('in')} className="mt-2 h-12 rounded bg-yel text-ink font-extrabold disabled:opacity-40">Log in to check out</button>)}
        {view === 'details' && <div className="mt-2 flex gap-2"><button onClick={() => setView('cart')} className="h-12 px-4 rounded border-2 border-ln">Back</button>
          <button onClick={() => checkDetails() && setView('pay')} className="flex-1 h-12 rounded bg-yel text-ink font-extrabold">Continue to payment</button></div>}
        {view === 'pay' && <div className="mt-2 flex gap-2"><button onClick={() => setView('details')} className="h-12 px-4 rounded border-2 border-ln">Back</button>
          <button onClick={pay} disabled={busy} className="flex-1 h-12 rounded font-extrabold flex items-center justify-center gap-2" style={{ background: M[2], color: M[3] }}>{busy ? <><Spin />Working…</> : (test ? 'Complete test order' : 'Pay ' + money(total, 'UGX'))}</button></div>}
        {view === 'wait' && <div className="mt-2 flex gap-2">
          <button onClick={() => { setWait(null); setView('pay'); }} className="h-12 px-4 rounded border-2 border-ln">{wait?.timedOut ? 'Try again' : 'Cancel'}</button>
          <button onClick={async () => { setBusy(true); const r = await checkNow(); setBusy(false); if (r === 'pending') setWait(w => w && ({ ...w, timedOut: false, left: 60 })); }} disabled={busy} className="flex-1 h-12 rounded bg-yel text-ink font-extrabold flex items-center justify-center gap-2">{busy ? <><Spin />Checking…</> : 'I’ve approved it: check now'}</button></div>}
        {view === 'done' && <button onClick={() => { setDone(null); clearReturned?.(); setView('cart'); onClose(); }} className="h-12 rounded bg-crm text-ink font-extrabold">Back to the crate</button>}
      </div>
    </aside>
  </div>);
}

export async function loadResult(orderId) {
  const [{ data: order }, { data: items }, { data: jobs }] = await Promise.all([
    supabase.from('orders').select('*').eq('id', orderId).maybeSingle(),
    supabase.from('order_items').select('*').eq('order_id', orderId),
    supabase.from('jobs').select('*').eq('order_id', orderId)]);
  return { order, items: items || [], jobs: jobs || [] };
}

function Done({ done, openDoc, nav, onClose }) {
  const { cur, products } = useStore();
  const { order, items, jobs } = done;
  const [prods, setProds] = useState({});
  useEffect(() => { const ids = items.map(i => i.product_id).filter(Boolean); if (ids.length) supabase.from('products').select(PRODUCT_SELECT).in('id', ids).then(({ data }) => setProds(Object.fromEntries((data || []).map(p => [p.id, p])))); }, [items]);
  if (!order) return <p>We couldn’t load this order. Check My library.</p>;
  const paid = order.status === 'paid';
  return (<div className="grid gap-5">
    <div><p className="sign text-[30px] text-yel leading-tight">{paid ? 'Paid. Thank you, ' + order.buyer_name.split(' ')[0] + '.' : order.status === 'pending' ? 'Waiting for payment' : 'Payment didn’t go through'}</p>
      <p className="mt-1 text-[14px] text-mut2">{paid ? money(order.total, cur) + (order.test ? ' · test order, nothing charged' : '') + ' · ref ' + order.tx_ref
        : order.status === 'pending' ? 'If you approved the payment, it can take a minute. We’ll unlock everything as soon as it clears.' : 'Nothing was charged. Your bag is still saved, so you can try again.'}</p></div>
    {paid && items.filter(i => i.kind === 'beat' || i.kind === 'kit').length > 0 && <section><h3 className="font-extrabold mb-2">Your licences</h3><ul className="grid gap-2">{items.filter(i => i.kind === 'beat' || i.kind === 'kit').map(i => { const p = prods[i.product_id]; return <li key={i.id} className="flex items-center gap-3 rounded border-2 border-ln p-2.5">
      <span className="flex-1 text-[14px]"><span className="font-bold">{i.title}</span> · {L(i.tier).label}<span className="block font-mono text-[12px] text-mut2">{i.licence_no}</span></span>
      {p && <button onClick={() => openDoc({ it: p, tier: i.tier, buyer: i.buyer_name, no: i.licence_no, date: order.paid_at, price: i.price })} className="h-9 px-3 rounded bg-yel text-ink font-extrabold text-[14px]">View</button>}</li>; })}</ul></section>}
    {paid && jobs.length > 0 && <section><h3 className="font-extrabold mb-2">Your studio jobs</h3><ul className="grid gap-2">{jobs.map(j => <li key={j.id} className="rounded border-2 border-yel p-3 text-[14px]">
      <p className="font-bold">{({ mixing: 'Mixing', mastering: 'Mastering', remake: 'Beat remake' })[j.service]} · {j.tier_label}</p>
      <p>{j.producer_id ? 'Assigned to a producer automatically. They’ll WhatsApp you before the start date.' : 'The Kampala Soundworks studio will take this on and WhatsApp you.'}</p>
      <p className="text-mut2">Delivery by {new Date(j.due_date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}.</p></li>)}</ul></section>}
    {paid && <button onClick={() => { onClose(); nav('library'); }} className="h-11 rounded border-2 border-yel text-yel font-extrabold">Download your files in My library</button>}
  </div>);
}
