// Zero-dependency local Node.js server + secure Clothsy AI proxy (set CLOTHSY_API_KEY in env)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCreditGuard } from './engine/rateLimit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3088);
const UPSTREAM = 'https://api.clothsyai.fabricvton.com/api/v1';
const API_KEY = process.env.CLOTHSY_API_KEY || '';
const creditGuard = createCreditGuard({
  maxPerIpPerHour: Number(process.env.MAX_PER_IP_HOUR || 10),
  dailyBudget: Number(process.env.DAILY_CREDIT_CAP || 40),
});

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
};

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...CORS });
  res.end(JSON.stringify(obj));
}

async function readBody(req, limitBytes = 4.5 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const c of req) {
    total += c.length;
    if (total > limitBytes) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/api/')) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      return res.end();
    }
    if (req.method === 'GET' && urlPath === '/api/health') {
      return sendJson(res, 200, { ok: true, mode: API_KEY ? 'live' : 'showcase', upstream: UPSTREAM, budget: creditGuard.status() });
    }
    if (!API_KEY) {
      return sendJson(res, 503, { error: 'CLOTHSY_API_KEY environment variable not set. Running in Showcase Demo Mode.', code: 'MISSING_SERVER_KEY' });
    }
    try {
      if (req.method === 'POST' && urlPath === '/api/tryons') {
        const raw = await readBody(req);
        const body = JSON.parse(raw.toString('utf8'));
        if (body.consent !== true) {
          return sendJson(res, 400, { error: 'Explicit adult consent (consent: true) is required.', code: 'CONSENT_REQUIRED' });
        }
        if ((!body.person?.imageId && !body.person?.url) || (!body.garment?.imageId && !body.garment?.url)) {
          return sendJson(res, 400, { error: 'Both person and garment imageId/url fields are required.', code: 'INVALID_PAYLOAD' });
        }
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').split(',')[0].trim();
        const gate = creditGuard.checkAndConsume(ip);
        if (!gate.ok) {
          return sendJson(res, 429, { error: gate.error, code: gate.code, budget: creditGuard.status() });
        }
        const idemKey = req.headers['idempotency-key'] || crypto.randomUUID();
        const up = await fetch(`${UPSTREAM}/tryons`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': String(idemKey) },
          body: JSON.stringify(body),
        });
        const text = await up.text();
        res.writeHead(up.status, { 'Content-Type': 'application/json', 'X-RateLimit-Remaining': String(gate.remainingIp), ...CORS });
        return res.end(text);
      }

      const pollMatch = urlPath.match(/^\/api\/tryons\/([A-Za-z0-9_-]+)$/);
      if (req.method === 'GET' && pollMatch) {
        const up = await fetch(`${UPSTREAM}/tryons/${pollMatch[1]}`, {
          headers: { Authorization: `Bearer ${API_KEY}` },
        });
        const text = await up.text();
        res.writeHead(up.status, { 'Content-Type': 'application/json', ...CORS });
        return res.end(text);
      }

      if (req.method === 'POST' && urlPath === '/api/images') {
        const raw = await readBody(req, 4 * 1024 * 1024);
        const up = await fetch(`${UPSTREAM}/images`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': req.headers['content-type'] || 'application/octet-stream' },
          body: raw,
        });
        const text = await up.text();
        res.writeHead(up.status, { 'Content-Type': 'application/json', ...CORS });
        return res.end(text);
      }

      return sendJson(res, 404, { error: 'Unknown API route', code: 'NOT_FOUND' });
    } catch (e) {
      return sendJson(res, e.message === 'PAYLOAD_TOO_LARGE' ? 413 : 500, { error: e.message, code: 'PROXY_ERROR' });
    }
  }

  const filePath = path.join(__dirname, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`AtelierVTON server listening on http://127.0.0.1:${PORT} (Live Clothsy key configured: ${Boolean(API_KEY)})`);
});
