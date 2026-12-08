import { AccountItem, Currency, FxRates, JarItem } from '../types';

const RATES_CACHE_KEY = 'finmon_v2_rates_cache';
const LAST_MONO_SYNC_KEY = 'finmon_v2_mono_last_sync';
const RATES_CACHE_TTL_MS = 15 * 60 * 1000;
const RATES_FORCE_COOLDOWN_MS = 60 * 1000;
const MONO_SYNC_COOLDOWN_MS = 60 * 1000;

interface MonoCurrencyRow {
  currencyCodeA: number;
  currencyCodeB: number;
  rateBuy?: number;
  rateSell?: number;
  rateCross?: number;
}

interface MonoRawAccount {
  id: string;
  currencyCode: number;
  balance: number; // kopiykas/cents, INCLUDES creditLimit
  creditLimit?: number;
  type: string;
  maskedPan?: string[];
}

interface MonoRawJar {
  id: string;
  title: string;
  currencyCode: number;
  balance: number;
  goal?: number;
}

interface MonoRawClientInfo {
  name?: string;
  accounts?: MonoRawAccount[];
  jars?: MonoRawJar[];
}

export class MonoCooldownError extends Error {
  secondsLeft: number;
  constructor(secondsLeft: number) {
    super(`Подождите ${secondsLeft} сек. — лимит Monobank 1 запрос в минуту.`);
    this.name = 'MonoCooldownError';
    this.secondsLeft = secondsLeft;
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function codeToCurrency(code: number): Currency | null {
  if (code === 980) return 'UAH';
  if (code === 840) return 'USD';
  if (code === 978) return 'EUR';
  return null;
}

function mapMonoAccountTitle(type: string, currency: Currency): string {
  switch (type) {
    case 'black':
      return currency === 'UAH' ? 'Чёрная карта' : `Чёрная ${currency}`;
    case 'white':
      return currency === 'UAH' ? 'Белая карта' : `Белая ${currency}`;
    case 'platinum':
      return `Platinum ${currency}`;
    case 'iron':
      return `IRON ${currency}`;
    case 'fop':
      return `ФЛП ${currency}`;
    case 'eAid':
      return 'єПідтримка';
    case 'madeInUkraine':
      return 'Національний кешбек';
    case 'yellow':
      return 'Детская карта';
    default:
      return `Карта ${currency}`;
  }
}

function readRatesCache(): FxRates | null {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FxRates>;
    if (
      parsed &&
      Number.isFinite(parsed.usdSell) &&
      (parsed.usdSell || 0) > 20 &&
      Number.isFinite(parsed.eurSell) &&
      (parsed.eurSell || 0) > 20
    ) {
      return {
        usdBuy: Number(parsed.usdBuy) || Number(parsed.usdSell),
        usdSell: Number(parsed.usdSell),
        eurBuy: Number(parsed.eurBuy) || Number(parsed.eurSell),
        eurSell: Number(parsed.eurSell),
        updatedAt: Number(parsed.updatedAt) || Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveRatesCache(rates: FxRates): void {
  try {
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify(rates));
  } catch {
    // ignore quota errors
  }
}

/**
 * Fetches live USD/UAH and EUR/UAH rates from Monobank public endpoint
 */
export async function fetchMonoPublicRates(force = false): Promise<FxRates | null> {
  const cached = readRatesCache();
  const now = Date.now();

  if (cached) {
    const age = now - cached.updatedAt;
    if ((!force && age < RATES_CACHE_TTL_MS) || (force && age < RATES_FORCE_COOLDOWN_MS)) {
      return cached;
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('https://api.monobank.ua/bank/currency', {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return cached;

    const list = (await res.json()) as MonoCurrencyRow[];
    if (!Array.isArray(list)) return cached;

    const usd = list.find((r) => r.currencyCodeA === 840 && r.currencyCodeB === 980);
    const eur = list.find((r) => r.currencyCodeA === 978 && r.currencyCodeB === 980);

    const usdSell = round2(Number(usd?.rateSell || usd?.rateCross || usd?.rateBuy));
    const usdBuy = round2(Number(usd?.rateBuy || usdSell));
    const eurSell = round2(Number(eur?.rateSell || eur?.rateCross || eur?.rateBuy));
    const eurBuy = round2(Number(eur?.rateBuy || eurSell));

    if (!Number.isFinite(usdSell) || usdSell <= 20 || !Number.isFinite(eurSell) || eurSell <= 20) {
      return cached;
    }

    const fresh: FxRates = {
      usdBuy,
      usdSell,
      eurBuy,
      eurSell,
      updatedAt: Date.now(),
    };
    saveRatesCache(fresh);
    return fresh;
  } catch {
    return cached;
  } finally {
    window.clearTimeout(timer);
  }
}

export function getMonoCooldownSeconds(): number {
  try {
    const raw = localStorage.getItem(LAST_MONO_SYNC_KEY);
    const last = raw ? Number(raw) : 0;
    if (!Number.isFinite(last) || last <= 0) return 0;
    const elapsed = Date.now() - last;
    if (elapsed >= MONO_SYNC_COOLDOWN_MS) return 0;
    return Math.ceil((MONO_SYNC_COOLDOWN_MS - elapsed) / 1000);
  } catch {
    return 0;
  }
}

function recordMonoSyncTimestamp(): void {
  try {
    localStorage.setItem(LAST_MONO_SYNC_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

export async function fetchMonoClientData(token: string): Promise<{
  clientName: string;
  accounts: AccountItem[];
  jars: JarItem[];
  syncedAt: number;
}> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new Error('Введите токен Monobank.');
  }

  const cooldown = getMonoCooldownSeconds();
  if (cooldown > 0) {
    throw new MonoCooldownError(cooldown);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch('https://api.monobank.ua/personal/client-info', {
      method: 'GET',
      headers: {
        'X-Token': cleanToken,
      },
      signal: controller.signal,
    });

    if (res.status === 429) {
      recordMonoSyncTimestamp();
      throw new MonoCooldownError(60);
    }

    if (res.status === 401 || res.status === 403) {
      throw new Error('Неверный или отозванный токен Monobank.');
    }

    if (!res.ok) {
      throw new Error(`Ошибка Monobank API (${res.status}).`);
    }

    recordMonoSyncTimestamp();
    const raw = (await res.json()) as MonoRawClientInfo;

    const accounts: AccountItem[] = [];
    for (const acc of raw.accounts || []) {
      const currency = codeToCurrency(acc.currencyCode);
      if (!currency) continue;

      const creditLimit = round2((Number(acc.creditLimit) || 0) / 100);
      // CRITICAL: Monobank balance includes creditLimit, so own funds = (balance - creditLimit) / 100
      const ownBalance = round2(((Number(acc.balance) || 0) - (Number(acc.creditLimit) || 0)) / 100);

      // Hide empty auxiliary state cards automatically
      if (
        (acc.type === 'eAid' || acc.type === 'madeInUkraine' || acc.type === 'yellow') &&
        Math.abs(ownBalance) < 0.01
      ) {
        continue;
      }

      const pan = Array.isArray(acc.maskedPan) && acc.maskedPan[0] ? acc.maskedPan[0] : '';
      const last4 = pan.length >= 4 ? `•• ${pan.slice(-4)}` : undefined;

      accounts.push({
        id: `mono-acc-${acc.id}`,
        name: mapMonoAccountTitle(acc.type, currency),
        subtitle: last4,
        currency,
        balance: ownBalance,
        creditLimit: creditLimit > 0 ? creditLimit : undefined,
        source: 'mono',
        monoType: acc.type,
      });
    }

    const jars: JarItem[] = [];
    for (const jar of raw.jars || []) {
      const currency = codeToCurrency(jar.currencyCode);
      if (!currency) continue;

      jars.push({
        id: `mono-jar-${jar.id}`,
        name: (jar.title || 'Банка').trim(),
        currency,
        balance: round2((Number(jar.balance) || 0) / 100),
        goal: jar.goal ? round2(Number(jar.goal) / 100) : 0,
        source: 'mono',
      });
    }

    return {
      clientName: (raw.name || '').trim(),
      accounts,
      jars,
      syncedAt: Date.now(),
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Monobank API не ответил вовремя. Попробуйте ещё раз.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}
