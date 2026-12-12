/* ==========================================================================
   nodeZero — Vanilla JS Frontend Controller
   Zero frameworks · Pure SSE Streaming · GPU-Composited UI States
   ========================================================================== */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. CALIBRATED PRESETS (Real prices, WhatsApp numbers, realistic details)
  // --------------------------------------------------------------------------
  const PRESETS = {
    pasteleria: {
      label: 'Pastelería Artesanal',
      archetype: 'editorial-marfil',
      brief:
        'Maison Crème — Pastelería y Repostería Artesanal en Roma Norte, CDMX.\n' +
        'WhatsApp: +52 55 4820 1930. Horario: Mar a Dom 9:00 a 20:00.\n' +
        'Catálogo con precios reales en MXN:\n' +
        '- Pastel de Tres Leches con Vainilla de Papantla (12 porciones, bizcocho húmedo y crema batida natural): $780 MXN / pieza\n' +
        '- Tarta Vasca de Queso Quemado (8 porciones, horneado diario de centro cremoso): $640 MXN / pieza\n' +
        '- Caja de 12 Macarons de Temporada (pistache, frambuesa, vainilla y cacao 70%): $460 MXN / caja\n' +
        '- Pastel Personalizado de Celebración (20 porciones, diseño floral minimalista): $1,650 MXN / pieza\n' +
        '- Mesa de Postres Boutique para Eventos (50 piezas surtidas con montaje en sitio): $3,200 MXN / evento'
    },
    taller: {
      label: 'Taller Mecánico Pro',
      archetype: 'industrial-bold',
      brief:
        'TorqueLab Garage — Taller Mecánico y Diagnóstico Automotriz Especializado en Zapopan, Guadalajara.\n' +
        'WhatsApp: +52 33 2914 7705. Horario: Lun a Vie 8:00 a 18:30, Sáb 8:30 a 14:00.\n' +
        'Servicios con precios vigentes en MXN:\n' +
        '- Diagnóstico con Escáner OEM y Revisión de 40 Puntos (reporte digital en PDF): $650 MXN / servicio\n' +
        '- Afinación Mayor Completa (aceite sintético 5W-30, filtros OEM y bujías iridio): $2,450 MXN / servicio\n' +
        '- Cambio de Balatas Cerámicas y Rectificado de Discos Delanteros: $1,890 MXN / servicio\n' +
        '- Servicio de Suspensión, Alineación y Balanceo Computarizado 3D: $1,350 MXN / servicio\n' +
        '- Inspección Pre-Compra a Domicilio con Prueba de Ruta y Reporte Fotográfico: $1,100 MXN / visita'
    },
    consultoria: {
      label: 'Consultoría B2B',
      archetype: 'grafito-laton',
      brief:
        'Vértice Operativo — Consultoría Comercial y Arquitectura de Procesos B2B en Monterrey (atención remota LATAM).\n' +
        'WhatsApp: +52 81 3045 8820. Horario: Lun a Vie 9:00 a 18:00.\n' +
        'Portafolio de servicios en USD:\n' +
        '- Auditoría de Embudo Comercial y CRM (diagnóstico completo + hoja de ruta 90 días): $1,200 USD / proyecto\n' +
        '- Implementación de Pipeline B2B y Automatización de Cotizaciones: $2,850 USD / proyecto\n' +
        '- Taller Ejecutivo de Cierre Consultivo para Equipos Comerciales (hasta 12 personas): $1,600 USD / sesión\n' +
        '- Acompañamiento Director Comercial Fraccional (tablero KPI y sesiones semanales): $2,200 USD / mes'
    }
  };

  const EXPECTED_FILES = [
    { id: 'web', filename: 'index.html', label: 'Sitio Web + Cotizador WhatsApp', kind: 'HTML5 / Vanilla JS', tab: 'web' },
    { id: 'pdf', filename: 'Propuesta_Comercial.pdf', label: 'Propuesta Comercial con Membrete', kind: 'PDF (PDFKit)', tab: 'pdf' },
    { id: 'excel', filename: 'Presupuesto_y_Margenes.xlsx', label: 'Modelo Financiero y Márgenes', kind: 'Excel (.xlsx · Fórmulas)', tab: 'excel' },
    { id: 'whatsapp', filename: 'Kit_Ventas_WhatsApp.md', label: 'Kit de Ventas WhatsApp & Anuncios', kind: 'Markdown', tab: 'whatsapp' },
    { id: 'readme', filename: 'README_Arranque.md', label: 'Guía de Despliegue y Arranque', kind: 'Markdown', tab: 'readme' },
    { id: 'blueprint', filename: 'Blueprint_Auditado.json', label: 'Esquema Canónico Auditado', kind: 'JSON Estructurado', tab: 'readme' }
  ];

  const NODE_DEFAULTS = {
    extractor: 'Normaliza catálogo y WhatsApp',
    web: 'Copy editorial sin clichés',
    commercial: 'Alcance, WhatsApp y 3 anuncios',
    financial: 'Costos operativos y márgenes',
    auditor: 'Verifica precios > 0 y coherencia',
    compiler: 'Ensambla 6 archivos deterministas'
  };

  const DAG_EDGES = [
    ['extractor', 'web'],
    ['extractor', 'commercial'],
    ['extractor', 'financial'],
    ['web', 'auditor'],
    ['commercial', 'auditor'],
    ['financial', 'auditor'],
    ['auditor', 'compiler']
  ];

  // --------------------------------------------------------------------------
  // 2. APPLICATION STATE & DOM REFERENCES
  // --------------------------------------------------------------------------
  const state = {
    archetype: 'grafito-laton',
    hasServerApiKey: false,
    sessionApiKey: '',
    clientLogoBase64: null,
    isRunning: false,
    activeTab: 'web',
    lastRun: null,
    compiledFiles: new Map(),
    nodeStates: {
      extractor: 'idle',
      web: 'idle',
      commercial: 'idle',
      financial: 'idle',
      auditor: 'idle',
      compiler: 'idle'
    },
    telemetryCount: 0,
    timerHandle: null,
    startedAt: 0,
    abortController: null
  };

  const dom = {
    archetypeGroup: document.getElementById('archetypeGroup'),
    archetypePill: document.getElementById('archetypePill'),
    archetypeButtons: Array.from(document.querySelectorAll('.seg-option')),

    presetButtons: Array.from(document.querySelectorAll('.preset-btn')),
    forgeForm: document.getElementById('forgeForm'),
    briefInput: document.getElementById('businessBrief'),
    charCount: document.getElementById('charCount'),
    briefValidation: document.getElementById('briefValidation'),
    clientLogoDrop: document.getElementById('clientLogoDrop'),
    clientLogoInput: document.getElementById('clientLogoInput'),
    clientLogoPickerLabel: document.getElementById('clientLogoPickerLabel'),
    clientLogoPreview: document.getElementById('clientLogoPreview'),
    clientLogoThumb: document.getElementById('clientLogoThumb'),
    clientLogoFilename: document.getElementById('clientLogoFilename'),
    clientLogoFilesize: document.getElementById('clientLogoFilesize'),
    removeClientLogoBtn: document.getElementById('removeClientLogoBtn'),
    clientLogoError: document.getElementById('clientLogoError'),
    engineBadge: document.getElementById('engineBadge'),
    apiKeyDot: document.getElementById('apiKeyDot'),
    apiKeyStatusText: document.getElementById('apiKeyStatusText'),
    localModeToggle: document.getElementById('localModeToggle'),
    forgeBtn: document.getElementById('forgeBtn'),
    forgeBtnLabel: document.getElementById('forgeBtnLabel'),

    pipelinePhasePill: document.getElementById('pipelinePhasePill'),
    elapsedTimer: document.getElementById('elapsedTimer'),
    dagStage: document.getElementById('dagStage'),
    dagConnectors: document.getElementById('dagConnectors'),

    errorDrawer: document.getElementById('errorDrawer'),
    errorTitle: document.getElementById('errorTitle'),
    errorMessage: document.getElementById('errorMessage'),
    errorTechToggle: document.getElementById('errorTechToggle'),
    errorTechPanel: document.getElementById('errorTechPanel'),
    errorTechText: document.getElementById('errorTechText'),
    retryBtn: document.getElementById('retryBtn'),
    fallbackLocalBtn: document.getElementById('fallbackLocalBtn'),
    dismissErrorBtn: document.getElementById('dismissErrorBtn'),

    telemetryLog: document.getElementById('telemetryLog'),
    telemetryCount: document.getElementById('telemetryCount'),

    artifactsPanel: document.getElementById('artifactsPanel'),
    artifactsHeaderActions: document.getElementById('artifactsHeaderActions'),
    auditScorePill: document.getElementById('auditScorePill'),
    downloadZipBtn: document.getElementById('downloadZipBtn'),
    downloadZipLabel: document.getElementById('downloadZipLabel'),
    srStatusRegion: document.getElementById('srStatusRegion'),

    stateEmpty: document.getElementById('stateEmpty'),
    emptyQuickLoadBtn: document.getElementById('emptyQuickLoadBtn'),
    stateActive: document.getElementById('stateActive'),

    forgedSummaryCard: document.getElementById('forgedSummaryCard'),
    forgedBusinessTitle: document.getElementById('forgedBusinessTitle'),
    forgedBusinessMeta: document.getElementById('forgedBusinessMeta'),
    businessDetailToggle: document.getElementById('businessDetailToggle'),
    businessDetailPanel: document.getElementById('businessDetailPanel'),
    forgedFullDescription: document.getElementById('forgedFullDescription'),
    auditChecksList: document.getElementById('auditChecksList'),

    filesProgressText: document.getElementById('filesProgressText'),
    filesGrid: document.getElementById('filesGrid'),

    viewerTabs: document.getElementById('viewerTabs'),
    tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
    tabUnderline: document.getElementById('tabUnderline'),
    viewerSkeleton: document.getElementById('viewerSkeleton'),
    viewerPanels: document.getElementById('viewerPanels'),

    webIframeStage: document.getElementById('webIframeStage'),
    webPreviewFrame: document.getElementById('webPreviewFrame'),
    webPreviewUrlText: document.getElementById('webPreviewUrlText'),
    openWebNewTab: document.getElementById('openWebNewTab'),
    vpButtons: Array.from(document.querySelectorAll('.vp-btn')),

    pdfPreviewFrame: document.getElementById('pdfPreviewFrame'),
    openPdfNewTab: document.getElementById('openPdfNewTab'),
    downloadPdfBtn: document.getElementById('downloadPdfBtn'),
    pdfSummaryPane: document.getElementById('pdfSummaryPane'),

    downloadExcelBtn: document.getElementById('downloadExcelBtn'),
    excelPreview: document.getElementById('excelPreview'),

    directWaTestLink: document.getElementById('directWaTestLink'),
    downloadWaBtn: document.getElementById('downloadWaBtn'),
    whatsappPreview: document.getElementById('whatsappPreview'),

    downloadBlueprintBtn: document.getElementById('downloadBlueprintBtn'),
    downloadReadmeBtn: document.getElementById('downloadReadmeBtn'),
    readmePreview: document.getElementById('readmePreview'),

    openMcpBtn: document.getElementById('openMcpBtn'),
    mcpDialog: document.getElementById('mcpDialog'),
    closeMcpBtn: document.getElementById('closeMcpBtn'),
    mcpEndpointUrl: document.getElementById('mcpEndpointUrl'),
    mcpSnippet: document.getElementById('mcpSnippet'),
    copyMcpConfigBtn: document.getElementById('copyMcpConfigBtn'),
    testMcpBtn: document.getElementById('testMcpBtn'),
    mcpTestResult: document.getElementById('mcpTestResult'),
    sessionApiKeyInput: document.getElementById('sessionApiKeyInput'),
    saveSessionKeyBtn: document.getElementById('saveSessionKeyBtn'),
    sessionKeyMsg: document.getElementById('sessionKeyMsg')
  };

  // --------------------------------------------------------------------------
  // 3. HELPERS
  // --------------------------------------------------------------------------
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    return `${(n / 1024).toFixed(1)} KB`;
  }

  function formatMoney(amount, currency = 'MXN') {
    const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    const locale = currency === 'USD' ? 'en-US' : 'es-MX';
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(num);
    } catch {
      return `$${num.toFixed(2)} ${currency}`;
    }
  }

  function formatElapsed(ms) {
    const sec = Math.max(0, ms / 1000);
    return `${sec < 10 ? '0' : ''}${sec.toFixed(2)}s`;
  }

  function announce(msg) {
    dom.srStatusRegion.textContent = '';
    window.requestAnimationFrame(() => {
      dom.srStatusRegion.textContent = msg;
    });
  }

  // --------------------------------------------------------------------------
  // 4. SEGMENTED ARCHETYPE SELECTOR (Sliding GPU Pill + Arrow Keys)
  // --------------------------------------------------------------------------
  function positionArchetypePill() {
    const active = dom.archetypeButtons.find((b) => b.dataset.archetype === state.archetype);
    if (!active || !dom.archetypePill) return;
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    dom.archetypePill.style.transform = `translateX(${x}px) scaleX(${w})`;
  }

  function setArchetype(slug) {
    state.archetype = slug;
    dom.archetypeButtons.forEach((btn) => {
      const isMatch = btn.dataset.archetype === slug;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-checked', String(isMatch));
      btn.tabIndex = isMatch ? 0 : -1;
    });
    positionArchetypePill();
  }

  dom.archetypeGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('.seg-option');
    if (!btn) return;
    setArchetype(btn.dataset.archetype);
  });

  dom.archetypeGroup.addEventListener('keydown', (event) => {
    const idx = dom.archetypeButtons.findIndex((b) => b.dataset.archetype === state.archetype);
    if (idx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIdx = (idx + 1) % dom.archetypeButtons.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIdx = (idx - 1 + dom.archetypeButtons.length) % dom.archetypeButtons.length;
    if (event.key === 'Home') nextIdx = 0;
    if (event.key === 'End') nextIdx = dom.archetypeButtons.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = dom.archetypeButtons[nextIdx];
      setArchetype(target.dataset.archetype);
      target.focus();
    }
  });

  // --------------------------------------------------------------------------
  // 5. PRESETS & TEXTAREA FORM HANDLING
  // --------------------------------------------------------------------------
  function updateCharCount() {
    const len = dom.briefInput.value.length;
    dom.charCount.textContent = `${len} ${len === 1 ? 'carácter' : 'caracteres'}`;
  }

  function clearValidation() {
    dom.briefInput.removeAttribute('aria-invalid');
    dom.briefValidation.hidden = true;
    dom.briefValidation.textContent = '';
  }

  function applyPreset(key) {
    const preset = PRESETS[key];
    if (!preset) return;
    dom.briefInput.value = preset.brief;
    setArchetype(preset.archetype);
    updateCharCount();
    clearValidation();
    dom.presetButtons.forEach((btn) => btn.classList.toggle('is-selected', btn.dataset.preset === key));
    announce(`Ejemplo ${preset.label} cargado en el brief.`);
  }

  dom.presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  dom.briefInput.addEventListener('input', () => {
    updateCharCount();
    if (dom.briefInput.getAttribute('aria-invalid') === 'true' && dom.briefInput.value.trim().length >= 20) {
      clearValidation();
    }
  });

  dom.emptyQuickLoadBtn.addEventListener('click', () => {
    applyPreset('pasteleria');
    dom.briefInput.focus();
  });

  // --------------------------------------------------------------------------
  // 5B. OPTIONAL CLIENT LOGO UPLOADER (PNG/JPG, MAX 2 MB -> Data URL Base64)
  // --------------------------------------------------------------------------
  const MAX_LOGO_BYTES = 2 * 1024 * 1024;
  const ALLOWED_LOGO_TYPES = new Set(['image/png', 'image/jpeg']);

  function setClientLogoError(msg) {
    if (!msg) {
      dom.clientLogoError.hidden = true;
      dom.clientLogoError.textContent = '';
      return;
    }
    dom.clientLogoError.hidden = false;
    dom.clientLogoError.textContent = msg;
  }

  function clearClientLogo({ silent = false } = {}) {
    state.clientLogoBase64 = null;
    dom.clientLogoInput.value = '';
    dom.clientLogoThumb.removeAttribute('src');
    dom.clientLogoFilename.textContent = '';
    dom.clientLogoFilesize.textContent = '';
    dom.clientLogoPreview.hidden = true;
    dom.clientLogoPickerLabel.hidden = false;
    dom.clientLogoDrop.classList.remove('has-file');
    setClientLogoError('');
    if (!silent) announce('Logotipo del negocio quitado. Se usará monograma automático.');
  }

  dom.clientLogoInput.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      clearClientLogo({ silent: true });
      setClientLogoError('Formato no admitido. Selecciona una imagen PNG o JPG.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      clearClientLogo({ silent: true });
      setClientLogoError('La imagen supera el máximo de 2 MB. Elige un archivo más ligero.');
      return;
    }

    setClientLogoError('');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        clearClientLogo({ silent: true });
        setClientLogoError('No se pudo leer la imagen seleccionada. Intenta con otro archivo PNG o JPG.');
        return;
      }
      state.clientLogoBase64 = dataUrl;
      dom.clientLogoThumb.src = dataUrl;
      dom.clientLogoFilename.textContent = file.name;
      dom.clientLogoFilename.title = file.name;
      dom.clientLogoFilesize.textContent = `${formatBytes(file.size)} · listo para inyectar`;
      dom.clientLogoPickerLabel.hidden = true;
      dom.clientLogoPreview.hidden = false;
      dom.clientLogoDrop.classList.add('has-file');
      announce(`Logotipo ${file.name} cargado para los artefactos del negocio.`);
    };
    reader.onerror = () => {
      clearClientLogo({ silent: true });
      setClientLogoError('Error al leer el archivo local. Intenta nuevamente.');
    };
    reader.readAsDataURL(file);
  });

  dom.removeClientLogoBtn.addEventListener('click', () => {
    clearClientLogo();
  });

  // --------------------------------------------------------------------------
  // 6. DYNAMIC SVG DAG CONNECTORS (Exact Responsive Bezier Paths)
  // --------------------------------------------------------------------------
  function getEdgeState(fromNode, toNode) {
    const a = state.nodeStates[fromNode];
    const b = state.nodeStates[toNode];
    if (b === 'error' || a === 'error') return 'error';
    if (a === 'done' && (b === 'done' || b === 'active')) {
      return b === 'done' ? 'done' : 'active';
    }
    if (a === 'active') return 'active';
    return 'idle';
  }

  function drawDagConnectors() {
    const stageRect = dom.dagStage.getBoundingClientRect();
    if (stageRect.width === 0 || stageRect.height === 0) return;

    const svg = dom.dagConnectors;
    svg.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`);
    const isStacked = window.innerWidth <= 1120;

    const parts = [];
    for (const [fromId, toId] of DAG_EDGES) {
      const fromEl = document.getElementById(`node-${fromId}`);
      const toEl = document.getElementById(`node-${toId}`);
      if (!fromEl || !toEl) continue;

      const r1 = fromEl.getBoundingClientRect();
      const r2 = toEl.getBoundingClientRect();

      let x1, y1, x2, y2, d;
      if (!isStacked) {
        x1 = r1.right - stageRect.left;
        y1 = r1.top + r1.height / 2 - stageRect.top;
        x2 = r2.left - stageRect.left;
        y2 = r2.top + r2.height / 2 - stageRect.top;
        const dx = Math.max(18, (x2 - x1) * 0.52);
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      } else {
        x1 = r1.left + r1.width / 2 - stageRect.left;
        y1 = r1.bottom - stageRect.top;
        x2 = r2.left + r2.width / 2 - stageRect.left;
        y2 = r2.top - stageRect.top;
        const dy = Math.max(12, Math.abs(y2 - y1) * 0.5);
        d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
      }

      const edgeStatus = getEdgeState(fromId, toId);
      const flowClass = edgeStatus === 'idle' ? 'conn-flow' : `conn-flow is-${edgeStatus}`;

      parts.push(`<path class="conn-track" d="${d}" />`);
      parts.push(`<path class="${flowClass}" d="${d}" />`);
    }
    svg.innerHTML = parts.join('');
  }

  function setNodeState(nodeId, nextState, statusText) {
    state.nodeStates[nodeId] = nextState;
    const el = document.getElementById(`node-${nodeId}`);
    if (!el) return;

    el.dataset.state = nextState;
    if (statusText) {
      const statusEl = el.querySelector('[data-role="status"]');
      if (statusEl) statusEl.textContent = statusText;
    }

    if (nextState === 'error') {
      el.classList.remove('is-shaking');
      void el.offsetWidth; // trigger CSS micro-shake cleanly
      el.classList.add('is-shaking');
    } else {
      el.classList.remove('is-shaking');
    }
    drawDagConnectors();
  }

  function resetPipelineNodes() {
    for (const [nodeId, defaultText] of Object.entries(NODE_DEFAULTS)) {
      setNodeState(nodeId, 'idle', defaultText);
    }
  }

  // --------------------------------------------------------------------------
  // 7. TELEMETRY & ERROR DRAWER (UI State #3)
  // --------------------------------------------------------------------------
  function clearTelemetry() {
    state.telemetryCount = 0;
    dom.telemetryLog.innerHTML = '';
    dom.telemetryCount.textContent = '0 eventos';
  }

  function logTelemetry(tag, message, tone = 'info', elapsedMs = null) {
    state.telemetryCount += 1;
    dom.telemetryCount.textContent = `${state.telemetryCount} ${state.telemetryCount === 1 ? 'evento' : 'eventos'}`;

    const timeVal = elapsedMs !== null ? formatElapsed(elapsedMs) : dom.elapsedTimer.textContent;
    const row = document.createElement('div');
    row.className = `telemetry-line${tone === 'ok' ? ' is-ok' : tone === 'error' ? ' is-error' : ''}`;
    row.innerHTML =
      `<span class="t-time">[${escapeHtml(timeVal)}]</span>` +
      `<span class="t-tag">[${escapeHtml(tag)}]</span>` +
      `<span class="t-msg">${escapeHtml(message)}</span>`;

    dom.telemetryLog.appendChild(row);
    dom.telemetryLog.scrollTop = dom.telemetryLog.scrollHeight;
  }

  function showErrorDrawer({ node, code, message, technicalDetails, canUseLocalFallback }) {
    const nodeNames = {
      extractor: 'Paso 1 · Extractor',
      web: 'Paso 2A · Web & Cotizador',
      commercial: 'Paso 2B · Comercial & PDF',
      financial: 'Paso 2C · Financiero & Excel',
      auditor: 'Paso 3 · Auditor',
      compiler: 'Paso 4 · Compilador .zip'
    };

    dom.errorTitle.textContent = `Detenido en ${nodeNames[node] || 'orquestación'}`;
    dom.errorMessage.textContent = message || 'No se pudo completar el paso actual. Conservamos tu texto intacto.';
    dom.errorTechText.textContent = `[${code || 'PIPELINE_ERROR'}]\n${technicalDetails || message || 'Sin detalle adicional.'}`;
    dom.fallbackLocalBtn.hidden = !canUseLocalFallback;

    dom.errorDrawer.classList.add('is-open');
    dom.errorDrawer.setAttribute('aria-hidden', 'false');
    dom.errorDrawer.removeAttribute('inert');
  }

  function hideErrorDrawer() {
    dom.errorDrawer.classList.remove('is-open');
    dom.errorDrawer.setAttribute('aria-hidden', 'true');
    dom.errorDrawer.setAttribute('inert', '');
  }

  function wireAccordion(toggleBtn, panelEl) {
    toggleBtn.addEventListener('click', () => {
      const expanded = toggleBtn.getAttribute('aria-expanded') === 'true';
      const next = !expanded;
      toggleBtn.setAttribute('aria-expanded', String(next));
      panelEl.classList.toggle('is-open', next);
    });
  }

  wireAccordion(dom.errorTechToggle, dom.errorTechPanel);
  wireAccordion(dom.businessDetailToggle, dom.businessDetailPanel);

  dom.dismissErrorBtn.addEventListener('click', hideErrorDrawer);

  // --------------------------------------------------------------------------
  // 8. ARTIFACTS LIST & 5-TAB VIEWER (Animated Sliding Underline)
  // --------------------------------------------------------------------------
  function moveTabUnderline() {
    const activeBtn = dom.tabButtons.find((b) => b.dataset.tab === state.activeTab);
    if (!activeBtn || !dom.tabUnderline) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    dom.tabUnderline.style.transform = `translateX(${x}px) scaleX(${w})`;
  }

  function activateTab(tabKey) {
    state.activeTab = tabKey;
    dom.tabButtons.forEach((btn) => {
      const isMatch = btn.dataset.tab === tabKey;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', String(isMatch));
      btn.tabIndex = isMatch ? 0 : -1;
      const panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (panel) {
        panel.hidden = !isMatch;
        panel.classList.toggle('is-active', isMatch);
      }
    });
    moveTabUnderline();
  }

  dom.viewerTabs.addEventListener('click', (event) => {
    const btn = event.target.closest('.tab-btn');
    if (!btn) return;
    activateTab(btn.dataset.tab);
  });

  dom.viewerTabs.addEventListener('keydown', (event) => {
    const idx = dom.tabButtons.findIndex((b) => b.dataset.tab === state.activeTab);
    if (idx < 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % dom.tabButtons.length;
    if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + dom.tabButtons.length) % dom.tabButtons.length;
    if (event.key === 'Home') nextIdx = 0;
    if (event.key === 'End') nextIdx = dom.tabButtons.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      const target = dom.tabButtons[nextIdx];
      activateTab(target.dataset.tab);
      target.focus();
    }
  });

  // Live iframe Desktop / 390px switch
  dom.vpButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const vp = btn.dataset.vp;
      dom.webIframeStage.dataset.viewport = vp;
      dom.vpButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  function renderFileSlots() {
    const count = state.compiledFiles.size;
    dom.filesProgressText.textContent = `${count} / 6 compilados`;

    dom.filesGrid.innerHTML = EXPECTED_FILES.map((slot) => {
      const ready = state.compiledFiles.get(slot.id);
      if (!ready) {
        return `
          <li class="file-card is-pending" data-file-id="${slot.id}">
            <div class="file-card-main">
              <span class="file-name" title="${escapeHtml(slot.filename)}">${escapeHtml(slot.filename)}</span>
              <span class="file-meta">Esperando compilador…</span>
            </div>
          </li>
        `;
      }
      return `
        <li class="file-card is-ready" data-file-id="${ready.id}">
          <button type="button" class="file-card-main" data-open-tab="${escapeHtml(ready.tab)}" title="${escapeHtml(ready.filename)} — ${escapeHtml(ready.label)}">
            <span class="file-name">${escapeHtml(ready.filename)}</span>
            <span class="file-meta">${escapeHtml(ready.kind)} · ${formatBytes(ready.sizeBytes)}</span>
          </button>
          <a class="file-dl-btn" href="${escapeHtml(ready.downloadUrl)}" download="${escapeHtml(ready.filename)}" aria-label="Descargar ${escapeHtml(ready.filename)}" title="Descargar ${escapeHtml(ready.filename)}">
            <svg class="icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M10 3.5v9"/>
              <path d="m6.5 9.5 3.5 3.5 3.5-3.5"/>
              <path d="M4 15.5h12"/>
            </svg>
          </a>
        </li>
      `;
    }).join('');
  }

  dom.filesGrid.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-open-tab]');
    if (!btn) return;
    activateTab(btn.dataset.openTab);
  });

  // Render complete result across all 5 viewer tabs
  function renderForgedPackage(data) {
    state.lastRun = data;
    const { business, catalog, web, commercial, financial, audit, files, markdown } = data;
    const currency = business.currency || 'MXN';

    // Header actions
    dom.artifactsHeaderActions.hidden = false;
    dom.auditScorePill.textContent = `Auditoría ${audit.qualityScore}/100`;
    dom.downloadZipBtn.href = data.zipUrl;
    dom.downloadZipBtn.setAttribute('download', data.zipFilename);
    dom.downloadZipLabel.textContent = `Descargar .zip (${formatBytes(data.zipSizeBytes)})`;

    // Summary Card (UI State #4: single-line truncated title + expandable full description & audit checks)
    dom.forgedSummaryCard.hidden = false;
    dom.forgedBusinessTitle.textContent = business.name;
    dom.forgedBusinessTitle.title = business.name;
    dom.forgedBusinessMeta.textContent = `${business.industry} · ${business.location} · ${catalog.length} partidas · Arquetipo ${data.archetypeName}`;
    dom.forgedFullDescription.textContent = `${web.heroHeadline}. ${web.valueProposition} ${audit.summary}`;
    dom.auditChecksList.innerHTML = (audit.checksPassed || [])
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    // Ensure all 6 files registered
    files.forEach((f) => state.compiledFiles.set(f.id, f));
    renderFileSlots();

    const byId = Object.fromEntries(files.map((f) => [f.id, f]));

    // Tab 1: Live Website + Cotizador iframe
    if (byId.web) {
      dom.webPreviewFrame.src = byId.web.previewUrl;
      dom.webPreviewUrlText.textContent = `${byId.web.filename} · ${data.archetypeName} · Cotizador wa.me/+${business.whatsapp}`;
      dom.openWebNewTab.href = byId.web.previewUrl;
    }

    // Tab 2: PDF Viewer + Executive Summary
    if (byId.pdf) {
      dom.pdfPreviewFrame.src = `${byId.pdf.previewUrl}#toolbar=1&navpanes=0`;
      dom.openPdfNewTab.href = byId.pdf.previewUrl;
      dom.downloadPdfBtn.href = byId.pdf.downloadUrl;
    }
    dom.pdfSummaryPane.innerHTML = `
      <div class="content-card">
        <span class="detail-label">Resumen ejecutivo incluido en PDF</span>
        <p>${escapeHtml(commercial.proposal.executiveSummary)}</p>
      </div>
      <div class="content-card">
        <span class="detail-label">Entregables</span>
        <ul class="audit-checks-list">
          ${(commercial.proposal.deliverables || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
        </ul>
      </div>
      <div class="content-card">
        <span class="detail-label">Condiciones comerciales</span>
        <p><strong>Plazo:</strong> ${escapeHtml(commercial.proposal.timeline)}</p>
        <p><strong>Pago:</strong> ${escapeHtml(commercial.proposal.paymentTerms)}</p>
        <p><strong>Garantía:</strong> ${escapeHtml(commercial.proposal.warranty)}</p>
      </div>
    `;

    // Tab 3: Excel Model Preview
    if (byId.excel) {
      dom.downloadExcelBtn.href = byId.excel.downloadUrl;
    }
    const t = financial.totals;
    dom.excelPreview.innerHTML = `
      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-label">Ingreso mensual est.</div>
          <div class="kpi-val is-gold">${formatMoney(t.totalMonthlyRevenue, currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Utilidad bruta</div>
          <div class="kpi-val">${formatMoney(t.totalMonthlyGrossProfit, currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Costos fijos / mes</div>
          <div class="kpi-val">${formatMoney(t.totalOperatingCosts, currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Utilidad neta est.</div>
          <div class="kpi-val is-ok">${formatMoney(t.netMonthlyProfit, currency)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Punto equilibrio</div>
          <div class="kpi-val">${formatMoney(t.breakEvenRevenue, currency)}</div>
        </div>
      </div>

      <div>
        <div class="files-section-head">
          <span class="detail-label">Hoja 1 · Catalogo_y_Margenes</span>
          <span class="formula-chip">=C2-D2 · =E2/C2 · =SUM(...)</span>
        </div>
        <div class="table-scroll" tabindex="0" role="region" aria-label="Tabla de catálogo y márgenes financieros">
          <table class="data-table">
            <thead>
              <tr>
                <th>Partida</th>
                <th class="num">Precio</th>
                <th class="num">Costo dir.</th>
                <th class="num">Margen $</th>
                <th class="num">Margen %</th>
                <th class="num">Vol/mes</th>
                <th class="num">Ingreso/mes</th>
              </tr>
            </thead>
            <tbody>
              ${financial.unitEconomics.map((u) => `
                <tr>
                  <td>${escapeHtml(u.name)}</td>
                  <td class="num">${formatMoney(u.price, currency)}</td>
                  <td class="num">${formatMoney(u.unitCost, currency)}</td>
                  <td class="num">${formatMoney(u.grossMarginAmount, currency)}</td>
                  <td class="num">${(u.grossMarginPct * 100).toFixed(1)}%</td>
                  <td class="num">${u.estimatedMonthlyUnits}</td>
                  <td class="num">${formatMoney(u.monthlyRevenue, currency)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <div class="files-section-head">
          <span class="detail-label">Hoja 2 · Costos_Operativos</span>
          <span class="formula-chip">=SUM(C2:C${financial.operatingCosts.length + 1})</span>
        </div>
        <div class="table-scroll" tabindex="0" role="region" aria-label="Tabla de costos operativos mensuales">
          <table class="data-table">
            <thead>
              <tr>
                <th>Concepto</th>
                <th>Categoría</th>
                <th class="num">Monto mensual</th>
                <th class="num">% del total</th>
              </tr>
            </thead>
            <tbody>
              ${financial.operatingCosts.map((c) => `
                <tr>
                  <td>${escapeHtml(c.concept)}</td>
                  <td>${escapeHtml(c.category)}</td>
                  <td class="num">${formatMoney(c.monthlyAmount, currency)}</td>
                  <td class="num">${t.totalOperatingCosts > 0 ? ((c.monthlyAmount / t.totalOperatingCosts) * 100).toFixed(1) : '0.0'}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Tab 4: WhatsApp Sales Kit
    const waUrl = `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(`Hola ${business.name}, quiero solicitar una cotización.`)}`;
    dom.directWaTestLink.href = waUrl;
    if (byId.whatsapp) dom.downloadWaBtn.href = byId.whatsapp.downloadUrl;

    const waProfile = commercial.whatsappBusiness;
    dom.whatsappPreview.innerHTML = `
      <div class="content-card">
        <span class="detail-label">Perfil WhatsApp Business</span>
        <h4>${escapeHtml(waProfile.profileName)} · ${escapeHtml(waProfile.category)}</h4>
        <p>${escapeHtml(waProfile.bio)}</p>
        <p><strong>Bienvenida:</strong> ${escapeHtml(waProfile.greetingMessage)}</p>
        <p><strong>Ausencia:</strong> ${escapeHtml(waProfile.awayMessage)}</p>
      </div>

      <div>
        <span class="detail-label">3 Respuestas rápidas</span>
        <div class="sub-grid">
          ${commercial.quickReplies.map((qr, i) => `
            <article class="content-card">
              <div class="content-card-head">
                <h4>${escapeHtml(qr.shortcut)} · ${escapeHtml(qr.title)}</h4>
                <button type="button" class="btn-ghost-sm" data-copy-qr="${i}">Copiar</button>
              </div>
              <pre>${escapeHtml(qr.message)}</pre>
            </article>
          `).join('')}
        </div>
      </div>

      <div>
        <span class="detail-label">3 Guiones de anuncios</span>
        <div class="sub-grid">
          ${commercial.ads.map((ad) => `
            <article class="content-card">
              <span class="formula-chip">${escapeHtml(ad.channel)}</span>
              <h4>${escapeHtml(ad.headline)}</h4>
              <p>${escapeHtml(ad.primaryText)}</p>
              <p><strong>CTA:</strong> ${escapeHtml(ad.cta)}</p>
            </article>
          `).join('')}
        </div>
      </div>
    `;

    dom.whatsappPreview.querySelectorAll('[data-copy-qr]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.copyQr);
        const msg = commercial.quickReplies[idx]?.message || '';
        try {
          await navigator.clipboard.writeText(msg);
          btn.textContent = 'Copiado';
          window.setTimeout(() => { btn.textContent = 'Copiar'; }, 1800);
        } catch {
          btn.textContent = 'Error';
        }
      });
    });

    // Tab 5: README + Blueprint JSON
    if (byId.readme) dom.downloadReadmeBtn.href = byId.readme.downloadUrl;
    if (byId.blueprint) dom.downloadBlueprintBtn.href = byId.blueprint.downloadUrl;

    dom.readmePreview.innerHTML = `
      <pre class="markdown-pre">${escapeHtml(markdown.readme || '')}</pre>
      <div class="content-card">
        <div class="content-card-head">
          <span class="detail-label" style="margin:0">Blueprint_Auditado.json (Artefacto #6)</span>
          <span class="formula-chip">Auditoría ${audit.qualityScore}/100</span>
        </div>
        <pre>${escapeHtml(JSON.stringify({ runId: data.runId, business, audit, catalog }, null, 2))}</pre>
      </div>
    `;

    // Reveal panels cleanly
    dom.viewerSkeleton.hidden = true;
    dom.viewerPanels.hidden = false;
    dom.artifactsPanel.dataset.uiState = 'ready';
    activateTab(state.activeTab);
    announce(`Paquete completado para ${business.name}: 6 artefactos listos y descargables en zip.`);
  }

  // --------------------------------------------------------------------------
  // 9. STREAMING MULTI-AGENT EXECUTION (POST /api/forge · SSE)
  // --------------------------------------------------------------------------
  function startTimer() {
    stopTimer();
    state.startedAt = performance.now();
    dom.elapsedTimer.textContent = '00.00s';
    state.timerHandle = window.setInterval(() => {
      dom.elapsedTimer.textContent = formatElapsed(performance.now() - state.startedAt);
    }, 60);
  }

  function stopTimer(finalMs = null) {
    if (state.timerHandle) {
      window.clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    if (finalMs !== null) {
      dom.elapsedTimer.textContent = formatElapsed(finalMs);
    }
  }

  function setRunningUI(running) {
    state.isRunning = running;
    dom.forgeBtn.disabled = running;
    dom.forgeBtn.classList.toggle('is-loading', running);
    dom.forgeBtnLabel.textContent = running
      ? 'Orquestando agentes y compilando…'
      : 'Forjar negocio completo (6 artefactos)';
  }

  async function executeForge({ forceLocal = false } = {}) {
    const brief = dom.briefInput.value.trim();
    if (brief.length < 20) {
      dom.briefInput.setAttribute('aria-invalid', 'true');
      dom.briefValidation.hidden = false;
      dom.briefValidation.textContent = 'Escribe al menos 20 caracteres con giro y precios, o elige uno de los 3 ejemplos de arriba.';
      dom.briefInput.focus();
      return;
    }
    clearValidation();

    if (state.abortController) {
      state.abortController.abort();
    }
    state.abortController = new AbortController();

    const useLocal = forceLocal || dom.localModeToggle.checked;
    if (forceLocal) {
      dom.localModeToggle.checked = true;
    }

    hideErrorDrawer();
    resetPipelineNodes();
    clearTelemetry();
    state.compiledFiles.clear();

    // Transition UI State 1 (Empty) -> UI State 2 (Step-by-step Loading + Skeleton Shimmer)
    dom.stateEmpty.hidden = true;
    dom.stateActive.hidden = false;
    dom.forgedSummaryCard.hidden = true;
    dom.artifactsHeaderActions.hidden = true;
    dom.viewerPanels.hidden = true;
    dom.viewerSkeleton.hidden = false;
    dom.artifactsPanel.dataset.uiState = 'loading';
    renderFileSlots();
    window.requestAnimationFrame(moveTabUnderline);

    dom.pipelinePhasePill.dataset.state = 'running';
    dom.pipelinePhasePill.textContent = 'Orquestando';
    setRunningUI(true);
    startTimer();

    const headers = { 'Content-Type': 'application/json' };
    if (state.sessionApiKey && !useLocal) {
      headers['x-gemini-api-key'] = state.sessionApiKey;
    }

    try {
      const response = await fetch('/api/forge', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          brief,
          archetype: state.archetype,
          mode: useLocal ? 'local' : 'gemini',
          clientLogoBase64: state.clientLogoBase64 || null
        }),
        signal: state.abortController.signal
      });

      if (!response.ok || !response.body) {
        throw new Error(`Error HTTP ${response.status} al conectar con /api/forge.`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const chunk = buffer.slice(0, boundary).trim();
          buffer = buffer.slice(boundary + 2);
          if (chunk) handleSseChunk(chunk);
          boundary = buffer.indexOf('\n\n');
        }
      }
      if (buffer.trim()) handleSseChunk(buffer.trim());
    } catch (err) {
      if (err.name === 'AbortError') return;
      stopTimer();
      setNodeState('extractor', 'error', 'Error de red o conexión');
      dom.pipelinePhasePill.dataset.state = 'error';
      dom.pipelinePhasePill.textContent = 'Error';
      logTelemetry('NET', err.message, 'error');
      showErrorDrawer({
        node: 'extractor',
        code: 'NETWORK_ERROR',
        message: 'No se pudo recibir la respuesta del servidor nodeZero.',
        technicalDetails: err.message,
        canUseLocalFallback: false
      });
      restorePostErrorArtifactView();
    } finally {
      setRunningUI(false);
    }
  }

  function restorePostErrorArtifactView() {
    if (state.lastRun) {
      dom.viewerSkeleton.hidden = true;
      dom.viewerPanels.hidden = false;
      dom.forgedSummaryCard.hidden = false;
      dom.artifactsHeaderActions.hidden = false;
      dom.artifactsPanel.dataset.uiState = 'ready';
    } else {
      dom.stateActive.hidden = true;
      dom.stateEmpty.hidden = false;
      dom.artifactsPanel.dataset.uiState = 'empty';
    }
  }

  function handleSseChunk(rawChunk) {
    let eventName = 'message';
    const dataLines = [];
    for (const line of rawChunk.split(/\r?\n/)) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) return;

    let payload;
    try {
      payload = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }

    switch (eventName) {
      case 'pipeline:start':
        dom.engineBadge.textContent = payload.engine;
        logTelemetry('INIT', `Ejecución #${payload.runId} · motor ${payload.engine} · arquetipo ${payload.archetypeName}`, 'info', payload.elapsedMs);
        break;

      case 'node:start':
        setNodeState(payload.node, 'active', payload.message);
        if (payload.node === 'web' || payload.node === 'commercial' || payload.node === 'financial') {
          dom.pipelinePhasePill.textContent = 'Paralelo (3 ramas)';
        } else if (payload.node === 'auditor') {
          dom.pipelinePhasePill.textContent = 'Auditando';
        } else if (payload.node === 'compiler') {
          dom.pipelinePhasePill.textContent = 'Compilando .zip';
        }
        logTelemetry(payload.node.toUpperCase(), payload.message, 'info', payload.elapsedMs);
        break;

      case 'node:complete':
        setNodeState(payload.node, 'done', payload.summary);
        logTelemetry(payload.node.toUpperCase(), payload.summary, 'ok', payload.elapsedMs);
        break;

      case 'artifact:ready':
        if (payload.file) {
          state.compiledFiles.set(payload.file.id, payload.file);
          renderFileSlots();
          logTelemetry('FILE', `[${payload.index}/${payload.total}] ${payload.file.filename} (${formatBytes(payload.file.sizeBytes)})`, 'ok', payload.elapsedMs);
        }
        break;

      case 'pipeline:complete':
        stopTimer(payload.elapsedMs);
        dom.pipelinePhasePill.dataset.state = 'done';
        dom.pipelinePhasePill.textContent = 'Completado';
        logTelemetry('DONE', `Paquete ${payload.zipFilename} listo (${formatBytes(payload.zipSizeBytes)})`, 'ok', payload.elapsedMs);
        renderForgedPackage(payload);
        break;

      case 'node:error': {
        const shortErr = payload.code === 'MISSING_GEMINI_API_KEY'
          ? 'Falta GEMINI_API_KEY en .env'
          : (payload.message || 'Fallo técnico').slice(0, 48);
        setNodeState(payload.node || 'extractor', 'error', shortErr);
        break;
      }

      case 'pipeline:error':
        stopTimer();
        dom.pipelinePhasePill.dataset.state = 'error';
        dom.pipelinePhasePill.textContent = 'Detenido';
        logTelemetry('ERR', `[${payload.node}] ${payload.message}`, 'error');
        showErrorDrawer(payload);
        restorePostErrorArtifactView();
        announce(`Error en el nodo ${payload.node}: ${payload.message}`);
        break;
    }
  }

  dom.forgeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    executeForge();
  });

  dom.retryBtn.addEventListener('click', () => {
    executeForge({ forceLocal: false });
  });

  dom.fallbackLocalBtn.addEventListener('click', () => {
    executeForge({ forceLocal: true });
  });

  // --------------------------------------------------------------------------
  // 10. MCP MODAL (<dialog>) & SERVER HEALTH CHECK
  // --------------------------------------------------------------------------
  function populateMcpSnippet() {
    const endpoint = `${window.location.origin}/mcp`;
    dom.mcpEndpointUrl.textContent = endpoint;
    const snippet = {
      mcpServers: {
        nodeZero: {
          transport: 'http',
          url: endpoint,
          tool: 'forjar_negocio',
          sampleCall: {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: {
              name: 'forjar_negocio',
              arguments: {
                brief: 'Pastelería Maison Crème en CDMX, WhatsApp +525548201930, Pastel Tres Leches $780 MXN…',
                archetype: state.archetype
              }
            }
          }
        }
      }
    };
    dom.mcpSnippet.textContent = JSON.stringify(snippet, null, 2);
  }

  dom.openMcpBtn.addEventListener('click', () => {
    populateMcpSnippet();
    dom.mcpTestResult.textContent = '';
    dom.mcpDialog.showModal();
  });

  dom.closeMcpBtn.addEventListener('click', () => dom.mcpDialog.close());

  dom.mcpDialog.addEventListener('click', (event) => {
    if (event.target === dom.mcpDialog) dom.mcpDialog.close();
  });

  dom.copyMcpConfigBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(dom.mcpSnippet.textContent);
      dom.copyMcpConfigBtn.textContent = 'Copiado';
      window.setTimeout(() => { dom.copyMcpConfigBtn.textContent = 'Copiar JSON'; }, 1800);
    } catch {
      dom.copyMcpConfigBtn.textContent = 'No disponible';
    }
  });

  dom.testMcpBtn.addEventListener('click', async () => {
    dom.mcpTestResult.textContent = 'Consultando POST /mcp…';
    try {
      const res = await fetch('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 42, method: 'tools/list' })
      });
      const data = await res.json();
      const toolName = data?.result?.tools?.[0]?.name;
      dom.mcpTestResult.textContent = toolName
        ? `OK · Herramienta activa: ${toolName}`
        : 'Respuesta recibida sin herramientas.';
    } catch (err) {
      dom.mcpTestResult.textContent = `Error: ${err.message}`;
    }
  });

  dom.saveSessionKeyBtn.addEventListener('click', () => {
    const val = dom.sessionApiKeyInput.value.trim();
    state.sessionApiKey = val;
    if (val) {
      dom.localModeToggle.checked = false;
      dom.sessionKeyMsg.textContent = 'Clave aplicada en memoria de esta sesión (gemini-3.5-flash-lite).';
      updateEngineStatusUI();
    } else {
      dom.sessionKeyMsg.textContent = 'Clave de sesión limpiada.';
      updateEngineStatusUI();
    }
  });

  function updateEngineStatusUI() {
    const hasKey = state.hasServerApiKey || Boolean(state.sessionApiKey);
    if (hasKey) {
      dom.apiKeyDot.dataset.status = 'ready';
      dom.apiKeyStatusText.textContent = state.sessionApiKey
        ? 'Clave de sesión activa · gemini-3.5-flash-lite'
        : 'GEMINI_API_KEY detectada · gemini-3.5-flash-lite';
    } else {
      dom.apiKeyDot.dataset.status = 'missing';
      dom.apiKeyStatusText.textContent = 'GEMINI_API_KEY vacía en .env';
    }
  }

  async function initHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      state.hasServerApiKey = Boolean(data.hasApiKey);
      updateEngineStatusUI();
    } catch {
      dom.apiKeyStatusText.textContent = 'Servidor local no responde';
    }
  }

  // --------------------------------------------------------------------------
  // 11. BOOTSTRAP & RESIZE OBSERVERS
  // --------------------------------------------------------------------------
  const ro = new ResizeObserver(() => {
    positionArchetypePill();
    moveTabUnderline();
    drawDagConnectors();
  });
  ro.observe(dom.dagStage);
  ro.observe(dom.archetypeGroup);
  ro.observe(dom.viewerTabs);

  window.addEventListener('resize', () => {
    positionArchetypePill();
    moveTabUnderline();
    drawDagConnectors();
  });

  // Initial measurements
  updateCharCount();
  setArchetype(state.archetype);
  activateTab('web');
  window.requestAnimationFrame(() => {
    positionArchetypePill();
    moveTabUnderline();
    drawDagConnectors();
  });
  initHealth();
})();
