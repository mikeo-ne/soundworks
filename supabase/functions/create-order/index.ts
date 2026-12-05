// Turns the signed-in buyer's bag into an order and starts payment with Relworx.
// MTN / Airtel: a PIN prompt goes straight to the buyer's phone and the store waits for it.
// Card: Relworx opens a secure card page, then sends the buyer back through relworx-return.
import { admin, buildOrder, caller, CARD_MAX, CARD_MIN, cors, finalize, insertOrder, json, MOMO_MAX, MOMO_MIN, rxCardSession, rxConfig, rxRequestMomo } from "../_shared/store.ts";

const MTN = ["076", "077", "078", "079"], AIRTEL = ["070", "074", "075"];
const ugx = (n: number) => "UGX " + n.toLocaleString("en-US");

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
    if (!["mtn", "airtel", "card"].includes(method)) return json({ error: "Pick a payment method" }, 400);
    if (method === "mtn" && !MTN.includes(phone.slice(0, 3))) return json({ error: "That number isn't an MTN line (076, 077, 078, 079)" }, 400);
    if (method === "airtel" && !AIRTEL.includes(phone.slice(0, 3))) return json({ error: "That number isn't an Airtel line (070, 074, 075)" }, 400);
    if (!/^https:\/\//.test(returnUrl)) return json({ error: "Missing return address" }, 400);

    const db = admin();
    const { data: settings } = await db.from("settings").select("*").eq("id", 1).single();
    const test = settings?.payments_mode !== "live";
    if (test) {
      // Test checkout hands out files for free, so only store admins can use it.
      const { data: adm } = await db.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
      if (!adm) return json({ error: "Checkout opens soon: payments aren't switched on yet." }, 503);
    }
    const built = await buildOrder(db, user.id, { name, phone, email }, body?.briefs ?? {});

    if (!test && built.total > 0) {
      if (!rxConfig()) return json({ error: "Mobile money and card payments are not switched on yet. Please try again later." }, 503);
      const [min, max] = method === "card" ? [CARD_MIN, CARD_MAX] : [MOMO_MIN, MOMO_MAX];
      if (built.total < min) return json({ error: "The smallest " + (method === "card" ? "card" : "mobile money") + " payment is " + ugx(min) + "." }, 400);
      if (built.total > max) return json({ error: "This total is over the " + ugx(max) + " limit for one payment. Split your bag into two orders." }, 400);
    }

    const order = await insertOrder(db, user.id, { name, phone, email }, built, method, test);
    await db.from("orders").update({ return_url: returnUrl }).eq("id", order.id);

    if (test || built.total === 0) {
      await finalize(db, order.id, test ? "test" : "free");
      return json({ order_id: order.id, status: "paid", test });
    }

    const what = "Kampala Soundworks: " + built.lines.length + " item" + (built.lines.length > 1 ? "s" : "");
    if (method === "card") {
      const { j } = await rxCardSession(order.tx_ref, built.total, what);
      if (!j?.success || !j?.payment_url) {
        await db.from("orders").update({ status: "failed" }).eq("id", order.id);
        return json({ error: "The card page could not be opened: " + (j?.message ?? "unknown error") }, 502);
      }
      await db.from("orders").update({ payment_link: j.payment_url, provider_ref: j.internal_reference ?? null }).eq("id", order.id);
      return json({ order_id: order.id, status: "pending", link: j.payment_url });
    }

    const { j } = await rxRequestMomo(order.tx_ref, phone, built.total, what);
    if (!j?.success) {
      await db.from("orders").update({ status: "failed" }).eq("id", order.id);
      return json({ error: "We couldn't send the prompt to your phone: " + (j?.message ?? "unknown error") }, 502);
    }
    await db.from("orders").update({ provider_ref: j.internal_reference ?? null }).eq("id", order.id);
    return json({ order_id: order.id, status: "pending", prompt: true, total: built.total });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
