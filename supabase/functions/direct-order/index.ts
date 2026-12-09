// Direct-to-producer orders, used while online payments are off.
//   place:   turns the buyer's bag into one order per producer and returns how to pay each producer
//   details: shows the buyer (or the producer) how to pay and reach the other side of an order
//   paid:    the producer (or a store admin) confirms the money arrived; files and licences unlock
//   cancel:  the buyer, the producer or an admin calls off an unpaid order
import { admin, buildOrder, caller, cors, finalize, insertOrder, json } from "../_shared/store.ts";

const SVC: Record<string, string> = { mixing: "Mixing", mastering: "Mastering", remake: "Beat remake" };

async function payInfo(db: any, sellerId: string) {
  const [{ data: p }, { data: a }, { data: u }] = await Promise.all([
    db.from("profiles").select("id,name,pay_ready").eq("id", sellerId).maybeSingle(),
    db.from("accounts").select("*").eq("id", sellerId).maybeSingle(),
    db.auth.admin.getUserById(sellerId),
  ]);
  if (!p || !a) return null;
  return {
    id: p.id, name: p.name, pay_ready: p.pay_ready,
    whatsapp: a.whatsapp || a.phone || null,
    email: a.contact_email || u?.user?.email || null,
    momo: a.payout_number && a.momo_name ? { network: a.payout_network, number: a.payout_number, name: a.momo_name } : null,
    bank: a.bank_name && a.bank_account_no ? { bank: a.bank_name, name: a.bank_account_name, number: a.bank_account_no, branch: a.bank_branch } : null,
  };
}

async function orderView(db: any, order: any) {
  const { data: items } = await db.from("order_items").select("title,kind,tier,price,config").eq("order_id", order.id);
  return {
    id: order.id, tx_ref: order.tx_ref, status: order.status, total: order.total, discount: order.discount, created_at: order.created_at,
    buyer: { name: order.buyer_name, phone: order.phone, email: order.email },
    items: items ?? [], seller: order.seller_id ? await payInfo(db, order.seller_id) : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Log in to continue" }, 401);
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action ?? "");
    const db = admin();
    const { data: adm } = await db.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
    const isAdmin = !!adm;

    if (action === "place") {
      const name = String(body?.buyer?.name ?? "").trim().slice(0, 60);
      const phone = String(body?.buyer?.phone ?? "").replace(/\D/g, "").replace(/^256/, "0");
      const email = String(body?.buyer?.email || user.email || "").trim().slice(0, 120);
      if (name.length < 2) return json({ error: "Enter your name" }, 400);
      if (!/^07\d{8}$/.test(phone)) return json({ error: "Enter a Ugandan WhatsApp number like 0772 123 456" }, 400);
      const briefs = body?.briefs ?? {};
      const built = await buildOrder(db, user.id, { name, phone, email }, briefs);

      // studio jobs: the producer the buyer picked, or the one with the fewest open jobs
      const problems: string[] = [];
      for (const l of built.lines.filter((x: any) => x.kind === "service")) {
        const { data: cands } = await db.from("profiles").select("id,name").eq("role", "producer").eq("pay_ready", true).contains("services", [l.service]).neq("id", user.id);
        const ids = (cands ?? []).map((c: any) => c.id);
        if (!ids.length) { problems.push("No producer is taking " + SVC[l.service].toLowerCase() + " bookings right now"); continue; }
        const want = String(briefs?.[l.cart_id]?.producer_id ?? "");
        if (want && ids.includes(want)) { l.service_producer = want; continue; }
        const { data: open } = await db.from("jobs").select("producer_id").in("producer_id", ids).in("status", ["assigned", "in_progress"]);
        const load = (id: string) => (open ?? []).filter((o: any) => o.producer_id === id).length;
        l.service_producer = ids.sort((a: string, b: string) => load(a) - load(b))[0];
      }

      // one order per producer, because each producer is paid directly
      const groups = new Map<string, any[]>();
      for (const l of built.lines) {
        const seller = l.product?.producer_id ?? l.service_producer;
        if (!seller) continue;
        groups.set(seller, [...(groups.get(seller) ?? []), l]);
      }
      const sellers = new Map<string, any>();
      for (const sid of groups.keys()) {
        const info = await payInfo(db, sid);
        if (!info?.pay_ready) problems.push((info?.name || "One producer") + " hasn't added how to pay them yet, so their items can't be ordered today. Remove them from your bag or try again later");
        else sellers.set(sid, info);
      }
      if (problems.length) return json({ error: problems.join(". ") + "." }, 400);

      const out: any[] = [];
      for (const [sid, lines] of groups) {
        const subtotal = lines.reduce((t, l) => t + l.list, 0), total = lines.reduce((t, l) => t + l.price, 0);
        const part = { lines, subtotal, discount: subtotal - total, total, cart_ids: lines.map((l) => l.cart_id) };
        const order = await insertOrder(db, user.id, { name, phone, email }, part, "direct", false, sid);
        if (total === 0) await finalize(db, order.id, "free");
        const { data: fresh } = await db.from("orders").select("*").eq("id", order.id).single();
        out.push(await orderView(db, fresh));
      }
      await db.from("cart_items").delete().in("id", built.cart_ids).eq("user_id", user.id);
      return json({ orders: out });
    }

    const { data: order } = await db.from("orders").select("*").eq("id", String(body?.order_id ?? "")).maybeSingle();
    const isBuyer = order?.buyer_id === user.id, isSeller = !!order && order.seller_id === user.id;
    if (!order || !(isBuyer || isSeller || isAdmin)) return json({ error: "Order not found" }, 404);

    if (action === "details") return json({ order: await orderView(db, order) });

    if (action === "paid") {
      if (!(isSeller || isAdmin)) return json({ error: "Only the producer can confirm they were paid" }, 403);
      if (order.status !== "pending") return json({ error: "This order is already " + order.status }, 400);
      const { data: excl } = await db.from("order_items").select("product_id, products(status,title)").eq("order_id", order.id).eq("tier", "excl");
      const gone = (excl ?? []).filter((i: any) => i.products && i.products.status !== "live");
      if (gone.length) return json({ error: (gone[0] as any).products.title + " was already sold as an exclusive. Cancel this order and give the buyer their money back." }, 409);
      await finalize(db, order.id, "direct");
      await db.from("orders").update({ marked_paid_by: user.id }).eq("id", order.id);
      const { data: fresh } = await db.from("orders").select("*").eq("id", order.id).single();
      return json({ order: await orderView(db, fresh) });
    }

    if (action === "cancel") {
      if (order.status !== "pending") return json({ error: "Only unpaid orders can be cancelled" }, 400);
      await db.from("orders").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("id", order.id).eq("status", "pending");
      await db.from("jobs").update({ status: "cancelled" }).eq("order_id", order.id).eq("status", "awaiting_payment");
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
