// Secure Cloudflare Worker Proxy for Clothsy AI API (never exposes Bearer key to browser!)
// Deploy: wrangler secret put CLOTHSY_API_KEY && wrangler deploy
import { createCreditGuard } from '../engine/rateLimit.js';

const UPSTREAM = 'https://api.clothsyai.fabricvton.com/api/v1';
const creditGuard = createCreditGuard({ maxPerIpPerHour: 6, dailyBudget: 35 });

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
};

function jsonResp(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS, ...extraHeaders },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') {
      return jsonResp({ ok: true, mode: env.CLOTHSY_API_KEY ? 'live' : 'showcase', upstream: UPSTREAM, budget: creditGuard.status() }, 200);
    }
    if (!env.CLOTHSY_API_KEY) {
      return jsonResp({ error: 'Server CLOTHSY_API_KEY is not configured.', code: 'MISSING_SERVER_KEY' }, 503);
    }
    const authHeader = { Authorization: `Bearer ${env.CLOTHSY_API_KEY}` };

    // 1. POST /api/images -> forwards multipart/raw upload to Clothsy POST /images
    if (request.method === 'POST' && url.pathname === '/api/images') {
      const contentLength = Number(request.headers.get('content-length') || 0);
      if (contentLength > 4 * 1024 * 1024) {
        return jsonResp({ error: 'Image exceeds 4 MB Clothsy limit.', code: 'FILE_TOO_LARGE' }, 413);
      }
      const upstream = await fetch(`${UPSTREAM}/images`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': request.headers.get('content-type') || 'application/octet-stream' },
        body: request.body,
      });
      return new Response(upstream.body, { status: upstream.status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } });
    }

    // 2. POST /api/tryons -> enforces explicit consent: true + official Clothsy person/garment schema + Idempotency-Key
    if (request.method === 'POST' && url.pathname === '/api/tryons') {
      const body = await request.json().catch(() => null);
      if (!body || body.consent !== true) {
        return jsonResp({ error: 'Explicit adult consent (consent: true) is required.', code: 'CONSENT_REQUIRED' }, 400);
      }
      if (!body.person?.imageId && !body.person?.url) {
        return jsonResp({ error: 'person.imageId or person.url is required.', code: 'MISSING_PERSON_IMAGE' }, 400);
      }
      if (!body.garment?.imageId && !body.garment?.url) {
        return jsonResp({ error: 'garment.imageId or garment.url is required.', code: 'MISSING_GARMENT_IMAGE' }, 400);
      }
      const visitorIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'visitor';
      const gate = creditGuard.checkAndConsume(visitorIp);
      if (!gate.ok) {
        return jsonResp({ error: gate.error, code: gate.code, budget: creditGuard.status() }, 429);
      }
      const idemKey = request.headers.get('idempotency-key') || crypto.randomUUID();
      const upstream = await fetch(`${UPSTREAM}/tryons`, {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
        body: JSON.stringify(body),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { 'Content-Type': 'application/json', 'X-RateLimit-Remaining': String(gate.remainingIp), ...CORS_HEADERS },
      });
    }

    // 3. GET /api/tryons/:id -> polls async try-on status
    const match = url.pathname.match(/^\/api\/tryons\/([A-Za-z0-9_-]+)$/);
    if (request.method === 'GET' && match) {
      const upstream = await fetch(`${UPSTREAM}/tryons/${match[1]}`, { headers: authHeader });
      return new Response(upstream.body, { status: upstream.status, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } });
    }

    return jsonResp({ error: 'Route not found', code: 'NOT_FOUND' }, 404);
  },
};
