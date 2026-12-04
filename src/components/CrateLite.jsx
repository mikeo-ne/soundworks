import { Cover } from './ui';

export function CrateLite({ items, sel, onPick }) {
  const N = items.length, at = d => items[(sel + d + N) % N];
  return (<div className="absolute inset-0 flex items-center justify-center md:justify-end md:pr-[6vw] pb-[42%] md:pb-0 overflow-hidden" aria-hidden="true">
    <div className="relative w-[min(62vw,380px)] aspect-square">
      {N > 1 && [-2, -1, 1, 2].map(d => <button key={d} tabIndex={-1} onClick={() => onPick((sel + d + N) % N)} className="absolute inset-0 transition-transform duration-300"
        style={{ transform: `translateX(${d * 34}%) scale(${1 - Math.abs(d) * 0.16})`, zIndex: 5 - Math.abs(d), filter: 'brightness(.55)' }}><Cover it={at(d)} className="rounded-sm" /></button>)}
      <div className="absolute inset-0 z-10 shadow-[0_30px_60px_rgba(0,0,0,.6)]"><Cover it={at(0)} className="rounded-sm" /></div>
    </div>
  </div>);
}
