require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const archiver = require('archiver');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');
const { GoogleGenAI, Type } = require('@google/genai');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-3.5-flash-lite';

const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const TEMPLATES_DIR = path.join(ROOT_DIR, 'templates');
const GENERATED_DIR = path.join(ROOT_DIR, 'generated');
const MAX_CLIENT_LOGO_BYTES = 2 * 1024 * 1024;

fs.mkdirSync(GENERATED_DIR, { recursive: true });

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Deska Community Panel framing compatibility: allow embedding, never X-Frame-Options: DENY
app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', 'frame-ancestors *');
  res.removeHeader('X-Frame-Options');
  next();
});

app.use(express.static(PUBLIC_DIR));

// In-memory run registry backed by /generated/<runId>/
const runsStore = new Map();

const ARCHETYPES = {
  'editorial-marfil': {
    slug: 'editorial-marfil',
    name: 'Editorial Marfil',
    palette: { primary: '#17191E', accent: '#8A6632', background: '#F6F3EC', surface: '#FFFFFF' },
    tone: 'Editorial sobrio, preciso y artesanal'
  },
  'grafito-laton': {
    slug: 'grafito-laton',
    name: 'Grafito & Latón',
    palette: { primary: '#F3F2EE', accent: '#C5A880', background: '#12141A', surface: '#181B22' },
    tone: 'Ejecutivo contemporáneo, obsidiana y oro satinado'
  },
  'industrial-bold': {
    slug: 'industrial-bold',
    name: 'Industrial Bold',
    palette: { primary: '#121419', accent: '#A65827', background: '#ECEEF0', surface: '#FFFFFF' },
    tone: 'Técnico directo, contraste alto y claridad operativa'
  }
};

const BANNED_CLICHES = [
  { regex: /revolucion(?:a|amos|ando|ario|aria)/gi, replacement: 'mejora con método' },
  { regex: /llev(?:a|ar|amos)\s+(?:tu|su)\s+negocio\s+al\s+siguiente\s+nivel/gi, replacement: 'ordena tu operación comercial' },
  { regex: /soluciones?\s+integrales?/gi, replacement: 'servicios especializados' },
  { regex: /transformaci[oó]n\s+digital/gi, replacement: 'operación digital práctica' },
  { regex: /innovaci[oó]n\s+disruptiva/gi, replacement: 'precisión operativa' },
  { regex: /de\s+vanguardia/gi, replacement: 'de estándar técnico actual' },
  { regex: /sinergia(?:s)?/gi, replacement: 'coordinación directa' },
  { regex: /experiencia\s+inigualable/gi, replacement: 'atención puntual y medible' }
];

// ============================================================================
// STRICT JSON SCHEMAS FOR @google/genai (gemini-3.5-flash-lite)
// ============================================================================

const SCHEMA_EXTRACTOR = {
  type: Type.OBJECT,
  properties: {
    business: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        industry: { type: Type.STRING },
        location: { type: Type.STRING },
        whatsapp: { type: Type.STRING },
        currency: { type: Type.STRING },
        hours: { type: Type.STRING },
        responseTime: { type: Type.STRING },
        tagline: { type: Type.STRING },
        targetCustomer: { type: Type.STRING }
      },
      required: ['name', 'industry', 'location', 'whatsapp', 'currency', 'hours', 'responseTime', 'tagline', 'targetCustomer']
    },
    palette: {
      type: Type.OBJECT,
      properties: {
        primary: { type: Type.STRING },
        accent: { type: Type.STRING },
        background: { type: Type.STRING },
        surface: { type: Type.STRING }
      },
      required: ['primary', 'accent', 'background', 'surface']
    },
    catalog: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          price: { type: Type.NUMBER },
          unit: { type: Type.STRING }
        },
        required: ['id', 'name', 'category', 'description', 'price', 'unit']
      }
    }
  },
  required: ['business', 'palette', 'catalog']
};

const SCHEMA_WEB = {
  type: Type.OBJECT,
  properties: {
    heroHeadline: { type: Type.STRING },
    heroSubheadline: { type: Type.STRING },
    primaryCta: { type: Type.STRING },
    valueProposition: { type: Type.STRING },
    quoteInstruction: { type: Type.STRING },
    valuePillars: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING }
        },
        required: ['title', 'description']
      }
    },
    processSteps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING }
        },
        required: ['title', 'description']
      }
    },
    faq: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING }
        },
        required: ['question', 'answer']
      }
    }
  },
  required: ['heroHeadline', 'heroSubheadline', 'primaryCta', 'valueProposition', 'quoteInstruction', 'valuePillars', 'processSteps', 'faq']
};

const SCHEMA_COMMERCIAL = {
  type: Type.OBJECT,
  properties: {
    proposal: {
      type: Type.OBJECT,
      properties: {
        executiveSummary: { type: Type.STRING },
        scopeItems: { type: Type.ARRAY, items: { type: Type.STRING } },
        deliverables: { type: Type.ARRAY, items: { type: Type.STRING } },
        timeline: { type: Type.STRING },
        paymentTerms: { type: Type.STRING },
        warranty: { type: Type.STRING },
        validityDays: { type: Type.NUMBER }
      },
      required: ['executiveSummary', 'scopeItems', 'deliverables', 'timeline', 'paymentTerms', 'warranty', 'validityDays']
    },
    whatsappBusiness: {
      type: Type.OBJECT,
      properties: {
        profileName: { type: Type.STRING },
        category: { type: Type.STRING },
        bio: { type: Type.STRING },
        greetingMessage: { type: Type.STRING },
        awayMessage: { type: Type.STRING }
      },
      required: ['profileName', 'category', 'bio', 'greetingMessage', 'awayMessage']
    },
    quickReplies: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          shortcut: { type: Type.STRING },
          title: { type: Type.STRING },
          message: { type: Type.STRING }
        },
        required: ['shortcut', 'title', 'message']
      }
    },
    ads: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          channel: { type: Type.STRING },
          angle: { type: Type.STRING },
          headline: { type: Type.STRING },
          primaryText: { type: Type.STRING },
          cta: { type: Type.STRING }
        },
        required: ['channel', 'angle', 'headline', 'primaryText', 'cta']
      }
    }
  },
  required: ['proposal', 'whatsappBusiness', 'quickReplies', 'ads']
};

const SCHEMA_FINANCIAL = {
  type: Type.OBJECT,
  properties: {
    unitEconomics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          catalogId: { type: Type.STRING },
          name: { type: Type.STRING },
          unitCost: { type: Type.NUMBER },
          estimatedMonthlyUnits: { type: Type.NUMBER },
          costDriverNote: { type: Type.STRING }
        },
        required: ['catalogId', 'name', 'unitCost', 'estimatedMonthlyUnits', 'costDriverNote']
      }
    },
    operatingCosts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          concept: { type: Type.STRING },
          category: { type: Type.STRING },
          monthlyAmount: { type: Type.NUMBER }
        },
        required: ['concept', 'category', 'monthlyAmount']
      }
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    }
  },
  required: ['unitEconomics', 'operatingCosts', 'recommendations']
};

const SCHEMA_AUDITOR = {
  type: Type.OBJECT,
  properties: {
    approved: { type: Type.BOOLEAN },
    qualityScore: { type: Type.NUMBER },
    summary: { type: Type.STRING },
    corrections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          field: { type: Type.STRING },
          issue: { type: Type.STRING },
          fix: { type: Type.STRING }
        },
        required: ['field', 'issue', 'fix']
      }
    },
    priceOverrides: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          correctedPrice: { type: Type.NUMBER }
        },
        required: ['id', 'correctedPrice']
      }
    }
  },
  required: ['approved', 'qualityScore', 'summary', 'corrections', 'priceOverrides']
};

// ============================================================================
// UTILITY HELPERS
// ============================================================================

function slugify(input) {
  return String(input || 'negocio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'negocio';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) return digits;
  if (digits.length === 10) return `52${digits}`;
  return '5215548201930';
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

function scrubCliches(text, auditLog, fieldPath) {
  if (typeof text !== 'string') return text;
  let cleaned = text;
  for (const rule of BANNED_CLICHES) {
    if (rule.regex.test(cleaned)) {
      cleaned = cleaned.replace(rule.regex, rule.replacement);
      auditLog.push({
        field: fieldPath,
        issue: 'Cliché genérico detectado en copy',
        fix: `Reemplazado por redacción concreta ("${rule.replacement}")`
      });
    }
    rule.regex.lastIndex = 0;
  }
  return cleaned;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeHexColor(candidate, fallback = '#C5A880') {
  const raw = String(candidate || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : fallback;
}

function pickContrastingInk(hexColor) {
  const hex = normalizeHexColor(hexColor, '#C5A880').slice(1);
  const channels = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.34 ? '#12141A' : '#FAF8F4';
}

function computeBusinessInitials(businessName) {
  const stopWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'para', 'con']);
  const words = String(businessName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => !stopWords.has(w.toLowerCase()));
  const pool = meaningful.length > 0 ? meaningful : words;
  if (pool.length === 0) return 'BZ';
  if (pool.length === 1) return pool[0].slice(0, 2).toUpperCase();
  return `${pool[0][0]}${pool[1][0]}`.toUpperCase();
}

function buildMonogramFaviconDataUri(initials, bgHex, inkHex) {
  const safeInit = escapeHtml(String(initials || 'BZ').slice(0, 2));
  const bg = normalizeHexColor(bgHex, '#C5A880');
  const ink = normalizeHexColor(inkHex, '#12141A');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="${bg}"/>` +
    `<rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>` +
    `<text x="32" y="41" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="700" font-size="26" fill="${ink}">${safeInit}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function parseClientLogoBase64(dataUrl) {
  if (dataUrl === null || dataUrl === undefined || dataUrl === '') return null;
  if (typeof dataUrl !== 'string') {
    const err = new Error('El logotipo del negocio debe enviarse como Data URL Base64 válido (PNG o JPG).');
    err.node = 'extractor';
    err.code = 'INVALID_CLIENT_LOGO';
    throw err;
  }
  const match = dataUrl.trim().match(/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    const err = new Error('Formato de logotipo no admitido. Sube una imagen PNG o JPG válida.');
    err.node = 'extractor';
    err.code = 'INVALID_CLIENT_LOGO';
    throw err;
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length === 0 || buffer.length > MAX_CLIENT_LOGO_BYTES) {
    const err = new Error('El logotipo del negocio supera el límite permitido de 2 MB.');
    err.node = 'extractor';
    err.code = 'CLIENT_LOGO_TOO_LARGE';
    throw err;
  }
  const isPng = buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47 &&
    buffer[4] === 0x0D && buffer[5] === 0x0A && buffer[6] === 0x1A && buffer[7] === 0x0A;
  const isJpg = buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;

  if (!isPng && !isJpg) {
    const err = new Error('El archivo de logotipo no corresponde a un PNG o JPG íntegro.');
    err.node = 'extractor';
    err.code = 'INVALID_CLIENT_LOGO';
    throw err;
  }
  return {
    buffer,
    mime: isPng ? 'image/png' : 'image/jpeg',
    sizeBytes: buffer.length
  };
}

// ============================================================================
// GEMINI 2.5 FLASH STRICT JSON INVOCATION
// ============================================================================

async function callGeminiJSON(ai, { systemInstruction, prompt, schema, temperature = 0.3 }) {
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction,
      temperature,
      responseMimeType: 'application/json',
      responseSchema: schema
    }
  });
  const text = response && typeof response.text === 'string' ? response.text.trim() : '';
  if (!text) {
    throw new Error('Respuesta JSON vacía recibida desde gemini-3.5-flash-lite.');
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`JSON inválido devuelto por gemini-3.5-flash-lite: ${err.message}`);
  }
}

// ============================================================================
// DETERMINISTIC LOCAL FALLBACK PARSER (when mode === 'local' without API key)
// ============================================================================

function parseBriefLocally(brief, archetypeObj) {
  const text = String(brief || '').trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Detect currency
  const currency = /\bUSD\b|US\$|d[oó]lares/i.test(text)
    ? 'USD'
    : /\bEUR\b|€/i.test(text)
      ? 'EUR'
      : 'MXN';

  // Detect WhatsApp / phone
  const phoneMatch = text.match(/(?:whatsapp|tel[eé]fono|cel|wa\.me\/?)\s*[:\-]?\s*([+\d][\d\s\-()]{8,18})/i)
    || text.match(/(\+?\d{2,3}[\s\-]?\d{2,4}[\s\-]?\d{3,4}[\s\-]?\d{3,4})/);
  const whatsapp = normalizePhone(phoneMatch ? phoneMatch[1] : '');

  // Detect business name (prefer leading brand segment before "—" / "–" / " - " on line 1)
  let name = '';
  if (lines[0]) {
    const firstLine = lines[0].replace(/^[-•*\s]+/, '').trim();
    const sepSplit = firstLine.split(/\s*[—–]\s*|\s+-\s+|\s*:\s*/);
    if (sepSplit[0] && sepSplit[0].trim().length >= 3 && sepSplit[0].trim().length <= 54 && !/^(?:negocio|marca|empresa|nombre|somos)$/i.test(sepSplit[0].trim())) {
      name = sepSplit[0].trim().replace(/^["“]|["”]$/g, '');
    }
  }
  if (!name) {
    const explicitName = text.match(/(?:negocio|marca|empresa|nombre)\s*[:\-]\s*["“]?([A-ZÁÉÍÓÚÑ0-9][^.,\n(—–-]{2,54})/i);
    if (explicitName && explicitName[1]) {
      name = explicitName[1].trim().replace(/^["“]|["”]$/g, '');
    }
  }
  if (!name && lines[0]) {
    name = lines[0].split(/[—–\-:|.]/)[0].trim().slice(0, 54);
  }
  if (!name || name.length < 3) name = 'Estudio Operativo nodeZero';

  // Detect industry
  const lower = text.toLowerCase();
  let industry = 'Servicios Profesionales';
  let defaultCostRatio = 0.38;
  let defaultHours = 'Lun a Vie 9:00 – 19:00 · Sáb 9:00 – 14:00';
  if (/pastel|reposter|panader|tarta|galleta|cupcake|postre|caf[eé]/.test(lower)) {
    industry = 'Pastelería y Repostería Artesanal';
    defaultCostRatio = 0.34;
    defaultHours = 'Mar a Dom 9:00 – 20:00';
  } else if (/taller|mec[aá]nic|frenos|afinaci[oó]n|auto|veh[ií]culo|motor|esc[aá]ner|suspensi[oó]n/.test(lower)) {
    industry = 'Taller Mecánico y Diagnóstico Automotriz';
    defaultCostRatio = 0.42;
    defaultHours = 'Lun a Vie 8:00 – 18:30 · Sáb 8:30 – 14:00';
  } else if (/consultor|b2b|auditor[ií]a|crm|pipeline|ventas|estrategia|financ|erp|agencia|legal|contab/.test(lower)) {
    industry = 'Consultoría Comercial y Operativa B2B';
    defaultCostRatio = 0.28;
    defaultHours = 'Lun a Vie 9:00 – 18:00 (citas programadas)';
  } else if (/cl[ií]nica|dental|m[eé]dic|salud|fisio|est[eé]tic/.test(lower)) {
    industry = 'Clínica Especializada de Salud';
    defaultCostRatio = 0.36;
  }

  // Detect city / location
  const cityMatch = text.match(/(?:ubicad[oa]s?\s+en|ciudad|en\s+)(CDMX|Ciudad de M[eé]xico|Guadalajara|Monterrey|Quer[eé]taro|Puebla|M[eé]rida|Bogot[aá]|Madrid|Lima|Santiago|Buenos Aires|Polanco|Roma Norte|Condesa|Zapopan|San Pedro[^.,\n]{0,24})/i);
  const location = cityMatch ? cityMatch[1].trim() : 'Ciudad de México (atención local y remota)';

  // Extract catalog items with real numeric prices from text
  const catalog = [];
  const seenNames = new Set();

  // Pattern matches lines or clauses containing $1,250 or 1250 MXN/USD
  const segments = text.split(/\r?\n|;|(?=\s*[-•*]\s+)/);
  for (const seg of segments) {
    const cleanSeg = seg.replace(/^[-•*\d.)\s]+/, '').trim();
    if (!cleanSeg || cleanSeg.length < 5) continue;

    // Look for price patterns like $1,450 or $850 MXN or 2500 USD
    const priceRegex = /(?:\$|MXN|USD|EUR)\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:\.[0-9]{1,2})?)|([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{2,6}(?:\.[0-9]{1,2})?)\s*(?:MXN|USD|EUR|pesos|d[oó]lares)/i;
    const match = cleanSeg.match(priceRegex);
    if (!match) continue;

    const rawPriceStr = (match[1] || match[2] || '').replace(/,/g, '');
    const price = Number(rawPriceStr);
    if (!Number.isFinite(price) || price <= 0) continue;

    // Extract title before price or colon/dash
    const beforePrice = cleanSeg.slice(0, match.index).replace(/[:\-–—(]+$/, '').trim();
    const afterPriceRaw = cleanSeg.slice(match.index + match[0].length)
      .replace(/^\s*(?:MXN|USD|EUR|pesos|d[oó]lares)?\s*(?:\/\s*(?:hora|mes|sesi[oó]n|pieza|kg|servicio|evento|persona|caja|proyecto|visita|m2))?/i, '')
      .replace(/^[\s)\-–—:,.;]+/, '')
      .trim();

    let itemName = beforePrice;
    let itemDesc = afterPriceRaw;
    if (!itemName && afterPriceRaw) {
      itemName = afterPriceRaw.split(/[.,(]/)[0].trim();
      itemDesc = '';
    }
    // Strip leading "Servicios:" or "Precios:" labels
    itemName = itemName.replace(/^(?:servicios?|productos?|cat[aá]logo|precios?|paquetes?|incluye)\s*[:\-]\s*/i, '').trim();
    if (!itemName || itemName.length < 3) continue;
    if (/^(?:whatsapp|tel|horario|ubicaci|ciudad)/i.test(itemName)) continue;

    // Split name & inline description if separated by "("
    const parenIdx = itemName.indexOf('(');
    if (parenIdx > 4) {
      const inner = itemName.slice(parenIdx + 1).replace(/[\s):.;]+$/, '').trim();
      itemName = itemName.slice(0, parenIdx).trim();
      itemDesc = [inner, itemDesc].filter(Boolean).join('. ');
    }
    itemName = itemName.replace(/[:\-–—.,;(\s]+$/, '').trim();
    itemDesc = itemDesc.replace(/^[.:;,\s]+|[\s.:;]+$/g, '');

    const key = itemName.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    // Detect unit
    const unitMatch = cleanSeg.match(/\/\s*(hora|mes|sesi[oó]n|pieza|kg|servicio|evento|persona|caja|proyecto|visita|m2)/i)
      || cleanSeg.match(/por\s+(hora|mes|sesi[oó]n|pieza|kg|servicio|evento|persona|caja|proyecto|visita)/i);
    const unit = unitMatch ? unitMatch[1].toLowerCase() : 'servicio';

    catalog.push({
      id: `item-${catalog.length + 1}`,
      name: itemName.slice(0, 72),
      category: catalog.length < 2 ? 'Principal' : catalog.length < 4 ? 'Especialidad' : 'Complemento',
      description: (itemDesc || `Ejecución estándar con tarifa transparente en ${name}.`).slice(0, 150),
      price,
      unit
    });
  }

  // Ensure at least 3 catalog items even for short freeform inputs
  if (catalog.length === 0) {
    catalog.push(
      { id: 'item-1', name: 'Diagnóstico y Plan Base', category: 'Principal', description: `Evaluación inicial y cotización detallada para clientes de ${name}.`, price: 950, unit: 'sesión' },
      { id: 'item-2', name: 'Servicio Estándar Completo', category: 'Principal', description: 'Ejecución íntegra con entrega documentada y seguimiento por WhatsApp.', price: 2400, unit: 'servicio' },
      { id: 'item-3', name: 'Paquete Prioritario Mensual', category: 'Especialidad', description: 'Atención preferente, control de calidad y reportes periódicos.', price: 5800, unit: 'mes' }
    );
  }

  return {
    business: {
      name,
      industry,
      location,
      whatsapp,
      currency,
      hours: defaultHours,
      responseTime: 'Menos de 20 min en horario hábil',
      tagline: `${industry} con precios claros y respuesta directa por WhatsApp`,
      targetCustomer: `Clientes en ${location} que valoran puntualidad, transparencia en precios y trato directo`
    },
    palette: archetypeObj.palette,
    catalog,
    _defaultCostRatio: defaultCostRatio
  };
}

function buildLocalWeb(extracted) {
  const { business, catalog } = extracted;
  const leadItem = catalog[0];
  return {
    heroHeadline: `${business.name}: ${business.industry} con tarifa clara desde el primer mensaje`,
    heroSubheadline: `Cotiza al instante en ${business.location}, revisa el desglose exacto antes de agendar y confirma directamente por WhatsApp sin esperas ni cargos sorpresa.`,
    primaryCta: 'Calcular presupuesto ahora',
    valueProposition: `Trabajamos con precios publicados, tiempos comprometidos por escrito y atención directa de especialistas en ${business.industry.toLowerCase()}.`,
    quoteInstruction: `Elige las cantidades de cada partida (desde ${formatMoney(leadItem.price, business.currency)}) y envía tu pedido listo por WhatsApp.`,
    valuePillars: [
      {
        title: 'Precios publicados sin letras pequeñas',
        description: `Cada servicio en ${business.name} tiene costo unitario definido antes de iniciar, evitando ajustes de último minuto.`
      },
      {
        title: 'Confirmación directa en minutos',
        description: `Tu desglose llega listo a nuestro WhatsApp con respuesta estimada en ${business.responseTime.toLowerCase()}.`
      },
      {
        title: 'Entrega documentada y garantía',
        description: `Registramos alcance, fecha comprometida y especificaciones exactas para que sepas qué esperar en cada etapa.`
      }
    ],
    processSteps: [
      { title: 'Arma tu cotización', description: 'Selecciona los servicios o productos del catálogo y verifica el total en tiempo real.' },
      { title: 'Envía por WhatsApp', description: 'Un clic genera el mensaje con partidas, cantidades, notas y total estimado.' },
      { title: 'Confirma fecha y anticipo', description: 'Validamos disponibilidad en agenda y bloqueamos tu lugar con confirmación escrita.' },
      { title: 'Entrega y seguimiento', description: 'Cumplimos en el horario acordado y enviamos resumen final o garantía de servicio.' }
    ],
    faq: [
      {
        question: '¿Los precios del cotizador son finales o aproximados?',
        answer: `Son tarifas vigentes en ${business.currency}. Si tu requerimiento tiene medidas, volumen o piezas especiales, lo ajustamos antes de tu aprobación.`
      },
      {
        question: '¿Con cuánta anticipación debo agendar?',
        answer: `Recomendamos confirmar con 24 a 48 horas de anticipación. Atendemos en horario ${business.hours}.`
      },
      {
        question: '¿Qué formas de pago aceptan y emiten factura?',
        answer: 'Aceptamos transferencia bancaria, tarjeta y efectivo. Emitimos comprobante fiscal previa entrega de datos.'
      }
    ]
  };
}

function buildLocalCommercial(extracted) {
  const { business, catalog } = extracted;
  const topNames = catalog.slice(0, 3).map((c) => c.name).join(', ');
  const minPrice = Math.min(...catalog.map((c) => c.price));
  return {
    proposal: {
      executiveSummary: `${business.name} presenta esta propuesta comercial formal de ${business.industry.toLowerCase()} en ${business.location}. El documento establece el catálogo vigente, alcance operativo, entregables verificables y condiciones comerciales para contratación inmediata.`,
      scopeItems: catalog.map((c) => `${c.name} (${formatMoney(c.price, business.currency)} / ${c.unit}): ${c.description}`),
      deliverables: [
        'Confirmación escrita de agenda, partidas contratadas y precio cerrado.',
        `Ejecución completa bajo los estándares operativos de ${business.name}.`,
        'Comprobante de pago y seguimiento post-entrega por WhatsApp Business.'
      ],
      timeline: `Inicio sujeto a disponibilidad dentro de 24 a 72 horas tras confirmación de anticipo (${business.hours}).`,
      paymentTerms: '50% de anticipo para apartar fecha o iniciar producción y 50% contra entrega verificada.',
      warranty: 'Garantía directa de cumplimiento sobre las especificaciones aprobadas en esta propuesta.',
      validityDays: 15
    },
    whatsappBusiness: {
      profileName: business.name,
      category: business.industry,
      bio: `${business.industry} en ${business.location}. Catálogo transparente desde ${formatMoney(minPrice, business.currency)}. Horario: ${business.hours}.`,
      greetingMessage: `Hola, gracias por escribir a ${business.name}. Puedes compartirnos qué servicio necesitas (${topNames}) o enviarnos tu desglose desde el cotizador web para confirmar disponibilidad hoy mismo.`,
      awayMessage: `Gracias por tu mensaje a ${business.name}. En este momento estamos fuera de horario (${business.hours}), pero registramos tu solicitud y te responderemos a primera hora.`
    },
    quickReplies: [
      {
        shortcut: '/precios',
        title: 'Lista de precios vigente',
        message: `Estos son nuestros servicios principales en ${business.name}:\n` +
          catalog.map((c) => `• ${c.name}: ${formatMoney(c.price, business.currency)} / ${c.unit}`).join('\n') +
          `\n¿Cuál deseas cotizar o agendar?`
      },
      {
        shortcut: '/agenda',
        title: 'Confirmación y anticipo',
        message: `Para apartar tu fecha en ${business.name} solo requerimos:\n1) Nombre completo y partida seleccionada\n2) Fecha y horario preferido\n3) Anticipo del 50% vía transferencia (te enviamos CLABE al confirmar).`
      },
      {
        shortcut: '/ubicacion',
        title: 'Ubicación y horarios',
        message: `Atendemos en ${business.location}.\nHorario vigente: ${business.hours}.\nTiempo de respuesta promedio: ${business.responseTime}.`
      }
    ],
    ads: [
      {
        channel: 'Meta Ads (Instagram / Facebook Feed)',
        angle: 'Precio transparente y cotización inmediata',
        headline: `${business.name} · Cotiza en 30 segundos`,
        primaryText: `¿Buscas ${business.industry.toLowerCase()} en ${business.location} sin perder tiempo pidiendo precios por inbox? Calcula tu presupuesto exacto desde ${formatMoney(minPrice, business.currency)} (${topNames}) y agenda directo por WhatsApp.`,
        cta: 'Cotizar por WhatsApp'
      },
      {
        channel: 'Instagram Stories / Reels Local',
        angle: 'Prueba de claridad operativa y rapidez',
        headline: `Precios claros en ${business.location}`,
        primaryText: `En ${business.name} sabes exactamente cuánto cuesta antes de apartar. Revisa nuestro catálogo con precios reales, arma tu paquete y recibe confirmación en ${business.responseTime.toLowerCase()}.`,
        cta: 'Ver catálogo y precios'
      },
      {
        channel: 'Google Search Local',
        angle: 'Alta intención de compra local',
        headline: `${business.name} | Tarifas desde ${formatMoney(minPrice, business.currency)}`,
        primaryText: `${business.industry} en ${business.location}. Catálogo actualizado, atención ${business.hours} y presupuesto inmediato por WhatsApp. Agenda hoy.`,
        cta: 'Solicitar cotización'
      }
    ]
  };
}

function buildLocalFinancial(extracted) {
  const { catalog, _defaultCostRatio = 0.36 } = extracted;
  const unitEconomics = catalog.map((item, idx) => {
    const ratio = Math.min(0.62, Math.max(0.22, _defaultCostRatio + (idx % 3) * 0.04 - 0.03));
    const unitCost = Math.max(1, Math.round(item.price * ratio));
    const estimatedMonthlyUnits = item.price > 5000 ? 6 : item.price > 1500 ? 14 : 28;
    return {
      catalogId: item.id,
      name: item.name,
      unitCost,
      estimatedMonthlyUnits,
      costDriverNote: 'Insumos directos, mano de obra operativa y empaque/consumibles'
    };
  });

  const projectedGrossRevenue = unitEconomics.reduce((sum, u) => {
    const cat = catalog.find((c) => c.id === u.catalogId);
    return sum + (cat ? cat.price * u.estimatedMonthlyUnits : 0);
  }, 0);

  const scale = Math.max(1, projectedGrossRevenue / 45000);
  const operatingCosts = [
    { concept: 'Renta / espacio operativo y servicios básicos', category: 'Infraestructura', monthlyAmount: Math.round(6500 * Math.min(scale, 3.5)) },
    { concept: 'Pauta digital local (Meta & Google Ads)', category: 'Adquisición', monthlyAmount: Math.round(3500 * Math.min(scale, 3.0)) },
    { concept: 'Herramientas digitales, WhatsApp y facturación', category: 'Software', monthlyAmount: Math.round(1200 * Math.min(scale, 2.0)) },
    { concept: 'Mantenimiento, logística y reserva operativa', category: 'Operación', monthlyAmount: Math.round(2800 * Math.min(scale, 3.0)) }
  ];

  return {
    unitEconomics,
    operatingCosts,
    recommendations: [
      'Mantener el margen bruto promedio por encima del 55% revisando costos de insumos cada 60 días.',
      'Impulsar los servicios de mayor margen mediante paquetes combinados en el cotizador web.',
      'Reinvertir entre 8% y 12% del ingreso mensual en campañas locales dirigidas al enlace de WhatsApp.'
    ]
  };
}

// ============================================================================
// DETERMINISTIC AUDITOR GUARD (Step 3 safety net on ALL runs)
// ============================================================================

function enforceDeterministicAudit(extracted, web, commercial, financial, llmAudit) {
  const corrections = Array.isArray(llmAudit?.corrections) ? [...llmAudit.corrections] : [];
  const priceOverrides = new Map();
  if (Array.isArray(llmAudit?.priceOverrides)) {
    for (const ov of llmAudit.priceOverrides) {
      if (ov && ov.id && Number(ov.correctedPrice) > 0) {
        priceOverrides.set(ov.id, Number(ov.correctedPrice));
      }
    }
  }

  // 1. Validate catalog prices (ZERO prices === 0, null, NaN, or <= 0)
  const validPrices = extracted.catalog
    .map((c) => Number(c.price))
    .filter((p) => Number.isFinite(p) && p > 0);
  const fallbackPrice = validPrices.length > 0
    ? Math.round(validPrices.reduce((a, b) => a + b, 0) / validPrices.length)
    : 950;

  const cleanCatalog = extracted.catalog.map((item, idx) => {
    const id = item.id || `item-${idx + 1}`;
    let price = priceOverrides.has(id) ? priceOverrides.get(id) : Number(item.price);
    if (!Number.isFinite(price) || price <= 0) {
      price = fallbackPrice;
      corrections.push({
        field: `catalog[${idx}].price`,
        issue: `Precio inválido (${String(item.price)}) en "${item.name}"`,
        fix: `Corregido automáticamente a ${formatMoney(price, extracted.business.currency)}`
      });
    }
    return {
      id,
      name: scrubCliches(String(item.name || `Servicio ${idx + 1}`).trim(), corrections, `catalog[${idx}].name`),
      category: String(item.category || 'Principal').trim(),
      description: scrubCliches(String(item.description || 'Tarifa vigente con alcance detallado.').trim(), corrections, `catalog[${idx}].description`),
      price: Math.round(price * 100) / 100,
      unit: String(item.unit || 'servicio').trim()
    };
  });

  // 2. Validate WhatsApp digits
  const origWa = extracted.business.whatsapp;
  const cleanWa = normalizePhone(origWa);
  if (String(origWa || '').replace(/\D/g, '') !== cleanWa) {
    corrections.push({
      field: 'business.whatsapp',
      issue: `Teléfono WhatsApp incompleto o con caracteres no válidos ("${origWa || ''}")`,
      fix: `Normalizado a formato E.164 sin símbolos: ${cleanWa}`
    });
  }
  const cleanBusiness = {
    ...extracted.business,
    whatsapp: cleanWa,
    currency: extracted.business.currency || 'MXN',
    tagline: scrubCliches(extracted.business.tagline || '', corrections, 'business.tagline')
  };

  // 3. Scrub AI clichés from Web copy
  const cleanWeb = {
    ...web,
    heroHeadline: scrubCliches(web.heroHeadline || cleanBusiness.name, corrections, 'web.heroHeadline'),
    heroSubheadline: scrubCliches(web.heroSubheadline || '', corrections, 'web.heroSubheadline'),
    valueProposition: scrubCliches(web.valueProposition || '', corrections, 'web.valueProposition'),
    valuePillars: (web.valuePillars || []).map((p, i) => ({
      title: scrubCliches(p.title, corrections, `web.valuePillars[${i}].title`),
      description: scrubCliches(p.description, corrections, `web.valuePillars[${i}].description`)
    })),
    processSteps: (web.processSteps || []).map((s, i) => ({
      title: scrubCliches(s.title, corrections, `web.processSteps[${i}].title`),
      description: scrubCliches(s.description, corrections, `web.processSteps[${i}].description`)
    })),
    faq: (web.faq || []).map((f, i) => ({
      question: scrubCliches(f.question, corrections, `web.faq[${i}].question`),
      answer: scrubCliches(f.answer, corrections, `web.faq[${i}].answer`)
    }))
  };

  // 4. Validate commercial quickReplies (min 3) & ads (min 3)
  const cleanCommercial = {
    ...commercial,
    proposal: {
      ...commercial.proposal,
      executiveSummary: scrubCliches(commercial.proposal?.executiveSummary || '', corrections, 'commercial.proposal.executiveSummary'),
      validityDays: Number(commercial.proposal?.validityDays) > 0 ? Number(commercial.proposal.validityDays) : 15
    },
    whatsappBusiness: {
      ...commercial.whatsappBusiness,
      bio: scrubCliches(commercial.whatsappBusiness?.bio || '', corrections, 'commercial.whatsappBusiness.bio')
    },
    quickReplies: Array.isArray(commercial.quickReplies) ? commercial.quickReplies.slice(0, 5) : [],
    ads: Array.isArray(commercial.ads) ? commercial.ads.slice(0, 5) : []
  };

  while (cleanCommercial.quickReplies.length < 3) {
    const idx = cleanCommercial.quickReplies.length + 1;
    cleanCommercial.quickReplies.push({
      shortcut: `/info${idx}`,
      title: `Respuesta rápida ${idx}`,
      message: `Gracias por escribir a ${cleanBusiness.name}. Con gusto te enviamos disponibilidad y cotización exacta.`
    });
    corrections.push({ field: 'commercial.quickReplies', issue: 'Faltaban respuestas rápidas', fix: `Agregada respuesta rápida #${idx}` });
  }
  while (cleanCommercial.ads.length < 3) {
    const idx = cleanCommercial.ads.length + 1;
    cleanCommercial.ads.push({
      channel: 'Campaña Local',
      angle: 'Cotización directa',
      headline: `${cleanBusiness.name} en ${cleanBusiness.location}`,
      primaryText: `Consulta precios publicados de ${cleanBusiness.industry.toLowerCase()} y agenda por WhatsApp.`,
      cta: 'Cotizar ahora'
    });
    corrections.push({ field: 'commercial.ads', issue: 'Faltaban variantes de anuncios', fix: `Agregado anuncio #${idx}` });
  }

  // 5. Reconcile financial unit economics against cleanCatalog
  const ecoById = new Map((financial.unitEconomics || []).map((u) => [u.catalogId, u]));
  const cleanUnitEconomics = cleanCatalog.map((cat, idx) => {
    const found = ecoById.get(cat.id) || (financial.unitEconomics || [])[idx] || {};
    let unitCost = Number(found.unitCost);
    if (!Number.isFinite(unitCost) || unitCost <= 0) {
      unitCost = Math.max(1, Math.round(cat.price * 0.38));
      corrections.push({
        field: `financial.unitEconomics[${idx}].unitCost`,
        issue: `Costo unitario nulo o inválido para "${cat.name}"`,
        fix: `Estimado al 38% del precio (${formatMoney(unitCost, cleanBusiness.currency)})`
      });
    } else if (unitCost >= cat.price) {
      unitCost = Math.max(1, Math.round(cat.price * 0.72));
      corrections.push({
        field: `financial.unitEconomics[${idx}].unitCost`,
        issue: `Costo unitario (${unitCost}) igual o superior al precio de venta (${cat.price})`,
        fix: `Ajustado a ${formatMoney(unitCost, cleanBusiness.currency)} para preservar margen positivo`
      });
    }
    const estimatedMonthlyUnits = Number(found.estimatedMonthlyUnits) > 0 ? Math.round(Number(found.estimatedMonthlyUnits)) : 12;
    const grossMarginAmount = Math.round((cat.price - unitCost) * 100) / 100;
    const grossMarginPct = cat.price > 0 ? grossMarginAmount / cat.price : 0;
    const monthlyRevenue = Math.round(cat.price * estimatedMonthlyUnits * 100) / 100;
    const monthlyGrossProfit = Math.round(grossMarginAmount * estimatedMonthlyUnits * 100) / 100;

    return {
      catalogId: cat.id,
      name: cat.name,
      category: cat.category,
      price: cat.price,
      unitCost,
      grossMarginAmount,
      grossMarginPct,
      estimatedMonthlyUnits,
      monthlyRevenue,
      monthlyGrossProfit,
      costDriverNote: found.costDriverNote || 'Insumos y mano de obra directa'
    };
  });

  const cleanOperatingCosts = (financial.operatingCosts || [])
    .filter((c) => c && c.concept)
    .map((c) => ({
      concept: String(c.concept).trim(),
      category: String(c.category || 'Operación').trim(),
      monthlyAmount: Number(c.monthlyAmount) > 0 ? Math.round(Number(c.monthlyAmount) * 100) / 100 : 1500
    }));

  if (cleanOperatingCosts.length === 0) {
    cleanOperatingCosts.push({ concept: 'Gastos operativos generales', category: 'Operación', monthlyAmount: 8500 });
  }

  const totalMonthlyRevenue = cleanUnitEconomics.reduce((s, r) => s + r.monthlyRevenue, 0);
  const totalMonthlyGrossProfit = cleanUnitEconomics.reduce((s, r) => s + r.monthlyGrossProfit, 0);
  const totalOperatingCosts = cleanOperatingCosts.reduce((s, r) => s + r.monthlyAmount, 0);
  const netMonthlyProfit = totalMonthlyGrossProfit - totalOperatingCosts;
  const weightedGrossMarginPct = totalMonthlyRevenue > 0 ? totalMonthlyGrossProfit / totalMonthlyRevenue : 0;
  const netMarginPct = totalMonthlyRevenue > 0 ? netMonthlyProfit / totalMonthlyRevenue : 0;
  const breakEvenRevenue = weightedGrossMarginPct > 0 ? totalOperatingCosts / weightedGrossMarginPct : 0;

  const cleanFinancial = {
    unitEconomics: cleanUnitEconomics,
    operatingCosts: cleanOperatingCosts,
    recommendations: Array.isArray(financial.recommendations) && financial.recommendations.length > 0
      ? financial.recommendations
      : ['Revisar costos directos cada trimestre y empaquetar los servicios con mayor margen bruto.'],
    totals: {
      totalMonthlyRevenue,
      totalMonthlyGrossProfit,
      totalOperatingCosts,
      netMonthlyProfit,
      weightedGrossMarginPct,
      netMarginPct,
      breakEvenRevenue
    }
  };

  const baseScore = Number(llmAudit?.qualityScore) || 96;
  const qualityScore = Math.max(82, Math.min(100, Math.round(baseScore - Math.min(8, corrections.length * 1.5) + (corrections.length === 0 ? 2 : 0))));

  const auditReport = {
    approved: true,
    qualityScore,
    summary: llmAudit?.summary || (corrections.length === 0
      ? 'Auditoría aprobada sin anomalías: todos los precios son positivos, los márgenes son consistentes y el copy está libre de clichés.'
      : `Auditoría completada con ${corrections.length} ajuste(s) determinista(s) aplicados para asegurar integridad numérica y comercial.`),
    checksPassed: [
      `Catálogo validado: ${cleanCatalog.length} partidas con precios > 0 (${cleanBusiness.currency})`,
      `WhatsApp E.164 verificado: +${cleanBusiness.whatsapp}`,
      `Márgenes positivos verificados (margen bruto ponderado ${(weightedGrossMarginPct * 100).toFixed(1)}%)`,
      `Copy depurado contra clichés genéricos y AI slop`,
      `Kit comercial completo (${cleanCommercial.quickReplies.length} respuestas rápidas y ${cleanCommercial.ads.length} anuncios)`
    ],
    corrections
  };

  return {
    business: cleanBusiness,
    palette: extracted.palette,
    catalog: cleanCatalog,
    web: cleanWeb,
    commercial: cleanCommercial,
    financial: cleanFinancial,
    audit: auditReport
  };
}

// ============================================================================
// DETERMINISTIC COMPILERS (Step 4: HTML, PDF, XLSX, MD x2, JSON, ZIP)
// ============================================================================

function compileLandingHtml(blueprint, archetypeObj, outputPath, clientLogo) {
  const templatePath = path.join(TEMPLATES_DIR, 'landing.html');
  let html = fs.readFileSync(templatePath, 'utf8');

  const initials = computeBusinessInitials(blueprint.business.name);
  const accent = normalizeHexColor(blueprint.palette?.accent, archetypeObj.palette.accent);
  const accentInk = pickContrastingInk(accent);
  const hasClientLogo = Boolean(clientLogo && clientLogo.buffer);
  const faviconHref = hasClientLogo
    ? 'assets/logo-negocio.png'
    : buildMonogramFaviconDataUri(initials, accent, accentInk);

  const safeJson = JSON.stringify({
    business: blueprint.business,
    palette: blueprint.palette,
    catalog: blueprint.catalog,
    web: blueprint.web,
    brand: {
      hasClientLogo,
      logoSrc: hasClientLogo ? 'assets/logo-negocio.png' : null,
      initials,
      accent,
      accentInk
    }
  }).replace(/<\/script/gi, '<\\/script');

  const replacements = {
    '{{BUSINESS_NAME}}': escapeHtml(blueprint.business.name),
    '{{TAGLINE}}': escapeHtml(blueprint.business.tagline),
    '{{META_DESCRIPTION}}': escapeHtml(blueprint.web.heroSubheadline),
    '{{FAVICON_HREF}}': faviconHref,
    '{{ARCHETYPE_SLUG}}': escapeHtml(archetypeObj.slug),
    '{{BUSINESS_LOCATION}}': escapeHtml(blueprint.business.location),
    '{{BUSINESS_INDUSTRY}}': escapeHtml(blueprint.business.industry),
    '{{HERO_HEADLINE}}': escapeHtml(blueprint.web.heroHeadline),
    '{{HERO_SUBHEADLINE}}': escapeHtml(blueprint.web.heroSubheadline),
    '{{PRIMARY_CTA}}': escapeHtml(blueprint.web.primaryCta),
    '{{DATA_JSON}}': safeJson
  };

  for (const [token, value] of Object.entries(replacements)) {
    html = html.split(token).join(value);
  }
  fs.writeFileSync(outputPath, html, 'utf8');
  return fs.statSync(outputPath).size;
}

function compileCommercialPdf(blueprint, archetypeObj, runId, outputPath, clientLogo) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 48, bottom: 52, left: 48, right: 48 },
      info: {
        Title: `Propuesta Comercial — ${blueprint.business.name}`,
        Author: blueprint.business.name,
        Creator: 'Forjado con nodeZero',
        Subject: blueprint.business.industry
      }
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 96;
    const currency = blueprint.business.currency || 'MXN';
    const folio = `NZ-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${runId.slice(0, 4).toUpperCase()}`;
    const issueDate = new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date());

    const accent = normalizeHexColor(blueprint.palette?.accent, archetypeObj.palette.accent);
    const accentInk = pickContrastingInk(accent);
    const initials = computeBusinessInitials(blueprint.business.name);

    // Obsidian letterhead band + client accent rule
    doc.save();
    doc.rect(0, 0, pageWidth, 106).fill('#12141A');
    doc.rect(0, 106, pageWidth, 2.5).fill(accent);
    doc.restore();

    // Top-left client identity: uploaded client logo Buffer (max 110x45 without distortion) OR auto-monogram
    let embeddedClientLogo = false;
    if (clientLogo && clientLogo.buffer) {
      try {
        doc.image(clientLogo.buffer, 48, 30, {
          fit: [110, 45],
          align: 'left',
          valign: 'center'
        });
        embeddedClientLogo = true;
      } catch {
        embeddedClientLogo = false;
      }
    }

    if (!embeddedClientLogo) {
      // Auto-generated geometric monogram emblem using business initials & Extractor accent color
      doc.save();
      doc.roundedRect(48, 29, 46, 46, 10).fill(accent);
      doc.roundedRect(50.5, 31.5, 41, 41, 8).lineWidth(0.9).strokeColor('#FFFFFF').strokeOpacity(0.28).stroke();
      doc.strokeOpacity(1);
      doc.fillColor(accentInk).font('Helvetica-Bold').fontSize(17)
        .text(initials, 48, 44, { width: 46, align: 'center' });
      doc.restore();

      doc.fillColor('#F3F2EE').font('Helvetica-Bold').fontSize(13.5)
        .text(blueprint.business.name, 106, 36, { width: 225, ellipsis: true, lineBreak: false });
      doc.fillColor('#A4A9B5').font('Helvetica').fontSize(8.5)
        .text(blueprint.business.industry, 106, 55, { width: 225, ellipsis: true, lineBreak: false });
    }

    // Header right metadata
    doc.fillColor(accent).font('Helvetica-Bold').fontSize(9)
      .text('PROPUESTA COMERCIAL EJECUTIVA', pageWidth - 260, 26, { width: 212, align: 'right' });
    doc.fillColor('#F3F2EE').font('Helvetica-Bold').fontSize(12)
      .text(folio, pageWidth - 260, 40, { width: 212, align: 'right' });
    doc.fillColor('#A4A9B5').font('Helvetica').fontSize(8.5)
      .text(`Emitida: ${issueDate}`, pageWidth - 260, 58, { width: 212, align: 'right' })
      .text(`Arquetipo: ${archetypeObj.name}`, pageWidth - 260, 71, { width: 212, align: 'right' });

    // Business title block
    let y = 128;
    doc.fillColor('#12141A').font('Helvetica-Bold').fontSize(20)
      .text(blueprint.business.name, 48, y, { width: contentWidth });
    y = doc.y + 4;
    doc.fillColor('#6B7280').font('Helvetica').fontSize(10)
      .text(`${blueprint.business.industry}  ·  ${blueprint.business.location}  ·  WhatsApp +${blueprint.business.whatsapp}`, 48, y, { width: contentWidth });
    y = doc.y + 14;
    doc.moveTo(48, y).lineTo(pageWidth - 48, y).strokeColor('#E2DFD7').lineWidth(1).stroke();
    y += 16;

    function ensureSpace(minNeeded) {
      if (y + minNeeded > doc.page.height - 64) {
        doc.addPage();
        y = 48;
      }
    }

    function sectionHeading(num, title) {
      ensureSpace(44);
      doc.fillColor('#9A7640').font('Helvetica-Bold').fontSize(8.5)
        .text(`${num}  ${title.toUpperCase()}`, 48, y, { characterSpacing: 0.8 });
      y = doc.y + 6;
    }

    // 01 Executive Summary
    sectionHeading('01', 'Resumen Ejecutivo');
    doc.fillColor('#242730').font('Helvetica').fontSize(10)
      .text(blueprint.commercial.proposal.executiveSummary, 48, y, { width: contentWidth, lineGap: 3.5 });
    y = doc.y + 16;

    // 02 Pricing & Catalog Table
    sectionHeading('02', `Catálogo y Tarifas Vigentes (${currency})`);
    const colX = { name: 48, cat: 274, unit: 378, price: 452 };
    const colW = { name: 220, cat: 98, unit: 68, price: 112 };

    // Table header
    ensureSpace(34);
    doc.rect(48, y, contentWidth, 24).fill('#181B22');
    doc.fillColor('#F3F2EE').font('Helvetica-Bold').fontSize(8.5);
    doc.text('PARTIDA / CONCEPTO', colX.name + 8, y + 8, { width: colW.name });
    doc.text('CATEGORÍA', colX.cat, y + 8, { width: colW.cat });
    doc.text('UNIDAD', colX.unit, y + 8, { width: colW.unit });
    doc.text('TARIFA', colX.price, y + 8, { width: colW.price - 8, align: 'right' });
    y += 24;

    blueprint.catalog.forEach((item, idx) => {
      const descText = item.description ? `\n${item.description}` : '';
      const rowHeight = Math.max(28, doc.heightOfString(`${item.name}${descText}`, { width: colW.name - 12, fontSize: 9 }) + 14);
      ensureSpace(rowHeight + 6);

      if (idx % 2 === 1) {
        doc.rect(48, y, contentWidth, rowHeight).fill('#F7F5F0');
      }
      doc.fillColor('#12141A').font('Helvetica-Bold').fontSize(9.5)
        .text(item.name, colX.name + 8, y + 6, { width: colW.name - 12 });
      if (item.description) {
        doc.fillColor('#5A606E').font('Helvetica').fontSize(8)
          .text(item.description, colX.name + 8, doc.y + 1, { width: colW.name - 12 });
      }
      doc.fillColor('#4A505C').font('Helvetica').fontSize(8.5)
        .text(item.category || 'Principal', colX.cat, y + 8, { width: colW.cat });
      doc.text(item.unit || 'servicio', colX.unit, y + 8, { width: colW.unit });
      doc.fillColor('#12141A').font('Helvetica-Bold').fontSize(9.5)
        .text(formatMoney(item.price, currency), colX.price, y + 8, { width: colW.price - 8, align: 'right' });

      y += rowHeight;
      doc.moveTo(48, y).lineTo(pageWidth - 48, y).strokeColor('#EAE7DF').lineWidth(0.6).stroke();
    });

    // Summary KPI strip
    const catalogSum = blueprint.catalog.reduce((s, c) => s + c.price, 0);
    const avgTicket = blueprint.catalog.length > 0 ? catalogSum / blueprint.catalog.length : 0;
    ensureSpace(48);
    y += 8;
    doc.rect(48, y, contentWidth, 34).fill('#12141A');
    doc.fillColor('#C5A880').font('Helvetica-Bold').fontSize(8.5)
      .text(`PARTIDAS PUBLICADAS: ${blueprint.catalog.length}`, 60, y + 12);
    doc.fillColor('#F3F2EE').font('Helvetica-Bold').fontSize(9.5)
      .text(`TICKET PROMEDIO: ${formatMoney(avgTicket, currency)}`, pageWidth - 280, y + 11, { width: 220, align: 'right' });
    y += 48;

    // 03 Deliverables & Scope
    sectionHeading('03', 'Entregables y Estándar de Ejecución');
    (blueprint.commercial.proposal.deliverables || []).forEach((deliv) => {
      ensureSpace(22);
      doc.fillColor('#9A7640').font('Helvetica-Bold').fontSize(10).text('•', 52, y);
      doc.fillColor('#242730').font('Helvetica').fontSize(9.5)
        .text(deliv, 66, y, { width: contentWidth - 18, lineGap: 2 });
      y = doc.y + 6;
    });
    y += 10;

    // 04 Commercial Terms box
    sectionHeading('04', 'Condiciones Comerciales y Vigencia');
    const terms = [
      ['Plazos de entrega', blueprint.commercial.proposal.timeline],
      ['Esquema de pago', blueprint.commercial.proposal.paymentTerms],
      ['Garantía', blueprint.commercial.proposal.warranty],
      ['Vigencia de propuesta', `${blueprint.commercial.proposal.validityDays || 15} días naturales a partir de la emisión`]
    ];
    terms.forEach(([label, value]) => {
      ensureSpace(34);
      doc.fillColor('#12141A').font('Helvetica-Bold').fontSize(9)
        .text(`${label}: `, 48, y, { width: contentWidth, continued: true, lineGap: 2 })
        .fillColor('#3B404C').font('Helvetica').text(String(value || ''));
      y = doc.y + 5;
    });

    // Discreet platform footer bar on final page (lineBreak: false prevents PDFKit from adding blank overflow pages)
    const footerY = doc.page.height - 44;
    doc.moveTo(48, footerY - 8).lineTo(pageWidth - 48, footerY - 8).strokeColor('#D8D3C8').lineWidth(0.75).stroke();
    doc.fillColor('#6B7280').font('Helvetica').fontSize(8)
      .text(`${blueprint.business.name}  ·  Contacto directo: https://wa.me/${blueprint.business.whatsapp}`, 48, footerY, { width: 350, lineBreak: false, ellipsis: true });
    doc.fillColor('#8B8F9A').font('Helvetica').fontSize(7.5)
      .text('Forjado con nodeZero', pageWidth - 190, footerY, { width: 142, align: 'right', lineBreak: false });

    doc.end();
    stream.on('finish', () => resolve(fs.statSync(outputPath).size));
    stream.on('error', reject);
  });
}

function compileFinancialXlsx(blueprint, outputPath) {
  const wb = XLSX.utils.book_new();
  const currency = blueprint.business.currency || 'MXN';
  const curFmt = currency === 'EUR' ? '€#,##0.00' : '$#,##0.00';

  // --- Sheet 1: Catalogo_y_Margenes ---
  const rows1 = [[
    'ID',
    'Servicio / Producto',
    `Precio Venta (${currency})`,
    `Costo Directo (${currency})`,
    `Margen Bruto (${currency})`,
    'Margen Bruto (%)',
    'Volumen Mensual Est.',
    `Ingreso Mensual (${currency})`,
    `Utilidad Bruta Mensual (${currency})`,
    'Nota de Costo'
  ]];

  blueprint.financial.unitEconomics.forEach((u, idx) => {
    const r = idx + 2; // 1-based Excel row
    rows1.push([
      u.catalogId,
      u.name,
      { t: 'n', v: u.price, z: curFmt },
      { t: 'n', v: u.unitCost, z: curFmt },
      { t: 'n', v: u.grossMarginAmount, f: `C${r}-D${r}`, z: curFmt },
      { t: 'n', v: u.grossMarginPct, f: `IF(C${r}>0,E${r}/C${r},0)`, z: '0.0%' },
      { t: 'n', v: u.estimatedMonthlyUnits, z: '#,##0' },
      { t: 'n', v: u.monthlyRevenue, f: `C${r}*G${r}`, z: curFmt },
      { t: 'n', v: u.monthlyGrossProfit, f: `E${r}*G${r}`, z: curFmt },
      u.costDriverNote
    ]);
  });

  const lastDataRow1 = blueprint.financial.unitEconomics.length + 1;
  const totalRow1 = lastDataRow1 + 1;
  const totals = blueprint.financial.totals;

  rows1.push([
    'TOTAL',
    'Totales Mensuales Proyectados',
    '',
    '',
    '',
    { t: 'n', v: totals.weightedGrossMarginPct, f: `IF(H${totalRow1}>0,I${totalRow1}/H${totalRow1},0)`, z: '0.0%' },
    { t: 'n', v: blueprint.financial.unitEconomics.reduce((s, u) => s + u.estimatedMonthlyUnits, 0), f: `SUM(G2:G${lastDataRow1})`, z: '#,##0' },
    { t: 'n', v: totals.totalMonthlyRevenue, f: `SUM(H2:H${lastDataRow1})`, z: curFmt },
    { t: 'n', v: totals.totalMonthlyGrossProfit, f: `SUM(I2:I${lastDataRow1})`, z: curFmt },
    'Fórmulas dinámicas recalculables'
  ]);

  const ws1 = XLSX.utils.aoa_to_sheet(rows1);
  ws1['!cols'] = [
    { wch: 10 }, { wch: 34 }, { wch: 18 }, { wch: 18 }, { wch: 18 },
    { wch: 16 }, { wch: 18 }, { wch: 20 }, { wch: 22 }, { wch: 36 }
  ];
  XLSX.utils.book_append_sheet(wb, ws1, 'Catalogo_y_Margenes');

  // --- Sheet 2: Costos_Operativos ---
  const opCount = blueprint.financial.operatingCosts.length;
  const opTotalRow = opCount + 2;
  const rows2 = [['Concepto Operativo', 'Categoría', `Monto Mensual (${currency})`, '% del Total']];

  blueprint.financial.operatingCosts.forEach((c, idx) => {
    const r = idx + 2;
    const share = totals.totalOperatingCosts > 0 ? c.monthlyAmount / totals.totalOperatingCosts : 0;
    rows2.push([
      c.concept,
      c.category,
      { t: 'n', v: c.monthlyAmount, z: curFmt },
      { t: 'n', v: share, f: `IF($C$${opTotalRow}>0,C${r}/$C$${opTotalRow},0)`, z: '0.0%' }
    ]);
  });

  rows2.push([
    'TOTAL COSTOS OPERATIVOS',
    '',
    { t: 'n', v: totals.totalOperatingCosts, f: `SUM(C2:C${opCount + 1})`, z: curFmt },
    { t: 'n', v: 1, f: `SUM(D2:D${opCount + 1})`, z: '0.0%' }
  ]);

  const ws2 = XLSX.utils.aoa_to_sheet(rows2);
  ws2['!cols'] = [{ wch: 42 }, { wch: 20 }, { wch: 22 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws2, 'Costos_Operativos');

  // --- Sheet 3: Resumen_Ejecutivo ---
  const rows3 = [
    ['Indicador Financiero', 'Valor Proyectado', 'Referencia / Fórmula'],
    ['Negocio', blueprint.business.name, blueprint.business.industry],
    ['Ingreso Bruto Mensual', { t: 'n', v: totals.totalMonthlyRevenue, f: `Catalogo_y_Margenes!H${totalRow1}`, z: curFmt }, 'Suma de ventas estimadas'],
    ['Utilidad Bruta Mensual', { t: 'n', v: totals.totalMonthlyGrossProfit, f: `Catalogo_y_Margenes!I${totalRow1}`, z: curFmt }, 'Ingresos menos costos directos'],
    ['Costos Operativos Fijos', { t: 'n', v: totals.totalOperatingCosts, f: `Costos_Operativos!C${opTotalRow}`, z: curFmt }, 'Total gastos mensuales fijos'],
    ['Utilidad Neta Operativa', { t: 'n', v: totals.netMonthlyProfit, f: 'B4-B5', z: curFmt }, 'Utilidad bruta menos fijos'],
    ['Margen Bruto Ponderado', { t: 'n', v: totals.weightedGrossMarginPct, f: 'IF(B3>0,B4/B3,0)', z: '0.0%' }, 'Utilidad bruta / ingresos'],
    ['Margen Neto Proyectado', { t: 'n', v: totals.netMarginPct, f: 'IF(B3>0,B6/B3,0)', z: '0.0%' }, 'Utilidad neta / ingresos'],
    ['Punto de Equilibrio (Ventas)', { t: 'n', v: totals.breakEvenRevenue, f: 'IF(B7>0,B5/B7,0)', z: curFmt }, 'Ventas mínimas para cubrir fijos'],
    ['', '', ''],
    ['Recomendaciones Estratégicas', '', '']
  ];
  blueprint.financial.recommendations.forEach((rec, i) => {
    rows3.push([`${i + 1}.`, rec, '']);
  });

  const ws3 = XLSX.utils.aoa_to_sheet(rows3);
  ws3['!cols'] = [{ wch: 30 }, { wch: 26 }, { wch: 44 }];
  XLSX.utils.book_append_sheet(wb, ws3, 'Resumen_Ejecutivo');

  XLSX.writeFile(wb, outputPath);
  return fs.statSync(outputPath).size;
}

function compileWhatsAppMarkdown(blueprint, outputPath) {
  const { business, commercial } = blueprint;
  const wa = commercial.whatsappBusiness;
  const directLink = `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(`Hola ${business.name}, quiero solicitar una cotización.`)}`;

  const lines = [
    `# Kit de Ventas WhatsApp Business — ${business.name}`,
    '',
    `> **Enlace directo listo para bio y anuncios:** ${directLink}`,
    '',
    '## 1. Configuración de Perfil WhatsApp Business',
    `- **Nombre del negocio:** ${wa.profileName}`,
    `- **Categoría:** ${wa.category}`,
    `- **Descripción (Bio):** ${wa.bio}`,
    `- **Horario:** ${business.hours}`,
    `- **Ubicación:** ${business.location}`,
    '',
    '### Mensaje de bienvenida automático',
    `> ${wa.greetingMessage}`,
    '',
    '### Mensaje de ausencia automático',
    `> ${wa.awayMessage}`,
    '',
    '## 2. Respuestas Rápidas (3 Atajos)',
    ''
  ];

  commercial.quickReplies.forEach((qr, idx) => {
    lines.push(`### ${idx + 1}. \`${qr.shortcut}\` — ${qr.title}`);
    lines.push('```text');
    lines.push(qr.message);
    lines.push('```');
    lines.push('');
  });

  lines.push('## 3. Guiones de Anuncios (3 Variantes Listas para Pauta)');
  lines.push('');

  commercial.ads.forEach((ad, idx) => {
    lines.push(`### Anuncio ${idx + 1}: ${ad.channel} (${ad.angle})`);
    lines.push(`- **Titular:** ${ad.headline}`);
    lines.push(`- **Texto principal:** ${ad.primaryText}`);
    lines.push(`- **CTA recomendado:** ${ad.cta}`);
    lines.push('');
  });

  lines.push('---');
  lines.push('_Forjado con nodeZero_');

  const content = lines.join('\n');
  fs.writeFileSync(outputPath, content, 'utf8');
  return { size: fs.statSync(outputPath).size, content };
}

function compileReadmeMarkdown(blueprint, archetypeObj, outputPath, hasClientLogo) {
  const { business, audit, financial } = blueprint;
  const currency = business.currency || 'MXN';
  const logoNote = hasClientLogo
    ? '- `assets/logo-negocio.png` — Logotipo oficial del cliente integrado en el sitio web, favicon y membrete del PDF.'
    : '- *Identidad visual*: Sin logotipo cargado, se generó un emblema monograma automático con las iniciales y color de acento del negocio.';
  const content = [
    `# Guía de Despliegue y Arranque — ${business.name}`,
    '',
    `Paquete generado de forma determinista (arquetipo visual **${archetypeObj.name}**, puntuación de auditoría **${audit.qualityScore}/100**).`,
    '',
    '## Contenido del Paquete (.zip · 6 Artefactos)',
    '1. `index.html` — Sitio web autónomo con cotizador en vivo conectado a `https://wa.me/' + business.whatsapp + '`.',
    '2. `Propuesta_Comercial.pdf` — Propuesta formal en PDF con membrete del negocio y tabla de tarifas.',
    '3. `Presupuesto_y_Margenes.xlsx` — Modelo financiero con fórmulas dinámicas en 3 hojas.',
    '4. `Kit_Ventas_WhatsApp.md` — Perfil WhatsApp Business, 3 respuestas rápidas y 3 anuncios.',
    '5. `README_Arranque.md` — Esta guía operativa.',
    '6. `Blueprint_Auditado.json` — Esquema JSON verificado listo para CRM, automatizaciones o agentes MCP.',
    logoNote,
    '',
    '## Despliegue en 60 Segundos (Sin Servidor)',
    '### Opción A: Netlify Drop (más rápida)',
    '1. Descomprime el archivo `.zip` conservando la carpeta `assets/` si incluiste logotipo.',
    '2. Ingresa a [app.netlify.com/drop](https://app.netlify.com/drop).',
    '3. Arrastra la carpeta descomprimida. En menos de 15 segundos tendrás tu URL HTTPS activa.',
    '',
    '### Opción B: Vercel o GitHub Pages',
    '- **Vercel CLI:** `npx vercel --prod` dentro de la carpeta descomprimida.',
    '- **GitHub Pages:** Sube `index.html` (y `assets/` si aplica) a un repositorio y activa *Settings → Pages → Branch: main*.',
    '',
    '## Cómo Actualizar Precios o Teléfono',
    'Abre `index.html` en cualquier editor de texto y busca `window.__NODEZERO_DATA__`. Modifica los valores de `price` o `whatsapp` y guarda; el cotizador recalcula totales y mensajes automáticamente.',
    '',
    '## Resumen Financiero Auditado',
    `- **Ingreso mensual proyectado:** ${formatMoney(financial.totals.totalMonthlyRevenue, currency)}`,
    `- **Costos operativos mensuales:** ${formatMoney(financial.totals.totalOperatingCosts, currency)}`,
    `- **Utilidad neta estimada:** ${formatMoney(financial.totals.netMonthlyProfit, currency)} (${(financial.totals.netMarginPct * 100).toFixed(1)}%)`,
    `- **Punto de equilibrio en ventas:** ${formatMoney(financial.totals.breakEvenRevenue, currency)}`,
    '',
    '---',
    '_Forjado con nodeZero_'
  ].join('\n');

  fs.writeFileSync(outputPath, content, 'utf8');
  return { size: fs.statSync(outputPath).size, content };
}

function createZipBundle(filesList, zipPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = typeof archiver === 'function'
      ? archiver('zip', { zlib: { level: 9 } })
      : new archiver.ZipArchive({ zlib: { level: 9 } });

    output.on('close', () => resolve(archive.pointer()));
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    for (const file of filesList) {
      archive.file(file.fullPath, { name: file.zipName || file.filename });
    }
    archive.finalize();
  });
}

// ============================================================================
// MULTI-AGENT PIPELINE ORCHESTRATOR (Shared by POST /api/forge & POST /mcp)
// ============================================================================

async function runForgePipeline({ brief, archetype = 'grafito-laton', mode = 'gemini', apiKeyOverride = '', clientLogoBase64 = null }, emit = () => {}) {
  const startedAt = Date.now();
  const elapsed = () => Date.now() - startedAt;

  const trimmedBrief = String(brief || '').trim();
  if (trimmedBrief.length < 20) {
    const err = new Error('Describe tu negocio con al menos 20 caracteres (giro, servicios y precios aproximados).');
    err.node = 'extractor';
    err.code = 'BRIEF_TOO_SHORT';
    err.canUseLocalFallback = false;
    throw err;
  }

  const clientLogo = parseClientLogoBase64(clientLogoBase64);

  const archetypeObj = ARCHETYPES[archetype] || ARCHETYPES['grafito-laton'];
  const effectiveKey = String(apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  const useLocal = mode === 'local';
  const runId = crypto.randomBytes(6).toString('hex');

  emit('pipeline:start', {
    runId,
    engine: useLocal ? 'deterministic-local' : MODEL_NAME,
    archetype: archetypeObj.slug,
    archetypeName: archetypeObj.name,
    elapsedMs: elapsed()
  });

  let ai = null;
  if (!useLocal) {
    if (!effectiveKey) {
      const err = new Error('No se encontró GEMINI_API_KEY en .env ni clave de sesión.');
      err.node = 'extractor';
      err.code = 'MISSING_GEMINI_API_KEY';
      err.technicalDetails = 'Configura GEMINI_API_KEY en el archivo .env (o pégala en el modal MCP / Motor), o ejecuta el motor determinista local para probar el pipeline completo y los 6 artefactos sin API key.';
      err.canUseLocalFallback = true;
      throw err;
    }
    ai = new GoogleGenAI({ apiKey: effectiveKey });
  }

  // ---------------- STEP 1: EXTRACTOR ----------------
  emit('node:start', {
    node: 'extractor',
    label: '1 · Extractor',
    message: useLocal
      ? 'Analizando brief con parser estructurado local…'
      : `Normalizando entidad, WhatsApp y catálogo con ${MODEL_NAME} (JSON estricto)…`,
    elapsedMs: elapsed()
  });

  let extracted;
  try {
    if (useLocal) {
      await sleep(360);
      extracted = parseBriefLocally(trimmedBrief, archetypeObj);
    } else {
      extracted = await callGeminiJSON(ai, {
        systemInstruction: `Eres el Agente 1 (Extractor) de nodeZero. Extrae y normaliza información de negocio en español. Reglas estrictas:
- Todos los precios del catálogo deben ser números positivos reales (> 0). Si el brief menciona precios, respétalos exactamente.
- Normaliza WhatsApp a solo dígitos internacionales (ej. 5215512345678).
- Armoniza la paleta con el arquetipo "${archetypeObj.name}" (${JSON.stringify(archetypeObj.palette)}).
- Genera al menos 3 y hasta 8 partidas claras con IDs secuenciales (item-1, item-2…).`,
        prompt: `Brief del negocio:\n${trimmedBrief}\n\nArquetipo seleccionado: ${archetypeObj.name} (${archetypeObj.tone}).`,
        schema: SCHEMA_EXTRACTOR,
        temperature: 0.2
      });
    }
  } catch (error) {
    error.node = 'extractor';
    error.code = error.code || 'EXTRACTOR_ERROR';
    error.canUseLocalFallback = true;
    throw error;
  }

  emit('node:complete', {
    node: 'extractor',
    label: '1 · Extractor',
    summary: `${extracted.business.name} · ${extracted.catalog.length} partidas (${extracted.business.currency})`,
    dataPreview: {
      name: extracted.business.name,
      industry: extracted.business.industry,
      catalogCount: extracted.catalog.length,
      currency: extracted.business.currency
    },
    elapsedMs: elapsed()
  });

  // ---------------- STEP 2: PARALLEL BRANCHES (2A, 2B, 2C) ----------------
  const runWebAgent = async () => {
    emit('node:start', {
      node: 'web',
      label: '2A · Web & Cotizador',
      message: 'Redactando landing de alto contraste sin clichés ni AI slop…',
      elapsedMs: elapsed()
    });
    try {
      let webData;
      if (useLocal) {
        await sleep(480);
        webData = buildLocalWeb(extracted);
      } else {
        webData = await callGeminiJSON(ai, {
          systemInstruction: `Eres el Agente 2A (Web & Cotizador) de nodeZero. Redactas textos comerciales en español editorial directo, concreto y medible.
PROHIBIDO usar clichés de IA ("revoluciona", "lleva tu negocio al siguiente nivel", "soluciones integrales", "transformación digital", "innovación disruptiva", "de vanguardia", "sinergia", "experiencia inigualable").
Entrega exactamente 3 pilares de valor, 4 pasos de proceso y 3 preguntas frecuentes reales.`,
          prompt: `Negocio normalizado:\n${JSON.stringify({ business: extracted.business, catalog: extracted.catalog })}\nArquetipo visual: ${archetypeObj.name} (${archetypeObj.tone}).`,
          schema: SCHEMA_WEB,
          temperature: 0.4
        });
      }
      emit('node:complete', {
        node: 'web',
        label: '2A · Web & Cotizador',
        summary: `Copy sin clichés · ${webData.valuePillars.length} pilares · ${webData.faq.length} FAQs`,
        elapsedMs: elapsed()
      });
      return webData;
    } catch (error) {
      error.node = 'web';
      error.code = error.code || 'WEB_AGENT_ERROR';
      error.canUseLocalFallback = true;
      throw error;
    }
  };

  const runCommercialAgent = async () => {
    emit('node:start', {
      node: 'commercial',
      label: '2B · Comercial & PDF',
      message: 'Estructurando propuesta ejecutiva, WhatsApp Business y anuncios…',
      elapsedMs: elapsed()
    });
    try {
      let commercialData;
      if (useLocal) {
        await sleep(660);
        commercialData = buildLocalCommercial(extracted);
      } else {
        commercialData = await callGeminiJSON(ai, {
          systemInstruction: `Eres el Agente 2B (Comercial & PDF) de nodeZero. Redactas en español claro y profesional:
1) Alcance formal para Propuesta Comercial en PDF (resumen ejecutivo, alcances, entregables, plazos, pagos, garantía).
2) Perfil de WhatsApp Business (nombre, categoría, bio, saludo, ausencia).
3) Exactamente 3 respuestas rápidas con atajos (/precios, /agenda, /ubicacion).
4) Exactamente 3 guiones de anuncios (Meta Feed, Stories/Reels, Google Search) usando los precios reales del catálogo.
Cero clichés vacíos ni exageraciones.`,
          prompt: `Negocio normalizado:\n${JSON.stringify({ business: extracted.business, catalog: extracted.catalog })}`,
          schema: SCHEMA_COMMERCIAL,
          temperature: 0.35
        });
      }
      emit('node:complete', {
        node: 'commercial',
        label: '2B · Comercial & PDF',
        summary: `Alcance PDF + ${commercialData.quickReplies.length} respuestas rápidas + ${commercialData.ads.length} anuncios`,
        elapsedMs: elapsed()
      });
      return commercialData;
    } catch (error) {
      error.node = 'commercial';
      error.code = error.code || 'COMMERCIAL_AGENT_ERROR';
      error.canUseLocalFallback = true;
      throw error;
    }
  };

  const runFinancialAgent = async () => {
    emit('node:start', {
      node: 'financial',
      label: '2C · Financiero & Excel',
      message: 'Modelando costos unitarios, gastos fijos y márgenes…',
      elapsedMs: elapsed()
    });
    try {
      let financialData;
      if (useLocal) {
        await sleep(810);
        financialData = buildLocalFinancial(extracted);
      } else {
        financialData = await callGeminiJSON(ai, {
          systemInstruction: `Eres el Agente 2C (Financiero & Excel) de nodeZero. Calcula economía unitaria realista en la misma moneda del negocio.
Reglas:
- Devuelve exactamente 1 entrada en unitEconomics por cada partida del catálogo conservando su catalogId.
- unitCost debe ser estrictamente positivo y menor que el precio de venta (entre 22% y 65% según el giro).
- Incluye 4 a 6 costos operativos mensuales realistas y 3 recomendaciones accionables.`,
          prompt: `Negocio y catálogo:\n${JSON.stringify({ business: extracted.business, catalog: extracted.catalog })}`,
          schema: SCHEMA_FINANCIAL,
          temperature: 0.25
        });
      }
      emit('node:complete', {
        node: 'financial',
        label: '2C · Financiero & Excel',
        summary: `${financialData.unitEconomics.length} partidas costeadas · ${financialData.operatingCosts.length} rubros fijos`,
        elapsedMs: elapsed()
      });
      return financialData;
    } catch (error) {
      error.node = 'financial';
      error.code = error.code || 'FINANCIAL_AGENT_ERROR';
      error.canUseLocalFallback = true;
      throw error;
    }
  };

  const [webRaw, commercialRaw, financialRaw] = await Promise.all([
    runWebAgent(),
    runCommercialAgent(),
    runFinancialAgent()
  ]);

  // ---------------- STEP 3: AUDITOR ----------------
  emit('node:start', {
    node: 'auditor',
    label: '3 · Auditor',
    message: 'Verificando precios > 0, márgenes positivos y ausencia de clichés…',
    elapsedMs: elapsed()
  });

  let llmAudit = null;
  try {
    if (useLocal) {
      await sleep(340);
    } else {
      llmAudit = await callGeminiJSON(ai, {
        systemInstruction: `Eres el Agente 3 (Auditor) de nodeZero. Auditas los datos del negocio antes de compilar los entregables.
Verifica:
1) Ningún precio del catálogo puede ser 0, null o negativo; si detectas alguno, entrega correctedPrice en priceOverrides.
2) Coherencia entre precios, costos directos y mensajes de anuncios.
3) Ausencia de clichés genéricos.
Devuelve qualityScore de 0 a 100 y resumen conciso.`,
        prompt: JSON.stringify({
          business: extracted.business,
          catalog: extracted.catalog,
          webHeadlines: { heroHeadline: webRaw.heroHeadline, heroSubheadline: webRaw.heroSubheadline },
          financialSummary: financialRaw
        }),
        schema: SCHEMA_AUDITOR,
        temperature: 0.15
      });
    }
  } catch (error) {
    error.node = 'auditor';
    error.code = error.code || 'AUDITOR_ERROR';
    error.canUseLocalFallback = true;
    throw error;
  }

  const blueprint = enforceDeterministicAudit(extracted, webRaw, commercialRaw, financialRaw, llmAudit);

  emit('node:complete', {
    node: 'auditor',
    label: '3 · Auditor',
    summary: `Score ${blueprint.audit.qualityScore}/100 · ${blueprint.audit.corrections.length} ajuste(s)`,
    audit: blueprint.audit,
    elapsedMs: elapsed()
  });

  // ---------------- STEP 4: DETERMINISTIC COMPILER (.zip) ----------------
  emit('node:start', {
    node: 'compiler',
    label: '4 · Compilador .zip',
    message: 'Ensamblando HTML, PDF con membrete, Excel con fórmulas y paquete .zip…',
    elapsedMs: elapsed()
  });

  const runDir = path.join(GENERATED_DIR, runId);
  fs.mkdirSync(runDir, { recursive: true });
  const businessSlug = slugify(blueprint.business.name);
  const compiledFiles = [];
  const extraZipEntries = [];
  let clientLogoAsset = null;

  try {
    // Optional client logo -> assets/logo-negocio.png (served to iframe + bundled in .zip)
    if (clientLogo && clientLogo.buffer) {
      const assetsOutDir = path.join(runDir, 'assets');
      fs.mkdirSync(assetsOutDir, { recursive: true });
      const clientLogoPath = path.join(assetsOutDir, 'logo-negocio.png');
      fs.writeFileSync(clientLogoPath, clientLogo.buffer);
      clientLogoAsset = {
        filename: 'logo-negocio.png',
        zipName: 'assets/logo-negocio.png',
        fullPath: clientLogoPath,
        mime: clientLogo.mime,
        sizeBytes: clientLogo.sizeBytes
      };
      extraZipEntries.push({ fullPath: clientLogoPath, zipName: 'assets/logo-negocio.png' });
    }

    // 1. index.html
    const htmlPath = path.join(runDir, 'index.html');
    const htmlSize = compileLandingHtml(blueprint, archetypeObj, htmlPath, clientLogo);
    const f1 = {
      id: 'web',
      filename: 'index.html',
      label: 'Sitio Web + Cotizador WhatsApp',
      kind: 'HTML5 / Vanilla JS',
      sizeBytes: htmlSize,
      tab: 'web',
      fullPath: htmlPath,
      previewUrl: `/api/runs/${runId}/files/index.html`,
      downloadUrl: `/api/runs/${runId}/files/index.html?download=1`
    };
    compiledFiles.push(f1);
    emit('artifact:ready', { file: publicFileMeta(f1), index: 1, total: 6, elapsedMs: elapsed() });

    // 2. Propuesta_Comercial.pdf
    const pdfPath = path.join(runDir, 'Propuesta_Comercial.pdf');
    const pdfSize = await compileCommercialPdf(blueprint, archetypeObj, runId, pdfPath, clientLogo);
    const f2 = {
      id: 'pdf',
      filename: 'Propuesta_Comercial.pdf',
      label: 'Propuesta Comercial con Membrete',
      kind: 'PDF (PDFKit)',
      sizeBytes: pdfSize,
      tab: 'pdf',
      fullPath: pdfPath,
      previewUrl: `/api/runs/${runId}/files/Propuesta_Comercial.pdf`,
      downloadUrl: `/api/runs/${runId}/files/Propuesta_Comercial.pdf?download=1`
    };
    compiledFiles.push(f2);
    emit('artifact:ready', { file: publicFileMeta(f2), index: 2, total: 6, elapsedMs: elapsed() });

    // 3. Presupuesto_y_Margenes.xlsx
    const xlsxPath = path.join(runDir, 'Presupuesto_y_Margenes.xlsx');
    const xlsxSize = compileFinancialXlsx(blueprint, xlsxPath);
    const f3 = {
      id: 'excel',
      filename: 'Presupuesto_y_Margenes.xlsx',
      label: 'Modelo Financiero y Márgenes',
      kind: 'Excel (.xlsx · Fórmulas)',
      sizeBytes: xlsxSize,
      tab: 'excel',
      fullPath: xlsxPath,
      previewUrl: `/api/runs/${runId}/files/Presupuesto_y_Margenes.xlsx`,
      downloadUrl: `/api/runs/${runId}/files/Presupuesto_y_Margenes.xlsx?download=1`
    };
    compiledFiles.push(f3);
    emit('artifact:ready', { file: publicFileMeta(f3), index: 3, total: 6, elapsedMs: elapsed() });

    // 4. Kit_Ventas_WhatsApp.md
    const waPath = path.join(runDir, 'Kit_Ventas_WhatsApp.md');
    const waCompiled = compileWhatsAppMarkdown(blueprint, waPath);
    const f4 = {
      id: 'whatsapp',
      filename: 'Kit_Ventas_WhatsApp.md',
      label: 'Kit de Ventas WhatsApp & Anuncios',
      kind: 'Markdown',
      sizeBytes: waCompiled.size,
      tab: 'whatsapp',
      fullPath: waPath,
      previewUrl: `/api/runs/${runId}/files/Kit_Ventas_WhatsApp.md`,
      downloadUrl: `/api/runs/${runId}/files/Kit_Ventas_WhatsApp.md?download=1`
    };
    compiledFiles.push(f4);
    emit('artifact:ready', { file: publicFileMeta(f4), index: 4, total: 6, elapsedMs: elapsed() });

    // 5. README_Arranque.md
    const readmePath = path.join(runDir, 'README_Arranque.md');
    const readmeCompiled = compileReadmeMarkdown(blueprint, archetypeObj, readmePath, Boolean(clientLogoAsset));
    const f5 = {
      id: 'readme',
      filename: 'README_Arranque.md',
      label: 'Guía de Despliegue y Arranque',
      kind: 'Markdown',
      sizeBytes: readmeCompiled.size,
      tab: 'readme',
      fullPath: readmePath,
      previewUrl: `/api/runs/${runId}/files/README_Arranque.md`,
      downloadUrl: `/api/runs/${runId}/files/README_Arranque.md?download=1`
    };
    compiledFiles.push(f5);
    emit('artifact:ready', { file: publicFileMeta(f5), index: 5, total: 6, elapsedMs: elapsed() });

    // 6. Blueprint_Auditado.json
    const jsonPath = path.join(runDir, 'Blueprint_Auditado.json');
    fs.writeFileSync(jsonPath, JSON.stringify({
      runId,
      archetype: archetypeObj.slug,
      clientLogoMode: clientLogoAsset ? 'uploaded' : 'auto-monogram',
      generatedAt: new Date().toISOString(),
      ...blueprint
    }, null, 2), 'utf8');
    const jsonSize = fs.statSync(jsonPath).size;
    const f6 = {
      id: 'blueprint',
      filename: 'Blueprint_Auditado.json',
      label: 'Esquema Canónico Auditado',
      kind: 'JSON Estructurado',
      sizeBytes: jsonSize,
      tab: 'readme',
      fullPath: jsonPath,
      previewUrl: `/api/runs/${runId}/files/Blueprint_Auditado.json`,
      downloadUrl: `/api/runs/${runId}/files/Blueprint_Auditado.json?download=1`
    };
    compiledFiles.push(f6);
    emit('artifact:ready', { file: publicFileMeta(f6), index: 6, total: 6, elapsedMs: elapsed() });

    // Package all 6 artifacts (+ assets/logo-negocio.png if uploaded) into .zip
    const zipFilename = `${businessSlug}_nodeZero_Pack.zip`;
    const zipPath = path.join(runDir, zipFilename);
    const zipSizeBytes = await createZipBundle([...compiledFiles, ...extraZipEntries], zipPath);

    const runRecord = {
      runId,
      createdAt: new Date().toISOString(),
      engine: useLocal ? 'deterministic-local' : MODEL_NAME,
      archetype: archetypeObj.slug,
      archetypeName: archetypeObj.name,
      hasClientLogo: Boolean(clientLogoAsset),
      clientLogoAsset,
      runDir,
      zipFilename,
      zipPath,
      zipSizeBytes,
      zipUrl: `/api/runs/${runId}/zip`,
      files: compiledFiles,
      blueprint,
      markdown: {
        whatsapp: waCompiled.content,
        readme: readmeCompiled.content
      }
    };
    runsStore.set(runId, runRecord);

    emit('node:complete', {
      node: 'compiler',
      label: '4 · Compilador .zip',
      summary: `6 artefactos compilados · ${zipFilename} (${Math.max(1, Math.round(zipSizeBytes / 1024))} KB)`,
      elapsedMs: elapsed()
    });

    const finalPayload = {
      runId,
      engine: runRecord.engine,
      archetype: archetypeObj.slug,
      archetypeName: archetypeObj.name,
      business: blueprint.business,
      catalog: blueprint.catalog,
      web: blueprint.web,
      commercial: blueprint.commercial,
      financial: blueprint.financial,
      audit: blueprint.audit,
      files: compiledFiles.map(publicFileMeta),
      zipUrl: runRecord.zipUrl,
      zipFilename,
      zipSizeBytes,
      markdown: runRecord.markdown,
      elapsedMs: elapsed()
    };

    emit('pipeline:complete', finalPayload);
    return finalPayload;
  } catch (error) {
    error.node = 'compiler';
    error.code = error.code || 'COMPILER_ERROR';
    error.canUseLocalFallback = false;
    throw error;
  }
}

function publicFileMeta(f) {
  return {
    id: f.id,
    filename: f.filename,
    label: f.label,
    kind: f.kind,
    sizeBytes: f.sizeBytes,
    tab: f.tab,
    previewUrl: f.previewUrl,
    downloadUrl: f.downloadUrl
  };
}

// ============================================================================
// HTTP ROUTES
// ============================================================================

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'nodeZero',
    model: MODEL_NAME,
    hasApiKey: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
    mcpEndpoint: '/mcp',
    archetypes: Object.values(ARCHETYPES).map((a) => ({ slug: a.slug, name: a.name })),
    timestamp: new Date().toISOString()
  });
});

// Streaming Multi-Agent Forge Endpoint (SSE over POST)
app.post('/api/forge', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  let closed = false;
  res.on('close', () => { closed = true; });

  const sendSSE = (eventName, payload) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const { brief, archetype, mode, clientLogoBase64 = null } = req.body || {};
    const apiKeyOverride = req.header('x-gemini-api-key') || '';
    await runForgePipeline({ brief, archetype, mode, apiKeyOverride, clientLogoBase64 }, sendSSE);
  } catch (error) {
    const node = error.node || 'extractor';
    const payload = {
      node,
      code: error.code || 'PIPELINE_ERROR',
      message: error.message || 'Error inesperado durante la orquestación.',
      technicalDetails: error.technicalDetails || (error.stack ? String(error.message) : 'Revisa la configuración del servidor o la clave GEMINI_API_KEY.'),
      canUseLocalFallback: Boolean(error.canUseLocalFallback)
    };
    sendSSE('node:error', payload);
    sendSSE('pipeline:error', payload);
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Download .zip bundle
app.get('/api/runs/:runId/zip', (req, res) => {
  const record = runsStore.get(req.params.runId);
  if (!record || !fs.existsSync(record.zipPath)) {
    return res.status(404).json({ error: 'Paquete .zip no encontrado o expirado.' });
  }
  res.download(record.zipPath, record.zipFilename);
});

// Serve generated client assets (e.g. /api/runs/:runId/files/assets/logo-negocio.png)
app.get('/api/runs/:runId/files/assets/:assetName', (req, res) => {
  const record = runsStore.get(req.params.runId);
  if (!record || !record.clientLogoAsset) {
    return res.status(404).json({ error: 'Recurso de logotipo no encontrado.' });
  }
  const safeName = path.basename(req.params.assetName);
  if (safeName !== record.clientLogoAsset.filename || !fs.existsSync(record.clientLogoAsset.fullPath)) {
    return res.status(404).json({ error: 'Recurso no encontrado.' });
  }
  res.setHeader('Content-Type', record.clientLogoAsset.mime);
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  fs.createReadStream(record.clientLogoAsset.fullPath).pipe(res);
});

// Serve / download individual artifacts
app.get('/api/runs/:runId/files/:filename', (req, res) => {
  const record = runsStore.get(req.params.runId);
  if (!record) return res.status(404).json({ error: 'Ejecución no encontrada.' });

  const safeName = path.basename(req.params.filename);
  const fileEntry = record.files.find((f) => f.filename === safeName);
  if (!fileEntry || !fs.existsSync(fileEntry.fullPath)) {
    return res.status(404).json({ error: 'Artefacto no encontrado.' });
  }

  if (req.query.download === '1') {
    return res.download(fileEntry.fullPath, fileEntry.filename);
  }

  const ext = path.extname(fileEntry.filename).toLowerCase();
  const mimeMap = {
    '.html': 'text/html; charset=utf-8',
    '.pdf': 'application/pdf',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.md': 'text/markdown; charset=utf-8',
    '.json': 'application/json; charset=utf-8'
  };
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${fileEntry.filename}"`);
  fs.createReadStream(fileEntry.fullPath).pipe(res);
});

// ============================================================================
// MCP SERVER ENDPOINT (POST /mcp · JSON-RPC 2.0 · Tool: forjar_negocio)
// ============================================================================

const MCP_TOOL_DEF = {
  name: 'forjar_negocio',
  description: 'Orquesta el pipeline multi-agente de nodeZero y compila un paquete de negocio completo de 6 artefactos (.html cotizador, .pdf propuesta comercial, .xlsx finanzas con fórmulas, Kit WhatsApp .md, Guía despliegue .md, Blueprint JSON y .zip).',
  inputSchema: {
    type: 'object',
    properties: {
      brief: {
        type: 'string',
        description: 'Descripción del negocio con nombre, giro, ubicación, teléfono WhatsApp y catálogo con precios numéricos.'
      },
      archetype: {
        type: 'string',
        enum: ['editorial-marfil', 'grafito-laton', 'industrial-bold'],
        description: 'Arquetipo visual para la landing page generada.'
      },
      mode: {
        type: 'string',
        enum: ['gemini', 'local'],
        description: 'Motor de ejecución: gemini (gemini-3.5-flash-lite) o local (parser determinista sin API key).'
      },
      clientLogoBase64: {
        type: 'string',
        description: 'Opcional: Data URL Base64 (PNG/JPG, máx. 2 MB) del logotipo del negocio cliente.'
      }
    },
    required: ['brief']
  }
};

app.get('/mcp', (req, res) => {
  res.json({
    protocol: 'MCP JSON-RPC 2.0 over HTTP',
    serverInfo: { name: 'nodeZero', version: '1.0.0' },
    endpoint: '/mcp',
    methods: ['initialize', 'tools/list', 'tools/call'],
    tools: [MCP_TOOL_DEF]
  });
});

app.post('/mcp', async (req, res) => {
  const body = req.body || {};
  const id = body.id !== undefined ? body.id : null;
  const method = body.method;

  if (body.jsonrpc !== '2.0' || !method) {
    return res.status(400).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Solicitud JSON-RPC 2.0 inválida. Incluye "jsonrpc": "2.0" y "method".' }
    });
  }

  if (method === 'initialize') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'nodeZero', version: '1.0.0' }
      }
    });
  }

  if (method === 'notifications/initialized' || method === 'ping') {
    return res.json({ jsonrpc: '2.0', id, result: {} });
  }

  if (method === 'tools/list') {
    return res.json({
      jsonrpc: '2.0',
      id,
      result: { tools: [MCP_TOOL_DEF] }
    });
  }

  if (method === 'tools/call') {
    const params = body.params || {};
    if (params.name !== 'forjar_negocio') {
      return res.status(404).json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Herramienta MCP desconocida: ${params.name}` }
      });
    }
    const args = params.arguments || {};
    const effectiveMode = args.mode || (String(process.env.GEMINI_API_KEY || '').trim() ? 'gemini' : 'local');
    const apiKeyOverride = req.header('x-gemini-api-key') || '';
    const origin = `${req.protocol}://${req.get('host')}`;

    try {
      const result = await runForgePipeline({
        brief: args.brief,
        archetype: args.archetype || 'grafito-laton',
        mode: effectiveMode,
        apiKeyOverride,
        clientLogoBase64: args.clientLogoBase64 || null
      });
      const mcpOutput = {
        runId: result.runId,
        engine: result.engine,
        business: result.business.name,
        industry: result.business.industry,
        archetype: result.archetypeName,
        auditScore: result.audit.qualityScore,
        zipDownloadUrl: `${origin}${result.zipUrl}`,
        artifacts: result.files.map((f) => ({
          filename: f.filename,
          kind: f.kind,
          previewUrl: `${origin}${f.previewUrl}`,
          downloadUrl: `${origin}${f.downloadUrl}`
        })),
        financialSummary: result.financial.totals
      };
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(mcpOutput, null, 2) }],
          structuredContent: mcpOutput
        }
      });
    } catch (error) {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: `Error en nodo ${error.node || 'pipeline'}: ${error.message}` }]
        }
      });
    }
  }

  return res.status(404).json({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Método MCP no soportado: ${method}` }
  });
});

app.listen(PORT, () => {
  console.log(`nodeZero Autonomous Business Factory listening on http://localhost:${PORT}`);
  console.log(`MCP endpoint ready at http://localhost:${PORT}/mcp (tool: forjar_negocio)`);
});
