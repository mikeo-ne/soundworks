import { Component } from 'react';

// A page that crashes shows a message with a reload button instead of a blank screen.
// After a new deploy, old page chunks no longer exist: reload once to pick up the new version.
const STALE = /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError|Loading chunk/i;
if (typeof window !== 'undefined') window.addEventListener('vite:preloadError', e => { if (STALE.test(String(e.payload?.message)) && reloadOnce()) e.preventDefault(); });
function reloadOnce() {
  const k = 'ksw-reload', last = +sessionStorage.getItem(k) || 0;
  if (Date.now() - last > 30000) { sessionStorage.setItem(k, String(Date.now())); location.reload(); return true; }
  return false;
}

export class Boundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error(err); if (STALE.test(String(err?.message))) reloadOnce(); }
  componentDidUpdate(prev) { if (prev.resetKey !== this.props.resetKey && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (<section className="gut py-16 grid gap-3 max-w-[640px]">
      <p className="font-extrabold text-[22px]">This page hit a problem</p>
      <p className="text-mut2 text-[14px] font-mono break-words">{String(this.state.err?.message || this.state.err)}</p>
      <div className="flex gap-3 flex-wrap"><button onClick={() => location.reload()} className="h-11 px-4 rounded bg-yel text-ink font-extrabold">Reload</button>
        <button onClick={() => { location.hash = '/'; this.setState({ err: null }); }} className="h-11 px-4 rounded border-2 border-ln font-bold">Back to the store</button></div>
    </section>);
  }
}
