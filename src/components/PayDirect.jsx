import { useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { AIRTEL, L, MTN, money, normPhone } from '../lib/catalog';
import { useStore } from '../lib/store';
import { ErrLine, Ic, Spin, inputCls, lbl } from './ui';

/* ── links ── */
export const waNumber = p => { const n = normPhone(p); return /^07\d{8}$/.test(n) ? '256' + n.slice(1) : null; };
export const waLink = (phone, text) => { const n = waNumber(phone); return n ? 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '') : null; };
export const mailLink = (email, subject, body) => email ? 'mailto:' + email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body) : null;
const NET = { mtn: 'MTN MoMo', airtel: 'Airtel Money' };
const itemLine = i => '- ' + i.title + ' (' + (i.kind === 'service' ? 'studio job' : i.kind === 'upgrade' ? 'upgrade to ' + L(i.tier).label : L(i.tier).label) + ') UGX ' + Math.round(i.price).toLocaleString('en-US');

export function orderMessage(o, how) {
  return ['Hi ' + (o.seller?.name || '') + ', I just ordered from you on Kampala Soundworks.', 'Order ' + o.tx_ref, ...o.items.map(itemLine),
    'Total: UGX ' + Math.round(o.total).toLocaleString('en-US'), how ? 'I’m paying by ' + how + ' and will send you the proof here.' : 'How should I pay you?', 'Name: ' + (o.buyer?.name || '')].join('\n');
}

function CopyBtn({ text, label }) {
  const { notify } = useStore();
  return <button type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => notify(label + ' copied'), () => {})} className="h-8 px-2 rounded border-2 border-ink/30 text-[12px] font-bold inline-flex items-center gap-1" aria-label={'Copy ' + label}><Ic n="Copy" size={13} />Copy</button>;
}

/* ── buyer: how to pay one producer for one order ── */
export function PayCard({ o, compact }) {
  const { cur } = useStore();
  const s = o.seller || {};
  const how = s.momo ? NET[s.momo.network] : s.bank ? 'bank transfer' : '';
  const wa = waLink(s.whatsapp, orderMessage(o, how)), mail = mailLink(s.email, 'Order ' + o.tx_ref + ' on Kampala Soundworks', orderMessage(o, how));
  const paid = o.status === 'paid';
  return (<div className={'rounded-md border-2 p-3 grid gap-3 ' + (paid ? 'border-grn' : 'border-yel')}>
    <div className="flex flex-wrap items-start gap-2"><div className="mr-auto min-w-0"><p className="font-extrabold text-[17px] break-words">{paid ? 'Paid to ' : 'Pay '}{s.name || 'the producer'}</p>
      <p className="font-mono text-[13px] text-mut2">Order {o.tx_ref}</p></div>
      <span className="font-mono num font-extrabold text-[18px] text-yel whitespace-nowrap">{money(o.total, 'UGX')}</span></div>
    {!compact && <ul className="text-[14px] grid gap-0.5">{o.items.map((i, k) => <li key={k} className="flex justify-between gap-3"><span className="break-words">{i.title} <span className="text-mut2">· {i.kind === 'service' ? 'Studio job' : i.kind === 'upgrade' ? 'Upgrade to ' + L(i.tier).label : L(i.tier).label}{i.config?.free ? ' · free in deal' : ''}</span></span><span className="font-mono num whitespace-nowrap">{money(i.price, cur)}</span></li>)}</ul>}
    {paid ? <p className="text-[14px] text-grn font-bold">{s.name || 'The producer'} confirmed your payment. Your files and licences are in My library.</p> : o.status === 'cancelled' ? <p className="text-[14px] text-red font-bold">This order was cancelled.</p> : <>
      <div className="grid gap-2">
        {s.momo && <div className="rounded p-2.5 text-[14px]" style={{ background: s.momo.network === 'airtel' ? '#E3261B' : '#FFCC00', color: s.momo.network === 'airtel' ? '#FFF6DF' : '#0E0E0E' }}>
          <p className="font-extrabold flex items-center gap-1.5"><Ic n="Smartphone" size={16} />{NET[s.momo.network]}</p>
          <p className="flex flex-wrap items-center gap-2 mt-1"><span className="font-mono text-[17px] font-bold">{s.momo.number}</span><CopyBtn text={s.momo.number} label="Number" /></p>
          <p>Registered name: <b>{s.momo.name}</b></p></div>}
        {s.bank && <div className="rounded p-2.5 text-[14px] bg-crm text-ink">
          <p className="font-extrabold flex items-center gap-1.5"><Ic n="Landmark" size={16} />Bank transfer</p>
          <p className="mt-1">{s.bank.bank}{s.bank.branch ? ', ' + s.bank.branch : ''}</p>
          <p>Account name: <b>{s.bank.name}</b></p>
          <p className="flex flex-wrap items-center gap-2">Account no: <span className="font-mono font-bold">{s.bank.number}</span><CopyBtn text={s.bank.number} label="Account number" /></p></div>}
      </div>
      <ol className="text-[14px] grid gap-1 list-decimal pl-5">
        <li>Send <b className="font-mono num">{money(o.total, 'UGX')}</b> to {s.name || 'the producer'}{s.momo && s.bank ? ' by mobile money or bank' : ''}. Put <b className="font-mono">{o.tx_ref}</b> as the reason if you can.</li>
        <li>Message them the payment proof (screenshot or transaction ID).</li>
        <li>When they confirm, your files and licences unlock in My library.</li></ol>
      <div className="flex flex-wrap gap-2">
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="h-11 px-4 rounded bg-grn text-crm font-extrabold inline-flex items-center gap-2"><Ic n="MessageCircle" size={17} />WhatsApp {s.name?.split(' ')[0] || 'producer'}</a>}
        {mail && <a href={mail} className="h-11 px-4 rounded border-2 border-ln font-bold inline-flex items-center gap-2"><Ic n="Mail" size={17} />Email</a>}
        {waNumber(s.whatsapp) && <a href={'tel:+' + waNumber(s.whatsapp)} className="h-11 px-4 rounded border-2 border-ln font-bold inline-flex items-center gap-2"><Ic n="Phone" size={17} />Call</a>}
      </div>
      <p className="text-[12px] text-mut2">You pay {s.name || 'the producer'} directly. Kampala Soundworks doesn’t hold your money, so only pay the details shown here and keep your proof.</p></>}
  </div>);
}

/* ── producer: how buyers pay and reach you ── */
export const emptyPay = (account, email) => ({
  whatsapp: account?.whatsapp || account?.phone || '', contact_email: account?.contact_email || email || '',
  momo_network: account?.payout_network || 'mtn', momo_number: account?.payout_number || '', momo_name: account?.momo_name || '',
  bank_name: account?.bank_name || '', bank_account_name: account?.bank_account_name || '', bank_account_no: account?.bank_account_no || '', bank_branch: account?.bank_branch || '',
});

export function checkPay(f) {
  const er = {}, wa = normPhone(f.whatsapp), mm = normPhone(f.momo_number);
  if (!/^07\d{8}$/.test(wa)) er.whatsapp = 'Use a Ugandan WhatsApp number, e.g. 0772 123 456.';
  if (f.contact_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contact_email.trim())) er.contact_email = 'Enter a valid email, or leave it empty.';
  const hasMomo = !!(f.momo_number.trim() || f.momo_name.trim()), hasBank = !!(f.bank_name.trim() || f.bank_account_no.trim() || f.bank_account_name.trim());
  if (hasMomo) {
    const okNet = f.momo_network === 'mtn' ? MTN.includes(mm.slice(0, 3)) : AIRTEL.includes(mm.slice(0, 3));
    if (!/^07\d{8}$/.test(mm) || !okNet) er.momo_number = f.momo_network === 'mtn' ? 'MTN numbers start 076, 077, 078 or 079.' : 'Airtel numbers start 070, 074 or 075.';
    if (f.momo_name.trim().length < 2) er.momo_name = 'Enter the name the line is registered in, so buyers know they are paying you.';
  }
  if (hasBank) {
    if (f.bank_name.trim().length < 2) er.bank_name = 'Enter the bank.';
    if (f.bank_account_name.trim().length < 2) er.bank_account_name = 'Enter the account name.';
    if (f.bank_account_no.replace(/\s/g, '').length < 5) er.bank_account_no = 'Enter the account number.';
  }
  if (!hasMomo && !hasBank) er.momo_number = 'Add a mobile money number, bank details, or both. Buyers pay you directly.';
  return er;
}

export const payRow = f => ({
  whatsapp: normPhone(f.whatsapp), contact_email: f.contact_email.trim() || null,
  payout_network: f.momo_network, payout_number: f.momo_number.trim() ? normPhone(f.momo_number) : null, momo_name: f.momo_name.trim() || null,
  bank_name: f.bank_name.trim() || null, bank_account_name: f.bank_account_name.trim() || null, bank_account_no: f.bank_account_no.replace(/\s/g, '') || null, bank_branch: f.bank_branch.trim() || null,
});

export function PayFields({ f, set, err, hideContact }) {
  return (<div className="grid gap-3">
    {!hideContact && <div className="grid sm:grid-cols-2 gap-3">
      <label className="block"><span className={lbl}>WhatsApp number buyers message</span><input id="pd-wa" inputMode="tel" className={inputCls} value={f.whatsapp} onChange={e => set('whatsapp', e.target.value)} placeholder="0772 123 456" /><ErrLine>{err.whatsapp}</ErrLine></label>
      <label className="block"><span className={lbl}>Email for orders</span><input id="pd-email" type="email" className={inputCls} value={f.contact_email} onChange={e => set('contact_email', e.target.value)} placeholder="you@example.com" /><ErrLine>{err.contact_email}</ErrLine></label>
    </div>}
    <fieldset className="rounded border-2 border-ln p-3 grid gap-3"><legend className="px-1 font-bold text-sm">Mobile money</legend>
      <div className="flex gap-1">{[['mtn', 'MTN MoMo'], ['airtel', 'Airtel Money']].map(([v, l]) => <button type="button" key={v} aria-pressed={f.momo_network === v} onClick={() => set('momo_network', v)} className={'h-10 px-3 rounded border-2 font-bold text-[14px] ' + (f.momo_network === v ? 'border-yel bg-yel text-ink' : 'border-ln')}>{l}</button>)}</div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block"><span className={lbl}>Number</span><input id="pd-mm" inputMode="tel" className={inputCls} value={f.momo_number} onChange={e => set('momo_number', e.target.value)} placeholder="0772 123 456" /><ErrLine>{err.momo_number}</ErrLine></label>
        <label className="block"><span className={lbl}>Registered name</span><input id="pd-mmn" className={inputCls} maxLength={80} value={f.momo_name} onChange={e => set('momo_name', e.target.value)} placeholder="As it shows when someone sends money" /><ErrLine>{err.momo_name}</ErrLine></label>
      </div></fieldset>
    <fieldset className="rounded border-2 border-ln p-3 grid gap-3"><legend className="px-1 font-bold text-sm">Bank account (optional if you added mobile money)</legend>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block"><span className={lbl}>Bank</span><input id="pd-bank" className={inputCls} maxLength={80} value={f.bank_name} onChange={e => set('bank_name', e.target.value)} placeholder="e.g. Stanbic, Centenary, Equity" /><ErrLine>{err.bank_name}</ErrLine></label>
        <label className="block"><span className={lbl}>Branch</span><input id="pd-branch" className={inputCls} maxLength={80} value={f.bank_branch} onChange={e => set('bank_branch', e.target.value)} /></label>
        <label className="block"><span className={lbl}>Account name</span><input id="pd-accn" className={inputCls} maxLength={80} value={f.bank_account_name} onChange={e => set('bank_account_name', e.target.value)} /><ErrLine>{err.bank_account_name}</ErrLine></label>
        <label className="block"><span className={lbl}>Account number</span><input id="pd-acc" inputMode="numeric" className={inputCls + ' font-mono'} maxLength={40} value={f.bank_account_no} onChange={e => set('bank_account_no', e.target.value)} /><ErrLine>{err.bank_account_no}</ErrLine></label>
      </div></fieldset>
    <p className="text-[12px] text-mut2">Buyers see your payment details only after they place an order with you. Your WhatsApp and email are shown to signed-in buyers who want to reach you.</p>
  </div>);
}

export function PayDetailsPanel({ onSaved, intro }) {
  const { account, user, refreshMe, notify } = useStore();
  const [f, setF] = useState(() => emptyPay(account, user?.email)), [err, setErr] = useState({}), [busy, setBusy] = useState(false);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const save = async () => {
    const er = checkPay(f); setErr(er); if (Object.keys(er).length) return;
    setBusy(true); const { error } = await supabase.from('accounts').update(payRow(f)).eq('id', account.id); setBusy(false);
    if (error) return setErr({ form: errText(error) });
    await refreshMe(); notify('Payment details saved. Buyers can now order from you.'); onSaved?.();
  };
  if (!account) return <Spin />;
  return (<div className="grid gap-3 max-w-[720px]">
    {intro && <p className="text-[15px]">{intro}</p>}
    <PayFields f={f} set={set} err={err} />
    <ErrLine>{err.form}</ErrLine>
    <button onClick={save} disabled={busy} className="h-12 px-5 rounded bg-yel text-ink font-extrabold w-max flex items-center gap-2">{busy && <Spin />}Save payment details</button>
  </div>);
}

/* ── anyone signed in can reach a producer for beats or studio work ── */
export function ContactProducer({ pid, name, about, openAuth }) {
  const { uid, notify } = useStore();
  const [c, setC] = useState(null), [busy, setBusy] = useState(false);
  const load = async () => {
    if (!uid) return openAuth('up');
    setBusy(true); const { data, error } = await supabase.rpc('producer_contact', { pid }); setBusy(false);
    if (error || !data) return notify(error ? errText(error) : 'Contact details not available', 'err');
    setC(data);
  };
  const text = 'Hi ' + (name || '') + ', I found you on Kampala Soundworks' + (about ? ' (' + about + ')' : '') + '.';
  const wa = c && waLink(c.whatsapp, text);
  return c ? <div className="flex flex-wrap gap-2">
    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="h-10 px-3 rounded bg-grn text-crm font-bold inline-flex items-center gap-1.5 text-[14px]"><Ic n="MessageCircle" size={16} />WhatsApp</a>}
    {c.email && <a href={mailLink(c.email, 'Kampala Soundworks: ' + (about || 'working together'), text)} className="h-10 px-3 rounded border-2 border-ln font-bold inline-flex items-center gap-1.5 text-[14px]"><Ic n="Mail" size={16} />Email</a>}
    {!wa && !c.email && <span className="text-[13px] text-mut2">No contact details yet.</span>}</div>
    : <button onClick={load} disabled={busy} className="h-10 px-3 rounded border-2 border-yel text-yel font-bold inline-flex items-center gap-1.5 text-[14px]">{busy ? <Spin size={15} /> : <Ic n="MessageCircle" size={16} />}Contact {name || 'the producer'}</button>;
}
