// Flutterwave calls this when a payment completes, even if the buyer closes the tab.
import { admin, finalize, flwVerifyByRef } from "../_shared/store.ts";

Deno.serve(async (req) => {
  const hash = Deno.env.get("FLW_WEBHOOK_HASH");
  if (!hash || req.headers.get("verif-hash") !== hash) return new Response("unauthorised", { status: 401 });
  const body = await req.json().catch(() => null);
  const ref = body?.data?.tx_ref ?? body?.txRef;
  if (!ref) return new Response("ok");
  const db = admin();
  const { data: order } = await db.from("orders").select("*").eq("tx_ref", ref).maybeSingle();
  if (!order || order.status !== "pending") return new Response("ok");
  try {
    const tx = await flwVerifyByRef(ref); // never trust the webhook body alone
    if (tx?.status === "successful" && tx.currency === "UGX" && Number(tx.amount) >= order.total) await finalize(db, order.id, String(tx.id));
    else if (tx?.status === "failed") await db.from("orders").update({ status: "failed" }).eq("id", order.id).eq("status", "pending");
  } catch (_) { /* Flutterwave retries */ }
  return new Response("ok");
});
