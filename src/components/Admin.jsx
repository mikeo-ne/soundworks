import { useCallback, useEffect, useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { L, SVC_LABEL, dateGB, money } from '../lib/catalog';
import { useStore } from '../lib/store';
import { Kpi, Panel, Spin, inputCls, lbl } from './ui';
import { StoreTagPanel } from './TagPanel';

export function Admin() {
  const { notify, cur } = useStore();
  const [d, setD] = useState(null), [s, setS] = useState(null);
  const load = useCallback(async () => {
    const [orders, payouts, jobs, producers, settings] = await Promise.all([
      supabase.from('orders').select('*, order_items(title,kind,tier,price), seller:profiles!orders_seller_id_fkey(name)').order('created_at', { ascending: false }).limit(50),
      supabase.from('payouts').select('*, producer:profiles(name)').order('created_at', { ascending: false }).limit(100),
      supabase.from('jobs').select('*').is('producer_id', null).neq('status', 'awaiting_payment').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id,name,services').eq('role', 'producer').order('name'),
      supabase.from('settings').select('*').eq('id', 1).single()]);
    setD({ orders: orders.data || [], payouts: payouts.data || [], jobs: jobs.data || [], producers: producers.data || [] }); setS(settings.data);
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!d || !s) return <section className="gut py-16 text-yel"><Spin size={28} /></section>;
  const paid = d.orders.filter(o => o.status === 'paid' && !o.test);
  const saveSettings = async () => { const { error } = await supabase.from('settings').update({ payments_mode: s.payments_mode, store_fee: +s.store_fee, engineer_share: +s.engineer_share, min_payout: +s.min_payout }).eq('id', 1);
    if (error) return notify(errText(error), 'err'); notify('Store settings saved'); };
  const markPaid = async p => { const { error } = await supabase.rpc('mark_payout_paid', { poid: p.id }); if (error) return notify(errText(error), 'err'); notify('Marked paid'); load(); };
  const assign = async (j, pid) => { const { error } = await supabase.rpc('assign_job', { jid: j.id, pid }); if (error) return notify(errText(error), 'err'); notify('Job assigned'); load(); };
  return (<section className="gut py-8 min-h-[80svh] grid gap-5">
    <div><p className="font-mono text-[13px] text-mut2">STORE ADMIN</p><h1 className="sign text-yel text-[clamp(30px,4.4vw,52px)]">Kampala Soundworks</h1></div>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
      <Kpi label="Paid orders (latest 50)" value={paid.length} sub={d.orders.filter(o => o.status === 'pending').length + ' waiting for payment'} /><Kpi label="Their value" value={money(paid.reduce((a, o) => a + o.total, 0), cur)} tone="text-yel" />
      <Kpi label="Payouts to send" value={d.payouts.filter(p => p.status === 'requested').length} /><Kpi label="Producers" value={d.producers.length} /></div>
    <Panel title="Store settings">
      <div className="grid sm:grid-cols-4 gap-3">
        <label className="block"><span className={lbl}>Payments</span><select id="ad-mode" className={inputCls} value={s.payments_mode} onChange={e => setS({ ...s, payments_mode: e.target.value })}><option value="direct">Direct to producer (MoMo / bank)</option><option value="live">Online payments (Relworx)</option></select></label>
        <label className="block"><span className={lbl}>Store fee on sales (0–1)</span><input id="ad-fee" inputMode="decimal" className={inputCls} value={s.store_fee} onChange={e => setS({ ...s, store_fee: e.target.value })} /></label>
        <label className="block"><span className={lbl}>Producer share of studio jobs</span><input id="ad-share" inputMode="decimal" className={inputCls} value={s.engineer_share} onChange={e => setS({ ...s, engineer_share: e.target.value })} /></label>
        <label className="block"><span className={lbl}>Minimum payout (UGX)</span><input id="ad-min" inputMode="numeric" className={inputCls} value={s.min_payout} onChange={e => setS({ ...s, min_payout: e.target.value.replace(/\D/g, '') })} /></label>
      </div>
      <p className="mt-2 text-[13px] text-mut2">Direct: buyers place an order, pay the producer by MoMo or bank, and the producer marks it paid. The store fee and payouts only apply to online payments.</p>
      {s.payments_mode === 'live' && <p className="mt-2 text-[13px] text-yel">Online payments aren’t wired into the bag yet: checkout keeps using direct orders until a payment provider is set up.</p>}
      <button onClick={saveSettings} className="mt-4 h-11 px-4 rounded bg-yel text-ink font-extrabold">Save settings</button></Panel>
    <StoreTagPanel />
    <Panel title="Payout requests">{d.payouts.length ? <ul className="grid gap-2">{d.payouts.map(p => <li key={p.id} className="flex flex-wrap items-center gap-3 border-t border-ln pt-2 text-[14px]">
      <span className="flex-1 min-w-[200px]"><b>{p.producer?.name}</b> · {money(p.amount, cur)} to {p.network === 'mtn' ? 'MTN' : 'Airtel'} {p.to_number} · {dateGB(p.created_at)}</span>
      {p.status === 'requested' ? <button onClick={() => markPaid(p)} className="h-9 px-3 rounded bg-grn text-crm font-bold">I’ve sent it · mark paid</button> : <span className="text-grn font-bold">Paid</span>}</li>)}</ul> : <p className="text-mut2">No payout requests.</p>}</Panel>
    <Panel title="Studio jobs with no producer">{d.jobs.length ? <ul className="grid gap-2">{d.jobs.map(j => <li key={j.id} className="flex flex-wrap items-center gap-3 border-t border-ln pt-2 text-[14px]">
      <span className="flex-1 min-w-[200px]"><b>{SVC_LABEL[j.service]}</b> · {j.tier_label} · {j.buyer_name} {j.buyer_phone} · due {dateGB(j.due_date)}</span>
      <select aria-label="Assign to" defaultValue="" onChange={e => e.target.value && assign(j, e.target.value)} className="h-9 px-2 rounded bg-ink border-2 border-ln"><option value="">Assign to…</option>{d.producers.map(p => <option key={p.id} value={p.id}>{p.name}{p.services?.includes(j.service) ? ' ✓' : ''}</option>)}</select></li>)}</ul>
      : <p className="text-mut2">Every paid job has a producer.</p>}</Panel>
    <Panel title="Latest orders">{d.orders.length ? <div className="overflow-x-auto"><table className="w-full text-[14px] border-collapse"><thead><tr className="text-left text-mut2"><th className="py-2 pr-3">When</th><th className="py-2 pr-3">Buyer</th><th className="py-2 pr-3">Producer</th><th className="py-2 pr-3">Items</th><th className="py-2 pr-3">Status</th><th className="py-2 text-right">Total</th></tr></thead>
      <tbody>{d.orders.map(o => <tr key={o.id} className="border-t border-ln align-top"><td className="py-2 pr-3 whitespace-nowrap">{dateGB(o.created_at)}</td><td className="py-2 pr-3">{o.buyer_name}<span className="block text-[12px] text-mut2">{o.phone}</span></td>
        <td className="py-2 pr-3">{o.seller?.name || '—'}</td><td className="py-2 pr-3">{o.order_items.map(i => i.title + (i.tier ? ' (' + L(i.tier).label + ')' : '')).join(', ')}</td><td className="py-2 pr-3">{o.status}{o.test ? ' · test' : ''}</td><td className="py-2 text-right font-mono num whitespace-nowrap">{money(o.total, cur)}</td></tr>)}</tbody></table></div>
      : <p className="text-mut2">No orders yet.</p>}</Panel>
  </section>);
}
