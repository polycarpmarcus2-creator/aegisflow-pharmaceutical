import AppError from '../utils/AppError.js';

const OPENFDA_URL = 'https://api.fda.gov/drug/label.json';
const TIMEOUT_MS = 8000;
const MAX_TEXT_LENGTH = 1000;

const firstText = (list) => (Array.isArray(list) && list.length ? String(list[0]) : null);

const shorten = (text) => {
  if (!text) {
    return null;
  }
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH).trim()}...` : text;
};

const joinList = (list) => (Array.isArray(list) && list.length ? list.join(', ') : null);

const toSuggestion = (label) => {
  const info = label.openfda || {};

  return {
    name: firstText(info.brand_name) || firstText(info.generic_name),
    genericName: firstText(info.generic_name),
    activeIngredients: joinList(label.active_ingredient) || joinList(info.substance_name),
    manufacturer: firstText(info.manufacturer_name),
    description: shorten(firstText(label.purpose) || firstText(label.description)),
    usageInfo: shorten(firstText(label.indications_and_usage)),
    warnings: shorten(firstText(label.warnings)),
  };
};

const buildSearchUrl = (term, limit) => {
  const safeTerm = term.replace(/["\\]/g, '');
  const brand = encodeURIComponent(`openfda.brand_name:"${safeTerm}"`);
  const generic = encodeURIComponent(`openfda.generic_name:"${safeTerm}"`);

  let url = `${OPENFDA_URL}?search=${brand}+OR+${generic}&limit=${limit}`;

  if (process.env.OPENFDA_API_KEY) {
    url += `&api_key=${process.env.OPENFDA_API_KEY}`;
  }

  return url;
};

export const searchDrugLabels = async (term, limit = 10) => {
  let response;

  try {
    response = await fetch(buildSearchUrl(term, limit), {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new AppError('The drug lookup service is not reachable. Fill the product in by hand.', 502);
  }


  if (response.status === 404) {
    return [];
  }

  if (!response.ok) {
    throw new AppError('The drug lookup service returned an error. Try again later.', 502);
  }

  const data = await response.json();
  const suggestions = (data.results || []).map(toSuggestion).filter((item) => item.name);

  const seen = new Set();
  return suggestions.filter((item) => {
    const key = `${item.name}|${item.genericName}`.toLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};