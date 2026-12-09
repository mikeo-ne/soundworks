import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play, Pause, Loader2, ChevronLeft, ChevronRight, ShoppingBag, ShoppingCart, X, Check, Plus, Minus, Upload, Search, Heart, Share2,
  Download, Tag, HandCoins, FileText, Music, LayoutDashboard, Library, Store, LogOut, ArrowLeft, ArrowRight, User, Disc3, Package,
  SlidersHorizontal, Gauge, Wand2, Headphones, Receipt, Wallet, Mic, SkipBack, SkipForward, TrendingUp, Crown, ShieldCheck, Smartphone,
  CreditCard, Landmark, CheckCircle2, Circle, FileAudio, Trash2, Eye, EyeOff, Pencil, Lock, Link, Image, AlertTriangle, RotateCcw, Users, Mail,
  MessageCircle, Phone, Copy,
} from 'lucide-react';
import { coverUrl } from '../lib/covers';
import { Engine, fakePeaks, useAudioVer, useProgress } from '../lib/audio';
import { mmss, pal } from '../lib/catalog';

const ICONS = { Play, Pause, Loader2, ChevronLeft, ChevronRight, ShoppingBag, ShoppingCart, X, Check, Plus, Minus, Upload, Search, Heart, Share2,
  Download, Tag, HandCoins, FileText, Music, LayoutDashboard, Library, Store, LogOut, ArrowLeft, ArrowRight, User, Disc3, Package,
  SlidersHorizontal, Gauge, Wand2, Headphones, Receipt, Wallet, Mic, SkipBack, SkipForward, TrendingUp, Crown, ShieldCheck, Smartphone,
  CreditCard, Landmark, CheckCircle2, Circle, FileAudio, Trash2, Eye, EyeOff, Pencil, Lock, Link, Image, AlertTriangle, RotateCcw, Users, Mail, MessageCircle, Phone, Copy };

export function Ic({ n, size = 18, className = '' }) {
  const C = ICONS[n];
  return C ? <C size={size} strokeWidth={2.1} className={className} aria-hidden="true" /> : <span style={{ display: 'inline-block', width: size, height: size }} aria-hidden="true" />;
}
export const Spin = ({ size = 18 }) => <span className="spin inline-flex"><Ic n="Loader2" size={size} /></span>;

export const inputCls = 'w-full h-11 px-3 rounded-md bg-ink border-2 border-ln text-crm placeholder:text-[#6e685e] focus:border-yel outline-none disabled:opacity-50';
export const lbl = 'block text-sm font-bold mb-1';
export const ErrLine = ({ children }) => children ? <span data-err="1" className="block text-[13px] text-red mt-1 font-semibold">{children}</span> : null;

export function Cover({ it, className = '' }) {
  return <img src={coverUrl(it)} alt="" loading="lazy" className={'block w-full aspect-square object-cover bg-char ' + className} draggable="false"
    onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />;
}

export function Wave({ it, active, h = 40, dark = true }) {
  useAudioVer();
  const bars = useMemo(() => fakePeaks(it.id, 72), [it.id]);
  const p = useProgress(active), col = pal(it.genre).bg;
  const seek = f => Engine.seek(it, f);
  return (<div role="slider" tabIndex={0} aria-label={'Seek ' + it.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}
    onClick={e => { const r = e.currentTarget.getBoundingClientRect(); seek(Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width))); }}
    onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); seek(Math.min(0.98, Math.max(0, p + (e.key === 'ArrowRight' ? 0.05 : -0.05)))); } }}
    className="flex items-end gap-[2px] cursor-pointer select-none w-full" style={{ height: h }}>
    {bars.map((v, i) => <span key={i} className="flex-1 rounded-[1px]" style={{ height: (v * 100) + '%', background: active && i / bars.length <= p ? col : (dark ? '#3a3a3a' : '#d8cfb8') }} />)}
  </div>);
}
export function TimeLabel({ active }) {
  useProgress(active);
  const [t, d] = active ? Engine.time() : [0, 0];
  return <span className="font-mono text-[12px] text-mut2 num whitespace-nowrap">{mmss(t)} / {mmss(d)}</span>;
}

export function Modal({ onClose, label, children, wide, paper }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
    setTimeout(() => ref.current && ref.current.focus(), 30);
    const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); document.documentElement.style.overflow = prev; };
  }, []); // eslint-disable-line
  return (<div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={label}>
    <div className="absolute inset-0 bg-black/75" onClick={onClose} />
    <div className={'relative w-full max-h-[94svh] overflow-y-auto rounded-t-xl sm:rounded-md ' + (wide ? 'sm:max-w-[780px] ' : 'sm:max-w-[480px] ') + (paper ? 'bg-crm text-ink plate' : 'bg-char text-crm border-2 border-yel')} style={{ paddingBottom: 'env(safe-area-inset-bottom,0px)' }}>
      <button ref={ref} onClick={onClose} aria-label="Close" className={'absolute right-3 top-3 z-10 w-10 h-10 rounded flex items-center justify-center ' + (paper ? 'hover:bg-ink/10' : 'hover:bg-ink')}><Ic n="X" /></button>
      {children}
    </div></div>);
}

export function Panel({ title, children, className = '', action }) {
  return <section className={'bg-char border-2 border-ln rounded-md p-4 sm:p-5 ' + className}>{title && <div className="flex items-center gap-3 mb-3"><h3 className="font-extrabold text-[17px] mr-auto">{title}</h3>{action}</div>}{children}</section>;
}
export function Kpi({ label, value, sub, tone }) {
  return <div className="bg-char border-2 border-ln rounded-md p-4"><p className="text-[13px] text-mut2">{label}</p><p className={'sign text-[clamp(20px,2.4vw,28px)] mt-1 num whitespace-nowrap ' + (tone || 'text-crm')}>{value}</p>{sub && <p className="text-[13px] text-mut2 mt-0.5">{sub}</p>}</div>;
}
export const go = id => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

/* Drag-and-drop file target. Tapping still opens the normal file picker, so phones work the same. */
if (typeof window !== 'undefined' && !window.__kswDropGuard) {
  window.__kswDropGuard = true; // a file dropped outside a drop zone must not navigate away from the form
  ['dragover', 'drop'].forEach(ev => window.addEventListener(ev, e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); }));
}
const accepts = (accept, f) => !accept || accept.split(',').some(a => {
  a = a.trim().toLowerCase(); const n = f.name.toLowerCase(), t = (f.type || '').toLowerCase();
  return a.startsWith('.') ? n.endsWith(a) : a.endsWith('/*') ? t.startsWith(a.slice(0, -1)) : t === a;
});
export function DropZone({ onFiles, accept, multiple, children, className = '', inputId, onReject }) {
  const [over, setOver] = useState(false), depth = useRef(0);
  const take = list => { const all = [...(list || [])], ok = all.filter(f => accepts(accept, f));
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1)); if (all.length > ok.length) onReject?.(all.length - ok.length); };
  return (<div className={'relative rounded border-2 border-dashed p-4 transition-colors ' + (over ? 'border-yel bg-yel/10' : 'border-ln') + ' ' + className}
    onDragEnter={e => { e.preventDefault(); depth.current++; setOver(true); }} onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
    onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); }}
    onDrop={e => { e.preventDefault(); depth.current = 0; setOver(false); take(e.dataTransfer.files); }}>
    {children}
    {inputId && <input type="file" id={inputId} multiple={multiple} accept={accept} className="sr-only" onChange={e => { take(e.target.files); e.target.value = ''; }} />}
    {over && <div className="pointer-events-none absolute inset-0 rounded flex items-center justify-center bg-ink/85 text-yel font-extrabold text-[16px] gap-2"><Ic n="Upload" size={20} />Drop to add</div>}
  </div>);
}
/** Button that opens the DropZone's picker. */
export const PickButton = ({ htmlFor, children, strong }) => <label htmlFor={htmlFor} className={'inline-flex h-10 px-4 rounded font-extrabold items-center gap-2 cursor-pointer text-[14px] w-max ' + (strong ? 'bg-yel text-ink' : 'border-2 border-ln')}><Ic n="Upload" size={16} />{children}</label>;
export const DropHint = ({ what }) => <span className="hidden md:inline text-[13px] text-mut2">or drag {what} here</span>;
