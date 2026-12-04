// Turns the signed-in buyer's bag into an order and starts payment.
import { admin, buildOrder, caller, cors, finalize, insertOrder, json } from "../_shared/store.ts";

const METHODS: Record<string, string> = { mtn: "mobilemoneyuganda", airtel: "mobilemoneyuganda", card: "card", bank: "banktransfer" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Sign in to check out" }, 401);
    const body = await req.json().catch(() => ({}));
    const name = String(body?.buyer?.name ?? "").trim().slice(0, 60);
    const phone = String(body?.buyer?.phone ?? "").replace(/\D/g, "").replace(/^256/, "0");
    const email = String(body?.buyer?.email || user.email || "").trim();
    const method = String(body?.method ?? "mtn");
    const returnUrl = String(body?.return_url ?? "");
    if (name.length < 2) return json({ error: "Enter your name" }, 400);
    if (!/^07\d{8}$/.test(phone)) return json({ error: "Enter a Ugandan mobile number like 0772 123 456" }, 400);
    if (!METHODS[method]) return json({ error: "Pick a payment method" }, 400);
    if (!/^https:\/\//.test(returnUrl)) return json({ error: "Missing return address" }, 400);

    const db = admin();
    const { data: settings } = await db.from("settings").select("*").eq("id", 1).single();
    const test = settings?.payments_mode !== "live";
    const built = await buildOrder(db, user.id, { name, phone, email }, body?.briefs ?? {});
    const order = await insertOrder(db, user.id, { name, phone, email }, built, method, test);

    if (test || built.total === 0) {
      await finalize(db, order.id, test ? "test" : "free");
      return json({ order_id: order.id, status: "paid", test });
    }

    const key = Deno.env.get("FLW_SECRET_KEY");
    if (!key) {
      await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
      return json({ error: "Card and mobile money payments are not switched on yet. Please try again later." }, 503);
    }
    const r = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: order.tx_ref, amount: built.total, currency: "UGX",
        redirect_url: returnUrl + (returnUrl.includes("?") ? "&" : "?") + "order=" + order.id,
        payment_options: METHODS[method],
        customer: { email: email || user.email, phonenumber: phone, name },
        customizations: { title: "Kampala Soundworks", description: built.lines.length + " item" + (built.lines.length > 1 ? "s" : "") },
        meta: { order_id: order.id },
      }),
    });
    const j = await r.json();
    if (j?.status !== "success" || !j?.data?.link) {
      await db.from("orders").update({ status: "failed" }).eq("id", order.id);
      return json({ error: "The payment page could not be opened: " + (j?.message ?? "unknown error") }, 502);
    }
    await db.from("orders").update({ payment_link: j.data.link }).eq("id", order.id);
    return json({ order_id: order.id, status: "pending", link: j.data.link });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
