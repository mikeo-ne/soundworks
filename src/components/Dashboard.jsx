import { useCallback, useEffect, useState } from 'react';
import { supabase, callFn, errText } from '../lib/supabase';
import { removeDeliverables } from '../lib/files';
import { Engine } from '../lib/audio';
import { L, LICENSES, SVC_LABEL, ago, dateGB, kUGX, money, priceOf, tiersFor, fromPrice, isPack } from '../lib/catalog';
import { PRODUCT_SELECT, useStore } from '../lib/store';
import { ProductForm } from './ProductForm';
import { ProducerTagPanel } from './TagPanel';
import { Cover, ErrLine, Ic, Kpi, Panel, Spin, inputCls, lbl } from './ui';
import { PayDetailsPanel, waLink } from './PayDirect';

const TABS = [['overview', 'Overview', 'LayoutDashboard'], ['orders', 'Orders', 'ShoppingBag'], ['listings', 'My listings', 'Disc3'], ['upload', 'Upload', 'Upload'], ['sales', 'Sales', 'Receipt'], ['offers', 'Offers', 'HandCoins'],
  ['jobs', 'Studio jobs', 'Headphones'], ['deals', 'Deals', 'Tag'], ['payouts', 'Get paid', 'Wallet'], ['profile', 'Profile', 'User']];

export function Dashboard({ openDoc, openPanel, showStore }) {
  const { uid, profile, account, refreshMe, notify, cur, settings, loadProducts } = useStore();
  const [tab, setTab] = useState(() => (profile?.pay_ready ? 'overview' : 'payouts')), [d, setD] = useState(null), [edit, setEdit] = useState(null), [del, setDel] = useState(null), [busy, setBusy] = useState(null);
  const load = useCallback(async () => {
    const [mine, sales, offers, jobs, payouts, earn, orders] = await Promise.all([
      supabase.from('products').select(PRODUCT_SELECT).eq('producer_id', uid).order('created_at', { ascending: false }),
      supabase.from('order_items').select('*, orders!inner(status,paid_at,test,method)').eq('producer_id', uid).eq('orders.status', 'paid').order('created_at', { ascending: false }).limit(500),
      supabase.from('offers').select('*').eq('producer_id', uid).order('created_at', { ascending: false }),
      supabase.from('jobs').select('*, orders(method)').eq('producer_id', uid).neq('status', 'cancelled').order('created_at', { ascending: false }),
      supabase.from('payouts').select('*').eq('producer_id', uid).order('created_at', { ascending: false }),
      supabase.rpc('producer_earnings', { pid: uid }),
      supabase.from('orders').select('*, order_items(title,kind,tier,price,config)').eq('seller_id', uid).order('created_at', { ascending: false }).limit(200)]);
    setD({ mine: mine.data || [], sales: sales.data || [], offers: offers.data || [], jobs: jobs.data || [], payouts: payouts.data || [], earn: earn.data || {}, orders: orders.data || [] });
  }, [uid]);
  useEffect(() => { load(); }, [load]);
  const done = () => { load(); loadProducts(); };
  if (!d) return <section className="gut py-16 text-yel"><Spin size={28} /></section>;

  const share = settings.engineer_share, fee = settings.store_fee;
  const pend = d.offers.filter(o => o.status === 'pending'), openJobs = d.jobs.filter(j => j.status === 'assigned' || j.status === 'in_progress');
  const unpaid = d.orders.filter(o => o.status === 'pending'), ready = !!profile?.pay_ready;
  const net = s => s.orders.method === 'direct' ? s.price : s.price * (1 - fee);
  const day0 = new Date(); day0.setHours(0, 0, 0, 0);
  const real = d.sales.filter(s => !s.orders.test);
  const series = Array.from({ length: 30 }, (_, i) => { const a = day0.getTime() - (29 - i) * 864e5; return real.filter(s => { const x = +new Date(s.orders.paid_at); return x >= a && x < a + 864e5; }).reduce((t, s) => t + net(s), 0); });
  const last30 = series.reduce((a, v) => a + v, 0), mx = Math.max(...series, 1), plays = d.mine.reduce((a, p) => a + (p.plays || 0), 0);
  const perItem = d.mine.map(p => { const ss = real.filter(s => s.product_id === p.id); return { p, n: ss.length, amt: ss.reduce((a, s) => a + s.price, 0) }; }).sort((a, b) => b.amt - a.amt);
  const topMax = Math.max(...perItem.map(x => x.amt), 1);
  const todo = [['Add how buyers pay you (MoMo or bank)', ready, 'payouts'], ['Upload your first beat or kit', d.mine.length > 0, 'upload'], ['Choose your studio services', (profile?.services || []).length > 0, 'profile'], ['Upload your own voice tag (optional)', !!profile?.tag_path, 'profile']];
  const setStatus = async (p, status) => { setBusy(p.id); const { error } = await supabase.from('products').update({ status }).eq('id', p.id); setBusy(null); if (error) return notify(errText(error), 'err'); notify(p.title + (status === 'hidden' ? ' hidden from the store' : ' is live again')); done(); };
  const remove = async p => {
    setBusy(p.id);
    const paths = { previews: [p.preview_path].filter(Boolean), covers: [p.cover_path].filter(Boolean) }, delivs = Object.values(p.files || {}).flat();
    const sold = d.sales.some(s => s.product_id === p.id);
    if (sold) { await supabase.from('products').update({ status: 'hidden' }).eq('id', p.id); notify('Buyers still need these files, so it’s hidden instead of deleted'); }
    else { const { error } = await supabase.from('products').delete().eq('id', p.id); if (error) { setBusy(null); return notify(errText(error), 'err'); }
      for (const [b, list] of Object.entries(paths)) if (list.length) await supabase.storage.from(b).remove(list); await removeDeliverables(delivs); notify(p.title + ' deleted'); }
    setBusy(null); setDel(null); done();
  };
  const respond = async (o, accept) => { const { error } = await supabase.rpc('respond_offer', { oid: o.id, accept }); if (error) return notify(errText(error), 'err'); notify(accept ? 'Offer accepted. ' + o.buyer_name + ' can now pay from their library.' : 'Offer declined'); load(); };
  const SaleRows = ({ rows }) => rows.length ? <div className="overflow-x-auto"><table className="w-full text-[14px] border-collapse">
    <thead><tr className="text-left text-mut2"><th className="py-2 pr-3 font-semibold">When</th><th className="py-2 pr-3 font-semibold">Item</th><th className="py-2 pr-3 font-semibold hidden sm:table-cell">Buyer</th><th className="py-2 text-right font-semibold">You get</th></tr></thead>
    <tbody>{rows.map(s => <tr key={s.id} className="border-t border-ln"><td className="py-2 pr-3 text-mut2 whitespace-nowrap">{ago(s.orders.paid_at)}</td>
      <td className="py-2 pr-3"><span className="font-bold">{s.title}</span><span className="block text-[12px] text-mut2">{s.kind === 'upgrade' ? 'Upgrade to ' + L(s.tier).label : L(s.tier).label}{s.config?.free ? ' · free in package deal' : ''}{s.orders.test ? ' · test' : ''}</span></td>
      <td className="py-2 pr-3 hidden sm:table-cell">{s.buyer_name}</td><td className="py-2 text-right font-mono num whitespace-nowrap">{money(Math.round(net(s)), cur)}</td></tr>)}</tbody></table></div>
    : <p className="text-mut2">No sales yet. Share your listings and they’ll show up here.</p>;

  return (<section className="gut py-8 min-h-[80svh]">
    <div className="flex flex-wrap items-end gap-3">
      <div className="mr-auto min-w-0"><p className="font-mono text-[13px] text-mut2">PRODUCER DASHBOARD</p><h1 className="sign text-yel text-[clamp(30px,4.4vw,52px)] break-words">{profile?.name}</h1></div>
      <button onClick={() => showStore(uid)} className="h-11 px-4 rounded border-2 border-yel text-yel font-extrabold flex items-center gap-2"><Ic n="Store" size={17} />My beats in the store</button>
      <button onClick={() => { setEdit(null); setTab('upload'); }} className="h-11 px-4 rounded bg-yel text-ink font-extrabold flex items-center gap-2"><Ic n="Upload" size={17} />Upload</button>
    </div>
    <div className="mt-6 grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)] items-start">
      <nav className="grid grid-cols-3 sm:grid-cols-5 lg:flex lg:flex-col gap-1.5 lg:sticky lg:top-20" aria-label="Dashboard">
        {TABS.map(([id, l, ic]) => <button key={id} onClick={() => { setTab(id); setEdit(null); }} aria-current={tab === id} className={'min-h-[44px] px-2 lg:px-3 rounded flex items-center justify-center lg:justify-start gap-1.5 font-bold text-[13px] lg:text-[15px] leading-tight text-center lg:text-left border-2 lg:border-0 ' + (tab === id ? 'bg-yel text-ink border-yel' : 'hover:bg-char text-crm border-ln')}>
          <span className="hidden sm:inline-flex"><Ic n={ic} size={16} /></span>{l}{id === 'offers' && pend.length > 0 && <span className="ml-auto text-[12px] bg-red text-crm rounded-full px-1.5">{pend.length}</span>}{id === 'orders' && unpaid.length > 0 && <span className="ml-auto text-[12px] bg-red text-crm rounded-full px-1.5">{unpaid.length}</span>}{id === 'payouts' && !ready && <span className="ml-auto text-[12px] bg-red text-crm rounded-full px-1.5">!</span>}{id === 'jobs' && openJobs.length > 0 && <span className="ml-auto text-[12px] bg-red text-crm rounded-full px-1.5">{openJobs.length}</span>}</button>)}
      </nav>
      <div className="grid gap-5 min-w-0">
        {tab === 'overview' && <>
          {todo.some(t => !t[1]) && <Panel title="Get your store selling"><ul className="grid sm:grid-cols-3 gap-2">{todo.map(([l, ok, t]) => <li key={l}><button onClick={() => !ok && setTab(t)} className={'w-full text-left rounded border-2 p-3 flex gap-2 ' + (ok ? 'border-grn text-grn' : 'border-yel hover:bg-yel hover:text-ink')}><Ic n={ok ? 'CheckCircle2' : 'Circle'} size={18} /><span className="font-bold">{l}</span></button></li>)}</ul></Panel>}
          {unpaid.length > 0 && <button onClick={() => setTab('orders')} className="text-left rounded-md bg-yel text-ink p-4 font-bold flex items-center gap-3"><Ic n="ShoppingBag" size={20} />{unpaid.length} order{unpaid.length > 1 ? 's' : ''} waiting for payment. When the money reaches you, mark {unpaid.length > 1 ? 'them' : 'it'} paid to release the files.<Ic n="ArrowRight" size={18} /></button>}
          {pend.length > 0 && <button onClick={() => setTab('offers')} className="text-left rounded-md bg-red text-crm p-4 font-bold flex items-center gap-3"><Ic n="HandCoins" size={20} />{pend.length} offer{pend.length > 1 ? 's' : ''} waiting for your answer<Ic n="ArrowRight" size={18} /></button>}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <Kpi label="Earned, last 30 days" value={money(last30, cur)} sub="paid to you directly" tone="text-yel" />
            <Kpi label="Sales, last 30 days" value={real.filter(s => +new Date(s.orders.paid_at) >= day0.getTime() - 29 * 864e5).length} sub={d.mine.length + ' listings'} />
            <Kpi label="Plays, all time" value={plays.toLocaleString('en-US')} />
            <Kpi label="Orders waiting for payment" value={unpaid.length} sub={unpaid.length ? money(unpaid.reduce((a, o) => a + o.total, 0), cur) + ' to come' : 'none right now'} />
          </div>
          <Panel title={money(last30, cur) + ' earned in the last 30 days'}>
            <div className="flex items-end gap-[3px] h-[170px]" role="img" aria-label="Daily earnings, last 30 days">{series.map((v, i) => <div key={i} className="flex-1 h-full flex items-end group relative">
              <div className="w-full rounded-t-sm" style={{ height: Math.max(2, v / mx * 100) + '%', background: i === 29 ? '#E3261B' : '#FFD21F', opacity: v ? 1 : 0.25 }} />
              {v > 0 && <span className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block bg-crm text-ink text-[12px] font-mono px-1.5 rounded whitespace-nowrap z-10">{kUGX(v, cur)}</span>}</div>)}</div>
            <div className="flex justify-between text-[12px] text-mut2 font-mono mt-1.5"><span>{dateGB(day0.getTime() - 29 * 864e5, { day: 'numeric', month: 'short' })}</span><span>Today</span></div>
          </Panel>
          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Top earners">{perItem.length ? <ul className="grid gap-2.5">{perItem.slice(0, 5).map(({ p, n, amt }) => <li key={p.id} className="grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3 items-center">
              <Cover it={p} className="rounded-sm" /><div><p className="font-bold truncate text-[14px]">{p.title}</p><div className="h-2 rounded bg-ink mt-1"><div className="h-full rounded bg-yel" style={{ width: amt / topMax * 100 + '%' }} /></div></div>
              <span className="text-right font-mono text-[13px] num whitespace-nowrap">{kUGX(amt, cur)}<span className="block text-mut2">{n} sale{n === 1 ? '' : 's'}</span></span></li>)}</ul> : <p className="text-mut2">Upload a beat to start earning.</p>}</Panel>
            <Panel title="Latest sales"><SaleRows rows={d.sales.slice(0, 6)} /></Panel>
          </div></>}

        {tab === 'listings' && (edit ? <Panel title={'Edit · ' + edit.title}><ProductForm existing={edit} onDone={() => { setEdit(null); done(); }} onCancel={() => setEdit(null)} /></Panel>
          : <Panel title={'My listings (' + d.mine.length + ')'} action={<button onClick={() => setTab('upload')} className="h-9 px-3 rounded bg-yel text-ink font-bold text-[14px]">Upload</button>}>
            {d.mine.length ? <ul className="grid gap-2">{d.mine.map(p => { const ss = real.filter(s => s.product_id === p.id); const pill = p.status === 'sold' ? ['Sold (exclusive)', 'bg-cob text-crm'] : p.status === 'hidden' ? ['Hidden', 'bg-ln text-crm'] : ['Live', 'bg-grn text-crm'];
              const groups = Object.entries(p.files || {}).filter(([, v]) => v?.length).map(([k]) => k);
              return <li key={p.id} className="rounded border-2 border-ln p-3 grid grid-cols-[52px_minmax(0,1fr)] sm:grid-cols-[52px_minmax(0,1fr)_auto] gap-3 items-center">
                <button onClick={() => Engine.toggle(p)} aria-label={'Play ' + p.title}><Cover it={p} className="rounded-sm" /></button>
                <div className="min-w-0"><p className="font-bold flex items-center gap-2 flex-wrap break-words">{p.title}<span className={'text-[11px] px-1.5 py-0.5 rounded-sm font-mono ' + pill[1]}>{pill[0]}</span><span className="text-[11px] px-1.5 py-0.5 rounded-sm font-mono bg-ink">{p.type === 'kit' ? p.kit_kind || 'Kit' : 'Beat'}</span>{p.type === 'beat' && !p.preview_tagged && <button onClick={() => setEdit(p)} className="text-[11px] px-1.5 py-0.5 rounded-sm font-mono bg-red text-crm">Preview not tagged · fix</button>}</p>
                  <p className="font-mono text-[12px] text-mut2 num">{[p.bpm && p.bpm + ' BPM', p.musical_key].filter(Boolean).join(' · ')}{p.bpm ? ' · ' : ''}{(p.plays || 0).toLocaleString('en-US')} plays · {ss.length} sales · {kUGX(ss.reduce((a, s) => a + s.price, 0), cur)}</p>
                  <p className="font-mono text-[12px] text-mut2 num">{p.type === 'beat' ? tiersFor(p).map(l => l.label.replace(' Lease', '') + ' ' + kUGX(priceOf(p, l.id), cur)).join(' · ') : (isPack(p) ? 'Pack ' : 'Kit ') + kUGX(priceOf(p, 'kit'), cur)}{groups.length ? ' · files: ' + groups.join(', ') : ''}</p></div>
                <div className="col-span-2 sm:col-span-1 flex flex-wrap gap-1.5 sm:justify-end">
                  {p.status !== 'sold' && <><button onClick={() => setEdit(p)} className="h-9 px-3 rounded border-2 border-ln font-bold text-[13px]">Edit</button>
                    <button disabled={busy === p.id} onClick={() => setStatus(p, p.status === 'hidden' ? 'live' : 'hidden')} className="h-9 px-3 rounded border-2 border-ln font-bold text-[13px]">{p.status === 'hidden' ? 'Show' : 'Hide'}</button></>}
                  {p.status === 'live' && <button onClick={() => openPanel(p)} className="h-9 px-3 rounded border-2 border-ln font-bold text-[13px]">View</button>}
                  {p.status !== 'sold' && (del === p.id ? <><button disabled={busy === p.id} onClick={() => remove(p)} className="h-9 px-3 rounded bg-red text-crm font-bold text-[13px]">{busy === p.id ? <Spin size={14} /> : 'Delete for good'}</button><button onClick={() => setDel(null)} className="h-9 px-2 text-[13px] underline">Keep</button></>
                    : <button onClick={() => setDel(p.id)} className="h-9 px-3 rounded border-2 border-ln font-bold text-[13px] hover:border-red">Delete</button>)}
                </div></li>; })}</ul>
              : <div className="text-center py-10"><p className="font-bold">No listings yet.</p><button onClick={() => setTab('upload')} className="mt-3 h-11 px-4 rounded bg-yel text-ink font-extrabold">Upload your first beat or kit</button></div>}
          </Panel>)}

        {tab === 'upload' && (ready ? <Panel title="Upload a beat, kit or sound pack"><ProductForm onDone={() => { done(); setTab('listings'); }} /></Panel>
          : <Panel title="First, tell buyers how to pay you"><PayDetailsPanel intro="Buyers pay you directly by mobile money or bank, then you confirm and their files unlock. Add your details before you upload: without them, nobody can order from you." /></Panel>)}
        {tab === 'orders' && <Panel title="Orders">
          <p className="text-[14px] text-mut2 mb-3">Buyers place orders here and pay you directly. Check the money has reached your MoMo or bank, then mark the order paid: their files, licence and studio job unlock straight away. If they don’t pay, cancel it.</p>
          {!ready && <p className="mb-3 rounded bg-red text-crm p-3 font-bold text-[14px]">Add your payment details in Get paid, or buyers can’t order from you.</p>}
          {d.orders.length ? <ul className="grid gap-3">{d.orders.map(o => <SellerOrder key={o.id} o={o} reload={done} />)}</ul> : <p className="text-mut2">No orders yet.</p>}</Panel>}

        {tab === 'sales' && <><div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Kpi label="Beat and kit sales" value={money(real.reduce((a, s) => a + net(s), 0), cur)} tone="text-yel" /><Kpi label="Sales" value={real.length} />
          <Kpi label="Studio jobs paid" value={money(d.orders.filter(o => o.status === 'paid').reduce((a, o) => a + o.order_items.filter(i => i.kind === 'service').reduce((b, i) => b + i.price, 0), 0), cur)} /><Kpi label="Waiting for payment" value={money(unpaid.reduce((a, o) => a + o.total, 0), cur)} /></div>
          <Panel title="Every sale"><SaleRows rows={d.sales} /></Panel></>}

        {tab === 'offers' && <Panel title="Offers on your exclusives">
          {d.offers.length ? <ul className="grid gap-2">{d.offers.map(o => { const p = d.mine.find(m => m.id === o.product_id); if (!p) return null; const pct = Math.round(o.amount / (priceOf(p, 'excl') || o.amount) * 100);
            return <li key={o.id} className="rounded border-2 border-ln p-3 grid grid-cols-[48px_minmax(0,1fr)] sm:grid-cols-[48px_minmax(0,1fr)_auto] gap-3 items-center">
              <Cover it={p} className="rounded-sm" /><div><p className="font-bold">{o.buyer_name || 'An artist'} offers <span className="font-mono text-yel">{money(o.amount, cur)}</span> for “{p.title}”</p>
                <p className="text-[13px] text-mut2">{pct}% of your {money(priceOf(p, 'excl'), cur)} price · {ago(o.created_at)}</p></div>
              <div className="col-span-2 sm:col-span-1 flex gap-2 sm:justify-end">{o.status === 'pending' ? <><button onClick={() => respond(o, true)} className="h-10 px-4 rounded bg-grn text-crm font-extrabold">Accept</button><button onClick={() => respond(o, false)} className="h-10 px-4 rounded border-2 border-ln font-bold">Decline</button></>
                : <span className={'text-[13px] font-bold px-2 py-1 rounded-sm ' + (o.status === 'accepted' ? 'bg-yel text-ink' : o.status === 'paid' ? 'bg-grn text-crm' : 'bg-ln')}>{o.status === 'accepted' ? 'Accepted, awaiting payment' : o.status === 'paid' ? 'Paid' : 'Declined'}</span>}</div></li>; })}</ul>
            : <p className="text-mut2">No offers yet. Turn on offers in Deals + licences to receive them.</p>}</Panel>}

        {tab === 'jobs' && <Panel title="Studio jobs assigned to you">
          <p className="text-[14px] text-mut2 mb-3">{(profile?.services || []).length ? 'You take on ' + profile.services.map(x => SVC_LABEL[x].toLowerCase()).join(', ') + '. New bookings go to the producer with the fewest open jobs. Buyers can also pick you by name. They pay you directly.' : 'You are not taking studio work yet. Turn it on in Profile.'}</p>
          {d.jobs.length ? <ul className="grid gap-3">{d.jobs.map(j => <JobCard key={j.id} j={j} share={share} reload={load} />)}</ul> : <p className="text-mut2">No jobs yet.</p>}</Panel>}

        {tab === 'deals' && <DealsTab profile={profile} account={account} refreshMe={refreshMe} notify={notify} openDoc={openDoc} sample={d.mine.find(m => m.type === 'beat')} />}
        {tab === 'payouts' && <PayoutsTab d={d} />}
        {tab === 'profile' && <ProfileTab profile={profile} refreshMe={refreshMe} notify={notify} />}
      </div>
    </div>
  </section>);
}

function JobCard({ j, share, reload }) {
  const { notify, cur } = useStore(); const [url, setUrl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const step = async status => { setBusy(true); setErr('');
    const { error } = await supabase.rpc('set_job_status', { jid: j.id, new_status: status, url: status === 'delivered' ? url.trim() : null }); setBusy(false);
    if (error) return setErr(errText(error)); notify(status === 'in_progress' ? 'Job started. Message ' + j.buyer_name + ' on WhatsApp.' : 'Delivered. ' + j.buyer_name + ' can get the files in their library.'); reload(); };
  return (<li className={'rounded border-2 p-3 grid gap-2 ' + (j.status === 'delivered' ? 'border-ln' : 'border-yel')}>
    <div className="flex flex-wrap items-start gap-2"><div className="mr-auto"><p className="font-extrabold">{SVC_LABEL[j.service]} · {j.tier_label}</p><p className="text-[13px] text-mut2">{j.buyer_name} · {waLink(j.buyer_phone) ? <a href={waLink(j.buyer_phone)} target="_blank" rel="noopener noreferrer" className="underline text-yel">WhatsApp {j.buyer_phone}</a> : 'WhatsApp ' + j.buyer_phone} · {j.speed}</p></div>
      <span className={'text-[12px] font-mono px-2 py-1 rounded-sm ' + (j.status === 'delivered' ? 'bg-grn text-crm' : j.status === 'in_progress' ? 'bg-yel text-ink' : 'bg-red text-crm')}>{j.status.replace('_', ' ')}</span></div>
    <dl className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-[14px] bg-ink rounded p-2.5">
      <div><dt className="text-mut2 text-[12px]">Files</dt><dd className="break-all">{/^https:\/\//.test(j.brief?.stems || '') ? <a href={j.brief.stems} target="_blank" rel="noopener noreferrer" className="underline text-yel">{j.brief.stems}</a> : 'None sent'}</dd></div>
      <div><dt className="text-mut2 text-[12px]">Reference</dt><dd>{j.brief?.ref || 'None'}</dd></div>
      <div className="sm:col-span-2"><dt className="text-mut2 text-[12px]">Notes</dt><dd className="whitespace-pre-line">{j.brief?.notes || 'No notes'}</dd></div>
      <div><dt className="text-mut2 text-[12px]">Includes</dt><dd>{j.brief?.revisions} revisions{j.brief?.addons?.length ? ' · ' + j.brief.addons.join(', ') : ''}</dd></div>
      <div><dt className="text-mut2 text-[12px]">Start → deliver by</dt><dd className="font-bold">{dateGB(j.start_date, { day: 'numeric', month: 'short' })} → {dateGB(j.due_date, { weekday: 'short', day: 'numeric', month: 'short' })}</dd></div></dl>
    <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[14px] num mr-auto">{j.orders?.method === 'direct' ? 'Job price ' + money(j.price, cur) : 'You earn ' + money(Math.floor(j.price * share), cur)}</span>
      {j.status === 'assigned' && <button disabled={busy} onClick={() => step('in_progress')} className="h-10 px-4 rounded bg-yel text-ink font-extrabold">Start job</button>}
      {j.status === 'delivered' && j.delivery_url && <a href={j.delivery_url} target="_blank" rel="noopener noreferrer" className="text-[13px] underline">Delivered files</a>}</div>
    {j.status === 'in_progress' && <div className="grid sm:grid-cols-[minmax(0,1fr)_auto] gap-2"><input id={'dl-' + j.id} className={inputCls} placeholder="https:// link to the finished files" value={url} onChange={e => setUrl(e.target.value)} />
      <button disabled={busy} onClick={() => step('delivered')} className="h-11 px-4 rounded bg-grn text-crm font-extrabold">Mark delivered</button></div>}
    <ErrLine>{err}</ErrLine>
  </li>);
}

function DealsTab({ profile, account, refreshMe, notify, openDoc, sample }) {
  const [deal, setDeal] = useState({ on: profile.deal_on, buy: profile.deal_buy, free: profile.deal_free });
  const [defs, setDefs] = useState({ ...(account?.default_prices || {}) });
  const save = async (patch, msg) => { const { error } = await supabase.from('profiles').update(patch).eq('id', profile.id); if (error) return notify(errText(error), 'err'); await refreshMe(); notify(msg); };
  const saveDefs = async () => { const { error } = await supabase.from('accounts').update({ default_prices: Object.fromEntries(Object.entries(defs).map(([k, v]) => [k, +v || 0])) }).eq('id', profile.id); if (error) return notify(errText(error), 'err'); await refreshMe(); notify('Default prices saved'); };
  return (<>
    <Panel title="Package deal">
      <label className="flex items-center gap-2 font-bold"><input type="checkbox" id="dl-on" checked={deal.on} onChange={e => setDeal(x => ({ ...x, on: e.target.checked }))} className="w-5 h-5 accent-[#FFD21F]" />Run a package deal on my leases</label>
      {deal.on && <div className="mt-3 flex flex-wrap items-center gap-2 text-[16px]">Buy
        <select id="dl-buy" value={deal.buy} onChange={e => setDeal(x => ({ ...x, buy: +e.target.value }))} className="h-11 px-2 rounded bg-ink border-2 border-ln">{[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}</select>
        leases, get<select id="dl-free" value={deal.free} onChange={e => setDeal(x => ({ ...x, free: +e.target.value }))} className="h-11 px-2 rounded bg-ink border-2 border-ln">{[1, 2, 3].map(n => <option key={n}>{n}</option>)}</select>free.
        <span className="text-[13px] text-mut2 basis-full">The cheapest leases in the bag go free. Exclusives and accepted offers are never included.</span></div>}
      <button onClick={() => save({ deal_on: deal.on, deal_buy: deal.buy, deal_free: deal.free }, 'Package deal saved')} className="mt-4 h-11 px-4 rounded bg-yel text-ink font-extrabold">Save deal</button></Panel>
    <Panel title="Buyer options">
      {[['free_dl', 'Let people download the tagged preview for free'], ['accept_offers', 'Accept offers on exclusives, from 70% of the price']].map(([k, l]) => <label key={k} className="flex items-center gap-2 py-1.5"><input type="checkbox" id={'op-' + k} checked={!!profile[k]} onChange={e => save({ [k]: e.target.checked }, 'Saved')} className="w-5 h-5 accent-[#FFD21F]" />{l}</label>)}</Panel>
    <Panel title="Default prices for new uploads">
      <div className="grid sm:grid-cols-3 gap-3">{LICENSES.map(l => <label key={l.id} className="block"><span className={lbl}>{l.label}</span><input id={'df-' + l.id} inputMode="numeric" className={inputCls + ' font-mono'} value={defs[l.id] ?? ''} onChange={e => setDefs(x => ({ ...x, [l.id]: e.target.value.replace(/\D/g, '') }))} /></label>)}</div>
      <button onClick={saveDefs} className="mt-4 h-11 px-4 rounded bg-yel text-ink font-extrabold">Save prices</button></Panel>
    <Panel title="The store licences"><p className="text-[14px] text-mut2 mb-3">Every sale uses the store licence for its tier. Buyers who pass a limit must upgrade, and you get paid the difference.</p>
      <div className="grid sm:grid-cols-3 gap-2">{LICENSES.map(l => <button key={l.id} onClick={() => openDoc({ it: sample || { id: 'sample', type: 'beat', title: 'Your beat', genre: 'Afrobeat', prices: {}, producer: { name: profile.name } }, tier: l.id })} className="text-left rounded border-2 border-ln p-3 hover:border-yel">
        <span className="font-extrabold block">{l.label}</span><span className="text-[13px] text-mut2 block">{l.limit}</span><span className="text-[13px] font-bold text-yel underline mt-1 inline-block">Read it</span></button>)}</div></Panel>
  </>);
}

function PayoutsTab({ d }) {
  const { cur, profile } = useStore();
  const bal = d.earn.balance || 0;
  return (<>
    <Panel title="How buyers pay you">
      {!profile?.pay_ready && <p className="mb-3 rounded bg-red text-crm p-3 font-bold text-[14px]">Buyers can’t order from you until you save these details.</p>}
      <PayDetailsPanel intro="Buyers order in the store, then pay you directly by mobile money or bank and message you the proof. Your payment details are only shown to a buyer after they place an order with you." /></Panel>
    {(d.payouts.length > 0 || bal > 0) && <Panel title="Earlier store payouts">
      {bal > 0 && <p className="mb-2 text-[14px]">Balance from earlier card and MoMo sales: <b className="font-mono num">{money(bal, cur)}</b>. The store sends it to your MoMo number.</p>}
      {d.payouts.length ? <ul className="grid gap-1.5">{d.payouts.map(p => <li key={p.id} className="flex flex-wrap justify-between gap-3 border-t border-ln pt-1.5 text-[14px]"><span>{dateGB(p.created_at)} · to {p.to_number}</span><span className="font-mono num">{money(p.amount, cur)} <span className={p.status === 'paid' ? 'text-grn' : 'text-yel'}>{p.status === 'paid' ? 'Paid' : 'Requested'}</span></span></li>)}</ul> : null}</Panel>}
  </>);
}

function SellerOrder({ o, reload }) {
  const { notify, cur } = useStore();
  const [busy, setBusy] = useState(null), [sure, setSure] = useState(false);
  const act = async action => { setBusy(action); try { await callFn('direct-order', { action, order_id: o.id }); notify(action === 'paid' ? 'Marked paid. ' + o.buyer_name + ' can download now.' : 'Order cancelled'); setSure(false); reload(); } catch (e) { notify(errText(e), 'err'); } setBusy(null); };
  const msg = 'Hi ' + o.buyer_name + ', about your Kampala Soundworks order ' + o.tx_ref + ' (UGX ' + Math.round(o.total).toLocaleString('en-US') + ').';
  const wa = waLink(o.phone, msg);
  const pill = o.status === 'paid' ? ['Paid', 'bg-grn text-crm'] : o.status === 'pending' ? ['Waiting for payment', 'bg-yel text-ink'] : ['Cancelled', 'bg-ln text-crm'];
  return (<li className={'rounded border-2 p-3 grid gap-2 ' + (o.status === 'pending' ? 'border-yel' : 'border-ln')}>
    <div className="flex flex-wrap items-start gap-2"><div className="mr-auto min-w-0"><p className="font-extrabold break-words">{o.buyer_name}</p>
      <p className="text-[13px] text-mut2 font-mono">{o.tx_ref} · {ago(o.created_at)}</p></div>
      <span className={'text-[12px] font-mono px-2 py-1 rounded-sm ' + pill[1]}>{pill[0]}</span></div>
    <ul className="text-[14px]">{o.order_items.map((i, k) => <li key={k} className="flex justify-between gap-3"><span>{i.title} <span className="text-mut2">· {i.kind === 'service' ? 'Studio job' : i.kind === 'upgrade' ? 'Upgrade to ' + L(i.tier).label : L(i.tier).label}{i.config?.free ? ' · free in deal' : ''}</span></span><span className="font-mono num">{money(i.price, cur)}</span></li>)}</ul>
    <p className="flex justify-between font-bold border-t border-ln pt-1"><span>Total to receive</span><span className="font-mono num">{money(o.total, cur)}</span></p>
    <div className="flex flex-wrap gap-2 items-center">
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="h-10 px-3 rounded border-2 border-grn text-grn font-bold inline-flex items-center gap-1.5 text-[14px]"><Ic n="MessageCircle" size={16} />WhatsApp {o.phone}</a>}
      {o.email && <a href={'mailto:' + o.email + '?subject=' + encodeURIComponent('Your order ' + o.tx_ref)} className="h-10 px-3 rounded border-2 border-ln font-bold inline-flex items-center gap-1.5 text-[14px]"><Ic n="Mail" size={16} />Email</a>}
      {o.status === 'pending' && (sure ? <><button disabled={!!busy} onClick={() => act('paid')} className="h-10 px-4 rounded bg-grn text-crm font-extrabold">{busy === 'paid' ? <Spin size={15} /> : 'Yes, I received ' + money(o.total, 'UGX')}</button><button onClick={() => setSure(false)} className="h-10 px-2 underline text-[14px]">Not yet</button></>
        : <><button onClick={() => setSure(true)} className="h-10 px-4 rounded bg-grn text-crm font-extrabold sm:ml-auto">Mark as paid</button>
          <button disabled={!!busy} onClick={() => act('cancel')} className="h-10 px-3 rounded border-2 border-ln font-bold text-[14px]">{busy === 'cancel' ? <Spin size={15} /> : 'Cancel'}</button></>)}
    </div>
    {o.status === 'pending' && <p className="text-[12px] text-mut2">Only mark it paid once the money is in your account. It releases the files and licence and can’t be undone.</p>}
  </li>);
}

function ProfileTab({ profile, refreshMe, notify }) {
  const [name, setName] = useState(profile.name), [bio, setBio] = useState(profile.bio || ''), [svcs, setSvcs] = useState(profile.services || []);
  const save = async () => { if (name.trim().length < 2) return notify('Enter a name', 'err'); const { error } = await supabase.from('profiles').update({ name: name.trim(), bio: bio.trim(), services: svcs }).eq('id', profile.id); if (error) return notify(errText(error), 'err'); await refreshMe(); notify('Profile saved'); };
  return (<><Panel title="Your public profile">
    <div className="grid gap-4 max-w-[640px]">
      <label className="block"><span className={lbl}>Producer name</span><input id="pf-name" maxLength={60} className={inputCls} value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="block"><span className={lbl}>Bio shown on your beats</span><textarea id="pf-bio" rows="3" maxLength={300} className={inputCls + ' h-auto py-2'} value={bio} onChange={e => setBio(e.target.value)} placeholder="Where you're from, what you make, who you've worked with" />
        <span className="block text-[12px] text-mut2 font-mono text-right">{bio.length}/300</span></label>
      <fieldset><legend className={lbl}>Studio work you take on</legend><div className="grid grid-cols-3 gap-2">{Object.entries(SVC_LABEL).map(([k, l]) => <button type="button" key={k} aria-pressed={svcs.includes(k)} onClick={() => setSvcs(x => x.includes(k) ? x.filter(y => y !== k) : [...x, k])}
        className={'min-h-[48px] rounded border-2 font-bold px-2 ' + (svcs.includes(k) ? 'border-yel bg-yel text-ink' : 'border-ln')}>{l}</button>)}</div></fieldset>
      <button onClick={save} className="h-11 px-4 rounded bg-yel text-ink font-extrabold w-max">Save profile</button>
    </div></Panel>
    <ProducerTagPanel /></>);
}
