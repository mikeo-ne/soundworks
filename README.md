# Kampala Soundworks

Where Ugandan producers get found for their beats and studio services.

- **Producers** sign up with how buyers pay them (MTN MoMo or Airtel Money number and registered name, and/or bank details) plus their WhatsApp and email, upload beats (preview, untagged MP3, WAV, stems) and kits or sound packs, price each licence, run package deals, accept offers and take mixing / mastering / remake jobs.
- **Artists** browse the 3D crate and shelf, preview, keep a bag that follows them across devices, and place an order. They then pay the producer directly and send the proof on WhatsApp or email; the producer marks the order paid and the files, licence documents and studio job unlock in My library.

## How orders work (direct to producer)

Online payments are off for now (Relworx sign-ups are closed and Pesapal needs a registered business), so the store runs on direct payments:

1. The buyer's bag becomes one order per producer (`direct-order` function, action `place`), with prices read from the database. Studio jobs go to the producer the buyer picks, or the one with the fewest open jobs.
2. The buyer sees each producer's MoMo / bank details with the amount and order reference, plus WhatsApp, email and call buttons with the order already written out. The details stay in My library → Orders.
3. The producer checks the money arrived and taps **Mark as paid** in Dashboard → Orders (action `paid`). That runs the same hand-over as before: licence numbers, upgrades, exclusives marked sold, studio job assigned. Unpaid orders can be cancelled by either side (action `cancel`).
4. Producers can't upload until they've saved payment details, and the store refuses orders for a producer without them (`profiles.pay_ready`, kept in sync from `accounts` by a trigger).

Payment details are private (`accounts`, own row only) and only reach a buyer who placed an order with that producer. WhatsApp and email reach any signed-in visitor through `producer_contact()`. The store takes no fee on direct orders, and they never count toward store payouts.

## Voice tags
Every beat preview gets a voice tag mixed in when the producer publishes (in their browser, then saved as a 128 kbps MP3). The store's universal tag is set in Store admin (a built-in sting is used until one is uploaded); producers can upload their own tag under Dashboard → Profile and choose store tag, their tag, or both, and how often. Buyers' MP3, WAV and stems are never tagged. Older beats can be re-tagged from their untagged MP3 via Edit.

## Stack
- React + Vite + Tailwind, Three.js crate (lazy-loaded)
- Supabase: Postgres with row-level security, Auth, Storage, Edge Functions (`direct-order` for orders today; `create-order`, `verify-payment`, `relworx-webhook`, `relworx-return` kept for when online payments return)

## Run locally
```
npm install
npm run dev
```
Environment (`.env`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public values).

## Later: online payments (Relworx)

The Relworx functions are still in the repo but the bag no longer calls them. Switching back needs the bag's pay step restored as well as the steps below.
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

## Phone apps

**Android (free APK).** `android/` is a Capacitor wrapper that opens the live store, so store changes reach the app without a new APK. GitHub Actions (`.github/workflows/android-apk.yml`) builds a signed APK whenever the wrapper changes, or on demand from Actions → "Android app (APK)" → Run workflow, and publishes it as the latest release:
https://github.com/mikeo-ne/soundworks/releases/latest/download/kampala-soundworks.apk

It needs two repository secrets (Settings → Secrets and variables → Actions): `ANDROID_KEYSTORE_BASE64` (the release keystore, base64) and `ANDROID_KEYSTORE_PASSWORD`. The key alias is `kampala`. Keep the same keystore forever: phones only accept updates signed with the key they first installed. Without the secrets the workflow makes an unpublished test build only.

To change the app icon or splash, replace the PNGs in `assets/` and run `npx @capacitor/assets generate --android`. The Capacitor CLI needs Node 24.

**iPhone (Add to Home Screen).** The site is an installable web app: `public/manifest.webmanifest`, `public/apple-touch-icon.png`, `public/icons/` and a small service worker (`public/sw.js`) that only caches the site's own pages and built files. Phone visitors see a "Get the app" strip with Android download and iPhone steps; it hides once the app is installed.
