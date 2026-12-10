import { BondItem, Currency, FxRates } from '../types';

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  UAH: '₴',
  USD: '$',
  EUR: '€',
};

export function getEffectiveRates(rates: FxRates): { usd: number; eur: number } {
  const usd =
    rates.customUsd && Number.isFinite(rates.customUsd) && rates.customUsd > 10
      ? rates.customUsd
      : rates.usdBuy || rates.usdSell;
  const eur =
    rates.customEur && Number.isFinite(rates.customEur) && rates.customEur > 10
      ? rates.customEur
      : rates.eurBuy || rates.eurSell;
  return {
    usd: usd > 0 ? usd : 41.5,
    eur: eur > 0 ? eur : 45.2,
  };
}

export function toUah(amount: number, currency: Currency, rates: FxRates): number {
  if (!Number.isFinite(amount)) return 0;
  const eff = getEffectiveRates(rates);
  if (currency === 'USD') return amount * eff.usd;
  if (currency === 'EUR') return amount * eff.eur;
  return amount;
}

export function fromUah(amountUah: number, currency: Currency, rates: FxRates): number {
  if (!Number.isFinite(amountUah)) return 0;
  const eff = getEffectiveRates(rates);
  if (currency === 'USD') return eff.usd > 0 ? amountUah / eff.usd : 0;
  if (currency === 'EUR') return eff.eur > 0 ? amountUah / eff.eur : 0;
  return amountUah;
}

export function formatMoney(
  amount: number,
  currency: Currency = 'UAH',
  privacy = false,
  compact = false
): string {
  const sym = CURRENCY_SYMBOL[currency];
  if (privacy) {
    return currency === 'UAH' ? `•••• ${sym}` : `${sym}••••`;
  }

  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const absVal = Math.abs(safe);

  if (compact && absVal >= 10000) {
    const thousands = absVal / 1000;
    const formattedK = thousands.toLocaleString('uk-UA', {
      maximumFractionDigits: 1,
    });
    const sign = isNeg ? '−' : '';
    return currency === 'UAH' ? `${sign}${formattedK}k ${sym}` : `${sign}${sym}${formattedK}k`;
  }

  const decimals = compact ? 0 : 2;
  const formatted = new Intl.NumberFormat(currency === 'UAH' ? 'uk-UA' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absVal);

  const sign = isNeg ? '−' : '';
  return currency === 'UAH' ? `${sign}${formatted} ${sym}` : `${sign}${sym}${formatted}`;
}

export interface TimelineEvent {
  id: string;
  date: string;
  daysFromNow: number;
  code: string;
  kind: 'coupon' | 'maturity';
  amount: number;
  currency: Currency;
}

function addMonthsIso(isoDate: string, months: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month + months, day));
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

/**
 * Generates chronological coupon & maturity timeline from bond holdings
 */
export function buildCouponTimeline(bonds: BondItem[], monthsAhead = 12): TimelineEvent[] {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const cutoffIso = addMonthsIso(todayIso, monthsAhead) || '2099-12-31';
  const events: TimelineEvent[] = [];

  for (const bond of bonds) {
    if (bond.units <= 0) continue;
    const freq = Math.max(1, bond.couponFrequencyMonths || 6);
    const matDate = bond.maturityDate || '2099-12-31';
    let cursor: string | null = bond.couponPayment > 0 ? bond.nextPaymentDate : null;
    let guard = 0;

    while (cursor && cursor <= cutoffIso && cursor <= matDate && guard < 40) {
      guard++;
      const daysFromNow = diffDaysIso(todayIso, cursor);
      // Include upcoming events, or first coupon if slightly overdue (< 14 days) so user notices
      if (daysFromNow >= -14) {
        events.push({
          id: `${bond.id}-c-${cursor}`,
          date: cursor,
          daysFromNow,
          code: bond.code,
          kind: 'coupon',
          amount: bond.couponPayment,
          currency: bond.currency || 'UAH',
        });
      }
      cursor = addMonthsIso(cursor, freq);
    }

    if (bond.maturityDate && bond.maturityDate >= todayIso && bond.maturityDate <= cutoffIso) {
      events.push({
        id: `${bond.id}-m-${bond.maturityDate}`,
        date: bond.maturityDate,
        daysFromNow: diffDaysIso(todayIso, bond.maturityDate),
        code: bond.code,
        kind: 'maturity',
        amount: bond.units * 1000,
        currency: bond.currency || 'UAH',
      });
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export interface GoalProjection {
  monthsLeft: number;
  yearsPart: number;
  monthsPart: number;
  finishLabel: string;
  passiveMonthlyAtGoal: number;
  compoundGain: number;
}

export function projectGoal(
  currentUah: number,
  targetUah: number,
  monthlySaveUah: number,
  annualRatePct: number
): GoalProjection {
  const safeRate = Math.max(0, annualRatePct);
  const monthlyRate = safeRate / 100 / 12;

  if (currentUah >= targetUah) {
    return {
      monthsLeft: 0,
      yearsPart: 0,
      monthsPart: 0,
      finishLabel: 'Цель достигнута',
      passiveMonthlyAtGoal: Math.round(currentUah * monthlyRate),
      compoundGain: 0,
    };
  }

  const contrib = Math.max(100, monthlySaveUah);
  let capital = Math.max(0, currentUah);
  let months = 0;
  let totalContrib = 0;

  while (capital < targetUah && months < 360) {
    months++;
    capital += capital * monthlyRate + contrib;
    totalContrib += contrib;
  }

  const yearsPart = Math.floor(months / 12);
  const monthsPart = months % 12;
  const finish = new Date();
  finish.setMonth(finish.getMonth() + months);
  const monthNames = [
    'янв',
    'фев',
    'мар',
    'апр',
    'май',
    'июн',
    'июл',
    'авг',
    'сен',
    'окт',
    'ноя',
    'дек',
  ];

  return {
    monthsLeft: months,
    yearsPart,
    monthsPart,
    finishLabel: `${monthNames[finish.getMonth()]} ${finish.getFullYear()}`,
    passiveMonthlyAtGoal: Math.round(targetUah * monthlyRate),
    compoundGain: Math.max(0, Math.round(capital - currentUah - totalContrib)),
  };
}
