// Standard API list prices per million tokens, checked against OpenAI's public
// model and pricing pages on 2026-12-21. Historical models remain useful for
// old exports; this is a counterfactual at published rates, never a real bill.
export const PRICE_CHECKED = '2026-12-21';
export const PRICE_URL = 'https://developers.openai.com/api/docs/pricing';
export const CHAI = { priceInr: 10, inrPerUsd: 92.68, rateDate: '2026-12-20',
  rateUrl: 'https://dashboard.bookmyforex.com/currency-converter/usd-to-inr/chart/' };

// input, cache read, output, cache write (30m), long-context pricing
const PRICES = {
  'gpt-6.3-astra': [8, .4, 40, 10, true],
  'gpt-6.2-astra': [8, .4, 40, 10, true],
  'gpt-6.2-sol': [2, .1, 10, 2.5, true],
  'gpt-6.1-sol': [2, .1, 10, 2.5, true],
  'gpt-6.1-terra': [1, .05, 5, 1.25, true],
  'gpt-6-astra': [10, 1, 50, 12.5, true],
  'gpt-6-sol': [2, .2, 10, 2.5, true],
  'gpt-6-luna': [.1, .01, .5, .125, true],
  'gpt-5.6-sol': [5, .5, 30, 6.25, true],
  'gpt-5.6-terra': [2, .2, 12, 2.5, true],
  'gpt-5.6-luna': [.2, .02, 1.2, .25, true],
  'gpt-5.5': [5, .5, 30, 5, true],
  'gpt-5.4': [2.5, .25, 15, 2.5, true],
  'gpt-5.2': [1.75, .175, 14, 1.75, false],
  'gpt-5.2-codex': [1.75, .175, 14, 1.75, false],
  'gpt-5.1': [1.25, .125, 10, 1.25, false],
  'gpt-5.1-codex': [1.25, .125, 10, 1.25, false],
  'gpt-5': [1.25, .125, 10, 1.25, false],
  'gpt-5-mini': [.25, .025, 2, .25, false],
  'gpt-4o-mini': [.15, .075, .6, .15, false],
  'gpt-4o': [2.5, 1.25, 10, 2.5, false],
  'gpt-4.1': [2, .5, 8, 2, false],
  'gpt-4.1-mini': [.4, .1, 1.6, .4, false],
  'chat-latest': [5, .5, 30, 5, false],
};

function priceFor(model) {
  if (typeof model !== 'string') return null;
  const name = model.toLowerCase().replace(/-\d{4}-\d{2}-\d{2}$/, '');
  return Object.hasOwn(PRICES, name) ? PRICES[name] : null;
}

const count = value => Number.isFinite(value) && value >= 0 ? value : 0;

export function priceUsage(model, usage, { allowLong = true } = {}) {
  const rates = priceFor(model);
  const input = count(usage?.input_tokens);
  const output = count(usage?.output_tokens);
  const tokens = input + output;
  if (!rates || !tokens) return { usd: 0, saved: 0, pricedTokens: 0 };
  const [inputRate, cacheRate, outputRate, writeRate, long] = rates;
  const cached = Math.min(input, count(usage.cached_input_tokens));
  const writes = Math.min(input - cached, count(usage.cache_write_input_tokens));
  const longContext = long && allowLong && input > 272000;
  const inputMultiplier = longContext ? 2 : 1;
  const outputMultiplier = longContext ? 1.5 : 1;
  const base = (input - cached - writes) * inputRate + cached * cacheRate + writes * writeRate;
  const usd = (base * inputMultiplier + output * outputRate * outputMultiplier) / 1e6;
  const saved = cached * (inputRate - cacheRate) * inputMultiplier / 1e6;
  return { usd, saved, pricedTokens: tokens };
}

export function addPrice(day, model, usage, options) {
  const result = priceUsage(model, usage, options);
  day.apiCostUsd = (day.apiCostUsd ?? 0) + result.usd;
  day.apiCacheSavedUsd = (day.apiCacheSavedUsd ?? 0) + result.saved;
  day.apiPricedTokens = (day.apiPricedTokens ?? 0) + result.pricedTokens;
}
