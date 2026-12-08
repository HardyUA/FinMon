import {
  OvdpBond,
  MonobankJar,
  Installment,
  FinancialMutation,
  Currency,
} from '../types';

export interface CurrencyRates {
  usdRate: number;
  eurRate: number;
}

const DEFAULT_RATES: CurrencyRates = {
  usdRate: 45.25,
  eurRate: 49.2,
};

/**
 * Converts an amount from a given currency to UAH.
 */
export function toUah(
  amount: number,
  currency: Currency | undefined = 'UAH',
  rates: CurrencyRates = DEFAULT_RATES
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === 'USD') return amount * rates.usdRate;
  if (currency === 'EUR') return amount * rates.eurRate;
  return amount;
}

/**
 * Converts a UAH amount into a target currency.
 */
export function fromUah(
  amountUah: number,
  currency: Currency | undefined = 'UAH',
  rates: CurrencyRates = DEFAULT_RATES
): number {
  if (!Number.isFinite(amountUah)) return 0;
  if (currency === 'USD') return rates.usdRate > 0 ? amountUah / rates.usdRate : 0;
  if (currency === 'EUR') return rates.eurRate > 0 ? amountUah / rates.eurRate : 0;
  return amountUah;
}

/**
 * Format currency with locale
 */
export function formatUah(amount: number): string {
  return (
    new Intl.NumberFormat('uk-UA', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount) + ' ₴'
  );
}

export function formatUsd(amount: number): string {
  return (
    '$' +
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  );
}

export function formatEur(amount: number): string {
  return (
    '€' +
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  );
}

export function formatCurrency(amount: number, currency: Currency = 'UAH'): string {
  if (currency === 'USD') return formatUsd(amount);
  if (currency === 'EUR') return formatEur(amount);
  return formatUah(amount);
}

/**
 * Calculates weighted average rate for OVDP portfolio (UAH-weighted across currencies)
 */
export function calculateWeightedAverageRate(
  bonds: OvdpBond[],
  rates: CurrencyRates = DEFAULT_RATES
): number {
  const totalInvestedUah = bonds.reduce(
    (sum, b) => sum + toUah(b.totalInvested, b.currency, rates),
    0
  );
  if (totalInvestedUah <= 0) return 0;
  const weightedSum = bonds.reduce(
    (sum, b) => sum + b.nominalRate * toUah(b.totalInvested, b.currency, rates),
    0
  );
  return weightedSum / totalInvestedUah;
}

/**
 * Calculates annual and monthly coupon flow in UAH equivalent
 */
export function calculateCouponFlow(
  bonds: OvdpBond[],
  rates: CurrencyRates = DEFAULT_RATES
) {
  const annual = bonds.reduce((sum, b) => {
    const annualMultiplier = 12 / (b.couponFrequencyMonths || 6);
    const couponUah = toUah(b.couponPayment, b.currency, rates);
    return sum + couponUah * annualMultiplier;
  }, 0);

  return {
    annual: Math.round(annual * 100) / 100,
    monthly: Math.round((annual / 12) * 100) / 100,
  };
}

/**
 * Returns the bond with the earliest upcoming coupon payment date
 */
export function getNearestBondCoupon(bonds: OvdpBond[]): OvdpBond | null {
  if (!Array.isArray(bonds) || bonds.length === 0) return null;
  const todayIso = new Date().toISOString().slice(0, 10);
  const sorted = [...bonds].sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate));
  return sorted.find((b) => b.nextPaymentDate >= todayIso) || sorted[0];
}

/**
 * Generates formatted Markdown snapshot of all assets for Obsidian / Notion
 */
export function generateMarkdownSnapshot(params: {
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur?: number;
  blackCardBalance: number;
  whiteCardBalance?: number;
  usdRate: number;
  eurRate?: number;
  bonds: OvdpBond[];
  jars: MonobankJar[];
  installments: Installment[];
}): string {
  const {
    netWorthUah,
    netWorthUsd,
    netWorthEur,
    blackCardBalance,
    whiteCardBalance = 0,
    usdRate,
    eurRate = DEFAULT_RATES.eurRate,
    bonds,
    jars,
    installments,
  } = params;
  const today = new Date().toISOString().split('T')[0];
  const rates: CurrencyRates = { usdRate, eurRate };

  const totalOvdpUah = bonds.reduce(
    (s, b) => s + toUah(b.totalInvested, b.currency, rates),
    0
  );
  const totalUnits = bonds.reduce((s, b) => s + b.units, 0);
  const couponFlow = calculateCouponFlow(bonds, rates);
  const avgRate = calculateWeightedAverageRate(bonds, rates);
  const eurValue = netWorthEur ?? (eurRate > 0 ? netWorthUah / eurRate : 0);

  let md = `# FinMon Portfolio Snapshot (${today})\n\n`;
  md += `> **Капитал (Net Worth):** ${formatUah(netWorthUah)} (${formatUsd(netWorthUsd)} · ${formatEur(eurValue)})\n`;
  md += `> **Курсы:** 1 USD = ${usdRate.toFixed(2)} ₴ | 1 EUR = ${eurRate.toFixed(2)} ₴ | **Чёрная:** ${formatUah(blackCardBalance)} | **Белая:** ${formatUah(whiteCardBalance)}\n\n`;

  md += `## 1. Портфель ОВДП\n\n`;
  md += `**Итого в ОВДП:** ${formatUah(totalOvdpUah)} (${totalUnits} шт.) | Средняя ставка: **${avgRate.toFixed(2)}%**\n`;
  md += `**Купонный поток:** ${formatUah(couponFlow.annual)}/год (${formatUah(couponFlow.monthly)}/мес)\n\n`;
  md += `| Код | Валюта | Штук | Вложено | Ставка | Купон | Ближайшая выплата | Погашение |\n`;
  md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;
  bonds.forEach((b) => {
    const cur = b.currency || 'UAH';
    md += `| ${b.code} | ${cur} | ${b.units} | ${formatCurrency(b.totalInvested, cur)} | ${b.nominalRate}% | ${formatCurrency(b.couponPayment, cur)} | ${b.nextPaymentDate} | ${b.maturityDate} |\n`;
  });

  md += `\n## 2. Банки Monobank\n\n`;
  md += `| Название | Баланс | Цель | Валюта | Прогресс |\n`;
  md += `| :--- | :--- | :--- | :--- | :--- |\n`;
  jars.forEach((j) => {
    const pct = j.goal > 0 ? ((j.balance / j.goal) * 100).toFixed(1) + '%' : '—';
    md += `| ${j.name} | ${formatCurrency(j.balance, j.currency)} | ${j.goal > 0 ? formatCurrency(j.goal, j.currency) : '—'} | ${j.currency} | ${pct} |\n`;
  });

  md += `\n## 3. Рассрочки\n\n`;
  if (installments.length === 0) {
    md += `*Активных рассрочек нет.*\n`;
  } else {
    md += `| Продавец | Сумма | Платёж/мес | День | Осталось |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- |\n`;
    installments.forEach((i) => {
      md += `| ${i.merchant} | ${formatUah(i.totalAmount)} | ${formatUah(i.monthlyPayment)} | ${i.paymentDay}-е | ${i.remainingMonths}/${i.totalMonths} мес |\n`;
    });
  }

  md += `\n---\n*Экспортировано из FinMon*`;
  return md;
}

export interface MillionCountdownProjection {
  monthsLeft: number;
  yearsLeft: number;
  monthsRemainingInYear: number;
  projectedDateString: string;
  totalContributions: number;
  totalCompoundGain: number;
  projectedMonthlyCoupon: number;
}

export function simulateTimeToTarget(
  startCapital: number,
  target: number,
  monthlyContribution: number,
  annualRatePercent: number = 16.0
): MillionCountdownProjection {
  if (startCapital >= target) {
    const monthlyRate = annualRatePercent / 100 / 12;
    return {
      monthsLeft: 0,
      yearsLeft: 0,
      monthsRemainingInYear: 0,
      projectedDateString: 'Цель достигнута',
      totalContributions: 0,
      totalCompoundGain: 0,
      projectedMonthlyCoupon: Math.round(startCapital * monthlyRate),
    };
  }

  const effectiveContrib = Math.max(100, monthlyContribution);
  const monthlyRate = annualRatePercent / 100 / 12;
  let capital = startCapital;
  let months = 0;
  let totalContrib = 0;
  const maxMonths = 360;

  while (capital < target && months < maxMonths) {
    months++;
    capital += capital * monthlyRate + effectiveContrib;
    totalContrib += effectiveContrib;
  }

  const yearsLeft = Math.floor(months / 12);
  const monthsRemainingInYear = months % 12;

  const targetDate = new Date();
  targetDate.setMonth(targetDate.getMonth() + months);
  const monthNames = [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ];
  const projectedDateString = `${monthNames[targetDate.getMonth()]} ${targetDate.getFullYear()}`;
  const totalCompoundGain = Math.max(0, Math.round(capital - startCapital - totalContrib));
  const projectedMonthlyCoupon = Math.round(capital * monthlyRate);

  return {
    monthsLeft: months,
    yearsLeft,
    monthsRemainingInYear,
    projectedDateString,
    totalContributions: totalContrib,
    totalCompoundGain,
    projectedMonthlyCoupon,
  };
}

/**
 * Extracts deterministic portfolio mutations from natural language commands
 */
export function extractNaturalLanguageMutations(
  query: string | undefined,
  p: any
): FinancialMutation[] {
  if (!query) return [];
  const q = query.toLowerCase();
  const mutations: FinancialMutation[] = [];

  const parseAmount = (text: string): number | null => {
    const kMatch = text.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
    if (kMatch) {
      return parseFloat(kMatch[1].replace(',', '.')) * 1000;
    }
    const symMatch = text.match(/[$€]\s*(\d+(?:[.,]\d+)?)/);
    if (symMatch) {
      return parseFloat(symMatch[1].replace(',', '.'));
    }
    const afterMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:\$|€|долл|usd|евро|eur)/);
    if (afterMatch) {
      return parseFloat(afterMatch[1].replace(',', '.'));
    }
    const numMatch = text.match(/(\d[\d\s]*(?:[.,]\d+)?)/);
    if (numMatch) {
      const clean = numMatch[1].replace(/\s+/g, '').replace(',', '.');
      const val = parseFloat(clean);
      return Number.isFinite(val) ? val : null;
    }
    return null;
  };

  const now = Date.now();

  // 0. Quick inline income split
  if (
    (q.includes('преми') || q.includes('бонус') || q.includes('доход') || q.includes('зарплат')) &&
    (q.includes('распредели') || q.includes('сплит') || q.includes('раскидай'))
  ) {
    const income = parseAmount(q) || 25000;
    const cushionBal = Number(p?.cushionBalance) || 0;
    const cushionGoal = Number(p?.cushionGoal) || 50000;
    const cushionDeficit = Math.max(0, cushionGoal - cushionBal);
    const usdRate = Number(p?.usdRate) || DEFAULT_RATES.usdRate;

    const cushionAdd = Math.min(cushionDeficit, Math.round(income * 0.25));
    const ovdpBudget = Math.round(income * 0.4);
    const ovdpLots = Math.floor(ovdpBudget / 1050);
    const ovdpSpent = ovdpLots * 1050;
    const usdBudget = Math.round(income * 0.2);
    const usdAdd = usdRate > 0 ? Math.round((usdBudget / usdRate) * 100) / 100 : 0;
    const cardRemainder = Math.max(0, Math.round(income - cushionAdd - ovdpSpent - usdBudget));

    if (cushionAdd > 0) {
      mutations.push({
        id: `mut-${now}-c`,
        type: 'JAR_UPDATE',
        target: 'cushion',
        action: 'add',
        amount: cushionAdd,
        currency: 'UAH',
        description: `Подушка +${formatUah(cushionAdd)}`,
      });
    }
    if (ovdpLots > 0) {
      mutations.push({
        id: `mut-${now}-o`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units: ovdpLots,
        pricePerUnit: 1050,
        amount: ovdpSpent,
        currency: 'UAH',
        description: `ОВДП +${ovdpLots} шт. (${formatUah(ovdpSpent)})`,
      });
    }
    if (usdAdd > 0) {
      mutations.push({
        id: `mut-${now}-u`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: 'add',
        amount: usdAdd,
        currency: 'USD',
        description: `Валюта +${formatUsd(usdAdd)}`,
      });
    }
    if (cardRemainder > 0) {
      mutations.push({
        id: `mut-${now}-b`,
        type: 'CARD_UPDATE',
        target: 'blackCard',
        action: 'add',
        amount: cardRemainder,
        currency: 'UAH',
        description: `Чёрная карта +${formatUah(cardRemainder)}`,
      });
    }
    return mutations;
  }

  // 1. Cushion (Подушка)
  if (q.includes('подушк')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('стал');
      const isSub = q.includes('снял') || q.includes('взял') || q.includes('потратил') || q.includes('минус');
      const isTransferFromCard = q.includes('с карты') || q.includes('перевел') || q.includes('перекинул');

      if (isTransferFromCard) {
        mutations.push({
          id: `mut-${now}-1`,
          type: 'TRANSFER',
          from: 'blackCard',
          to: 'cushion',
          action: 'add',
          amount: amt,
          currency: 'UAH',
          description: `Перевод ${formatUah(amt)} с Чёрной карты в «Подушку»`,
        });
      } else {
        mutations.push({
          id: `mut-${now}-1`,
          type: 'JAR_UPDATE',
          target: 'cushion',
          action: isSet ? 'set' : isSub ? 'subtract' : 'add',
          amount: amt,
          currency: 'UAH',
          description: isSet
            ? `Баланс «Подушки»: ${formatUah(amt)}`
            : isSub
            ? `Списание из «Подушки»: -${formatUah(amt)}`
            : `Пополнение «Подушки»: +${formatUah(amt)}`,
        });
      }
    }
  }
  // 2. EUR (Евро / €)
  else if (q.includes('евро') || q.includes('eur') || q.includes('€')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('стал');
      const isSub = q.includes('снял') || q.includes('продал') || q.includes('потратил') || q.includes('минус');
      mutations.push({
        id: `mut-${now}-eur`,
        type: 'JAR_UPDATE',
        target: 'eur',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'EUR',
        description: isSet
          ? `Баланс счета EUR: ${formatEur(amt)}`
          : isSub
          ? `Списание со счета EUR: -${formatEur(amt)}`
          : `Пополнение счета EUR: +${formatEur(amt)}`,
      });
    }
  }
  // 3. USD (Доллары / $)
  else if (q.includes('доллар') || q.includes('usd') || q.includes('$')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('стал');
      const isSub = q.includes('снял') || q.includes('продал') || q.includes('потратил') || q.includes('минус');
      mutations.push({
        id: `mut-${now}-usd`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'USD',
        description: isSet
          ? `Баланс счета USD: ${formatUsd(amt)}`
          : isSub
          ? `Списание со счета USD: -${formatUsd(amt)}`
          : `Пополнение счета USD: +${formatUsd(amt)}`,
      });
    }
  }
  // 4. White / Black Card
  else if (
    q.includes('бел') ||
    q.includes('черн') ||
    q.includes('чёрн') ||
    q.includes('карту') ||
    q.includes('карте') ||
    q.includes('карта')
  ) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isWhite = q.includes('бел');
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('осталось');
      const isSub = q.includes('снял') || q.includes('потратил') || q.includes('оплатил');
      const label = isWhite ? 'Белой карты' : 'Чёрной карты';
      mutations.push({
        id: `mut-${now}-card`,
        type: 'CARD_UPDATE',
        target: isWhite ? 'whiteCard' : 'blackCard',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'UAH',
        description: isSet
          ? `Баланс ${label}: ${formatUah(amt)}`
          : isSub
          ? `Списание с ${label}: -${formatUah(amt)}`
          : `Пополнение ${label}: +${formatUah(amt)}`,
      });
    }
  }
  // 5. OVDP
  else if (q.includes('овдп') || q.includes('облигац') || q.includes('бумаг') || q.includes('лот')) {
    const unitsMatch = q.match(/(\d+)\s*(?:шт|штук|бумаг|лотов|облигац)?/);
    const units = unitsMatch ? parseInt(unitsMatch[1], 10) : 1;
    if (units > 0 && (q.includes('купил') || q.includes('взял') || q.includes('добавил') || q.includes('+'))) {
      mutations.push({
        id: `mut-${now}-ovdp`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units,
        pricePerUnit: 1050,
        amount: units * 1050,
        currency: 'UAH',
        deductCash: true,
        description: `Покупка ${units} шт. ОВДП (~${formatUah(units * 1050)} с карты)`,
      });
    }
  }
  // 6. Other Jars
  else if (q.includes('техник') || q.includes('здоров')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const target = q.includes('здоров') ? 'health' : 'tech';
      mutations.push({
        id: `mut-${now}-jar`,
        type: 'JAR_UPDATE',
        target,
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение «${target === 'health' ? "Здоров'я" : 'Техника'}»: +${formatUah(amt)}`,
      });
    }
  } else if (q.includes('досуг') || q.includes('игр')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-leisure`,
        type: 'JAR_UPDATE',
        target: 'leisure',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение «Досуг и игры»: +${formatUah(amt)}`,
      });
    }
  } else if (q.includes('бензин')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-gas`,
        type: 'JAR_UPDATE',
        target: 'gas',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение «На бензин»: +${formatUah(amt)}`,
      });
    }
  } else if (q.includes('spotify')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-spotify`,
        type: 'JAR_UPDATE',
        target: 'spotify',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение «На Spotify»: +${formatUah(amt)}`,
      });
    }
  } else if (q.includes('сраклинк') || q.includes('starlink')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-starlink`,
        type: 'JAR_UPDATE',
        target: 'sracklink',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение «На сраклинк»: +${formatUah(amt)}`,
      });
    }
  }

  return mutations;
}
