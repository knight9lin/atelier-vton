import test from 'node:test';
import assert from 'node:assert/strict';
import { validateImageMeta, validateTryOnPayload, buildTryOnPayload, pollTryOnJob } from '../engine/clothsyClient.js';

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
