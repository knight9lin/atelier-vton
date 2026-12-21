import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImageMeta, validateTryOnPayload, buildTryOnPayload, pollTryOnJob } from '../engine/clothsyClient.js';
import { computeTargetDimensions, computeRetailerRoi } from '../engine/imagePrep.js';
import { createCreditGuard } from '../engine/rateLimit.js';

test('Image validator enforces JPEG/PNG MIME and <= 4 MB Clothsy limit', () => {
  assert.equal(validateImageMeta({ type: 'image/jpeg', sizeBytes: 1024 * 500 }).ok, true);
  assert.equal(validateImageMeta({ type: 'image/png', sizeBytes: 4 * 1024 * 1024 }).ok, true);
  assert.equal(validateImageMeta({ type: 'image/webp', sizeBytes: 1024 }).code, 'INVALID_MIME');
  assert.equal(validateImageMeta({ type: 'image/jpeg', sizeBytes: 5 * 1024 * 1024 }).code, 'FILE_TOO_LARGE');
});

test('Try-on validator strictly enforces official Clothsy nested person/garment schema and consent: true', () => {
  const noConsent = validateTryOnPayload(buildTryOnPayload({
    personImageId: 'img_1',
    garmentUrl: 'https://shop.example/coat.jpg',
    title: 'Wool Trench',
    consent: false,
  }));
  assert.equal(noConsent.ok, false);
  assert.equal(noConsent.code, 'CONSENT_REQUIRED');

  const okPayload = buildTryOnPayload({
    personImageId: 'img_1',
    garmentUrl: 'https://shop.example/coat.jpg',
    title: 'Wool Trench',
    consent: true,
  });
  assert.deepEqual(okPayload, {
    person: { imageId: 'img_1' },
    garment: { url: 'https://shop.example/coat.jpg' },
    title: 'Wool Trench',
    consent: true,
  });
  assert.equal(validateTryOnPayload(okPayload).ok, true);
});

test('Async Clothsy try-on poller transitions pending -> processing -> success cleanly', async () => {
  const responses = [
    { id: 'tryon_99', status: 'pending' },
    { id: 'tryon_99', status: 'processing' },
    { id: 'tryon_99', status: 'success', resultUrl: 'https://cdn.fabricvton.test/out_99.jpg' },
  ];
  let idx = 0;
  const result = await pollTryOnJob(async () => responses[idx++], 'tryon_99', { intervalMs: 0, maxAttempts: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
  assert.equal(result.resultUrl, 'https://cdn.fabricvton.test/out_99.jpg');
});

test('Image optimizer scales large smartphone photos to <=1536px and advises on framing', () => {
  const big = computeTargetDimensions({ width: 3024, height: 4032 });
  assert.equal(big.scaled, true);
  assert.equal(big.height, 1536);
  assert.equal(big.width, 1152);

  const tiny = computeTargetDimensions({ width: 180, height: 220 });
  assert.equal(tiny.scaled, false);
  assert.match(tiny.framingNote, /Low resolution/);
});

test('Retailer ROI calculator quantifies avoided returns, annual savings, and CO2 reduction', () => {
  const roi = computeRetailerRoi({ monthlyOrders: 500, avgOrderUsd: 140, baselineReturnPct: 36, relativeReductionPct: 35 });
  assert.equal(roi.avoidedReturnsMonthly, 63);
  assert.ok(roi.annualImpactUsd > 50000);
  assert.ok(roi.annualCo2SavedKg > 2000);
});

test('Credit guard enforces per-IP hourly limit and shared daily budget cleanly', () => {
  const guard = createCreditGuard({ maxPerIpPerHour: 2, dailyBudget: 3 });
  const t0 = Date.UTC(2026, 11, 21, 10, 0, 0);
  assert.equal(guard.checkAndConsume('1.1.1.1', t0).ok, true);
  assert.equal(guard.checkAndConsume('1.1.1.1', t0 + 1000).ok, true);
  assert.equal(guard.checkAndConsume('1.1.1.1', t0 + 2000).code, 'IP_RATE_LIMITED');
  assert.equal(guard.checkAndConsume('2.2.2.2', t0 + 3000).ok, true);
  assert.equal(guard.checkAndConsume('3.3.3.3', t0 + 4000).code, 'DAILY_BUDGET_REACHED');
});
