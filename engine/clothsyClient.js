// Clothsy AI Virtual Try-On Client + Validation + Demo Mode Adapter
export const CLOTHSY_LIMITS = {
  maxBytes: 4 * 1024 * 1024, // 4 MB official Clothsy AI limit
  allowedTypes: ['image/jpeg', 'image/png'],
  pollIntervalMs: 2500,
  maxPollAttempts: 24,
};

export function validateImageMeta({ type, sizeBytes }) {
  if (!CLOTHSY_LIMITS.allowedTypes.includes(type)) {
    return { ok: false, code: 'INVALID_MIME', error: 'Only JPEG and PNG images are supported by Clothsy AI.' };
  }
  if (typeof sizeBytes !== 'number' || sizeBytes <= 0 || sizeBytes > CLOTHSY_LIMITS.maxBytes) {
    return { ok: false, code: 'FILE_TOO_LARGE', error: 'Image must be between 1 byte and 4 MB.' };
  }
  return { ok: true };
}

export function validateTryOnPayload(payload) {
  if (!payload || payload.consent !== true) {
    return { ok: false, code: 'CONSENT_REQUIRED', error: 'Explicit adult participant consent (consent: true) is required before virtual try-on.' };
  }
  const hasPerson = Boolean(payload.person && (payload.person.imageId || payload.person.url));
  const hasGarment = Boolean(payload.garment && (payload.garment.imageId || payload.garment.url));
  if (!hasPerson) {
    return { ok: false, code: 'MISSING_PERSON_IMAGE', error: 'payload.person.imageId or payload.person.url is required.' };
  }
  if (!hasGarment) {
    return { ok: false, code: 'MISSING_GARMENT_IMAGE', error: 'payload.garment.imageId or payload.garment.url is required.' };
  }
  return { ok: true };
}

export function buildTryOnPayload({ personImageId, personUrl, garmentImageId, garmentUrl, title, consent }) {
  return {
    person: personImageId ? { imageId: personImageId } : { url: personUrl },
    garment: garmentImageId ? { imageId: garmentImageId } : { url: garmentUrl },
    ...(title ? { title } : {}),
    consent: Boolean(consent),
  };
}

export async function pollTryOnJob(fetchJobFn, jobId, { intervalMs = CLOTHSY_LIMITS.pollIntervalMs, maxAttempts = CLOTHSY_LIMITS.maxPollAttempts, onTick } = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetchJobFn(jobId);
    if (onTick) onTick({ attempt, ...res });
    if (res.status === 'success' && res.resultUrl) {
      return { ok: true, attempts: attempt, ...res };
    }
    if (res.status === 'failed' || res.error) {
      return { ok: false, attempts: attempt, error: res.error || 'Try-on job failed', code: res.code || 'JOB_FAILED' };
    }
    if (intervalMs > 0) {
      await new Promise(r => setTimeout(r, intervalMs));
    }
  }
  return { ok: false, attempts: maxAttempts, error: 'Try-on polling timed out', code: 'POLL_TIMEOUT' };
}

// Curated fashion lookbook presets for zero-key judge preview + sustainability return-reduction estimator
export const LOOKBOOK_GARMENTS = [
  {
    id: 'camel-trench',
    name: 'Architectural Wool-Blend Trench',
    brand: 'Atelier Capsule 01',
    category: 'outerwear',
    priceUsd: 240,
    colorHex: '#b89162',
    accentHex: '#6b4f2d',
    drapeScore: 96,
    fitAdvice: 'Relaxed shoulder cut; pairs cleanly over fitted knits or monochrome base layers. True to size.',
    returnRiskBeforePct: 38,
    returnRiskAfterPct: 24,
    co2SavedKg: 2.9,
  },
  {
    id: 'emerald-slip',
    name: 'Bias-Cut Silk Midi Dress',
    brand: 'Atelier Capsule 02',
    category: 'dress',
    priceUsd: 195,
    colorHex: '#0f766e',
    accentHex: '#064e3b',
    drapeScore: 94,
    fitAdvice: 'Fluid bias cut adapts naturally across waist/hip ratios; size up if between sizes for extra drape.',
    returnRiskBeforePct: 44,
    returnRiskAfterPct: 28,
    co2SavedKg: 3.4,
  },
  {
    id: 'obsidian-blazer',
    name: 'Double-Breasted Sculpted Blazer',
    brand: 'Atelier Capsule 03',
    category: 'upper_body',
    priceUsd: 215,
    colorHex: '#1f2937',
    accentHex: '#0f172a',
    drapeScore: 97,
    fitAdvice: 'Sharp padded shoulder line; visually balances wide-leg trousers or tailored denim.',
    returnRiskBeforePct: 35,
    returnRiskAfterPct: 22,
    co2SavedKg: 2.6,
  },
  {
    id: 'tech-shell',
    name: '3-Layer Matte Alpine Tech Shell',
    brand: 'Atelier Capsule 04',
    category: 'outerwear',
    priceUsd: 280,
    colorHex: '#334155',
    accentHex: '#0ea5e9',
    drapeScore: 93,
    fitAdvice: 'Articulated sleeves engineered for layering; keep regular size for hoodie clearance underneath.',
    returnRiskBeforePct: 31,
    returnRiskAfterPct: 19,
    co2SavedKg: 2.4,
  },
];
