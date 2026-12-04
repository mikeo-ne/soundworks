# Kampala Soundworks

A beat store for Kampala producers and artists.

- **Producers** sign up, upload beats (preview, untagged MP3, WAV, stems) and kits or sound packs, price each licence, run package deals, accept offers, take mixing / mastering / remake jobs and request MoMo or Airtel payouts.
- **Artists** browse the 3D crate and shelf, preview, keep a bag that follows them across devices, check out with MTN MoMo, Airtel Money, card or bank (Flutterwave), then download their files and licence documents from My library.

## Stack
- React + Vite + Tailwind, Three.js crate (lazy-loaded)
- Supabase: Postgres with row-level security, Auth, Storage, Edge Functions (`create-order`, `verify-payment`, `flw-webhook`)
- Flutterwave hosted checkout for payments

## Run locally
```
npm install
npm run dev
```
Environment (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public values).

## Going live with payments
1. Create a Flutterwave business account and get the secret key.
2. In Supabase → Edge Functions → Secrets, add `FLW_SECRET_KEY` and `FLW_WEBHOOK_HASH`.
3. In Flutterwave → Settings → Webhooks, set the URL to `https://sdltppipahxswuxfxfoa.supabase.co/functions/v1/flw-webhook` and the same secret hash.
4. In the site's Store admin page, switch Payments from Test to Live.

Live site: https://kampala-soundworks.vercel.app (every push to main deploys automatically).
