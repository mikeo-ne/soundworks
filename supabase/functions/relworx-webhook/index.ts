// Relworx posts here when a payment succeeds or fails, even if the buyer closed the tab.
// Register this exact URL (no trailing slash) in Relworx → business account → settings → webhook.
import { admin, rxSignatureOk, settle } from "../_shared/store.ts";

const URL_SELF = "https://sdltppipahxswuxfxfoa.supabase.co/functions/v1/relworx-webhook";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  const raw = await req.text();
  let body: any = null;
  try { body = JSON.parse(raw); } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
  const ref = body?.customer_reference;
  if (!ref) return new Response("ok");
  if (!(await rxSignatureOk(req.headers.get("relworx-signature"), URL_SELF, body))) console.warn("relworx-webhook: signature did not match for", ref);
  const db = admin();
  const { data: order } = await db.from("orders").select("*").eq("tx_ref", ref).maybeSingle();
  // Whatever the body says, the order only changes after Relworx itself confirms it.
  if (order) { try { await settle(db, order); } catch (e) { console.error(e); return new Response("retry", { status: 500 }); } }
  return new Response("ok");
});
