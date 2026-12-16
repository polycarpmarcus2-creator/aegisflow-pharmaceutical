const CACHE_TTL_MS = 15 * 60 * 1000;
const REQUEST_WINDOW_MS = 60 * 1000;
const MAX_LOOKUPS_PER_WINDOW = 12;
const LOOKUP_TIMEOUT_MS = 4500;
const AI_TIMEOUT_MS = 7000;

const cache = new Map();
const lookupTimes = [];

const trimText = (value, max = 180) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const asTextList = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === 'string').slice(0, 8) : []);

function fallbackClassification(product) {
  const text = [product.name, product.brand, product.categories.join(' '), product.productType]
    .join(' ')
    .toLowerCase();
  if (/medicine|medicinal|medication|pharmaceutical|drug product|antibiotic|analgesic|paracetamol|ibuprofen/.test(text)) {
    return { type: 'medicine', summary: 'The catalog labels this as a possible medicine.', confidence: 'low', method: 'catalog metadata' };
  }
  if (/vitamin|supplement|medical|health product|first aid|condom|bandage|dental care|toothpaste|sanitary product/.test(text)) {
    return { type: 'health_related', summary: 'The catalog labels this as a health-related product.', confidence: 'low', method: 'catalog metadata' };
  }
  if (product.categories.length || product.productType) {
    return { type: 'non_health', summary: 'The catalog describes a retail product outside medicine and health.', confidence: 'low', method: 'catalog metadata' };
  }
  return { type: 'unknown', summary: 'The available product details are not enough to classify this item.', confidence: 'low', method: 'catalog metadata' };
}

function parseResponseText(response) {
  if (typeof response.output_text === 'string') return response.output_text;
  return (response.output || [])
    .flatMap((item) => item.content || [])
    .find((content) => content.type === 'output_text')?.text || '';
}

async function classifyProduct(product) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { ...fallbackClassification(product), aiEnabled: false };

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6-luna',
        store: false,
        max_output_tokens: 180,
        text: { format: { type: 'json_object' } },
        input: `Classify this catalog record using only the supplied information. Return JSON with type (medicine, health_related, non_health, or unknown), summary (one factual sentence under 160 characters), and confidence (low, medium, or high). Do not invent product details, explain medical use, or give dosage advice. A catalog match is not proof of Kenyan registration or approval.\nCatalog record: ${JSON.stringify(product)}`,
      }),
    });
    if (!response.ok) throw new Error(`AI classification returned ${response.status}`);
    const data = await response.json();
    const parsed = JSON.parse(parseResponseText(data));
    const allowedTypes = ['medicine', 'health_related', 'non_health', 'unknown'];
    const allowedConfidence = ['low', 'medium', 'high'];
    if (!allowedTypes.includes(parsed.type)) throw new Error('AI returned an unsupported classification');
    return {
      type: parsed.type,
      summary: trimText(parsed.summary, 160) || 'The product was found in an online catalog.',
      confidence: allowedConfidence.includes(parsed.confidence) ? parsed.confidence : 'low',
      method: 'AI + catalog metadata',
      aiEnabled: true,
    };
  } catch {
    return { ...fallbackClassification(product), aiEnabled: true, aiFallback: true };
  }
}

async function lookupOpenFacts(barcode) {
  const now = Date.now();
  while (lookupTimes.length && now - lookupTimes[0] > REQUEST_WINDOW_MS) lookupTimes.shift();
  if (lookupTimes.length >= MAX_LOOKUPS_PER_WINDOW) return { status: 'rate_limited' };
  lookupTimes.push(now);

  const fields = 'code,product_name,product_name_en,brands,generic_name,categories,categories_tags,quantity,product_type,image_front_url';
  const url = `https://world.openfoodfacts.org/api/v3/product/${encodeURIComponent(barcode)}.json?product_type=all&fields=${fields}`;
  const response = await fetch(url, {
    headers: { 'User-Agent': 'AegisflowPharmacy/1.0 (https://aegisflow-pharmaceutical-frontend-4.vercel.app)' },
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) return { status: 'unavailable' };
  const data = await response.json();
  if (Number(data.status) !== 1 || !data.product) return { status: 'not_found' };

  const sourceHost = new URL(response.url).hostname;
  return {
    status: 'found',
    product: {
      barcode,
      name: trimText(data.product.product_name || data.product.product_name_en, 140),
      genericName: trimText(data.product.generic_name, 140),
      brand: trimText(data.product.brands, 100),
      categories: asTextList(data.product.categories_tags?.length ? data.product.categories_tags : data.product.categories?.split(',')),
      quantity: trimText(data.product.quantity, 60),
      productType: trimText(data.product.product_type, 40),
      imageUrl: trimText(data.product.image_front_url, 500),
      sourceName: sourceHost.replace(/^world\./, '').replace(/\.org$/, ''),
      sourceUrl: `https://${sourceHost}/product/${encodeURIComponent(barcode)}`,
    },
  };
}

export async function enrichUnknownBarcode(barcode) {
  if (!/^\d{8,14}$/.test(barcode)) return { status: 'not_found', classification: null };
  const existing = cache.get(barcode);
  if (existing && existing.expiresAt > Date.now()) return existing.value;

  let result;
  try {
    result = await lookupOpenFacts(barcode);
  } catch {
    result = { status: 'unavailable' };
  }

  if (result.status === 'found') {
    result.classification = await classifyProduct(result.product);
  }
  cache.set(barcode, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
  return result;
}
