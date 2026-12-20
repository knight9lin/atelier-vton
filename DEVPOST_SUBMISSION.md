# HackTheFashion Global '26 — Devpost Submission Copy (`AtelierVTON`)

- **Hackathon URL**: https://hackthefashion-global-26.devpost.com/
- **Deadline**: December 31, 2026 (`2027-01-01 06:00 GMT+8` 北京时间)
- **Prize Pool**: $5,000 Cash ($2,500 Winner / $2,000 1st Runner-up / $500 2nd Runner-up) + Swags
- **Pre-Check Reminder**: Before requesting the API key, open https://hackthefashion-global-26.devpost.com/rules in your browser (Cloudflare blocked automated fetch) and confirm AI-assisted coding and Mainland China eligibility are permitted.
- **Project Name**: `AtelierVTON`
- **Tagline (<= 60 chars)**: `Consent-first Clothsy AI try-on studio & fit advisor.`
- **Live Demo URL**: `https://knight9lin.github.io/atelier-vton/`
- **GitHub Repo URL**: `https://github.com/knight9lin/atelier-vton`
- **Built With Tags**: `clothsy-ai`, `fabricvton`, `cloudflare-workers`, `javascript`, `nodejs`, `html5`, `css3`, `fashion-tech`

---

## Quick Setup Before Submitting (Takes 5 Minutes)
1. Open https://hackthefashion-global-26.devpost.com/rules in your own browser to confirm AI & region rules, then register on [HackTheFashion Global '26](https://hackthefashion-global-26.devpost.com/).
2. Request your **100 free Clothsy AI hackathon try-on credits** via the official form: https://forms.gle/2vWGy3oZnfDJRQwv8
3. Test live locally: set `$env:CLOTHSY_API_KEY="clothsy_live_..."` and run `node f:\恰大米\usd-100-sprint\hackthefashion-2026-ateliervton\server.mjs` (or deploy `worker/` free on Cloudflare Workers with `wrangler secret put CLOTHSY_API_KEY`).
4. Record a **1–3 minute** demo video (judges may stop watching at 3:00; public on YouTube [preferred] or Vimeo; no copyrighted background music) explaining Clothsy AI API usage and showing a live virtual try-on + split slider + CO₂/return savings.
5. Make sure your GitHub repo (`https://github.com/knight9lin/atelier-vton`) stays public with its MIT `LICENSE` file.

## Devpost Story (Copy-Paste Ready)

### Inspiration
E-commerce fashion suffers from 30–40% return rates, driving massive reverse-logistics costs and textile carbon waste. Shoppers guess sizes because flat product photos hide silhouette and drape. With FabricVTON's **Clothsy AI Virtual Try-On API**, we wanted to build a luxury-grade, privacy-first try-on studio that any boutique retailer can embed safely without ever exposing API credentials in frontend code.

### What it does
- **Consent-First Fitting Workflow**: Enforces explicit adult consent (`consent: true`) and validates JPEG/PNG uploads against Clothsy's 4 MB limit both on the client and server proxy.
- **Secure Serverless Proxy**: Ships with both a Cloudflare Worker (`worker/index.js`) and local Node proxy (`server.mjs`) implementing Clothsy AI's full asynchronous pipeline (`POST /images` → `POST /tryons` → `GET /tryons/{id}` polling) with zero client-side key exposure.
- **Interactive Before/After Studio & Fit Intelligence**: Lets shoppers drag across before/after try-on looks, read tailored drape/sizing guidance, save capsule wardrobe comparisons, and see estimated return-risk and CO₂ savings per garment.
- **Zero-Key Judge Showcase Mode**: Includes an interactive lookbook mode so reviewers can immediately explore the UI, split slider, and async API telemetry before plugging in a live proxy URL.
