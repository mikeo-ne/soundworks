import { useState } from 'react';
import { Ic, Modal } from './ui';
import { ls } from '../lib/catalog';

// The Android app is built by GitHub on every update and attached to the latest release.
export const APK_URL = 'https://github.com/mikeo-ne/soundworks/releases/latest/download/kampala-soundworks.apk';

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const installed = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  || !!window.Capacitor?.isNativePlatform?.() || /; wv\)/.test(ua));

function Steps({ which }) {
  const step = (n, t) => <li className="flex gap-3"><span className="w-7 h-7 shrink-0 rounded-full bg-yel text-ink font-extrabold flex items-center justify-center text-[14px]">{n}</span><span className="pt-0.5">{t}</span></li>;
  if (which === 'ios') return (<ol className="mt-3 space-y-3 text-[15px]">
    {step(1, <>Open this site in <b>Safari</b>.</>)}
    {step(2, <>Tap the <b>Share</b> button (the square with an arrow pointing up) at the bottom of the screen.</>)}
    {step(3, <>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</>)}
    {step(4, <>Open <b>Soundworks</b> from your home screen. It runs full screen like any app.</>)}
  </ol>);
  return (<ol className="mt-3 space-y-3 text-[15px]">
    {step(1, <>Tap <b>Download the Android app</b> below.</>)}
    {step(2, <>Open the downloaded file. If your phone asks, allow <b>Install unknown apps</b> for your browser or WhatsApp, then go back.</>)}
    {step(3, <>Tap <b>Install</b>, then open <b>Kampala Soundworks</b>.</>)}
  </ol>);
}

export function GetAppModal({ onClose }) {
  const [tab, setTab] = useState(isIOS ? 'ios' : 'android');
  const t = (k, l) => <button onClick={() => setTab(k)} aria-pressed={tab === k} className={'h-10 flex-1 rounded border-2 font-bold ' + (tab === k ? 'border-yel text-yel' : 'border-ln text-mut2')}>{l}</button>;
  return (<Modal onClose={onClose} label="Get the app"><div className="p-5 sm:p-6">
    <h2 className="sign text-yel text-[26px] pr-10">Get the app</h2>
    <p className="mt-1 text-crm/85 text-[15px]">Free. Same store, your bag and your library, one tap from your home screen.</p>
    <div className="mt-4 flex gap-2">{t('android', 'Android')}{t('ios', 'iPhone')}</div>
    <Steps which={tab} />
    {tab === 'android' && <a href={APK_URL} className="mt-5 h-12 w-full rounded bg-yel text-ink font-extrabold flex items-center justify-center gap-2"><Ic n="Download" size={18} />Download the Android app</a>}
  </div></Modal>);
}

/** A slim, dismissible strip for phone visitors who are not using the app yet. */
export function AppBanner({ open }) {
  const [hide, setHide] = useState(() => ls.get('apphint', false) || installed() || !(isIOS || isAndroid));
  if (hide) return null;
  const close = () => { ls.set('apphint', true); setHide(true); };
  return (<div className="gut bg-char border-b-2 border-ln py-2.5 flex items-center gap-3 text-[14px]">
    <img src="/icons/icon-192.png" alt="" className="w-9 h-9 rounded-md" />
    <p className="flex-1 min-w-0 leading-snug"><b>Kampala Soundworks app</b><br /><span className="text-mut2">{isIOS ? 'Add it to your home screen' : 'Free for Android'}</span></p>
    <button onClick={open} className="h-9 px-3 rounded bg-yel text-ink font-extrabold">{isIOS ? 'How' : 'Get it'}</button>
    <button onClick={close} aria-label="Hide" className="w-9 h-9 flex items-center justify-center text-mut2"><Ic n="X" size={16} /></button>
  </div>);
}

export const showGetApp = () => !installed();
