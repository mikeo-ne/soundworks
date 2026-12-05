# Kampala Soundworks

A beat store for Kampala producers and artists.

- **Producers** sign up, upload beats (preview, untagged MP3, WAV, stems) and kits or sound packs, price each licence, run package deals, accept offers, take mixing / mastering / remake jobs and request MoMo or Airtel payouts.
- **Artists** browse the 3D crate and shelf, preview, keep a bag that follows them across devices, check out with MTN MoMo or Airtel Money (PIN prompt straight to their phone) or Visa / Mastercard, all through Relworx, then download their files and licence documents from My library.

## Voice tags
Every beat preview gets a voice tag mixed in when the producer publishes (in their browser, then saved as a 128 kbps MP3). The store's universal tag is set in Store admin (a built-in sting is used until one is uploaded); producers can upload their own tag under Dashboard → Profile and choose store tag, their tag, or both, and how often. Buyers' MP3, WAV and stems are never tagged. Older beats can be re-tagged from their untagged MP3 via Edit.

## Stack
- React + Vite + Tailwind, Three.js crate (lazy-loaded)
- Supabase: Postgres with row-level security, Auth, Storage, Edge Functions (`create-order`, `verify-payment`, `relworx-webhook`, `relworx-return`)
- Relworx for payments: mobile money prompts (UGX 500 – 5,000,000) and a Visa/Mastercard page (UGX 2,000 – 5,000,000)

## Run locally
```
npm install
npm run dev
```
Environment (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public values).

## Going live with payments (Relworx)
1. Sign up at https://payments.relworx.com/users/sign_up, create a **business account** and note its **account number**.
2. Generate an **API key** (dashboard → API keys).
3. Open the business account → settings and copy the **webhook key**. Set:
   - Webhook URL: `https://sdltppipahxswuxfxfoa.supabase.co/functions/v1/relworx-webhook` (exactly, no trailing slash)
   - Auto Return URL (card payments): `https://sdltppipahxswuxfxfoa.supabase.co/functions/v1/relworx-return`
4. In Supabase → Edge Functions → Secrets, add `RELWORX_API_KEY`, `RELWORX_ACCOUNT_NO` and `RELWORX_WEBHOOK_KEY`.
5. Do one small real payment (UGX 500 on MoMo) with the store in Live mode, then check the order shows as paid.
6. In the site's Store admin page, switch Payments from Test to Live.

How a payment is confirmed: checkout asks Relworx for the payment's status every few seconds while the buyer approves the prompt; the webhook covers buyers who close the tab. Nothing unlocks until Relworx itself reports the payment as successful for the full amount.

Live site: https://kampalasoundworks.vercel.app (Vercel team MIKE 1NE, project `soundworks`; every push to main deploys automatically).

## Big files on Cloudflare R2

Buyer files (MP3, WAV, stems, kit ZIPs) go to a private Cloudflare R2 bucket once these Supabase Edge Function secrets are set:
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Until then uploads fall back to Supabase Storage (50 MB cap on the free plan).
The `r2-files` function signs short-lived upload/download links; keys never reach the browser. The bucket needs a CORS rule allowing `PUT` from the site's origin.
