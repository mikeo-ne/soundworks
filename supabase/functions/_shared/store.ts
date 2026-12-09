// Shared store logic for the order and payment functions.
// Prices are always read from the database here, never trusted from the browser.
import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

export async function caller(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  const c = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } }, auth: { persistSession: false },
  });
  const { data } = await c.auth.getUser();
  return data.user;
}

/* ── studio services: must match src/lib/catalog.js ── */
export const SERVICES: Record<string, { name: string; includedRev: number; tiers: Record<string, [string, number]>; addons: Record<string, [string, number]> }> = {
  mixing: { name: "Mixing", includedRev: 2,
    tiers: { m1: ["Up to 16 stems", 250000], m2: ["17–32 stems", 400000], m3: ["33–64 stems", 650000] },
    addons: { tune: ["Vocal tuning and timing", 80000], clean: ["Clean radio edit", 60000] } },
  mastering: { name: "Mastering", includedRev: 1,
    tiers: { s1: ["Single", 120000], s2: ["EP, up to 6", 550000], s3: ["Album, up to 14", 1100000] },
    addons: { stemm: ["Stem mastering", 150000], cleanm: ["Clean master", 40000] } },
  remake: { name: "Beat Remake", includedRev: 2,
    tiers: { r1: ["From reference", 350000], r2: ["+ new arrangement", 600000], r3: ["+ stems + vocal production", 950000] },
    addons: { gtr: ["Live guitar session", 120000], perc: ["Live ngoma and shakers", 100000] } },
};
export const SPEEDS: Record<string, [string, number, number]> = { std: ["7 days", 1, 7], exp: ["72 hours", 1.35, 3], rush: ["24 hours", 1.75, 1] };
export const EXTRA_REV = 40000;
export const ORDER = ["basic", "wav", "stems", "unl", "excl"];
export const TIER_LABEL: Record<string, string> = { basic: "MP3 Lease", wav: "WAV Lease", stems: "Trackout Lease", unl: "Unlimited Lease", excl: "Exclusive", kit: "Kit licence" };

export function quote(cfg: any) {
  const S = SERVICES[cfg?.service]; if (!S) throw new Error("Unknown studio service");
  const tier = S.tiers[cfg.tier]; if (!tier) throw new Error("Pick a size for your " + S.name.toLowerCase() + " job");
  const sp = SPEEDS[cfg.speed] ?? SPEEDS.std;
  const extra = Math.max(0, Math.min(5, Math.floor(Number(cfg.extra) || 0)));
  const adds = (Array.isArray(cfg.addons) ? cfg.addons : []).filter((a: string) => S.addons[a]);
  const base = tier[1], rush = Math.round(base * (sp[1] - 1) / 1000) * 1000;
  const total = base + rush + adds.reduce((t: number, a: string) => t + S.addons[a][1], 0) + extra * EXTRA_REV;
  return { name: S.name, tierLabel: tier[0], speed: sp[0], days: sp[2], revisions: S.includedRev + extra, addons: adds.map((a: string) => S.addons[a][0]), total };
}

const priceOf = (p: any, t: string) => Math.round(Number(p?.prices?.[t]) || 0);
const licNo = () => "KSW-L" + Date.now().toString(36).toUpperCase().slice(-5) + crypto.randomUUID().replace(/-/g, "").slice(0, 4).toUpperCase();

/* ── build an order from the buyer's saved cart ── */
export async function buildOrder(db: SupabaseClient, userId: string, buyer: any, briefs: Record<string, any>) {
  const { data: cart, error } = await db.from("cart_items").select("*").eq("user_id", userId).order("created_at");
  if (error) throw new Error("Could not read your bag");
  if (!cart?.length) throw new Error("Your bag is empty");
  const pids = [...new Set(cart.map((c: any) => c.product_id).filter(Boolean))];
  const { data: prods } = pids.length ? await db.from("products").select("*").in("id", pids) : { data: [] as any[] };
  const P = new Map((prods ?? []).map((p: any) => [p.id, p]));
  const lines: any[] = [], problems: string[] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);

  for (const c of cart) {
    if (c.kind === "product") {
      const p: any = P.get(c.product_id);
      if (!p || p.status !== "live") { problems.push("An item in your bag is no longer for sale"); continue; }
      if (p.producer_id === userId) { problems.push("You can't buy your own " + p.title); continue; }
      if (p.type === "kit") { const pr = priceOf(p, "kit"); if (pr <= 0) { problems.push(p.title + " has no price yet"); continue; }
        lines.push({ cart_id: c.id, kind: "kit", tier: "kit", product: p, price: pr, list: pr, title: p.title }); continue; }
      const t = c.tier; const pr = priceOf(p, t);
      if (!ORDER.includes(t) || pr <= 0) { problems.push(p.title + ": that licence isn't on sale"); continue; }
      lines.push({ cart_id: c.id, kind: "beat", tier: t, product: p, price: pr, list: pr, title: p.title });
    } else if (c.kind === "offer") {
      const { data: o } = await db.from("offers").select("*").eq("id", c.ref_id).maybeSingle();
      const p: any = o && (P.get(o.product_id) ?? (await db.from("products").select("*").eq("id", o.product_id).maybeSingle()).data);
      if (!o || o.buyer_id !== userId || o.status !== "accepted" || !p || p.status !== "live") { problems.push("An accepted offer in your bag is no longer valid"); continue; }
      lines.push({ cart_id: c.id, kind: "beat", tier: "excl", product: p, price: o.amount, list: priceOf(p, "excl"), title: p.title, offer_id: o.id });
    } else if (c.kind === "upgrade") {
      const { data: it } = await db.from("order_items").select("*, orders!inner(status)").eq("id", c.ref_id).maybeSingle();
      const to = c.config?.to;
      if (!it || it.buyer_id !== userId || it.kind !== "beat" || (it as any).orders.status !== "paid") { problems.push("That licence can't be upgraded"); continue; }
      const { data: p } = await db.from("products").select("*").eq("id", it.product_id).maybeSingle();
      if (!p || ORDER.indexOf(to) <= ORDER.indexOf(it.tier) || priceOf(p, to) <= 0 || (to === "excl" && p.status !== "live")) { problems.push("That upgrade isn't available"); continue; }
      const diff = Math.max(0, priceOf(p, to) - priceOf(p, it.tier));
      lines.push({ cart_id: c.id, kind: "upgrade", tier: to, product: p, price: diff, list: diff, title: p.title, upgrades_item: it.id, from: it.tier });
    } else if (c.kind === "service") {
      const q = quote(c.config);
      const b = briefs?.[c.id] ?? {};
      const svc = c.config.service;
      const link = String(b.stems ?? "").trim(), ref = String(b.ref ?? "").trim();
      if ((svc === "mixing" || svc === "mastering") && !/^https:\/\/\S+$/.test(link)) { problems.push(q.name + ": add a https:// link to your " + (svc === "mastering" ? "final mix" : "stems")); continue; }
      if (svc === "remake" && !ref) { problems.push("Beat remake: name the song to remake"); continue; }
      const start = new Date(String(b.date ?? "") + "T00:00:00");
      if (isNaN(+start) || start < today) { problems.push(q.name + ": pick a start date from today on"); continue; }
      const due = new Date(+start + q.days * 864e5);
      lines.push({ cart_id: c.id, kind: "service", tier: null, product: null, price: q.total, list: q.total, title: q.name, service: svc, q,
        brief: { stems: link.slice(0, 500), ref: ref.slice(0, 300), notes: String(b.notes ?? "").slice(0, 1000) },
        start: start.toISOString().slice(0, 10), due: due.toISOString().slice(0, 10) });
    }
  }
  if (problems.length) throw new Error(problems.join(". "));

  // package deals: per producer, the cheapest leases go free (never exclusives, offers or upgrades)
  const byProducer = new Map<string, any[]>();
  for (const l of lines) if (l.kind === "beat" && l.tier !== "excl" && !l.offer_id) {
    const k = l.product.producer_id; byProducer.set(k, [...(byProducer.get(k) ?? []), l]);
  }
  let discount = 0;
  if (byProducer.size) {
    const { data: profs } = await db.from("profiles").select("id,deal_on,deal_buy,deal_free").in("id", [...byProducer.keys()]);
    for (const pr of profs ?? []) {
      if (!pr.deal_on) continue;
      const arr = byProducer.get(pr.id)!.sort((a, b) => a.price - b.price);
      const n = Math.floor(arr.length / (pr.deal_buy + pr.deal_free)) * pr.deal_free;
      for (let i = 0; i < n; i++) { discount += arr[i].price; arr[i].price = 0; arr[i].free = true; }
    }
  }
  const subtotal = lines.reduce((t, l) => t + l.list, 0);
  const total = lines.reduce((t, l) => t + l.price, 0);
  return { lines, subtotal, discount: subtotal - total, total, cart_ids: cart.map((c: any) => c.id) };
}

export async function insertOrder(db: SupabaseClient, userId: string, buyer: any, built: any, method: string, test: boolean, sellerId: string | null = null) {
  const tx_ref = "KSW-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  const { data: order, error } = await db.from("orders").insert({
    buyer_id: userId, buyer_name: buyer.name, phone: buyer.phone, email: buyer.email, method, tx_ref, test, seller_id: sellerId,
    subtotal: built.subtotal, discount: built.discount, total: built.total, cart_ids: built.cart_ids,
  }).select().single();
  if (error) throw new Error("Could not create the order: " + error.message);
  for (const l of built.lines) {
    const { data: it, error: e2 } = await db.from("order_items").insert({
      order_id: order.id, buyer_id: userId, buyer_name: buyer.name, product_id: l.product?.id ?? null, producer_id: l.product?.producer_id ?? null,
      kind: l.kind, tier: l.tier, title: l.title, price: l.price, list_price: l.list, upgrades_item: l.upgrades_item ?? null, offer_id: l.offer_id ?? null,
      config: l.kind === "service" ? { ...l.q, service: l.service } : l.kind === "upgrade" ? { from: l.from, to: l.tier } : l.free ? { free: true } : null,
    }).select().single();
    if (e2) throw new Error("Could not save an order line: " + e2.message);
    if (l.kind === "service") {
      await db.from("jobs").insert({ order_id: order.id, order_item_id: it.id, service: l.service, tier_label: l.q.tierLabel, speed: l.q.speed, days: l.q.days,
        price: l.price, buyer_id: userId, buyer_name: buyer.name, buyer_phone: buyer.phone, producer_id: l.service_producer ?? null, brief: { ...l.brief, revisions: l.q.revisions, addons: l.q.addons },
        start_date: l.start, due_date: l.due });
    }
  }
  return order;
}

/* ── mark paid and hand everything over (idempotent) ── */
export async function finalize(db: SupabaseClient, orderId: string, providerTx: string | null) {
  const { data: rows } = await db.from("orders").update({ status: "paid", paid_at: new Date().toISOString(), provider_tx_id: providerTx })
    .eq("id", orderId).eq("status", "pending").select();
  const order = rows?.[0];
  if (!order) return false; // already handled
  const { data: items } = await db.from("order_items").select("*").eq("order_id", orderId);
  const sold: string[] = [];
  for (const it of items ?? []) {
    if (it.kind === "beat" || it.kind === "kit") await db.from("order_items").update({ licence_no: licNo() }).eq("id", it.id);
    if (it.kind === "upgrade" && it.upgrades_item) {
      const { data: t } = await db.from("order_items").select("tier,history").eq("id", it.upgrades_item).single();
      await db.from("order_items").update({ tier: it.tier, history: [...(t?.history ?? []), { from: t?.tier, to: it.tier, at: new Date().toISOString(), order: orderId }] }).eq("id", it.upgrades_item);
    }
    if (it.offer_id) await db.from("offers").update({ status: "paid" }).eq("id", it.offer_id);
    if (it.tier === "excl" && it.product_id) sold.push(it.product_id);
  }
  if (sold.length) {
    await db.from("products").update({ status: "sold" }).in("id", sold);
    await db.from("cart_items").delete().in("product_id", sold);
    await db.from("offers").update({ status: "declined" }).in("product_id", sold).eq("status", "pending");
  }
  // studio jobs go to the producer offering that service with the fewest open jobs
  const { data: jobs } = await db.from("jobs").select("*").eq("order_id", orderId).eq("status", "awaiting_payment");
  for (const j of jobs ?? []) {
    // the buyer already chose (or was given) a producer when ordering direct
    if (j.producer_id) { await db.from("jobs").update({ status: "assigned" }).eq("id", j.id); continue; }
    const { data: cands } = await db.from("profiles").select("id").eq("role", "producer").contains("services", [j.service]).neq("id", j.buyer_id);
    let pick: string | null = null;
    if (cands?.length) {
      const { data: open } = await db.from("jobs").select("producer_id,created_at").in("producer_id", cands.map((c: any) => c.id)).in("status", ["assigned", "in_progress"]);
      const load = (id: string) => (open ?? []).filter((o: any) => o.producer_id === id).length;
      pick = cands.map((c: any) => c.id).sort((a: string, b: string) => load(a) - load(b))[0];
    }
    await db.from("jobs").update({ status: "assigned", producer_id: pick, auto_assigned: !!pick }).eq("id", j.id);
  }
  if (order.cart_ids?.length) await db.from("cart_items").delete().in("id", order.cart_ids).eq("user_id", order.buyer_id);
  return true;
}

/* ── Relworx (MTN MoMo, Airtel Money, Visa/Mastercard in UGX) ── */
const RX = "https://payments.relworx.com/api";
export const MOMO_MIN = 500, MOMO_MAX = 5_000_000, CARD_MIN = 2_000, CARD_MAX = 5_000_000;
export function rxConfig() {
  const key = Deno.env.get("RELWORX_API_KEY"), account = Deno.env.get("RELWORX_ACCOUNT_NO");
  return key && account ? { key, account } : null;
}
async function rx(path: string, init: RequestInit = {}) {
  const c = rxConfig();
  if (!c) throw new Error("Payments are not switched on yet");
  const r = await fetch(RX + path, { ...init, headers: { "Content-Type": "application/json", Accept: "application/vnd.relworx.v2", Authorization: "Bearer " + c.key, ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j: j as any };
}
export const toMsisdn = (phone: string) => "+256" + phone.replace(/\D/g, "").replace(/^256/, "").replace(/^0/, "");

export async function rxRequestMomo(reference: string, phone: string, amount: number, description: string) {
  const c = rxConfig()!;
  return rx("/mobile-money/request-payment", { method: "POST", body: JSON.stringify({ account_no: c.account, reference, msisdn: toMsisdn(phone), currency: "UGX", amount, description }) });
}
export async function rxCardSession(reference: string, amount: number, description: string) {
  const c = rxConfig()!;
  return rx("/visa/request-session", { method: "POST", body: JSON.stringify({ account_no: c.account, reference, currency: "UGX", amount, description }) });
}
/** Ask Relworx what happened. Returns "paid" | "failed" | "pending" and the provider id. Never trust a webhook body on its own. */
export async function rxStatus(order: any): Promise<{ state: "paid" | "failed" | "pending"; tx: string | null; message?: string }> {
  const c = rxConfig();
  if (!c) return { state: "pending", tx: null };
  for (const ref of [order.provider_ref, order.tx_ref].filter(Boolean)) {
    const { j } = await rx("/mobile-money/check-request-status?account_no=" + encodeURIComponent(c.account) + "&internal_reference=" + encodeURIComponent(ref));
    const st = String(j?.request_status ?? j?.status ?? "").toLowerCase();
    if (!j || j.success === false) continue; // lookup error, not a payment answer
    if (st === "success" || st === "successful" || st === "completed") {
      const amountOk = Number(j.amount) >= Number(order.total) && (!j.currency || j.currency === "UGX");
      const refOk = !j.customer_reference || j.customer_reference === order.tx_ref;
      if (amountOk && refOk) return { state: "paid", tx: String(j.provider_transaction_id || j.internal_reference || ref) };
      return { state: "pending", tx: null, message: "amount or reference mismatch" };
    }
    if (st === "failed" || st === "cancelled" || st === "declined") return { state: "failed", tx: null, message: j.message };
    if (st) return { state: "pending", tx: null };
  }
  return { state: "pending", tx: null };
}
/** Settle one order from Relworx's answer. Safe to call many times. */
export async function settle(db: SupabaseClient, order: any) {
  if (order.status !== "pending") return order.status;
  const s = await rxStatus(order);
  if (s.state === "paid") { await finalize(db, order.id, s.tx); return "paid"; }
  if (s.state === "failed") { await db.from("orders").update({ status: "failed" }).eq("id", order.id).eq("status", "pending"); return "failed"; }
  return "pending";
}

/* Relworx-Signature: "t=<ts>,v=<sig>", HMAC-SHA256 over url + t + sorted key/value pairs of status, customer_reference, internal_reference */
export async function rxSignatureOk(header: string | null, url: string, fields: Record<string, unknown>) {
  const secret = Deno.env.get("RELWORX_WEBHOOK_KEY");
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
  if (!parts.t || !parts.v) return false;
  const payload = url + parts.t + ["customer_reference", "internal_reference", "status"].filter((k) => fields[k] != null).map((k) => k + String(fields[k])).join("");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  const b64 = btoa(String.fromCharCode(...mac));
  return parts.v === hex || parts.v === b64; // docs say hex, their sample looks base64: accept either
}
