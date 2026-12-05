// Big buyer files (MP3, WAV, stems, kit ZIPs) live in a private Cloudflare R2 bucket.
// The browser never sees the R2 keys: this function hands out short-lived signed links,
// after checking who is asking. Paths are <producer id>/<product id>/<group>/<file>, same as before.
import { AwsClient } from "npm:aws4fetch@1.0.20";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const GROUPS = ["mp3", "wav", "stems", "kit"];
function r2() {
  const account = Deno.env.get("R2_ACCOUNT_ID"), key = Deno.env.get("R2_ACCESS_KEY_ID"), secret = Deno.env.get("R2_SECRET_ACCESS_KEY"), bucket = Deno.env.get("R2_BUCKET");
  if (!account || !key || !secret || !bucket) return null;
  return { client: new AwsClient({ accessKeyId: key, secretAccessKey: secret, service: "s3", region: "auto" }), base: `https://${account}.r2.cloudflarestorage.com/${bucket}/` };
}
const enc = (path: string) => path.split("/").map(encodeURIComponent).join("/");
async function signed(c: NonNullable<ReturnType<typeof r2>>, method: string, path: string, seconds: number, extra: Record<string, string> = {}) {
  const u = new URL(c.base + enc(path));
  u.searchParams.set("X-Amz-Expires", String(seconds));
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  const req = await c.client.sign(new Request(u, { method }), { aws: { signQuery: true } });
  return req.url;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const c = r2();
    if (body.action === "status") return json({ enabled: !!c, max: c ? 4_900 * 1048576 : 50 * 1048576 });
    if (!c) return json({ error: "Big-file storage is not switched on yet" }, 400);

    const auth = req.headers.get("Authorization") ?? "";
    const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: { user: me } } = await user.auth.getUser();
    if (!me) return json({ error: "Sign in first" }, 401);
    const own = (p: string) => typeof p === "string" && p.split("/")[0] === me.id && p.split("/").length >= 4 && GROUPS.includes(p.split("/")[2]) && !p.includes("..");

    if (body.action === "upload") {
      const { data: prof } = await user.from("profiles").select("role").eq("id", me.id).maybeSingle();
      if (prof?.role !== "producer") return json({ error: "Only producers can upload" }, 403);
      if (!own(body.path)) return json({ error: "Bad file path" }, 400);
      return json({ url: await signed(c, "PUT", body.path, 3600) });
    }
    if (body.action === "download") {
      const p = String(body.path ?? "");
      let ok = own(p);
      if (!ok) { const { data } = await user.rpc("can_download", { p }); ok = data === true; }
      if (!ok) { const { data } = await user.rpc("is_admin"); ok = data === true; }
      if (!ok) return json({ error: "Your licence doesn't include this file" }, 403);
      const name = String(body.name || p.split("/").pop()).replace(/["\\\r\n]/g, "");
      return json({ url: await signed(c, "GET", p, 600, { "response-content-disposition": `attachment; filename="${name}"` }) });
    }
    if (body.action === "delete") {
      const paths: string[] = (Array.isArray(body.paths) ? body.paths : []).filter(own).slice(0, 200);
      for (const p of paths) await fetch(await signed(c, "DELETE", p, 300), { method: "DELETE" });
      return json({ deleted: paths.length });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
