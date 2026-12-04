// Card payments: set this exact URL as the Auto Return URL in Relworx.
// Relworx sends the buyer here after the card page; we check the payment and send them back to the store.
import { admin, settle } from "../_shared/store.ts";

const FALLBACK = "https://kampala-soundworks.vercel.app/";

Deno.serve(async (req) => {
  let ref: string | null = new URL(req.url).searchParams.get("customer_reference");
  if (!ref && req.method === "POST") {
    const raw = await req.text();
    try { ref = JSON.parse(raw)?.customer_reference ?? null; } catch { ref = new URLSearchParams(raw).get("customer_reference"); }
  }
  let to = FALLBACK;
  if (ref) {
    const db = admin();
    const { data: order } = await db.from("orders").select("*").eq("tx_ref", ref).maybeSingle();
    if (order) {
      try { await settle(db, order); } catch (e) { console.error(e); }
      const base = /^https:\/\//.test(order.return_url ?? "") ? order.return_url : FALLBACK;
      to = base + (base.includes("?") ? "&" : "?") + "order=" + order.id;
    }
  }
  return new Response(null, { status: 303, headers: { Location: to } });
});
