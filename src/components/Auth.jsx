import { useState } from 'react';
import { supabase, errText } from '../lib/supabase';
import { SVC_LABEL, normPhone } from '../lib/catalog';
import { useStore } from '../lib/store';
import { ErrLine, Ic, Modal, Spin, inputCls, lbl } from './ui';
import { PayFields, checkPay, emptyPay, payRow } from './PayDirect';

export function Auth({ mode: mode0 = 'in', role0, onClose, onDone }) {
  const { notify } = useStore();
  const [mode, setMode] = useState(mode0);
  const [role, setRole] = useState(role0 || 'artist');
  const [f, setF] = useState({ name: '', email: '', phone: '', pass: '' });
  const [svcs, setSvcs] = useState([]);
  const [pay, setPay] = useState(() => emptyPay(null, ''));
  const setP = (k, v) => setPay(p => ({ ...p, [k]: v }));
  const [err, setErr] = useState({}), [busy, setBusy] = useState(false), [sent, setSent] = useState(null);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));

  const submit = async e => {
    e.preventDefault(); const er = {}; const email = f.email.trim().toLowerCase(), ph = normPhone(f.phone);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) er.email = 'Enter a valid email address.';
    if (mode !== 'reset' && f.pass.length < 8) er.pass = 'At least 8 characters.';
    if (mode === 'up') {
      if (f.name.trim().length < 2) er.name = role === 'producer' ? 'Enter your producer name.' : 'Enter your name or artist name.';
      if (!/^07\d{8}$/.test(ph)) er.phone = 'Use a Ugandan mobile number, e.g. 0772 123 456.';
      if (!/\d/.test(f.pass) || !/[a-z]/i.test(f.pass)) er.pass = 'Use letters and at least one number.';
      if (role === 'producer') { const pe = checkPay({ ...pay, whatsapp: ph, contact_email: '' }); delete pe.whatsapp; Object.assign(er, Object.fromEntries(Object.entries(pe).map(([k, v]) => ['pay_' + k, v]))); }
    }
    setErr(er); if (Object.keys(er).length) return; setBusy(true);
    try {
      if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email, password: f.pass,
          options: { emailRedirectTo: location.origin, data: { name: f.name.trim(), phone: ph, role, services: role === 'producer' ? svcs : [], ...(role === 'producer' ? { pay: signupPay(pay, email) } : {}) } } });
        if (error) throw error;
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('That email already has an account. Log in instead.');
        if (!data.session) { setSent('confirm'); return; }
        notify('Welcome, ' + f.name.trim()); onDone?.(role);
      } else if (mode === 'in') {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password: f.pass });
        if (error) throw new Error(/confirm/i.test(error.message) ? 'Open the link we emailed you first, then log in.' : 'Wrong email or password.');
        const { data: p } = await supabase.from('profiles').select('name,role').eq('id', data.user.id).maybeSingle();
        notify('Signed in as ' + (p?.name || email)); onDone?.(p?.role);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/?reset=1' });
        if (error) throw error; setSent('reset');
      }
    } catch (x) { setErr({ form: errText(x) }); } finally { setBusy(false); }
  };

  const tab = on => 'flex-1 h-11 font-extrabold border-b-4 ' + (on ? 'border-yel text-yel' : 'border-transparent text-mut2');
  if (sent) return (<Modal onClose={onClose} label="Check your email"><div className="p-6 pt-8 grid gap-3">
    <span className="text-yel"><Ic n="Mail" size={36} /></span>
    <p className="sign text-yel text-[24px]">Check your email</p>
    <p>{sent === 'confirm' ? <>We sent a link to <b>{f.email}</b>. Open it to confirm your account, then come back and log in.</> : <>If <b>{f.email}</b> has an account, a reset link is on its way.</>}</p>
    <button onClick={() => { setSent(null); setMode('in'); }} className="h-11 rounded bg-yel text-ink font-extrabold">Back to log in</button>
  </div></Modal>);

  return (<Modal onClose={onClose} label={mode === 'up' ? 'Create account' : 'Log in'}>
    <div className="p-5 pt-6">
      <p className="sign text-yel text-[26px] pr-10">{mode === 'up' ? 'Join the stall' : mode === 'reset' ? 'Reset password' : 'Welcome back'}</p>
      {mode !== 'reset' && <div className="flex mt-4 border-b-2 border-ln"><button className={tab(mode === 'in')} onClick={() => { setMode('in'); setErr({}); }}>Log in</button><button className={tab(mode === 'up')} onClick={() => { setMode('up'); setErr({}); }}>Create account</button></div>}
      <form onSubmit={submit} noValidate className="mt-4 grid gap-3">
        {mode === 'up' && <fieldset><legend className={lbl}>I am…</legend><div className="grid grid-cols-2 gap-2">
          {[['artist', 'An artist', 'Buy beats and kits, book studio work, keep my licences'], ['producer', 'A producer', 'Get found, sell beats, stems and kits, take studio jobs, get paid directly']].map(([v, l, d]) =>
            <button type="button" key={v} aria-pressed={role === v} onClick={() => setRole(v)} className={'text-left rounded border-2 p-3 ' + (role === v ? 'border-yel bg-yel text-ink' : 'border-ln')}><span className="font-extrabold block">{l}</span><span className="text-[13px] leading-snug block mt-0.5">{d}</span></button>)}</div></fieldset>}
        {mode === 'up' && role === 'producer' && <fieldset className="rounded border-2 border-ln p-3"><legend className="px-1 font-bold text-sm">Studio work you can take on</legend>
          <p className="text-[13px] text-mut2 mb-2">Artists can book you by name for these, or get matched with you. They pay you directly.</p>
          <div className="grid grid-cols-3 gap-2">{Object.entries(SVC_LABEL).map(([k, l]) => <button type="button" key={k} aria-pressed={svcs.includes(k)} onClick={() => setSvcs(x => x.includes(k) ? x.filter(y => y !== k) : [...x, k])}
            className={'min-h-[44px] rounded border-2 font-bold text-[14px] px-2 ' + (svcs.includes(k) ? 'border-yel bg-yel text-ink' : 'border-ln')}>{l}</button>)}</div>
          <p className="text-[12px] text-mut2 mt-2">Optional. Change it any time in your dashboard.</p></fieldset>}
        {mode === 'up' && <label className="block"><span className={lbl}>{role === 'producer' ? 'Producer name' : 'Name or artist name'}</span><input id="au-name" className={inputCls} value={f.name} onChange={e => set('name', e.target.value)} autoComplete="name" maxLength={60} /><ErrLine>{err.name}</ErrLine></label>}
        <label className="block"><span className={lbl}>Email</span><input id="au-email" type="email" className={inputCls} value={f.email} onChange={e => set('email', e.target.value)} autoComplete="email" /><ErrLine>{err.email}</ErrLine></label>
        {mode === 'up' && <label className="block"><span className={lbl}>WhatsApp number</span><input id="au-phone" inputMode="tel" className={inputCls} placeholder="0772 123 456" value={f.phone} onChange={e => set('phone', e.target.value)} autoComplete="tel" /><ErrLine>{err.phone}</ErrLine></label>}
        {mode === 'up' && role === 'producer' && <fieldset className="rounded border-2 border-yel p-3 grid gap-2"><legend className="px-1 font-bold text-sm">How buyers pay you</legend>
          <p className="text-[13px] text-mut2">Artists order in the store and pay you directly by mobile money or bank, then you confirm and their files unlock. Add at least one way to pay you.</p>
          <PayFields f={pay} set={setP} err={Object.fromEntries(Object.entries(err).filter(([k]) => k.startsWith('pay_')).map(([k, v]) => [k.slice(4), v]))} hideContact /></fieldset>}
        {mode !== 'reset' && <label className="block"><span className={lbl}>Password</span><input id="au-pass" type="password" className={inputCls} value={f.pass} onChange={e => set('pass', e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /><ErrLine>{err.pass}</ErrLine></label>}
        {err.form && <p className="text-[14px] text-red font-bold">{err.form}</p>}
        <button type="submit" disabled={busy} className="h-12 rounded bg-yel text-ink font-extrabold mt-1 flex items-center justify-center gap-2">{busy && <Spin />}{mode === 'up' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Log in'}</button>
        {mode === 'in' && <button type="button" onClick={() => { setMode('reset'); setErr({}); }} className="text-[14px] underline text-mut2">Forgot your password?</button>}
        {mode === 'reset' && <button type="button" onClick={() => setMode('in')} className="text-[14px] underline text-mut2">Back to log in</button>}
      </form>
    </div>
  </Modal>);
}

export function NewPassword({ onClose }) {
  const { notify } = useStore();
  const [p, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async e => { e.preventDefault(); if (p.length < 8) return setErr('At least 8 characters.'); setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p }); setBusy(false); if (error) return setErr(errText(error)); notify('Password updated'); onClose(); };
  return (<Modal onClose={onClose} label="Choose a new password"><form onSubmit={save} className="p-6 pt-8 grid gap-3">
    <p className="sign text-yel text-[24px]">New password</p>
    <input id="np" type="password" autoComplete="new-password" className={inputCls} value={p} onChange={e => setP(e.target.value)} /><ErrLine>{err}</ErrLine>
    <button disabled={busy} className="h-11 rounded bg-yel text-ink font-extrabold">Save password</button></form></Modal>);
}

// what a producer's sign-up sends along, saved to their account by the database
function signupPay(pay, email) {
  const r = payRow({ ...pay, whatsapp: '', contact_email: email });
  return { momo_network: r.payout_network, momo_number: r.payout_number, momo_name: r.momo_name, bank_name: r.bank_name, bank_account_name: r.bank_account_name, bank_account_no: r.bank_account_no, bank_branch: r.bank_branch, contact_email: email };
}
