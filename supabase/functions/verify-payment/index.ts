// Called when the buyer returns from the payment page. Confirms with Flutterwave before unlocking anything.
import { admin, caller, cors, finalize, flwVerifyByRef, json } from "../_shared/store.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Sign in again to finish" }, 401);
    const { order_id } = await req.json().catch(() => ({}));
    const db = admin();
    const { data: order } = await db.from("orders").select("*").eq("id", order_id).eq("buyer_id", user.id).maybeSingle();
    if (!order) return json({ error: "Order not found" }, 404);
    if (order.status !== "pending") return json({ status: order.status });
    const tx = await flwVerifyByRef(order.tx_ref);
    if (tx?.status === "successful" && tx.tx_ref === order.tx_ref && tx.currency === "UGX" && Number(tx.amount) >= order.total) {
      await finalize(db, order.id, String(tx.id));
      return json({ status: "paid" });
    }
    if (tx?.status === "failed") { await db.from("orders").update({ status: "failed" }).eq("id", order.id).eq("status", "pending"); return json({ status: "failed" }); }
    return json({ status: "pending" });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
