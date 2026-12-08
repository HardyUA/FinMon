const RATES_CACHE_KEY = 'finmon_mono_rates_cache';
const CACHE_TTL_MS = 15 * 60 * 1000;
const FORCE_COOLDOWN_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

export interface LiveRates {
  usdRate: number;
  eurRate: number;
  fetchedAt: number;
  fromCache: boolean;
}

interface MonobankCurrencyItem {
  currencyCodeA: number;
  currencyCodeB: number;
  rateBuy?: number;
  rateSell?: number;
  rateCross?: number;
}

function readCachedRates(): Omit<LiveRates, 'fromCache'> | null {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveRates>;
    const usdRate = Number(parsed?.usdRate);
    const eurRate = Number(parsed?.eurRate);
    const fetchedAt = Number(parsed?.fetchedAt);
    if (
      Number.isFinite(usdRate) &&
      usdRate > 20 &&
      Number.isFinite(eurRate) &&
      eurRate > 20 &&
      Number.isFinite(fetchedAt) &&
      fetchedAt > 0
    ) {
      return { usdRate, eurRate, fetchedAt };
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedRates(rates: Omit<LiveRates, 'fromCache'>): void {
  try {
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify(rates));
  } catch {
    // ignore storage quota errors
  }
}

function roundRate(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Fetches live USD/UAH (840->980) and EUR/UAH (978->980) sell rates
 * from Monobank's public CORS API with caching and rate-limit protection.
 */
export async function fetchMonobankRates(force = false): Promise<LiveRates | null> {
  const cached = readCachedRates();
  const now = Date.now();

  if (cached) {
    const age = now - cached.fetchedAt;
    if ((!force && age < CACHE_TTL_MS) || (force && age < FORCE_COOLDOWN_MS)) {
      return { ...cached, fromCache: true };
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.monobank.ua/bank/currency', {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      return cached ? { ...cached, fromCache: true } : null;
    }

    const data = (await response.json()) as MonobankCurrencyItem[];
    if (!Array.isArray(data)) {
      return cached ? { ...cached, fromCache: true } : null;
    }

    const usdItem = data.find((item) => item.currencyCodeA === 840 && item.currencyCodeB === 980);
    const eurItem = data.find((item) => item.currencyCodeA === 978 && item.currencyCodeB === 980);

    const rawUsd = Number(usdItem?.rateSell || usdItem?.rateCross || usdItem?.rateBuy);
    const rawEur = Number(eurItem?.rateSell || eurItem?.rateCross || eurItem?.rateBuy);

    const usdRate = roundRate(rawUsd);
    const eurRate = roundRate(rawEur);

    if (!Number.isFinite(usdRate) || usdRate <= 20 || !Number.isFinite(eurRate) || eurRate <= 20) {
      return cached ? { ...cached, fromCache: true } : null;
    }

    const fresh = { usdRate, eurRate, fetchedAt: Date.now() };
    saveCachedRates(fresh);
    return { ...fresh, fromCache: false };
  } catch {
    return cached ? { ...cached, fromCache: true } : null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
