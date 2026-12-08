import {
  AccountItem,
  BondItem,
  Currency,
  InstallmentItem,
  JarItem,
  PortfolioState,
} from '../types';

const V2_STATE_KEY = 'finmon_v2_state';
const MONO_TOKEN_KEY = 'finmon_v2_mono_token';

export function createEmptyState(): PortfolioState {
  return {
    version: 2,
    updatedAt: Date.now(),
    rates: {
      usdBuy: 41.1,
      usdSell: 41.5,
      eurBuy: 44.6,
      eurSell: 45.2,
      updatedAt: 0,
    },
    accounts: [],
    jars: [],
    bonds: [],
    installments: [],
    hiddenMonoIds: [],
    burnRateUah: 15000,
    targetGoalUah: 1000000,
    displayCurrency: 'UAH',
    privacyMode: false,
  };
}

function readNum(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function normalizeCurrency(raw: unknown): Currency {
  if (raw === 'USD' || raw === 'EUR' || raw === 'UAH') return raw;
  return 'UAH';
}

function migrateFromV1(): PortfolioState | null {
  const v1Bonds = readJson<any[]>('finmon_bonds');
  const v1Jars = readJson<any[]>('finmon_jars');
  const v1Inst = readJson<any[]>('finmon_installments');
  const v1Black = readNum('finmon_blackCard');
  const v1White = readNum('finmon_whiteCard');

  if (!v1Bonds && !v1Jars && v1Black === null && v1White === null) {
    return null;
  }

  const usdRate = readNum('finmon_usdRate') || 45.25;
  const eurRate = readNum('finmon_eurRate') || 49.2;
  const burnRate = readNum('finmon_burnRate') || 15000;

  const accounts: AccountItem[] = [];
  if (v1Black !== null) {
    accounts.push({
      id: 'v1-black-card',
      name: 'Чёрная карта',
      currency: 'UAH',
      balance: v1Black,
      source: 'manual',
      v1Migrated: true,
    });
  }
  if (v1White !== null) {
    accounts.push({
      id: 'v1-white-card',
      name: 'Белая карта',
      currency: 'UAH',
      balance: v1White,
      source: 'manual',
      v1Migrated: true,
    });
  }

  const jars: JarItem[] = Array.isArray(v1Jars)
    ? v1Jars
        .filter((j) => j && !(j.id === 'capital_transit' && Number(j.balance) === 0))
        .map((j) => ({
          id: String(j.id || `jar-${Math.random().toString(36).slice(2, 7)}`),
          name: String(j.name || 'Банка'),
          currency: normalizeCurrency(j.currency),
          balance: Number(j.balance) || 0,
          goal: Number(j.goal) || 0,
          source: 'manual' as const,
          v1Migrated: true,
        }))
    : [];

  const bonds: BondItem[] = Array.isArray(v1Bonds)
    ? v1Bonds.map((b) => ({
        id: String(b.id || `bond-${b.code}-${Date.now()}`),
        code: String(b.code || '000000'),
        name: String(b.name || `ОВДП ${b.code || ''}`).trim(),
        currency: normalizeCurrency(b.currency),
        units: Math.max(1, Number(b.units) || 1),
        totalInvested: Number(b.totalInvested) || 0,
        nominalRate: Number(b.nominalRate) || 0,
        couponPayment: Number(b.couponPayment) || 0,
        couponFrequencyMonths: Number(b.couponFrequencyMonths) || 6,
        nextPaymentDate: String(b.nextPaymentDate || new Date().toISOString().slice(0, 10)),
        maturityDate: String(b.maturityDate || '2029-01-01'),
      }))
    : [];

  const installments: InstallmentItem[] = Array.isArray(v1Inst)
    ? v1Inst.map((i) => ({
        id: String(i.id || `inst-${Date.now()}`),
        merchant: String(i.merchant || 'Рассрочка'),
        totalAmount: Number(i.totalAmount) || 0,
        monthlyPayment: Number(i.monthlyPayment) || 0,
        paymentDay: Number(i.paymentDay) || 1,
        remainingMonths: Math.max(0, Number(i.remainingMonths) || 0),
        totalMonths: Math.max(1, Number(i.totalMonths) || 1),
      }))
    : [];

  const migrated: PortfolioState = {
    version: 2,
    updatedAt: Date.now(),
    rates: {
      usdBuy: usdRate,
      usdSell: usdRate,
      eurBuy: eurRate,
      eurSell: eurRate,
      updatedAt: 0,
    },
    accounts,
    jars,
    bonds,
    installments,
    hiddenMonoIds: [],
    burnRateUah: burnRate,
    targetGoalUah: 1000000,
    displayCurrency: 'UAH',
    privacyMode: false,
  };

  saveStateLocal(migrated);
  return migrated;
}

export function loadInitialState(): PortfolioState {
  const saved = readJson<Partial<PortfolioState>>(V2_STATE_KEY);
  if (saved && saved.version === 2 && Array.isArray(saved.accounts) && Array.isArray(saved.bonds)) {
    const empty = createEmptyState();
    return {
      ...empty,
      ...saved,
      rates: { ...empty.rates, ...(saved.rates || {}) },
      accounts: saved.accounts,
      jars: Array.isArray(saved.jars) ? saved.jars : [],
      bonds: saved.bonds,
      installments: Array.isArray(saved.installments) ? saved.installments : [],
      hiddenMonoIds: Array.isArray(saved.hiddenMonoIds) ? saved.hiddenMonoIds : [],
    };
  }

  return migrateFromV1() || createEmptyState();
}

export function saveStateLocal(state: PortfolioState): void {
  try {
    localStorage.setItem(V2_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getStoredMonoToken(): string {
  try {
    return localStorage.getItem(MONO_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredMonoToken(token: string): void {
  try {
    const clean = token.trim();
    if (clean) localStorage.setItem(MONO_TOKEN_KEY, clean);
    else localStorage.removeItem(MONO_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/**
 * Replaces live Monobank accounts/jars AND any temporary v1-migrated cards/jars
 * while preserving user-created manual external accounts/jars and all bonds/installments.
 */
export function mergeMonoSyncIntoState(
  prev: PortfolioState,
  mono: { clientName: string; accounts: AccountItem[]; jars: JarItem[]; syncedAt: number }
): PortfolioState {
  const manualAccounts = prev.accounts.filter((a) => a.source === 'manual' && !a.v1Migrated);
  const manualJars = prev.jars.filter((j) => j.source === 'manual' && !j.v1Migrated);

  return {
    ...prev,
    updatedAt: Date.now(),
    monoClientName: mono.clientName || prev.monoClientName,
    monoLastSyncAt: mono.syncedAt,
    accounts: [...mono.accounts, ...manualAccounts],
    jars: [...mono.jars, ...manualJars],
  };
}

/**
 * Exports clean JSON backup without sensitive API tokens
 */
export function exportPortfolioJson(state: PortfolioState): void {
  const payload: PortfolioState = {
    ...state,
    version: 2,
    updatedAt: Date.now(),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `finmon_backup_${dateStr}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Parses either FinMon v2 JSON backup or legacy v1 finmon_backup_package JSON
 */
export function parseImportedPortfolioJson(rawText: string): PortfolioState {
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Некорректный JSON-файл.');
  }

  // FinMon v2 native format
  if (parsed.version === 2 && Array.isArray(parsed.bonds) && Array.isArray(parsed.accounts)) {
    const base = createEmptyState();
    return {
      ...base,
      ...parsed,
      version: 2,
      updatedAt: Date.now(),
      rates: { ...base.rates, ...(parsed.rates || {}) },
      accounts: parsed.accounts,
      jars: Array.isArray(parsed.jars) ? parsed.jars : [],
      bonds: parsed.bonds,
      installments: Array.isArray(parsed.installments) ? parsed.installments : [],
      hiddenMonoIds: Array.isArray(parsed.hiddenMonoIds) ? parsed.hiddenMonoIds : [],
    };
  }

  // Legacy FinMon v1 backup format
  const v1Data = parsed.format === 'finmon_backup_package' && parsed.data ? parsed.data : parsed;
  if (!Array.isArray(v1Data.bonds) || !Array.isArray(v1Data.jars)) {
    throw new Error('Формат файла не распознан как резервная копия FinMon.');
  }

  const usdRate = Number(v1Data.usdRate) > 10 ? Number(v1Data.usdRate) : 45.25;
  const eurRate = Number(v1Data.eurRate) > 10 ? Number(v1Data.eurRate) : 49.2;
  const base = createEmptyState();

  const accounts: AccountItem[] = [];
  if (typeof v1Data.blackCardBalance === 'number') {
    accounts.push({
      id: 'v1-black-card',
      name: 'Чёрная карта',
      currency: 'UAH',
      balance: v1Data.blackCardBalance,
      source: 'manual',
      v1Migrated: true,
    });
  }
  if (typeof v1Data.whiteCardBalance === 'number') {
    accounts.push({
      id: 'v1-white-card',
      name: 'Белая карта',
      currency: 'UAH',
      balance: v1Data.whiteCardBalance,
      source: 'manual',
      v1Migrated: true,
    });
  }

  const jars: JarItem[] = v1Data.jars.map((j: any) => ({
    id: String(j.id || `jar-${Date.now()}`),
    name: String(j.name || 'Банка'),
    currency: normalizeCurrency(j.currency),
    balance: Number(j.balance) || 0,
    goal: Number(j.goal) || 0,
    source: 'manual',
    v1Migrated: true,
  }));

  const bonds: BondItem[] = v1Data.bonds.map((b: any) => ({
    id: String(b.id || `bond-${b.code}-${Date.now()}`),
    code: String(b.code || '000000'),
    name: String(b.name || `ОВДП ${b.code || ''}`).trim(),
    currency: normalizeCurrency(b.currency),
    units: Math.max(1, Number(b.units) || 1),
    totalInvested: Number(b.totalInvested) || 0,
    nominalRate: Number(b.nominalRate) || 0,
    couponPayment: Number(b.couponPayment) || 0,
    couponFrequencyMonths: Number(b.couponFrequencyMonths) || 6,
    nextPaymentDate: String(b.nextPaymentDate || new Date().toISOString().slice(0, 10)),
    maturityDate: String(b.maturityDate || '2029-01-01'),
  }));

  const installments: InstallmentItem[] = Array.isArray(v1Data.installments)
    ? v1Data.installments.map((i: any) => ({
        id: String(i.id || `inst-${Date.now()}`),
        merchant: String(i.merchant || 'Рассрочка'),
        totalAmount: Number(i.totalAmount) || 0,
        monthlyPayment: Number(i.monthlyPayment) || 0,
        paymentDay: Number(i.paymentDay) || 1,
        remainingMonths: Math.max(0, Number(i.remainingMonths) || 0),
        totalMonths: Math.max(1, Number(i.totalMonths) || 1),
      }))
    : [];

  return {
    ...base,
    updatedAt: Date.now(),
    rates: {
      usdBuy: usdRate,
      usdSell: usdRate,
      eurBuy: eurRate,
      eurSell: eurRate,
      updatedAt: 0,
    },
    accounts,
    jars,
    bonds,
    installments,
    burnRateUah: Number(v1Data.burnRate) > 0 ? Number(v1Data.burnRate) : 15000,
  };
}
