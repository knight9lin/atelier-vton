import { LOOKBOOK_GARMENTS, validateImageMeta, validateTryOnPayload, buildTryOnPayload, pollTryOnJob } from './engine/clothsyClient.js';
import { prepareImageForClothsy, computeRetailerRoi } from './engine/imagePrep.js';

const state = {
  selectedGarmentId: LOOKBOOK_GARMENTS[0].id,
  consentChecked: false,
  personFile: null,
  personPreviewUrl: null,
  garmentFile: null,
  liveResultUrl: null,
  splitPct: 52,
  savedIds: [],
  busy: false,
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function activeGarment() {
  return LOOKBOOK_GARMENTS.find(g => g.id === state.selectedGarmentId) || LOOKBOOK_GARMENTS[0];
}

function buildFashionFigureSvg(garment, isAfter) {
  const coatFill = isAfter ? garment.colorHex : '#d6d1c7';
  const accent = isAfter ? garment.accentHex : '#a8a29e';
  const label = isAfter ? garment.name : 'Neutral Studio Base Tee & Trousers';
  const isDress = isAfter && garment.category === 'dress';

  return `
    <svg viewBox="0 0 460 400" width="100%" height="100%" role="img" aria-label="${esc(label)}">
      <defs>
        <linearGradient id="bg_${isAfter ? 'a' : 'b'}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isAfter ? '#f2ece1' : '#ece9e2'}"/>
          <stop offset="100%" stop-color="${isAfter ? '#e4dac9' : '#dfdbd2'}"/>
        </linearGradient>
      </defs>
      <rect width="460" height="400" fill="url(#bg_${isAfter ? 'a' : 'b'})"/>
      <!-- Architectural studio pedestal & grid accents -->
      <line x1="230" y1="24" x2="230" y2="376" stroke="rgba(20,20,19,0.06)" stroke-dasharray="4 4"/>
      <ellipse cx="230" cy="364" rx="92" ry="12" fill="rgba(20,20,19,0.12)"/>
      <!-- Head & neck -->
      <circle cx="230" cy="76" r="24" fill="#d4b094"/>
      <rect x="222" y="98" width="16" height="18" rx="6" fill="#c79e80"/>
      <!-- Base trousers / legs -->
      <path d="M196 240 L226 240 L222 356 L196 356 Z" fill="#27272a"/>
      <path d="M234 240 L264 240 L264 356 L238 356 Z" fill="#27272a"/>
      <!-- Garment silhouette -->
      ${isDress
        ? `<path d="M188 118 Q230 108 272 118 L286 332 Q230 344 174 332 Z" fill="${coatFill}" stroke="${accent}" stroke-width="2.5"/>
           <path d="M206 116 L230 148 L254 116" fill="none" stroke="${accent}" stroke-width="2"/>`
        : `<path d="M180 120 Q230 106 280 120 L302 220 L276 228 L268 164 L274 ${isAfter && garment.category === 'outerwear' ? 305 : 246} L186 ${isAfter && garment.category === 'outerwear' ? 305 : 246} L192 164 L184 228 L158 220 Z" fill="${coatFill}" stroke="${accent}" stroke-width="2.5"/>
           <path d="M208 114 L230 166 L252 114" fill="none" stroke="${accent}" stroke-width="2.5"/>
           <line x1="230" y1="166" x2="230" y2="${isAfter && garment.category === 'outerwear' ? 305 : 246}" stroke="${accent}" stroke-width="1.8"/>
           ${isAfter ? `<circle cx="220" cy="196" r="3.5" fill="${accent}"/><circle cx="240" cy="196" r="3.5" fill="${accent}"/><circle cx="220" cy="222" r="3.5" fill="${accent}"/><circle cx="240" cy="222" r="3.5" fill="${accent}"/>` : ''}`
      }
      <!-- Clean studio bottom edge (unclipped caption rendered by host container) -->
    </svg>
  `;
}

function logTelemetry(status, line) {
  $('telStatus').textContent = status;
  const el = $('telLog');
  el.textContent = el.textContent === 'Waiting for consent check & garment selection...' ? line : `${el.textContent}\n${line}`;
  el.scrollTop = el.scrollHeight;
}

function renderGarments() {
  $('garmentGrid').innerHTML = LOOKBOOK_GARMENTS.map(g => `
    <button class="g-card ${g.id === state.selectedGarmentId ? 'active' : ''}" data-gid="${g.id}" type="button">
      <div class="g-top">
        <span class="swatch" style="background:${g.colorHex}"></span>
        <span class="g-name">${esc(g.name)}</span>
      </div>
      <div class="g-meta">${esc(g.category)} · $${g.priceUsd} · Drape ${g.drapeScore}%</div>
    </button>
  `).join('');

  $('garmentGrid').querySelectorAll('.g-card').forEach(btn => {
    btn.addEventListener('click', () => {
      state.selectedGarmentId = btn.dataset.gid;
      state.liveResultUrl = null;
      renderStudio();
    });
  });
}

function updateSplit(pct) {
  state.splitPct = pct;
  $('layerAfter').style.clipPath = `inset(0 0 0 ${pct}%)`;
  $('splitDivider').style.left = `${pct}%`;
}

function renderStudio() {
  const g = activeGarment();
  renderGarments();
  $('activeGarmentTitle').textContent = `${g.name} ($${g.priceUsd})`;
  $('compareCaption').textContent = `Before: Neutral Studio Base · After: ${g.name}`;
  $('impReturn').textContent = `-${g.returnRiskBeforePct - g.returnRiskAfterPct}%`;
  $('impCo2').textContent = `${g.co2SavedKg.toFixed(1)} kg`;
  $('impSaved').textContent = String(state.savedIds.length);
  $('wardrobeCount').textContent = String(state.savedIds.length);

  if (state.personPreviewUrl) {
    $('layerBefore').innerHTML = `<img src="${state.personPreviewUrl}" alt="Shopper portrait" style="width:100%;height:100%;object-fit:contain;background:#ece7de;">`;
  } else {
    $('layerBefore').innerHTML = buildFashionFigureSvg(g, false);
  }

  if (state.liveResultUrl) {
    $('layerAfter').innerHTML = `<img src="${state.liveResultUrl}" alt="Clothsy AI Try-On Result" style="width:100%;height:100%;object-fit:contain;background:#e8e1d5;">`;
  } else {
    $('layerAfter').innerHTML = buildFashionFigureSvg(g, true);
  }

  updateSplit(state.splitPct);

  $('fitGrid').innerHTML = `
    <div class="fit-card">
      <div class="fk">Clothsy Drape Confidence</div>
      <div class="fv">${g.drapeScore}% Match</div>
      <div class="fn">${esc(g.fitAdvice)}</div>
    </div>
    <div class="fit-card">
      <div class="fk">Estimated Return Risk</div>
      <div class="fv">${g.returnRiskBeforePct}% → <span style="color:var(--emerald)">${g.returnRiskAfterPct}%</span></div>
      <div class="fn">Pre-purchase proportion clarity reduces bracketing &amp; size-exchange shipping.</div>
    </div>
    <div class="fit-card">
      <div class="fk">Carbon Saved per Kept Order</div>
      <div class="fv" style="color:var(--emerald)">${g.co2SavedKg.toFixed(1)} kg CO₂e</div>
      <div class="fn">Avoids reverse-logistics parcel return + warehouse repackaging waste.</div>
    </div>
  `;

  const wEl = $('wardrobeList');
  if (!state.savedIds.length) {
    wEl.innerHTML = '<span class="hint">Click "Save to Wardrobe" to compare multiple virtual try-on looks side-by-side.</span>';
  } else {
    wEl.innerHTML = state.savedIds.map(id => {
      const item = LOOKBOOK_GARMENTS.find(x => x.id === id);
      return `<span class="w-chip"><span class="swatch" style="background:${item.colorHex}"></span>${esc(item.name)} ($${item.priceUsd})</span>`;
    }).join('');
  }

  const proxyUrl = $('proxyEndpoint').value.trim();
  $('modePill').textContent = proxyUrl ? `Live Proxy: ${proxyUrl}` : 'Showcase Mode (Zero Key Needed)';
  $('runTryOnBtn').disabled = !state.consentChecked || state.busy;
}

async function uploadImageToProxy(proxyBase, file) {
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch(`${proxyBase}/api/images`, { method: 'POST', body: form });
  const data = await res.json();
  if (!res.ok || !data.id) throw new Error(data.error || `Image upload HTTP ${res.status}`);
  return data.id;
}

async function runTryOn() {
  const g = activeGarment();
  const proxyBase = $('proxyEndpoint').value.trim().replace(/\/+$/, '');
  const garmentUrlInput = $('garmentUrlInput')?.value.trim();

  if (!state.consentChecked) {
    logTelemetry('ERROR', '[CONSENT_REQUIRED] Explicit adult consent (consent: true) is required.');
    return;
  }

  state.busy = true;
  renderStudio();
  $('telLog').textContent = '';

  try {
    if (!proxyBase) {
      const demoPayload = buildTryOnPayload({
        personImageId: 'img_shopper_demo01',
        garmentUrl: garmentUrlInput || `https://ateliervton.demo/garments/${g.id}.jpg`,
        title: g.name,
        consent: state.consentChecked,
      });
      const check = validateTryOnPayload(demoPayload);
      if (!check.ok) throw new Error(`[${check.code}] ${check.error}`);
      logTelemetry('UPLOADING', 'POST /api/images -> HTTP 201 { "id": "img_shopper_demo01" }');
      await new Promise(r => setTimeout(r, 320));
      logTelemetry('PENDING', `POST /api/tryons (Idempotency-Key, consent: true, title: "${g.name}") -> HTTP 202 { "id": "tryon_demo88", "status": "pending" }`);
      await new Promise(r => setTimeout(r, 420));
      logTelemetry('POLLING', 'GET /api/tryons/tryon_demo88 (tick 1) -> { "status": "processing" }');
      await new Promise(r => setTimeout(r, 420));
      logTelemetry('SUCCESS', 'GET /api/tryons/tryon_demo88 (tick 2) -> { "status": "success", "resultUrl": "showcase://rendered" }');
      updateSplit(30);
      $('splitRange').value = '30';
    } else {
      let personImageId = null;
      if (state.personFile) {
        logTelemetry('UPLOADING', `POST ${proxyBase}/api/images (${state.personFile.name})...`);
        personImageId = await uploadImageToProxy(proxyBase, state.personFile);
        logTelemetry('UPLOADED', `HTTP 201 -> person.imageId = ${personImageId}`);
      } else {
        throw new Error('Please upload a shopper portrait (JPEG/PNG <= 4MB) when using Live Proxy Mode.');
      }

      let garmentImageId = null;
      if (state.garmentFile) {
        logTelemetry('UPLOADING', `POST ${proxyBase}/api/images (${state.garmentFile.name})...`);
        garmentImageId = await uploadImageToProxy(proxyBase, state.garmentFile);
        logTelemetry('UPLOADED', `HTTP 201 -> garment.imageId = ${garmentImageId}`);
      } else if (!garmentUrlInput) {
        throw new Error('Upload a garment photo or enter a public HTTPS garment image URL for Live Proxy Mode.');
      }

      const livePayload = buildTryOnPayload({
        personImageId,
        garmentImageId,
        garmentUrl: garmentImageId ? undefined : garmentUrlInput,
        title: g.name,
        consent: state.consentChecked,
      });
      const check = validateTryOnPayload(livePayload);
      if (!check.ok) throw new Error(`[${check.code}] ${check.error}`);

      const idemKey = crypto.randomUUID ? crypto.randomUUID() : `idem_${Date.now()}`;
      logTelemetry('PENDING', `POST ${proxyBase}/api/tryons (Idempotency-Key: ${idemKey.slice(0, 8)}..., consent: true)...`);
      const createRes = await fetch(`${proxyBase}/api/tryons`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
        body: JSON.stringify(livePayload),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error || `HTTP ${createRes.status}`);
      logTelemetry('PENDING', `HTTP ${createRes.status} -> job ${created.id} (${created.status})`);

      const polled = await pollTryOnJob(
        async (id) => (await fetch(`${proxyBase}/api/tryons/${id}`)).json(),
        created.id,
        {
          onTick: ({ attempt, status }) => logTelemetry('POLLING', `GET /api/tryons/${created.id} (tick ${attempt}) -> ${status}`),
        },
      );
      if (!polled.ok) throw new Error(polled.error);
      state.liveResultUrl = polled.resultUrl;
      logTelemetry('SUCCESS', `Rendered resultUrl received in ${polled.attempts} polls.`);
    }
  } catch (e) {
    logTelemetry('FAILED', `Error: ${e.message}`);
  } finally {
    state.busy = false;
    renderStudio();
  }
}

$('personFile').addEventListener('change', async (e) => {
  const rawFile = e.target.files?.[0];
  if (!rawFile) return;
  const st = $('personStatus');
  st.classList.remove('err');
  st.textContent = 'Checking framing & Clothsy 4 MB budget...';
  const prep = await prepareImageForClothsy(rawFile);
  const v = validateImageMeta({ type: prep.file.type, sizeBytes: prep.file.size });
  if (!v.ok) {
    st.textContent = v.error;
    st.classList.add('err');
    state.personFile = null;
    return;
  }
  st.textContent = `Ready: ${prep.file.name} (${(prep.file.size / 1024).toFixed(0)} KB) · ${prep.note}`;
  state.personFile = prep.file;
  if (state.personPreviewUrl) URL.revokeObjectURL(state.personPreviewUrl);
  state.personPreviewUrl = URL.createObjectURL(prep.file);
  renderStudio();
});

$('garmentFile')?.addEventListener('change', async (e) => {
  const rawFile = e.target.files?.[0];
  if (!rawFile) return;
  const st = $('garmentStatus');
  st.classList.remove('err');
  const prep = await prepareImageForClothsy(rawFile);
  const v = validateImageMeta({ type: prep.file.type, sizeBytes: prep.file.size });
  if (!v.ok) {
    st.textContent = v.error;
    st.classList.add('err');
    state.garmentFile = null;
    return;
  }
  state.garmentFile = prep.file;
  st.textContent = `Garment file ready: ${prep.file.name} (${(prep.file.size / 1024).toFixed(0)} KB)`;
});

function renderEmbedModal() {
  const orders = Number($('roiOrders').value) || 500;
  const aov = Number($('roiAov').value) || 140;
  const roi = computeRetailerRoi({ monthlyOrders: orders, avgOrderUsd: aov });
  $('roiGrid').innerHTML = `
    <div class="roi-card"><strong>${roi.avoidedReturnsMonthly}/mo</strong><span>Returns Avoided</span></div>
    <div class="roi-card"><strong>$${roi.annualImpactUsd.toLocaleString()}</strong><span>Est. Annual Savings</span></div>
    <div class="roi-card"><strong>${roi.annualCo2SavedKg.toLocaleString()} kg</strong><span>Annual CO₂ Avoided</span></div>
  `;
  const proxyBase = $('proxyEndpoint').value.trim() || 'https://your-atelier-proxy.workers.dev';
  $('embedCodeBox').value = `<iframe\n  src="https://knight9lin.github.io/atelier-vton/?embed=1&proxy=${encodeURIComponent(proxyBase)}"\n  title="AtelierVTON Virtual Fitting Room"\n  style="width:100%;height:780px;border:1px solid #e1dbd0;border-radius:16px;"\n  loading="lazy"\n></iframe>`;
}

$('embedModalBtn')?.addEventListener('click', () => { renderEmbedModal(); $('embedModal').showModal(); });
$('closeEmbedBtn')?.addEventListener('click', () => $('embedModal').close());
$('roiOrders')?.addEventListener('input', renderEmbedModal);
$('roiAov')?.addEventListener('input', renderEmbedModal);
$('copyEmbedBtn')?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('embedCodeBox').value);
    $('copyEmbedBtn').textContent = 'Copied ✓';
    setTimeout(() => { $('copyEmbedBtn').textContent = 'Copy Embed Snippet'; }, 1500);
  } catch {}
});

$('consentCheck').addEventListener('change', (e) => {
  state.consentChecked = e.target.checked;
  renderStudio();
});

$('proxyEndpoint').addEventListener('input', renderStudio);
$('splitRange').addEventListener('input', (e) => updateSplit(Number(e.target.value)));
$('runTryOnBtn').addEventListener('click', runTryOn);
$('saveLookBtn').addEventListener('click', () => {
  if (!state.savedIds.includes(state.selectedGarmentId)) {
    state.savedIds.push(state.selectedGarmentId);
    renderStudio();
  }
});

// Support ?consent=1&garment=emerald-slip&embed=1&proxy=...
const params = new URLSearchParams(window.location.search);
if (params.get('embed') === '1') {
  document.body.classList.add('embed-mode');
}
if (params.has('proxy')) {
  $('proxyEndpoint').value = params.get('proxy');
}
if (params.has('garment') && LOOKBOOK_GARMENTS.some(g => g.id === params.get('garment'))) {
  state.selectedGarmentId = params.get('garment');
}
if (params.get('consent') === '1') {
  state.consentChecked = true;
  $('consentCheck').checked = true;
}
renderStudio();
