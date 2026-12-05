import { useState } from 'react';
import { L, LICENSES, TERMS, isPack, money, nextTier, priceOf, tiersFor } from '../lib/catalog';
import { useStore } from '../lib/store';
import { Cover, Ic, Modal } from './ui';

export function LicenceDoc({ it, tier: tier0, buyer, no, date, price, onClose }) {
  const { cur } = useStore();
  const kit = it.type === 'kit';
  const avail = kit ? [] : tiersFor(it);
  const [tier, setTier] = useState(kit ? 'kit' : (tier0 || avail[0]?.id || 'basic'));
  const sample = !no, T = TERMS[tier], nt = !kit && nextTier(it, tier);
  const ds = new Date(date || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const producer = it.producer?.name || 'The producer';
  const rows = kit ? [['Licence type', 'Royalty-free, non-exclusive'], ['Use in your songs', 'Unlimited releases, streams and sales'], ['Files delivered', 'Every file in the kit'], ['You can’t', 'Resell or share the sounds on their own']]
    : [['Licence type', T.kind], ['Term', T.term], ['Audio streams', T.streams], ['Copies sold', T.sales], ['Music videos', T.video], ['Radio and TV', T.radio], ['Live performance', T.live], ['Files delivered', T.files]];
  return (<Modal onClose={onClose} label={'Licence for ' + it.title} wide paper>
    {sample && avail.length > 1 && <div className="flex gap-1 p-2 pr-14 border-b-2 border-ink bg-yel overflow-x-auto">{avail.map(l => <button key={l.id} onClick={() => setTier(l.id)} aria-pressed={tier === l.id} className={'flex-[1_0_auto] h-10 px-3 rounded font-extrabold text-[13px] whitespace-nowrap ' + (tier === l.id ? 'bg-ink text-yel' : 'hover:bg-ink/10')}>{l.label}</button>)}</div>}
    <article className="p-5 sm:p-8 grid gap-5 text-[15px] leading-relaxed">
      <header className="flex flex-wrap items-start gap-4 border-b-4 border-ink pb-4 pr-10">
        <div className="mr-auto"><p className="sign text-[13px] bg-ink text-yel inline-block px-2 py-0.5">KAMPALA SOUNDWORKS</p>
          <h3 className="sign text-[clamp(24px,4vw,38px)] mt-2 leading-none">{L(tier).label} licence</h3>
          <p className="font-mono text-[13px] text-mut mt-2">No. {no || 'KSW-L••••••'} · {ds}</p></div>
        <div className="w-24 shrink-0 rotate-2 plate"><Cover it={it} /></div>
      </header>
      {sample && <p className="text-[13px] bg-ink text-crm rounded px-3 py-2">Preview of the licence you receive. Your name, licence number and date are filled in when you pay.</p>}
      <section className="grid sm:grid-cols-2 gap-4">
        <div><p className="text-[12px] font-bold text-mut">LICENSOR (PRODUCER)</p><p className="font-extrabold text-[17px]">{producer}</p>{it.split && <p className="text-[13px] text-mut">with {it.split.name} ({it.split.pct}% producer share)</p>}</div>
        <div><p className="text-[12px] font-bold text-mut">LICENSEE (ARTIST)</p><p className="font-extrabold text-[17px]">{buyer || <span className="text-mut">Your name</span>}</p></div>
        <div><p className="text-[12px] font-bold text-mut">{kit ? (isPack(it) ? 'SOUND PACK' : 'KIT') : 'BEAT'}</p><p className="font-extrabold text-[17px]">“{it.title}”</p><p className="font-mono text-[13px] text-mut">{[it.genre, it.bpm && it.bpm + ' BPM', it.musical_key].filter(Boolean).join(' · ')}</p></div>
        <div><p className="text-[12px] font-bold text-mut">FEE</p><p className="font-extrabold text-[17px] num">{money(price ?? priceOf(it, tier), cur)}</p></div>
      </section>
      <section><h4 className="font-extrabold text-[17px] mb-2">1 · What you can do</h4>
        <div className="overflow-x-auto"><table className="w-full text-[14px] border-collapse"><tbody>{rows.map(([a, b]) => <tr key={a} className="border-t-2 border-ink/15"><td className="py-2 pr-4 font-bold w-[42%]">{a}</td><td className="py-2">{b}</td></tr>)}</tbody></table></div></section>
      {!kit && <section className="grid sm:grid-cols-2 gap-5">
        <div><h4 className="font-extrabold text-[17px] mb-2">2 · You must</h4><ul className="grid gap-1.5 list-disc pl-5">
          <li>Credit the beat as <span className="font-mono font-bold">Prod. by {producer}</span> on every release and video description.</li>
          <li>Split the song’s writing share: the producer keeps 50% of the composition (publishing).</li>
          <li>Register the song with UPRS on that split.</li></ul></div>
        <div><h4 className="font-extrabold text-[17px] mb-2">3 · You can’t</h4><ul className="grid gap-1.5 list-disc pl-5">
          <li>Resell, lease or give away the beat or stems on their own.</li>
          <li>{tier === 'excl' ? 'Claim the producer’s writer credit.' : 'Register the beat in YouTube Content ID or claim other artists’ uses of it.'}</li>
          <li>{tier === 'excl' ? 'Transfer these exclusive rights without the producer’s written consent.' : 'Keep using the beat once you pass any limit above without upgrading.'}</li></ul></div>
      </section>}
      {!kit && (tier !== 'excl' && tier !== 'unl' ? <section className="bg-yel rounded p-4 sm:p-5 plate">
        <p className="font-extrabold text-[17px] flex items-center gap-2"><Ic n="TrendingUp" size={18} />4 · Upgrade required when you pass a limit</p>
        <p className="text-[14px] mt-1">This licence covers the song only up to the limits in section 1. As soon as the song passes any one of them, you must upgrade{nt ? ' to the ' + L(nt).label : ''} within 14 days, before any new release, video or broadcast of the song. You pay only the difference between what you paid and the higher licence’s price on the day you upgrade. Use beyond the limits without upgrading is unlicensed.</p>
      </section> : <section className="bg-yel rounded p-4 sm:p-5 plate">
        <p className="font-extrabold text-[17px] flex items-center gap-2"><Ic n="Crown" size={18} />4 · {tier === 'excl' ? 'Ownership' : 'No caps'}</p>
        <p className="text-[14px] mt-1">{tier === 'excl' ? 'The beat leaves the store on the date of this licence and is not sold again. The producer keeps their 50% writing share and the credit.' : 'No limits on streams, copies, videos or broadcast. The beat stays non-exclusive, so other artists may also lease it.'}</p>
      </section>)}
      <section className="text-[14px] text-mut"><h4 className="font-extrabold text-[17px] text-ink mb-1">{kit ? '2' : '5'} · The small print</h4>
        This licence is governed by the laws of Uganda, including the Copyright and Neighbouring Rights Act. Disputes are first negotiated for 14 days, then go to mediation in Kampala. The producer warrants they own the work and that any samples are cleared.</section>
      <footer className="grid grid-cols-2 gap-6 pt-4 border-t-4 border-ink">
        {[[producer, 'Licensor'], [buyer || 'Your name', 'Licensee']].map(([n, r]) => <div key={r}><p className="sign text-[22px] -rotate-2 h-8">{no ? n.split(' ')[0] : ''}</p><p className="border-t-2 border-ink pt-1 text-[13px]"><span className="font-bold">{n}</span> · {r} · signed electronically at checkout</p></div>)}
      </footer>
      <p className="text-[12px] text-mut border-t-2 border-dashed border-ink/30 pt-3">Standard store terms. Have an advocate review this wording before relying on it.</p>
    </article>
  </Modal>);
}
export { LICENSES };
