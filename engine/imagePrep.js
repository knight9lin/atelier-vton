// Client-side Clothsy AI image pre-check, aspect-ratio advisor, auto-compression math & retailer ROI calculator
export const TARGET_MAX_EDGE = 1536;
export const AUTO_COMPRESS_THRESHOLD = Math.floor(3.6 * 1024 * 1024);

export function computeTargetDimensions({ width, height, maxEdge = TARGET_MAX_EDGE }) {
  if (!width || !height || width <= 0 || height <= 0) {
    return { width: 0, height: 0, scaled: false, ratio: 0, framingNote: 'Invalid image dimensions.' };
  }
  const ratio = Number((width / height).toFixed(2));
  let framingNote = 'Balanced portrait/garment framing.';
  if (width < 256 || height < 256) {
    framingNote = 'Low resolution (<256px) — Clothsy drape detail works best at >= 512px.';
  } else if (ratio > 1.8 || ratio < 0.35) {
    framingNote = 'Extreme aspect ratio — centered 3:4 or 4:5 portraits produce cleanest try-on alignment.';
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height, scaled: false, ratio, framingNote };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scaled: true,
    ratio,
    framingNote,
  };
}

export function computeRetailerRoi({ monthlyOrders = 500, avgOrderUsd = 140, baselineReturnPct = 36, relativeReductionPct = 35, logisticsCostUsd = 14, co2PerReturnKg = 2.9 } = {}) {
  const orders = Math.max(1, Number(monthlyOrders) || 500);
  const baselineReturns = orders * (baselineReturnPct / 100);
  const avoidedReturnsMonthly = Math.round(baselineReturns * (relativeReductionPct / 100));
  const monthlyLogisticsSavedUsd = Math.round(avoidedReturnsMonthly * logisticsCostUsd);
  const monthlyRevenueRetainedUsd = Math.round(avoidedReturnsMonthly * avgOrderUsd * 0.45);
  const annualImpactUsd = (monthlyLogisticsSavedUsd + monthlyRevenueRetainedUsd) * 12;
  const annualCo2SavedKg = Math.round(avoidedReturnsMonthly * co2PerReturnKg * 12);
  return {
    avoidedReturnsMonthly,
    monthlyLogisticsSavedUsd,
    monthlyRevenueRetainedUsd,
    annualImpactUsd,
    annualCo2SavedKg,
  };
}

export async function prepareImageForClothsy(file) {
  if (!file || typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return { file, compressed: false, note: 'Original file retained.' };
  }
  const isAccepted = file.type === 'image/jpeg' || file.type === 'image/png';
  if (isAccepted && file.size <= AUTO_COMPRESS_THRESHOLD) {
    try {
      const bmp = await createImageBitmap(file);
      const dims = computeTargetDimensions({ width: bmp.width, height: bmp.height });
      bmp.close();
      return { file, compressed: false, width: dims.width, height: dims.height, note: dims.framingNote };
    } catch {
      return { file, compressed: false, note: 'Valid JPEG/PNG <= 4MB.' };
    }
  }
  // Auto-resize & re-encode large phone photos or WebP into <= 3.6 MB JPEG for Clothsy API
  const bmp = await createImageBitmap(file);
  const dims = computeTargetDimensions({ width: bmp.width, height: bmp.height });
  const canvas = document.createElement('canvas');
  canvas.width = dims.width || bmp.width;
  canvas.height = dims.height || bmp.height;
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
  const outName = file.name.replace(/\.[^.]+$/, '') + '_clothsy.jpg';
  const optimized = new File([blob], outName, { type: 'image/jpeg' });
  return {
    file: optimized,
    compressed: true,
    width: canvas.width,
    height: canvas.height,
    note: `Auto-optimized to ${(optimized.size / 1024).toFixed(0)} KB JPEG (${canvas.width}×${canvas.height}). ${dims.framingNote}`,
  };
}
