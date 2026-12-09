import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase, callFn, errText } from '../lib/supabase';
import { L, SVC_LABEL, money, normPhone, priceOf, quote } from '../lib/catalog';
import { PRODUCT_SELECT, useStore } from '../lib/store';
import { Cover, ErrLine, Ic, Spin, go, inputCls, lbl } from './ui';
import { PayCard } from './PayDirect';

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

// Producers who take a studio service and can be paid directly.
function useServiceProducers(svcs) {
  const [list, setList] = useState({});
  const key = [...new Set(svcs)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    supabase.from('profiles').select('id,name,services').eq('role', 'producer').eq('pay_ready', true).overlaps('services', key.split(',')).order('name')
      .then(({ data }) => setList(Object.fromEntries(key.split(',').map(k => [k, (data || []).filter(p => p.services?.includes(k))]))));
  }, [key]);
  return list;
}

export function Bag({ open, onClose, openAuth, openDoc, nav }) {
  const { uid, user, profile, account, cart, products, removeItem, loadCart, cur } = useStore();
  const lines = useLines(cart, products);
  const [view, setView] = useState('cart'), [busy, setBusy] = useState(false), [err, setErr] = useState({}), [placed, setPlaced] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', email: '', agree: false });
  const [briefs, setBriefs] = useState({});
  const panel = useRef(null), closeBtn = useRef(null);
  const { discount, hint } = estimateDeal(lines);
  const subtotal = lines.reduce((t, l) => t + (l.gone ? 0 : l.price), 0), total = subtotal - discount;
  const svcs = lines.filter(l => l.svc), hasBeats = lines.some(l => l.c.kind === 'product' || l.c.kind === 'offer'), hasGone = lines.some(l => l.gone);
  const svcProducers = useServiceProducers(svcs.map(l => l.svc));
  const notReady = [...new Map(lines.filter(l => l.p && !l.gone && l.p.producer && l.p.producer.pay_ready === false).map(l => [l.p.producer_id, l.p.producer.name])).values()];
  const sellers = new Set(lines.filter(l => l.p && !l.gone).map(l => l.p.producer_id)).size + svcs.length;
  const set = (k, v) => setF(p => ({ ...p, [k]: v })); const setB = (id, k, v) => setBriefs(b => ({ ...b, [id]: { ...(b[id] || {}), [k]: v } }));

  useEffect(() => { if (open && uid) setF(p => ({ ...p, name: p.name || profile?.name || '', phone: p.phone || account?.whatsapp || account?.phone || '', email: p.email || user?.email || '' })); }, [open, uid, profile, account, user]);
  useEffect(() => { if (panel.current) panel.current.toggleAttribute('inert', !open); document.documentElement.style.overflow = open ? 'hidden' : '';
    if (open) { setTimeout(() => closeBtn.current?.focus(), 50); const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); } return undefined; }, [open]); // eslint-disable-line
  useEffect(() => { if (!cart.length && view === 'details') setView('cart'); }, [cart.length, view]);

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
  const place = async () => {
    if (!checkDetails()) return;
    setBusy(true); setErr({});
    try {
      const r = await callFn('direct-order', { action: 'place', buyer: { name: f.name.trim(), phone: normPhone(f.phone), email: f.email.trim() }, briefs });
      setPlaced(r.orders); setView('done'); setBriefs({}); await loadCart();
    } catch (x) { setErr({ place: errText(x) }); } finally { setBusy(false); }
  };

  const Row = ({ l, v, strong, neg }) => <div className={'flex justify-between gap-3 ' + (strong ? 'font-extrabold text-[17px]' : 'text-[14px]')}><span>{l}</span><span className={'font-mono num whitespace-nowrap ' + (neg ? 'text-grn' : '')}>{neg ? '−' : ''}{money(v, cur)}</span></div>;
  const steps = [['cart', 'Bag'], ['details', svcs.length ? 'Details + brief' : 'Details'], ['done', 'Pay the producer']], si = { cart: 0, details: 1, done: 2 }[view];
  return (<div className={'fixed inset-0 z-50 ' + (open ? '' : 'pointer-events-none')} aria-hidden={!open}>
    <div onClick={onClose} className={'absolute inset-0 bg-black/70 transition-opacity ' + (open ? 'opacity-100' : 'opacity-0')} />
    <aside ref={panel} role="dialog" aria-modal="true" aria-label="Bag and order" className={'absolute right-0 top-0 h-full w-full max-w-[500px] bg-char border-l-2 border-yel flex flex-col transition-transform duration-300 ' + (open ? 'translate-x-0' : 'translate-x-full')}
      style={{ paddingTop: 'env(safe-area-inset-top,0px)', paddingBottom: 'env(safe-area-inset-bottom,0px)' }}>
      <div className="flex items-center px-5 h-16 border-b-2 border-ln"><h2 className="sign text-yel text-[24px] mr-auto">{view === 'done' ? 'Order placed' : view === 'cart' ? 'Your bag' : 'Place your order'}</h2>
        <button ref={closeBtn} onClick={onClose} aria-label="Close" className="w-10 h-10 rounded hover:bg-ink flex items-center justify-center"><Ic n="X" /></button></div>
      <ol className="px-5 py-3 flex gap-4 text-[13px] border-b-2 border-ln">{steps.map(([id, l], i) => <li key={id} className={'flex items-center gap-1.5 ' + (si >= i ? 'text-crm' : 'text-mut2')}>
        <span className={'w-5 h-5 rounded-full text-[12px] flex items-center justify-center ' + (si >= i ? 'bg-yel text-ink' : 'border border-ln')}>{i + 1}</span>{l}</li>)}</ol>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        {view === 'cart' && (!cart.length ? <div className="text-center py-16"><p className="sign text-[22px] text-mut2">Empty crate</p><p className="text-mut2 text-sm mt-2">Add a beat, a kit or a studio job. It stays here until you order.</p>
          <button onClick={() => { onClose(); nav(''); setTimeout(() => go('shelf'), 60); }} className="mt-5 h-11 px-4 rounded bg-yel text-ink font-extrabold">Go to the shelf</button></div>
          : <><ul className="grid gap-3">{lines.map(l => <li key={l.c.id} className={'rounded border-2 p-3 flex gap-3 ' + (l.gone ? 'border-red' : 'border-ln')}>
            {l.p ? <div className="w-12 shrink-0"><Cover it={l.p} className="rounded-sm" /></div> : <span className="w-12 h-12 rounded bg-red flex items-center justify-center shrink-0"><Ic n="SlidersHorizontal" /></span>}
            <div className="flex-1 min-w-0"><p className="font-bold leading-snug break-words">{l.title}</p><p className="text-[13px] text-mut2">{l.gone ? 'No longer for sale. Remove it to order.' : l.sub}</p>
              {l.p?.producer?.name && !l.gone && <p className="text-[12px] text-mut2">by {l.p.producer.name}</p>}
              {l.c.kind === 'product' && l.p && !l.gone && <button onClick={() => openDoc({ it: l.p, tier: l.c.tier })} className="text-[12px] underline text-yel mt-0.5">Licence terms</button>}</div>
            <div className="text-right"><p className="font-mono num text-[14px] whitespace-nowrap">{money(l.price, cur)}</p>
              <button onClick={() => removeItem(l.c.id)} className="mt-2 text-[13px] text-mut2 hover:text-red" aria-label={'Remove ' + l.title}>Remove</button></div></li>)}</ul>
            {hint && <p className="mt-4 rounded bg-yel text-ink p-3 font-bold text-[14px]">{hint}</p>}
            {notReady.length > 0 && <p className="mt-4 rounded bg-red text-crm p-3 text-[14px] font-bold">{notReady.join(', ')} {notReady.length > 1 ? 'haven’t' : 'hasn’t'} added how to pay them yet, so {notReady.length > 1 ? 'their' : 'those'} items can’t be ordered today.</p>}
            <div className="mt-4 rounded border-2 border-ln p-3 text-[14px] grid gap-1"><p className="font-extrabold flex items-center gap-2"><Ic n="HandCoins" size={17} />How paying works</p>
              <p>You place the order here, then pay the producer directly by MTN MoMo, Airtel Money or bank, and reach them on WhatsApp or email. When they confirm your payment, your files and licence unlock in My library.{sellers > 1 ? ' This bag has ' + sellers + ' producers, so you get one order for each.' : ''}</p></div>
            {!uid && <p className="mt-4 rounded border-2 border-ln p-3 text-[14px]">Your bag is saved on this device. Log in or create an account to order; your bag comes with you and your licences and downloads stay in your library.</p>}</>)}

        {view === 'details' && <div className="grid gap-5">
          <section className="grid gap-3"><h3 className="font-extrabold">You</h3>
            <label className="block"><span className={lbl}>{hasBeats ? 'Name on your licences' : 'Your name'}</span><input id="co-name" className={inputCls} value={f.name} onChange={e => set('name', e.target.value)} autoComplete="name" maxLength={60} /><ErrLine>{err.name}</ErrLine></label>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block"><span className={lbl}>Your WhatsApp number</span><input id="co-phone" inputMode="tel" className={inputCls} value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="0772 123 456" autoComplete="tel" /><ErrLine>{err.phone}</ErrLine></label>
              <label className="block"><span className={lbl}>Email</span><input id="co-email" type="email" className={inputCls} value={f.email} onChange={e => set('email', e.target.value)} autoComplete="email" /></label></div>
            <p className="text-[13px] text-mut2">The producer{sellers > 1 ? 's' : ''} you order from see{sellers > 1 ? '' : 's'} your name and number so they can confirm your payment.</p>
          </section>
          {svcs.map(l => { const b = briefs[l.c.id] || {}, who = svcProducers[l.svc] || []; return <section key={l.c.id} className="grid gap-3 rounded-md border-2 border-yel p-3">
            <div><h3 className="font-extrabold">Brief for your {l.title.toLowerCase()} job</h3><p className="text-[13px] text-mut2">{l.sub}. Only the producer doing the job sees this.</p></div>
            <label className="block"><span className={lbl}>Producer</span><select id={'b-who-' + l.c.id} className={inputCls} value={b.producer_id || ''} onChange={e => setB(l.c.id, 'producer_id', e.target.value)}>
              <option value="">{who.length ? 'Any producer (the one with the shortest queue)' : 'No producer is taking ' + SVC_LABEL[l.svc].toLowerCase() + ' right now'}</option>
              {who.filter(p => p.id !== uid).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="block"><span className={lbl}>{l.svc === 'mastering' ? 'Link to your final mix' : l.svc === 'remake' ? 'Your vocal or demo (optional)' : 'Link to your stems'}</span>
              <input id={'b-stems-' + l.c.id} className={inputCls} value={b.stems || ''} onChange={e => setB(l.c.id, 'stems', e.target.value)} placeholder="https://drive.google.com/…" /><ErrLine>{err[l.c.id + 'stems']}</ErrLine></label>
            <label className="block"><span className={lbl}>{l.svc === 'remake' ? 'Song to remake' : 'Reference track (optional)'}</span>
              <input id={'b-ref-' + l.c.id} className={inputCls} value={b.ref || ''} onChange={e => setB(l.c.id, 'ref', e.target.value)} placeholder="Song name or YouTube / Audiomack link" /><ErrLine>{err[l.c.id + 'ref']}</ErrLine></label>
            <label className="block"><span className={lbl}>Notes for the producer</span><textarea id={'b-notes-' + l.c.id} rows="3" className={inputCls + ' h-auto py-2'} value={b.notes || ''} onChange={e => setB(l.c.id, 'notes', e.target.value)}
              placeholder={l.svc === 'remake' ? 'Key, tempo, what to keep and what to change' : 'e.g. keep the Luganda ad-libs upfront, hook doubles at 2:10'} /></label>
            <label className="block"><span className={lbl}>Start date</span><input id={'b-date-' + l.c.id} type="date" min={today} className={inputCls} value={b.date || ''} onChange={e => setB(l.c.id, 'date', e.target.value)} /><ErrLine>{err[l.c.id + 'date']}</ErrLine></label>
          </section>; })}
          <label className="flex gap-3 items-start text-[14px]"><input id="co-agree" type="checkbox" checked={f.agree} onChange={e => set('agree', e.target.checked)} className="w-5 h-5 mt-0.5 accent-[#FFD21F]" />
            <span>I accept {[hasBeats && 'the licence terms for my beats and kits', svcs.length && 'the scope of my studio jobs', lines.some(l => l.c.kind === 'upgrade') && 'the upgraded licence terms'].filter(Boolean).join(', ') || 'the store terms'}, and I’ll pay the producer directly.<ErrLine>{err.agree}</ErrLine></span></label>
          {err.place && <p className="text-[14px] text-red font-bold">{err.place}</p>}
        </div>}

        {view === 'done' && placed && <div className="grid gap-4">
          <div><p className="sign text-[28px] text-yel leading-tight">Now pay {placed.length > 1 ? 'your producers' : placed[0]?.seller?.name || 'the producer'}</p>
            <p className="mt-1 text-[14px] text-mut2">{placed.length > 1 ? 'Your bag became ' + placed.length + ' orders, one for each producer. ' : ''}Send the money, then message the proof. Your files unlock as soon as {placed.length > 1 ? 'each producer confirms' : 'they confirm'}. You can find these details again in My library → Orders.</p></div>
          {placed.map(o => <PayCard key={o.id} o={o} />)}
        </div>}
      </div>

      <div className="border-t-2 border-ln px-5 py-4 grid gap-1.5">
        {view !== 'done' && cart.length > 0 && <>{discount > 0 && <Row l="Package deal" v={discount} neg />}<Row l="Total" v={total} strong />
          <p className="text-[12px] text-mut2">You pay the producer directly in UGX. The final price is confirmed when you place the order.</p></>}
        {view === 'cart' && (uid ? <button disabled={!cart.length || hasGone || notReady.length > 0} onClick={() => { setErr({}); setView('details'); }} className="mt-2 h-12 rounded bg-yel text-ink font-extrabold disabled:opacity-40">Continue</button>
          : <button disabled={!cart.length} onClick={() => openAuth('in')} className="mt-2 h-12 rounded bg-yel text-ink font-extrabold disabled:opacity-40">Log in to order</button>)}
        {view === 'details' && <div className="mt-2 flex gap-2"><button onClick={() => setView('cart')} className="h-12 px-4 rounded border-2 border-ln">Back</button>
          <button onClick={place} disabled={busy} className="flex-1 h-12 rounded bg-yel text-ink font-extrabold flex items-center justify-center gap-2">{busy ? <><Spin />Placing…</> : 'Place order'}</button></div>}
        {view === 'done' && <div className="grid grid-cols-2 gap-2"><button onClick={() => { setPlaced(null); setView('cart'); onClose(); nav('library/orders'); }} className="h-12 rounded border-2 border-yel text-yel font-extrabold">My orders</button>
          <button onClick={() => { setPlaced(null); setView('cart'); onClose(); }} className="h-12 rounded bg-crm text-ink font-extrabold">Back to the crate</button></div>}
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
