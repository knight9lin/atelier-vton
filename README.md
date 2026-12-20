# AtelierVTON — Consent-First Virtual Try-On & Fit Intelligence Studio

**Built for [HackTheFashion Global '26](https://hackthefashion-global-26.devpost.com/) (FabricVTON / Clothsy AI)**  
**Live Demo:** https://knight9lin.github.io/atelier-vton/

## Problem
Online fashion retailers lose billions annually to 30–40% return rates ("bracketing" multiple sizes and returning items whose drape or silhouette does not match expectations). Virtual try-on bridges that gap—but only if deployed with **strict user consent**, **zero client-side API key exposure**, and **clear fit decision tools**.

## Architecture (Official Clothsy AI API v1)
```
Browser (AtelierVTON UI)
   │  JPEG/PNG <= 4MB + explicit consent: true
   ▼
Secure Serverless Proxy (worker/index.js OR server.mjs)
   │  Injects Authorization: Bearer <CLOTHSY_API_KEY> (server-side only!)
   ▼
Clothsy AI API (https://api.clothsyai.fabricvton.com/api/v1)
   ├── POST /images       -> 201 { id: "img_..." }
   ├── POST /tryons       -> 202 { id: "tryon_...", status: "pending" }
   └── GET  /tryons/{id}  -> 200 { status: "success", resultUrl: "https://..." }
```

## Key Features
- **Zero-Exposure Proxy (`worker/index.js` & `server.mjs`)**: Keeps `CLOTHSY_API_KEY` strictly in server environment secrets; validates `consent === true`, JPEG/PNG MIME types, and the 4 MB upload limit before forwarding.
- **Interactive Before/After Split Comparison**: Drag to compare base outfit vs virtual try-on output, inspect garment drape & sizing advice, and quantify per-order return-risk & CO₂ savings.
- **Dual Mode (Live Clothsy API + Zero-Key Judge Showcase)**: Works out-of-the-box in Showcase Mode for instant judge evaluation, and switches seamlessly to live FabricVTON API generation when pointing to your local Node server or deployed Cloudflare Worker.

## Run Locally & Verify Tests
```bash
# Run automated validation, consent-gate, and async poller tests
node --test tests/clothsy.test.mjs

# Run live with your free Clothsy AI hackathon API key
CLOTHSY_API_KEY=clothsy_live_xxx node server.mjs
# Open http://127.0.0.1:3088 and enter http://127.0.0.1:3088 in Proxy Base URL
```
