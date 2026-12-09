import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, errText } from './supabase';
import { ls, L } from './catalog';

export const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const PRODUCT_SELECT = '*, producer:profiles!products_producer_id_fkey(id,name,bio,deal_on,deal_buy,deal_free,free_dl,accept_offers,pay_ready,services)';
export { PRODUCT_SELECT };

export function StoreProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [account, setAccount] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [products, setProducts] = useState([]);
  const [productsState, setProductsState] = useState('loading');
  const [cart, setCart] = useState(() => ls.get('guest-cart', []));
  const [toast, setToast] = useState(null);
  const [cur, setCurRaw] = useState(() => ls.get('cur', 'UGX'));
  const [settings, setSettings] = useState({ payments_mode: 'direct', store_fee: 0.1, engineer_share: 0.8, min_payout: 50000 });
  const uid = session?.user?.id || null;
  const merged = useRef(null);

  const notify = useCallback((m, tone = 'ok') => setToast({ m, tone, id: Date.now() }), []);
  const setCur = c => { setCurRaw(c); ls.set('cur', c); };

  /* ── auth ── */
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshMe = useCallback(async () => {
    if (!uid) { setProfile(null); setAccount(null); setIsAdmin(false); return; }
    const [p, a, ad] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('accounts').select('*').eq('id', uid).maybeSingle(),
      supabase.rpc('is_admin'),
    ]);
    setProfile(p.data); setAccount(a.data); setIsAdmin(!!ad.data);
  }, [uid]);
  useEffect(() => { refreshMe(); }, [refreshMe]);

  /* ── catalogue ── */
  const loadProducts = useCallback(async () => {
    const { data, error } = await supabase.from('products').select(PRODUCT_SELECT).eq('status', 'live').order('created_at', { ascending: false }).limit(500);
    if (error) { setProductsState('error'); return; }
    setProducts(data || []); setProductsState('ready');
  }, []);
  useEffect(() => {
    loadProducts();
    supabase.from('settings').select('*').eq('id', 1).maybeSingle().then(({ data }) => data && setSettings(data));
    const ch = supabase.channel('products-live').on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => loadProducts()).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadProducts]);

  /* ── cart: browser for guests, account once signed in ── */
  const loadCart = useCallback(async () => {
    if (!uid) return;
    const { data } = await supabase.from('cart_items').select('*').eq('user_id', uid).order('created_at');
    setCart(data || []);
  }, [uid]);
  useEffect(() => {
    if (!uid) { merged.current = null; setCart(ls.get('guest-cart', [])); return; }
    if (merged.current === uid) return;
    merged.current = uid;
    (async () => {
      const guest = ls.get('guest-cart', []);
      for (const g of guest) {
        const row = { user_id: uid, kind: g.kind, product_id: g.product_id || null, tier: g.tier || null, config: g.config || null };
        if (g.kind === 'product') {
          await supabase.from('cart_items').delete().eq('user_id', uid).eq('kind', 'product').eq('product_id', g.product_id);
        }
        await supabase.from('cart_items').insert(row);
      }
      if (guest.length) { ls.set('guest-cart', []); }
      await loadCart();
    })();
  }, [uid, loadCart]);
  const saveGuest = next => { ls.set('guest-cart', next); setCart(next); };

  const addProduct = useCallback(async (p, tier) => {
    const t = p.type === 'kit' ? 'kit' : tier;
    if (uid && p.producer_id === uid) { notify("That's your own listing", 'warn'); return; }
    if (!uid) {
      const next = [...cart.filter(c => !(c.kind === 'product' && c.product_id === p.id)), { id: 'g' + Date.now(), kind: 'product', product_id: p.id, tier: t, created_at: new Date().toISOString() }];
      saveGuest(next);
    } else {
      await supabase.from('cart_items').delete().eq('user_id', uid).eq('kind', 'product').eq('product_id', p.id);
      const { error } = await supabase.from('cart_items').insert({ user_id: uid, kind: 'product', product_id: p.id, tier: t });
      if (error) { notify(errText(error), 'err'); return; }
      await loadCart();
    }
    notify(p.title + (p.type === 'beat' ? ' (' + L(t).label + ')' : '') + ' is in your bag');
  }, [uid, cart, loadCart, notify]);

  const addService = useCallback(async (config, label) => {
    if (!uid) saveGuest([...cart, { id: 'g' + Date.now(), kind: 'service', config, created_at: new Date().toISOString() }]);
    else { const { error } = await supabase.from('cart_items').insert({ user_id: uid, kind: 'service', config }); if (error) { notify(errText(error), 'err'); return; } await loadCart(); }
    notify(label + ' added to your bag');
  }, [uid, cart, loadCart, notify]);

  const addRef = useCallback(async (kind, refId, config, label) => {
    if (!uid) return;
    await supabase.from('cart_items').delete().eq('user_id', uid).eq('kind', kind).eq('ref_id', refId);
    const { error } = await supabase.from('cart_items').insert({ user_id: uid, kind, ref_id: refId, config: config || null });
    if (error) { notify(errText(error), 'err'); return; }
    await loadCart(); notify(label);
  }, [uid, loadCart, notify]);

  const removeItem = useCallback(async id => {
    if (!uid) { saveGuest(cart.filter(c => c.id !== id)); return; }
    await supabase.from('cart_items').delete().eq('id', id); await loadCart();
  }, [uid, cart, loadCart]);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); setCart(ls.get('guest-cart', [])); notify('Signed out'); }, [notify]);

  const value = useMemo(() => ({
    session, uid, authReady, user: session?.user || null, profile, account, isAdmin, refreshMe, signOut,
    products, productsState, loadProducts, cart, loadCart, addProduct, addService, addRef, removeItem,
    toast, notify, cur, setCur, settings,
  }), [session, uid, authReady, profile, account, isAdmin, refreshMe, signOut, products, productsState, loadProducts, cart, loadCart, addProduct, addService, addRef, removeItem, toast, notify, cur, settings]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
