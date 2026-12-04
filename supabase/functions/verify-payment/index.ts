// The checkout polls this while the buyer approves the prompt, and calls it when they return from the card page.
// It asks Relworx directly before unlocking anything.
import { admin, caller, cors, json, settle } from "../_shared/store.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await caller(req);
    if (!user) return json({ error: "Sign in again to finish" }, 401);
    const { order_id } = await req.json().catch(() => ({}));
    const db = admin();
    const { data: order } = await db.from("orders").select("*").eq("id", order_id).eq("buyer_id", user.id).maybeSingle();
    if (!order) return json({ error: "Order not found" }, 404);
    return json({ status: await settle(db, order) });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
