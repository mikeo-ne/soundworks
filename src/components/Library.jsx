import { useCallback, useEffect, useState } from 'react';
import { supabase, callFn, errText } from '../lib/supabase';
import { deliverableUrl } from '../lib/files';
import { CAPS, GRANTS, GROUP_LABEL, L, SVC_LABEL, dateGB, fmtSize, money, nextTier, priceOf } from '../lib/catalog';
import { PRODUCT_SELECT, useStore } from '../lib/store';
import { Cover, Ic, Spin } from './ui';
import { PayCard } from './PayDirect';

function Downloads({ item, p, links }) {
  const { notify } = useStore();
  const [busy, setBusy] = useState(null);
  const groups = GRANTS[item.tier] || [];
  const get = async (g, f) => {
    setBusy(f.path);
    try { const url = await deliverableUrl(f); setBusy(null); location.href = url; }
    catch (error) { setBusy(null); notify('Download not ready: ' + errText(error), 'err'); }
  };
  return (<div className="grid gap-1.5">{groups.map(g => { const files = p.files?.[g] || [], link = links.find(l => l.product_id === p.id && l.grp === g);
    if (!files.length && !link) return null;
    return <div key={g} className="flex flex-wrap items-center gap-2 text-[14px]"><span className="font-bold w-20">{GROUP_LABEL[g]}</span>
      {link ? <a href={link.url} target="_blank" rel="noopener noreferrer" className="h-9 px-3 rounded bg-yel text-ink font-bold inline-flex items-center gap-1.5"><Ic n="Link" size={15} />Open download link</a>
        : files.map(f => <button key={f.path} onClick={() => get(g, f)} className="h-9 px-3 rounded bg-yel text-ink font-bold inline-flex items-center gap-1.5 max-w-full">
          {busy === f.path ? <Spin size={15} /> : <Ic n="Download" size={15} />}<span className="truncate max-w-[200px]">{f.name}</span><span className="font-mono text-[12px] opacity-70">{fmtSize(f.size)}</span></button>)}</div>; })}</div>);
}

function LicenceRow({ item, p, links, openDoc, upgrade }) {
  const { cur } = useStore();
  const [open, setOpen] = useState(false), [u, setU] = useState({ streams: '', sales: '', videos: '', radio: '' }), [saved, setSaved] = useState(true);
  useEffect(() => { supabase.from('licence_usage').select('data').eq('item_id', item.id).maybeSingle().then(({ data }) => data && setU(x => ({ ...x, ...data.data }))); }, [item.id]);
  const save = async () => { const { data: { user } } = await supabase.auth.getUser(); await supabase.from('licence_usage').upsert({ item_id: item.id, buyer_id: user.id, data: u, updated_at: new Date().toISOString() }); setSaved(true); };
  const cap = CAPS[item.tier], nt = p && item.kind === 'beat' && p.status === 'live' ? nextTier(p, item.tier) : (p && item.kind === 'beat' ? ['wav', 'stems', 'unl'].find(t => priceOf(p, t) > 0 && ['basic', 'wav', 'stems', 'unl'].indexOf(t) > ['basic', 'wav', 'stems', 'unl'].indexOf(item.tier)) : null);
  const diff = nt ? Math.max(0, priceOf(p, nt) - priceOf(p, item.tier)) : 0;
  const meters = cap ? [['Streams', +u.streams || 0, cap.streams], ['Copies sold', +u.sales || 0, cap.sales], ['Music videos', +u.videos || 0, cap.videos], ['Radio/TV stations', +u.radio || 0, cap.radio]] : [];
  const over = cap && meters.some(([, v, c]) => v > c), near = cap && !over && meters.some(([, v, c]) => c !== Infinity && c > 2 && v >= c * 0.8);
  const status = item.kind === 'kit' ? ['Royalty-free kit', 'text-grn'] : !cap ? [item.tier === 'excl' ? 'Exclusive · you own the rights' : 'Unlimited · no caps', 'text-grn'] : over ? ['Over a limit · upgrade required', 'text-red'] : near ? ['Close to a limit', 'text-yel'] : ['Within your limits', 'text-grn'];
  const inp = 'h-10 w-full px-2 rounded bg-ink border-2 border-ln font-mono text-[15px] focus:border-yel outline-none';
  return (<li className={'rounded border-2 p-3 grid gap-3 ' + (over ? 'border-red' : 'border-ln')}>
    <div className="flex items-center gap-3">
      <div className="w-14 shrink-0">{p ? <Cover it={p} className="rounded-sm" /> : <div className="aspect-square bg-ink rounded-sm" />}</div>
      <div className="flex-1 min-w-0"><p className="font-bold break-words">{item.title} · {L(item.tier).label}{item.history?.length ? <span className="text-mut2 font-normal"> (upgraded)</span> : ''}</p>
        <p className="font-mono text-[12px] text-mut2">{item.licence_no} · {p?.producer?.name || ''}</p><p className={'text-[13px] font-bold ' + status[1]}>{status[0]}</p></div>
      {p && <button onClick={() => openDoc({ it: p, tier: item.tier, buyer: item.buyer_name, no: item.licence_no, date: item.created_at, price: item.price })} className="h-10 px-3 rounded border-2 border-yel text-yel font-extrabold">Licence</button>}
    </div>
    {p ? <Downloads item={item} p={p} links={links} /> : <p className="text-[13px] text-mut2">The producer removed this listing. Contact the store for your files.</p>}
    {cap && <><button onClick={() => setOpen(!open)} aria-expanded={open} className="text-[13px] underline text-mut2 text-left w-max">{open ? 'Hide usage' : 'Track my usage'}</button>
      {open && <div className="grid gap-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{[['streams', 'Streams'], ['sales', 'Copies sold'], ['videos', 'Videos'], ['radio', 'Stations']].map(([k, lb]) => <label key={k} className="text-[13px] font-bold">{lb}
          <input id={'us-' + k + item.id} inputMode="numeric" className={inp} value={u[k]} onChange={e => { setU(x => ({ ...x, [k]: e.target.value.replace(/\D/g, '') })); setSaved(false); }} placeholder="0" /></label>)}</div>
        <div className="grid gap-1.5">{meters.map(([lb, v, c]) => <div key={lb} className="grid grid-cols-[120px_minmax(0,1fr)_auto] items-center gap-2 text-[13px]">
          <span>{lb}</span><span className="h-2.5 rounded bg-ink overflow-hidden"><span className="block h-full" style={{ width: c === Infinity ? '4%' : Math.min(100, v / c * 100) + '%', background: v > c ? '#E3261B' : c !== Infinity && v >= c * 0.8 ? '#FFD21F' : '#12A150' }} /></span>
          <span className="font-mono num whitespace-nowrap">{v.toLocaleString('en-US')} / {c === Infinity ? '∞' : c.toLocaleString('en-US')}</span></div>)}</div>
        {!saved && <button onClick={save} className="h-9 px-3 rounded bg-yel text-ink font-bold w-max">Save my numbers</button>}
      </div>}
      {nt && diff > 0 && <div className={'flex flex-wrap items-center gap-2 rounded p-2.5 ' + (over ? 'bg-red text-crm' : 'bg-ink')}>
        <span className="flex-1 text-[14px]">{over ? 'You must upgrade to keep using this beat.' : 'Need more room? Upgrade any time.'} {L(nt).label} for the difference:</span>
        <button onClick={() => upgrade(item, nt)} className="h-10 px-3 rounded bg-yel text-ink font-extrabold whitespace-nowrap">Upgrade · {money(diff, cur)}</button></div>}</>}
  </li>);
}

export function Library({ openDoc, openBag, openPanel }) {
  const { uid, profile, cur, addRef } = useStore();
  const [tab, setTab] = useState(() => (location.hash.includes('orders') ? 'orders' : 'licences')), [d, setD] = useState(null);
  const load = useCallback(async () => {
    const [items, orders, jobs, offers] = await Promise.all([
      supabase.from('order_items').select('*, orders!inner(status,paid_at,test)').eq('buyer_id', uid).in('kind', ['beat', 'kit']).eq('orders.status', 'paid').order('created_at', { ascending: false }),
      supabase.from('orders').select('*, order_items(title,kind,tier,price,config), seller:profiles!orders_seller_id_fkey(name)').eq('buyer_id', uid).order('created_at', { ascending: false }).limit(100),
      supabase.from('jobs').select('*').eq('buyer_id', uid).in('status', ['assigned', 'in_progress', 'delivered']).order('created_at', { ascending: false }),
      supabase.from('offers').select('*').eq('buyer_id', uid).order('created_at', { ascending: false })]);
    const pids = [...new Set([...(items.data || []).map(i => i.product_id), ...(offers.data || []).map(o => o.product_id)].filter(Boolean))];
    const [prods, links] = pids.length ? await Promise.all([supabase.from('products').select(PRODUCT_SELECT).in('id', pids), supabase.from('product_links').select('*').in('product_id', pids)]) : [{ data: [] }, { data: [] }];
    setD({ items: items.data || [], orders: orders.data || [], jobs: jobs.data || [], offers: offers.data || [], P: Object.fromEntries((prods.data || []).map(p => [p.id, p])), links: links.data || [] });
  }, [uid]);
  useEffect(() => { load(); }, [load]);
  const upgrade = async (item, to) => { await addRef('upgrade', item.id, { to }, 'Upgrade to ' + L(to).label + ' added to your bag'); openBag(); };
  const payOffer = async o => { await addRef('offer', o.id, null, 'Accepted offer added to your bag'); openBag(); };
  if (!d) return <section className="gut py-16 text-yel"><Spin size={28} /></section>;
  const unpaid = d.orders.filter(o => o.status === 'pending').length;
  const T = [['licences', 'Licences + downloads', d.items.length], ['jobs', 'Studio jobs', d.jobs.length], ['orders', unpaid ? 'Orders · ' + unpaid + ' to pay' : 'Orders', d.orders.length], ['offers', 'Offers', d.offers.length]];
  return (<section className="gut py-8 min-h-[80svh]">
    <p className="font-mono text-[13px] text-mut2">MY LIBRARY</p><h1 className="sign text-yel text-[clamp(30px,4.4vw,52px)] break-words">{profile?.name || 'You'}</h1>
    <div className="mt-5 flex gap-1 overflow-x-auto border-b-2 border-ln">{T.map(([id, l, n]) => <button key={id} onClick={() => setTab(id)} aria-current={tab === id} className={'h-11 px-4 shrink-0 font-extrabold border-b-4 -mb-[2px] whitespace-nowrap ' + (tab === id ? 'border-yel text-yel' : 'border-transparent text-mut2')}>{l} <span className="font-mono text-[12px]">{n}</span></button>)}</div>
    <div className="mt-5 max-w-[900px]">
      {tab === 'licences' && (d.items.length ? <ul className="grid gap-3">{d.items.map(i => <LicenceRow key={i.id} item={i} p={d.P[i.product_id]} links={d.links} openDoc={openDoc} upgrade={upgrade} />)}</ul>
        : <p className="text-mut2">Nothing yet. Beats and kits you buy show up here with their licence and download buttons as soon as the producer confirms your payment.{d.orders.some(o => o.status === 'pending') ? ' You have unpaid orders: see Orders.' : ''}</p>)}
      {tab === 'jobs' && (d.jobs.length ? <ul className="grid gap-3">{d.jobs.map(j => { const steps = ['assigned', 'in_progress', 'delivered'], at = steps.indexOf(j.status); return <li key={j.id} className="rounded border-2 border-ln p-3 grid gap-2">
        <p className="font-extrabold">{SVC_LABEL[j.service]} · {j.tier_label}</p><p className="text-[14px]">{j.speed} · deliver by {dateGB(j.due_date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
        <ol className="grid grid-cols-3 gap-1 text-[12px] font-bold">{steps.map((x, k) => <li key={x} className={'rounded px-2 py-1.5 text-center ' + (at >= k ? 'bg-yel text-ink' : 'bg-ink text-mut2')}>{['Assigned', 'In the studio', 'Delivered'][k]}</li>)}</ol>
        {j.delivery_url && <a href={j.delivery_url} target="_blank" rel="noopener noreferrer" className="h-10 px-3 rounded bg-grn text-crm font-bold inline-flex items-center gap-2 w-max"><Ic n="Download" size={16} />Get your delivered files</a>}
        <p className="text-[13px] text-mut2">Your brief: {j.brief?.notes || 'no notes'}{j.brief?.ref ? ' · ref: ' + j.brief.ref : ''}</p></li>; })}</ul>
        : <p className="text-mut2">Book mixing, mastering or a beat remake and follow it here.</p>)}
      {tab === 'orders' && (d.orders.length ? <ul className="grid gap-2">{d.orders.map(o => <OrderRow key={o.id} o={o} reload={load} />)}</ul>
        : <p className="text-mut2">No orders yet.</p>)}
      {tab === 'offers' && (d.offers.length ? <ul className="grid gap-2">{d.offers.map(o => { const p = d.P[o.product_id]; return <li key={o.id} className="rounded border-2 border-ln p-3 flex flex-wrap items-center gap-3">
        <div className="w-12">{p && <Cover it={p} className="rounded-sm" />}</div><div className="flex-1 min-w-[180px]"><p className="font-bold">{p?.title || 'Beat'} · exclusive</p><p className="text-[13px] text-mut2">Your offer {money(o.amount, cur)} to {p?.producer?.name || 'the producer'}</p></div>
        {o.status === 'accepted' && p?.status === 'live' ? <button onClick={() => payOffer(o)} className="h-10 px-4 rounded bg-yel text-ink font-extrabold">Accepted · pay {money(o.amount, cur)}</button>
          : <span className={'text-[13px] font-bold px-2 py-1 rounded-sm ' + (o.status === 'paid' ? 'bg-grn text-crm' : o.status === 'declined' ? 'bg-ln' : 'bg-char border-2 border-ln')}>{o.status === 'paid' ? 'Paid · it’s yours' : o.status === 'declined' ? 'Declined' : o.status === 'accepted' ? 'No longer available' : 'Waiting for the producer'}</span>}</li>; })}</ul>
        : <p className="text-mut2">Offers you make on exclusives show up here.</p>)}
    </div>
  </section>);
}

const STATUS = { pending: ['Waiting for you to pay the producer', 'text-yel'], paid: ['Paid', 'text-grn'], cancelled: ['Cancelled', 'text-red'], failed: ['Payment failed', 'text-red'] };
function OrderRow({ o, reload }) {
  const { cur, notify } = useStore();
  const [pay, setPay] = useState(null), [busy, setBusy] = useState(null);
  const direct = o.method === 'direct';
  const show = async () => { if (pay) return setPay(null); setBusy('show'); try { setPay((await callFn('direct-order', { action: 'details', order_id: o.id })).order); } catch (e) { notify(errText(e), 'err'); } setBusy(null); };
  const cancel = async () => { setBusy('cancel'); try { await callFn('direct-order', { action: 'cancel', order_id: o.id }); notify('Order cancelled'); reload(); } catch (e) { notify(errText(e), 'err'); } setBusy(null); };
  const st = STATUS[o.status] || [o.status, ''];
  return (<li className={'rounded border-2 p-3 ' + (o.status === 'pending' && direct ? 'border-yel' : 'border-ln')}>
    <p className="flex flex-wrap justify-between gap-3 font-bold"><span className="font-mono text-yel">{o.tx_ref}</span><span>{dateGB(o.created_at)} · <span className={st[1]}>{direct || o.status !== 'pending' ? st[0] : 'pending'}{o.test ? ' (test)' : ''}</span></span></p>
    {o.seller?.name && <p className="text-[14px] text-mut2">From {o.seller.name}</p>}
    <ul className="mt-1 text-[14px]">{o.order_items.map((i, k) => <li key={k} className="flex justify-between gap-3"><span>{i.title} <span className="text-mut2">· {i.kind === 'service' ? 'Studio job' : i.kind === 'upgrade' ? 'Upgrade to ' + L(i.tier).label : L(i.tier).label}</span></span><span className="font-mono num">{money(i.price, cur)}</span></li>)}</ul>
    <p className="flex justify-between font-bold mt-1 border-t border-ln pt-1"><span>Total</span><span className="font-mono num">{money(o.total, cur)}</span></p>
    {direct && o.status === 'pending' && <div className="mt-2 flex flex-wrap gap-2">
      <button onClick={show} className="h-10 px-4 rounded bg-yel text-ink font-extrabold inline-flex items-center gap-2">{busy === 'show' ? <Spin size={15} /> : <Ic n="HandCoins" size={16} />}{pay ? 'Hide payment details' : 'How to pay ' + (o.seller?.name || 'the producer')}</button>
      <button onClick={cancel} disabled={!!busy} className="h-10 px-3 rounded border-2 border-ln font-bold text-[14px]">{busy === 'cancel' ? <Spin size={15} /> : 'Cancel order'}</button></div>}
    {pay && <div className="mt-3"><PayCard o={pay} compact /></div>}
    {!direct && o.status === 'pending' && o.payment_link && <a href={o.payment_link} className="mt-2 h-9 px-3 rounded bg-yel text-ink font-bold inline-flex items-center">Finish paying</a>}
  </li>);
}
