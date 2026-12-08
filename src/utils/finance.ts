import { OvdpBond, MonobankJar, Installment, AiFinancialTip, FinancialMutation, PortfolioStrategy } from '../types';

/**
 * Calculates real rate of return using Fisher equation:
 * r_real = (1 + r_nominal) / (1 + inflation) - 1
 */
export function calculateFisherRealYield(nominalRatePercent: number, inflationPercent: number): number {
  const rNom = nominalRatePercent / 100;
  const inf = inflationPercent / 100;
  const rReal = (1 + rNom) / (1 + inf) - 1;
  return rReal * 100;
}

/**
 * Calculates quantization of OVDP lots (1 lot ≈ 1 050 ₴ with accrued interest)
 */
export function calculateLotQuantization(freeCashUah: number, lotPriceUah: number = 1050) {
  if (freeCashUah <= 0) {
    return {
      lots: 0,
      change: 0,
      missingForNext: lotPriceUah,
      canBuy: false,
    };
  }

  const lots = Math.floor(freeCashUah / lotPriceUah);
  const change = freeCashUah % lotPriceUah;
  const missingForNext = lots === 0 ? lotPriceUah - freeCashUah : lotPriceUah - change;

  return {
    lots,
    change: Math.round(change * 100) / 100,
    missingForNext: Math.round(missingForNext * 100) / 100,
    canBuy: lots > 0,
  };
}

/**
 * Calculates weighted average rate for OVDP portfolio
 */
export function calculateWeightedAverageRate(bonds: OvdpBond[]): number {
  const totalInvested = bonds.reduce((sum, b) => sum + b.totalInvested, 0);
  if (totalInvested <= 0) return 0;
  const weightedSum = bonds.reduce((sum, b) => sum + b.nominalRate * b.totalInvested, 0);
  return weightedSum / totalInvested;
}

/**
 * Calculates annual and monthly coupon flow
 */
export function calculateCouponFlow(bonds: OvdpBond[]) {
  // Coupon amounts in bonds are semi-annual (frequency = 6)
  const annual = bonds.reduce((sum, b) => {
    const annualMultiplier = 12 / b.couponFrequencyMonths;
    return sum + b.couponPayment * annualMultiplier;
  }, 0);

  return {
    annual: Math.round(annual * 100) / 100,
    monthly: Math.round((annual / 12) * 100) / 100,
  };
}

/**
 * Tax arbitrage calculation:
 * OVDP: 0% tax (16.36% net)
 * Bank Deposit: 14% gross, minus 23% (18% PIT + 5% Military levy) = 10.78% net
 */
export function calculateTaxArbitrage(totalInvestedUah: number, ovdpRate: number = 16.36, depositRate: number = 14.0) {
  const depositTaxRate = 0.23; // 18% НДФЛ + 5% ВЗ
  const depositNetRate = depositRate * (1 - depositTaxRate); // 10.78%
  const annualOvdpNet = (totalInvestedUah * ovdpRate) / 100;
  const annualDepositNet = (totalInvestedUah * depositNetRate) / 100;
  const annualBenefit = annualOvdpNet - annualDepositNet;

  return {
    ovdpRate,
    depositGrossRate: depositRate,
    depositNetRate: Math.round(depositNetRate * 100) / 100,
    taxSavedAnnual: Math.round(annualBenefit * 100) / 100,
  };
}

/**
 * Calculates Portfolio Health Score (0 - 100)
 */
export function calculateHealthScore(params: {
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  totalNetWorthUsd: number;
  monthlyCoupon: number;
  monthlyInstallments: number;
  blackCardBalance: number;
}) {
  const {
    cushionBalance,
    cushionGoal,
    usdBalance,
    totalNetWorthUsd,
    monthlyCoupon,
    monthlyInstallments,
    blackCardBalance,
  } = params;

  // 1. Cushion (max 30 points)
  const cushionRatio = Math.min(1, cushionBalance / (cushionGoal || 50000));
  const cushionScore = Math.round(cushionRatio * 30);

  // 2. USD Diversification (target 25%, max 25 points)
  const usdShare = totalNetWorthUsd > 0 ? (usdBalance / totalNetWorthUsd) * 100 : 0;
  const usdRatio = Math.min(1, usdShare / 25);
  const usdScore = Math.round(usdRatio * 25);

  // 3. Debt coverage by coupons (max 25 points)
  let debtScore = 25;
  if (monthlyInstallments > 0) {
    const coverage = monthlyCoupon / monthlyInstallments;
    debtScore = Math.min(25, Math.round(coverage * 22));
  }

  // 4. Cash Drag management (max 20 points): penalize excessive cash > 30k sitting at 0%
  let cashDragScore = 20;
  if (blackCardBalance > 35000) {
    cashDragScore = 12;
  } else if (blackCardBalance > 20000) {
    cashDragScore = 16;
  }

  const total = Math.min(100, Math.max(0, cushionScore + usdScore + debtScore + cashDragScore));

  return {
    total,
    breakdown: {
      cushionScore,
      usdScore,
      debtScore,
      cashDragScore,
    },
    usdSharePercent: Math.round(usdShare * 10) / 10,
  };
}

/**
 * Format currency with locale
 */
export function formatUah(amount: number): string {
  return new Intl.NumberFormat('uk-UA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount) + ' ₴';
}

export function formatUsd(amount: number): string {
  return '$' + new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/**
 * Generates formatted Markdown snapshot of all assets for Obsidian / Notion
 */
export function generateMarkdownSnapshot(params: {
  netWorthUah: number;
  netWorthUsd: number;
  blackCardBalance: number;
  whiteCardBalance?: number;
  usdRate: number;
  bonds: OvdpBond[];
  jars: MonobankJar[];
  installments: Installment[];
}): string {
  const { netWorthUah, netWorthUsd, blackCardBalance, whiteCardBalance = 0, usdRate, bonds, jars, installments } = params;
  const today = new Date().toISOString().split('T')[0];

  const totalOvdp = bonds.reduce((s, b) => s + b.totalInvested, 0);
  const totalUnits = bonds.reduce((s, b) => s + b.units, 0);
  const couponFlow = calculateCouponFlow(bonds);
  const avgRate = calculateWeightedAverageRate(bonds);

  let md = `# FinMon Portfolio Snapshot (${today})\n\n`;
  md += `> **Совокупный капитал (Net Worth):** ${formatUah(netWorthUah)} (~${formatUsd(netWorthUsd)})\n`;
  md += `> **Курс фиксации:** 1 USD = ${usdRate.toFixed(2)} ₴ | **Черная карта:** ${formatUah(blackCardBalance)} | **Белая карта:** ${formatUah(whiteCardBalance)}\n\n`;

  md += `## 1. Портфель ОВДП (100% Минфин Украины, 0% налога)\n\n`;
  md += `**Итого в ОВДП:** ${formatUah(totalOvdp)} (${totalUnits} шт.) | Средняя ставка: **${avgRate.toFixed(2)}%**\n`;
  md += `**Пассивный купонный поток:** ${formatUah(couponFlow.annual)}/год (${formatUah(couponFlow.monthly)}/мес)\n\n`;
  md += `| Код выпуска | Штук | Вложено (₴) | Номинал (₴) | Ставка | Купон | Ближайшая выплата | Погашение |\n`;
  md += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;
  bonds.forEach((b) => {
    md += `| ${b.code} | ${b.units} | ${b.totalInvested.toFixed(2)} ₴ | ${b.nominalValue.toFixed(2)} ₴ | ${b.nominalRate}% | ${b.couponPayment.toFixed(2)} ₴ | ${b.nextPaymentDate} | ${b.maturityDate} |\n`;
  });

  md += `\n## 2. Целевые банки Monobank\n\n`;
  md += `| Кластер | Название | Баланс | Цель | Валюта | Прогресс |\n`;
  md += `| :--- | :--- | :--- | :--- | :--- | :--- |\n`;
  jars.forEach((j) => {
    const curSymbol = j.currency === 'USD' ? '$' : '₴';
    const pct = j.goal > 0 ? ((j.balance / j.goal) * 100).toFixed(1) + '%' : '—';
    md += `| ${j.cluster} | ${j.name} | ${j.balance.toFixed(2)} ${curSymbol} | ${j.goal.toFixed(2)} ${curSymbol} | ${j.currency} | ${pct} |\n`;
  });

  md += `\n## 3. Рассрочки ("Покупка частинами")\n\n`;
  if (installments.length === 0) {
    md += `*Активных рассрочек нет.*\n`;
  } else {
    md += `| Продавец | Сумма покупки | Платеж/мес | День списания | Осталось |\n`;
    md += `| :--- | :--- | :--- | :--- | :--- |\n`;
    installments.forEach((i) => {
      md += `| ${i.merchant} | ${i.totalAmount.toFixed(2)} ₴ | ${i.monthlyPayment.toFixed(2)} ₴ | ${i.paymentDay}-е число | ${i.remainingMonths}/${i.totalMonths} мес |\n`;
    });
  }

  md += `\n---\n*Экспортировано из FinMon Portfolio & Wealth Tracker*`;
  return md;
}

export interface MillionCountdownProjection {
  monthsLeft: number;
  daysLeft: number;
  yearsLeft: number;
  monthsRemainingInYear: number;
  projectedDateString: string;
  linearMonthsWithoutCoupons: number;
  daysSavedByCoupons: number;
  totalContributions: number;
  totalCompoundGain: number;
}

export interface MillionStats {
  targetUah: number;
  currentNetWorth: number;
  remainingUah: number;
  remainingUsd: number;
  percentCompleted: number;
  percentRemaining: number;
  remainingLots: number;
  nextMilestoneUah: number;
  nextMilestoneLabel: string;
  remainingToNextMilestoneUah: number;
  daysToNextMilestone: number;
  projections: {
    moderate: MillionCountdownProjection;
    standard: MillionCountdownProjection;
    turbo: MillionCountdownProjection;
  };
  calculateCustom: (monthlyContribution: number, rate?: number) => MillionCountdownProjection;
}

export function simulateTimeToTarget(
  startCapital: number,
  target: number,
  monthlyContribution: number,
  annualRatePercent: number = 16.36
): MillionCountdownProjection {
  if (startCapital >= target) {
    return {
      monthsLeft: 0,
      daysLeft: 0,
      yearsLeft: 0,
      monthsRemainingInYear: 0,
      projectedDateString: 'Цель уже достигнута! 🏆',
      linearMonthsWithoutCoupons: 0,
      daysSavedByCoupons: 0,
      totalContributions: 0,
      totalCompoundGain: 0,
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
    const growth = capital * monthlyRate;
    capital += growth + effectiveContrib;
    totalContrib += effectiveContrib;
  }

  const remainingLinear = target - startCapital;
  const linearMonths = Math.ceil(remainingLinear / effectiveContrib);
  const daysSaved = Math.max(0, Math.round((linearMonths - months) * 30.4375));

  const totalDays = Math.round(months * 30.4375);
  const yearsLeft = Math.floor(months / 12);
  const monthsRemainingInYear = months % 12;

  const targetDate = new Date();
  targetDate.setMonth(targetDate.getMonth() + months);
  const monthNames = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];
  const projectedDateString = `${monthNames[targetDate.getMonth()]} ${targetDate.getFullYear()} г.`;
  const totalCompoundGain = Math.max(0, Math.round(target - startCapital - totalContrib));

  return {
    monthsLeft: months,
    daysLeft: totalDays,
    yearsLeft,
    monthsRemainingInYear,
    projectedDateString,
    linearMonthsWithoutCoupons: linearMonths,
    daysSavedByCoupons: daysSaved,
    totalContributions: totalContrib,
    totalCompoundGain,
  };
}

export function calculateMillionMilestoneStats(
  netWorthUah: number,
  usdRate: number = 41.30,
  annualOvdpRate: number = 16.36
): MillionStats {
  const targetUah = 1000000.0;
  const remainingUah = Math.max(0, targetUah - netWorthUah);
  const remainingUsd = usdRate > 0 ? remainingUah / usdRate : 0;
  const percentCompleted = Math.min(100, (netWorthUah / targetUah) * 100);
  const percentRemaining = Math.max(0, 100 - percentCompleted);
  const remainingLots = Math.ceil(remainingUah / 1050);

  // Next intermediate checkpoint
  const steps = [
    { target: 250000, label: '250 000 ₴ (Четверть миллиона)' },
    { target: 500000, label: '500 000 ₴ (Психологический экватор)' },
    { target: 750000, label: '750 000 ₴ (Финальный рубеж)' },
    { target: 1000000, label: '1 000 000 ₴ (Первый миллион)' },
  ];

  const nextStep = steps.find((s) => s.target > netWorthUah) || steps[steps.length - 1];
  const remainingToNextMilestoneUah = Math.max(0, nextStep.target - netWorthUah);
  const nextProj = simulateTimeToTarget(netWorthUah, nextStep.target, 15000, annualOvdpRate);

  return {
    targetUah,
    currentNetWorth: netWorthUah,
    remainingUah,
    remainingUsd,
    percentCompleted,
    percentRemaining,
    remainingLots,
    nextMilestoneUah: nextStep.target,
    nextMilestoneLabel: nextStep.label,
    remainingToNextMilestoneUah,
    daysToNextMilestone: nextProj.daysLeft,
    projections: {
      moderate: simulateTimeToTarget(netWorthUah, targetUah, 10000, annualOvdpRate),
      standard: simulateTimeToTarget(netWorthUah, targetUah, 15000, annualOvdpRate),
      turbo: simulateTimeToTarget(netWorthUah, targetUah, 25000, annualOvdpRate),
    },
    calculateCustom: (monthlyContribution: number, rate: number = annualOvdpRate) =>
      simulateTimeToTarget(netWorthUah, targetUah, monthlyContribution, rate),
  };
}

/**
 * Generates local instant AI recommendations for zero-latency reactive updates
 */
export function generateLocalAiRecommendations(p: {
  netWorthUah: number;
  netWorthUsd: number;
  ovdpTotalInvested: number;
  ovdpCount: number;
  ovdpAnnualCoupon: number;
  ovdpMonthlyCoupon: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  usdRate: number;
  blackCardBalance: number;
  activeInstallmentsMonthly: number;
  freeCashForLots: number;
  burnRate: number;
  weightedOvdpRate: number;
  strategy?: PortfolioStrategy;
}): { summary: string; healthScore: number; tips: AiFinancialTip[] } {
  const netWorthUah = Number(p.netWorthUah) || 0;
  const ovdpInvested = Number(p.ovdpTotalInvested) || 0;
  const ovdpCount = Number(p.ovdpCount) || 0;
  const ovdpAnnualCoupon = Number(p.ovdpAnnualCoupon) || 0;
  const ovdpMonthlyCoupon = Number(p.ovdpMonthlyCoupon) || 0;
  const cushionBalance = Number(p.cushionBalance) || 0;
  const cushionGoal = Number(p.cushionGoal) || 50000;
  const usdBalance = Number(p.usdBalance) || 0;
  const usdRate = Number(p.usdRate) || 42.5;
  const blackCardBalance = Number(p.blackCardBalance) || 0;
  const activeInstallmentsMonthly = Number(p.activeInstallmentsMonthly) || 0;
  const freeCashForLots = Number(p.freeCashForLots) || 0;
  const burnRate = Number(p.burnRate) || 22000;
  const weightedOvdpRate = Number(p.weightedOvdpRate) || 16.36;
  const strategy = p.strategy || 'balanced';

  const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
  const usdValue = usdBalance * usdRate;
  const usdSharePercent = ((usdValue / (netWorthUah || 1)) * 100).toFixed(1);
  const possibleLots = Math.floor(freeCashForLots / 1050);
  const remainingToMillion = Math.max(0, 1000000 - netWorthUah);

  const annualTaxSaved = Math.round(ovdpInvested * 0.1636 - ovdpInvested * 0.14 * 0.77);

  const tips: AiFinancialTip[] = [];

  // 1 & 2: Harmonized Free Cash, Cushion and OVDP Logic based on Active Strategy
  if (cushionDeficit > 500) {
    if (strategy === 'safety') {
      // Safety Priority: Cushion first
      tips.push({
        id: 'tip-cushion-safety',
        category: 'safety',
        priority: 'urgent',
        title: `Приоритет безопасности: Закрытие дефицита подушки (${cushionDeficit.toLocaleString('uk-UA', { maximumFractionDigits: 0 })} ₴)`,
        summary: `Стратегия «Защита»: свободные средства (${freeCashForLots.toLocaleString('uk-UA')} ₴) в первую очередь направляются в банку «Подушка» до норматива ${cushionGoal.toLocaleString('uk-UA')} ₴.`,
        details: `Пока фонд безопасности не заполнен (текущий остаток ${formatUah(cushionBalance)}), покупка ОВДП приостановлена, чтобы исключить риск вынужденного досрочного выхода из облигаций со спредом.`,
        impact: `+${((freeCashForLots / (burnRate || 22000)) * 30).toFixed(0)} дней чистой автономности`,
        actionText: 'Пополнить банку «Подушка»',
        actionType: 'fund_cushion',
        actionPayload: 'jars',
      });

      tips.push({
        id: 'tip-ovdp-standby',
        category: 'ovdp',
        priority: 'growth',
        title: `Покупка ОВДП (после стабилизации подушки)`,
        summary: `Покупка лотов под 16.36% (0% налога) активируется сразу после наполнения подушки до 50 000 ₴.`,
        details: `В портфеле уже ${ovdpCount} бумаг с ежемесячным потоком ${formatUah(ovdpMonthlyCoupon)}. Следующие лоты будут докупаться после устранения дефицита.`,
        impact: `Защита тела капитала от рыночных спредов`,
        actionText: 'Портфель ОВДП',
        actionType: 'navigate_tab',
        actionPayload: 'ovdp',
      });
    } else if (strategy === 'growth') {
      // Growth Priority: OVDP first
      if (freeCashForLots >= 1050) {
        const lotYield = Math.round(possibleLots * 1050 * (weightedOvdpRate / 100));
        tips.push({
          id: 'tip-ovdp-growth',
          category: 'ovdp',
          priority: 'urgent',
          title: `Приоритет роста: Покупка ${possibleLots} шт. ОВДП прямо сейчас`,
          summary: `Стратегия «Рост»: свободный кэш (${freeCashForLots.toLocaleString('uk-UA')} ₴) сразу направляется в ОВДП под ${weightedOvdpRate.toFixed(1)}% без налога.`,
          details: `Текущей подушки (${formatUah(cushionBalance)}) достаточно для базовой устойчивости. Дефицит подушки планомерно закрывается из зарплаты (+5 000 ₴/мес с базы 26k), не тормозя сложный процент.`,
          impact: `+${lotYield.toLocaleString('uk-UA')} ₴/год пассивного купона чистыми`,
          actionText: `Купить ${possibleLots} лот(а) ОВДП`,
          actionType: 'buy_ovdp',
          actionPayload: 'ovdp',
        });
      }

      tips.push({
        id: 'tip-cushion-growth',
        category: 'safety',
        priority: 'growth',
        title: `Подушка безопасности (плановое наполнение)`,
        summary: `Подушка заполнена на ${((cushionBalance / cushionGoal) * 100).toFixed(0)}%. В стратегии «Рост» средства не замораживаются под 0%, дефицит закрывается фоново.`,
        details: `Норматив ${cushionGoal.toLocaleString('uk-UA')} ₴ достигается без отвлечения инвестиционного капитала от доходных активов.`,
        impact: `Баланс риска: капитал работает под ${weightedOvdpRate.toFixed(1)}%`,
        actionText: 'Банка «Подушка»',
        actionType: 'fund_cushion',
        actionPayload: 'jars',
      });
    } else {
      // Balanced Strategy: Harmonized Split without conflict
      if (freeCashForLots >= 1050) {
        const ovdpAmount = 1050; // 1 lot to keep compound interest active
        const cushionAmount = freeCashForLots - ovdpAmount;
        tips.push({
          id: 'tip-balanced-split',
          category: 'cashflow',
          priority: 'urgent',
          title: `Сбалансированное решение для кэша: ОВДП + Подушка (${freeCashForLots.toLocaleString('uk-UA')} ₴)`,
          summary: `Стратегия «Баланс» устраняет противоречия: 1 лот ОВДП (~1 050 ₴ под 16.4%) + ${formatUah(cushionAmount)} на закрытие дефицита подушки.`,
          details: `Вам не нужно выбирать между подушкой и облигациями: 1 лот ОВДП запускает чистый купонный поток (0% налогов), а остаток свободного кэша закрывает дефицит фонда безопасности на ${((cushionAmount / cushionDeficit) * 100).toFixed(0)}%.`,
          impact: `+${Math.round(ovdpAmount * (weightedOvdpRate / 100))} ₴/год купона и +${((cushionAmount / (burnRate || 22000)) * 30).toFixed(0)} дн. к подушке`,
          actionText: 'Применить сплит стратегии «Баланс»',
          actionType: 'fund_cushion',
          actionPayload: 'jars',
        });
      } else {
        tips.push({
          id: 'tip-cushion-balanced',
          category: 'safety',
          priority: 'high',
          title: `Фонд безопасности: плановое закрытие (${cushionDeficit.toLocaleString('uk-UA', { maximumFractionDigits: 0 })} ₴)`,
          summary: `Подушка заполнена на ${((cushionBalance / cushionGoal) * 100).toFixed(0)}%. В стратегии «Баланс» закрывается с базы 26k и каскадом бонусов.`,
          details: `При поступлении премии или зарплаты формула каскада автоматически направляет необходимые средства на ликвидацию дефицита.`,
          impact: `+${((cushionDeficit / (burnRate || 22000)) * 30).toFixed(0)} дней Runway`,
          actionText: 'Пополнить банку «Подушка»',
          actionType: 'fund_cushion',
          actionPayload: 'jars',
        });
      }

      tips.push({
        id: 'tip-ovdp-quant',
        category: 'ovdp',
        priority: 'opportunity',
        title: `Инвестиции в ОВДП под ${weightedOvdpRate.toFixed(1)}% чистыми`,
        summary: `В портфеле ${ovdpCount} бумаг (${formatUah(ovdpAnnualCoupon)}/год). Реинвестирование купонов в новые лоты ускоряет путь к 1M.`,
        details: `Каждый купленный лот приносит постоянный купонный поток без налога на доходы физлиц (0% НДФЛ, 0% ВЗ).`,
        impact: `+171.78 ₴/год с каждого лота`,
        actionText: 'Перейти в портфель ОВДП',
        actionType: 'navigate_tab',
        actionPayload: 'ovdp',
      });
    }
  } else {
    // Cushion is fully funded! 100% harmonious
    if (freeCashForLots >= 1050) {
      const lotYield = Math.round(possibleLots * 1050 * (weightedOvdpRate / 100));
      tips.push({
        id: 'tip-ovdp-lots',
        category: 'ovdp',
        priority: 'urgent',
        title: `Свободный кэш: Покупка ${possibleLots} шт. ОВДП прямо сейчас`,
        summary: `Подушка безопасности на 100% заполнена! Свободные ${freeCashForLots.toLocaleString('uk-UA')} ₴ направляются в ${possibleLots} лот(а) ОВДП.`,
        details: `Покупка ${possibleLots} бумаг обеспечит ставку ${weightedOvdpRate.toFixed(1)}% без налога на доход (0% НДФЛ, 0% ВЗ).`,
        impact: `+${lotYield.toLocaleString('uk-UA')} ₴/год пассивного купона чистыми`,
        actionText: `Купить ${possibleLots} лот(а) ОВДП`,
        actionType: 'buy_ovdp',
        actionPayload: 'ovdp',
      });
    }
  }

  // 3. Currency Shield & USD diversification
  if (usdBalance < 1000) {
    const missingUsd = (1000 - usdBalance).toFixed(2);
    tips.push({
      id: 'tip-usd-shield',
      category: 'currency',
      priority: Number(usdSharePercent) < 10 ? 'high' : 'opportunity',
      title: `Валютный щит: Доля USD всего ${usdSharePercent}% (Таргет 25%)`,
      summary: `В банке «Доллары» $${usdBalance.toFixed(2)}. До порога входа в валютные государственные ОВДП ($1,000) осталось $${missingUsd}.`,
      details: `Валютная подушка в 20-30% страхует от курсовых колебаний гривны. Отметка $1,000 позволяет купить валютные ОВДП прямо в приложении Monobank под 3.7–4.5% годовых без налогов.`,
      impact: `Защита от курсовой девальвации + 3.7% в USD`,
      actionText: 'Пополнить банку «Доллары»',
      actionType: 'buy_usd',
      actionPayload: 'jars',
    });
  }

  // 4. Installments & Coverage Ratio
  if (activeInstallmentsMonthly > 0) {
    const coverageRatio = Math.round((ovdpMonthlyCoupon / activeInstallmentsMonthly) * 100);
    tips.push({
      id: 'tip-installments',
      category: 'debt',
      priority: 'growth',
      title: `Купонный щит: ОВДП покрывают ${coverageRatio}% платежей по рассрочкам`,
      summary: `Купоны приносят ${ovdpMonthlyCoupon.toLocaleString('uk-UA')} ₴/мес при рассрочках ${activeInstallmentsMonthly.toLocaleString('uk-UA')} ₴/мес. Не гасите рассрочки досрочно!`,
      details: `«Покупка частинами» абсолютно бесплатна (0.00001%). Досрочное погашение изымает деньги из высокодоходных ОВДП под ${weightedOvdpRate.toFixed(1)}%. Ваши активы сами гасят ваши пассивы по графику.`,
      impact: `Экономия 16.36% годовых на бесплатном кредитном плече`,
      actionText: 'График рассрочек (0%)',
      actionType: 'navigate_tab',
      actionPayload: 'installments',
    });
  }

  // 5. Accelerating to 1 Million UAH
  tips.push({
    id: 'tip-million-apex',
    category: 'million_goal',
    priority: 'opportunity',
    title: `Ускорение к 1 000 000 ₴: Сила сложного процента (DRIP)`,
    summary: `До статуса миллионера осталось ${remainingToMillion.toLocaleString('uk-UA')} ₴. 100% реинвестирование купонов приближает цель на месяцы.`,
    details: `Ваш портфель уже приносит ${annualTaxSaved.toLocaleString('uk-UA')} ₴ чистого налогового бонуса в сравнении с банковскими депозитами. Направление купонов в покупку новых ОВДП запускает сложный процент.`,
    impact: `Сокращение срока к 1M на 4.5–7 месяцев`,
    actionText: 'Открыть симулятор сложного %',
    actionType: 'navigate_tab',
    actionPayload: 'simulator',
  });

  // 6. Action Plan for Windfalls & Bonuses (Единый каскадный сплит премии)
  tips.push({
    id: 'tip-windfall-plan',
    category: 'cashflow',
    priority: 'opportunity',
    title: `Единый каскадный план премии: формула синхронизирована во всех вкладках`,
    summary: `В стратегии «${strategy === 'balanced' ? 'Баланс' : strategy === 'growth' ? 'Рост' : 'Защита'}» каскад делит бонус: закрытие подушки + валюта USD + ОВДП + ${strategy === 'balanced' ? '8% (3 600 ₴ при 45k)' : '5% (2 250 ₴ при 45k)'} в фонд радости.`,
    details: `Полная синхронизация: во вкладке «Радости» и в «ИИ-консилиуме» используется один и тот же калькулятор. Никаких расхождений между вкладками: подушка, ОВДП и радости жизни рассчитываются по единой математической модели.`,
    impact: `Исключает выгорание инвестора и конфликты в расчетах`,
    actionText: 'Открыть калькулятор премии',
    actionType: 'navigate_tab',
    actionPayload: 'advisor',
  });

  const stratName = strategy === 'balanced' ? '«Баланс»' : strategy === 'growth' ? '«Рост»' : '«Защита»';
  return {
    summary: `Портфель работает по стратегии ${stratName}: 0% налог на ОВДП сберегает ~${annualTaxSaved.toLocaleString('uk-UA')} ₴/год, купоны покрывают ${Math.round((ovdpMonthlyCoupon / (activeInstallmentsMonthly || 1)) * 100)}% рассрочек. Распределение свободного кэша и премий синхронизировано во всех вкладках без противоречий.`,
    healthScore: Math.min(95, Math.max(60, Math.round(70 + (cushionBalance / cushionGoal) * 15 + (usdBalance / 1000) * 10))),
    tips,
  };
}

export interface BonusWaterfallStep {
  step: number;
  category: 'cushion' | 'ovdp' | 'usd' | 'reward' | 'million';
  title: string;
  badge: string;
  amountUah: number;
  percentage: number;
  details: string;
  subValue?: string;
}

export interface BonusAllocationResult {
  bonusAmount: number;
  strategy: 'balanced' | 'growth' | 'safety';
  cushionAllocation: number;
  cushionNewBalance: number;
  cushionDeficitClosedPercent: number;
  rewardAllocation: number;
  rewardPercent: number;
  usdAllocationUah: number;
  usdPurchased: number;
  usdNewBalance: number;
  ovdpAllocationUah: number;
  ovdpLots: number;
  ovdpAnnualCouponAdded: number;
  ovdpMonthlyCouponAdded: number;
  remainderBufferUah: number;
  runwayDaysAdded: number;
  monthsAcceleratedToMillion: number;
  steps: BonusWaterfallStep[];
  mutations: FinancialMutation[];
}

/**
 * Calculates deterministic multi-tier waterfall allocation for bonuses and windfalls
 */
export function calculateBonusAllocationWaterfall(params: {
  bonusAmount: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  usdRate: number;
  netWorthUah: number;
  weightedOvdpRate?: number;
  burnRate?: number;
  strategy?: 'balanced' | 'growth' | 'safety';
}): BonusAllocationResult {
  const {
    bonusAmount,
    cushionBalance,
    cushionGoal,
    usdBalance,
    usdRate,
    netWorthUah,
    weightedOvdpRate = 16.36,
    burnRate = 22000,
    strategy = 'balanced',
  } = params;

  const validBonus = Math.max(0, bonusAmount);
  const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
  const lotPrice = 1050; // Average price of 1 OVDP lot with accrued coupon (НКД)

  let cushionAlloc = 0;
  let rewardAlloc = 0;
  let usdAllocUah = 0;
  let ovdpAllocUah = 0;
  let rewardPercent = 0.08; // 8% for balanced

  if (strategy === 'balanced') {
    rewardPercent = 0.08;
    rewardAlloc = Math.round(validBonus * rewardPercent);

    // Cushion takes up to 45% of bonus, capped at actual deficit
    const maxCushion = validBonus * 0.45;
    cushionAlloc = Math.min(cushionDeficit, maxCushion);

    const remainingForInvest = Math.max(0, validBonus - rewardAlloc - cushionAlloc);
    // 25% of investment pool to USD hedge, rest to OVDP
    usdAllocUah = Math.round(remainingForInvest * 0.25);
    ovdpAllocUah = Math.max(0, remainingForInvest - usdAllocUah);
  } else if (strategy === 'growth') {
    // Aggressive: 5% reward, minimum into cushion (20% max), bulk into OVDP
    rewardPercent = 0.05;
    rewardAlloc = Math.round(validBonus * rewardPercent);

    cushionAlloc = Math.min(cushionDeficit * 0.4, validBonus * 0.20);
    const remainingForInvest = Math.max(0, validBonus - rewardAlloc - cushionAlloc);

    usdAllocUah = Math.round(remainingForInvest * 0.15);
    ovdpAllocUah = Math.max(0, remainingForInvest - usdAllocUah);
  } else {
    // Safety: 100% of cushion deficit if possible, up to 60% of bonus
    rewardPercent = 0.05;
    rewardAlloc = Math.round(validBonus * rewardPercent);

    cushionAlloc = Math.min(cushionDeficit, validBonus * 0.60);
    const remainingForInvest = Math.max(0, validBonus - rewardAlloc - cushionAlloc);

    usdAllocUah = Math.round(remainingForInvest * 0.35);
    ovdpAllocUah = Math.max(0, remainingForInvest - usdAllocUah);
  }

  // Quantize OVDP into discrete whole lots
  const ovdpLots = Math.floor(ovdpAllocUah / lotPrice);
  const exactOvdpSpent = ovdpLots * lotPrice;
  const remainderBufferUah = ovdpAllocUah - exactOvdpSpent;

  // Re-route small remainder into USD or cushion so no cash drag is left
  if (remainderBufferUah > 0) {
    usdAllocUah += remainderBufferUah;
  }

  const usdPurchased = usdRate > 0 ? Math.round((usdAllocUah / usdRate) * 100) / 100 : 0;
  const ovdpAnnualCouponAdded = Math.round(exactOvdpSpent * (weightedOvdpRate / 100));
  const ovdpMonthlyCouponAdded = Math.round(ovdpAnnualCouponAdded / 12);

  const cushionNewBalance = Math.round((cushionBalance + cushionAlloc) * 100) / 100;
  const cushionDeficitClosedPercent = cushionDeficit > 0
    ? Math.min(100, Math.round((cushionAlloc / cushionDeficit) * 100))
    : 100;

  const runwayDaysAdded = burnRate > 0 ? Math.round((cushionAlloc / burnRate) * 30) : 0;
  const monthsAcceleratedToMillion = Math.max(
    0.5,
    Math.round(((validBonus / (burnRate || 22000)) * 0.8 + (ovdpAnnualCouponAdded / 2500)) * 10) / 10
  );

  // Generate actionable mutations
  const mutations: FinancialMutation[] = [];
  const now = Date.now();

  if (cushionAlloc > 0) {
    mutations.push({
      id: `mut-bonus-cushion-${now}`,
      type: 'JAR_UPDATE',
      target: 'cushion',
      action: 'add',
      amount: cushionAlloc,
      currency: 'UAH',
      description: `Пополнение банки «Подушка» на +${cushionAlloc.toLocaleString('uk-UA')} ₴`,
    });
  }

  if (ovdpLots > 0) {
    mutations.push({
      id: `mut-bonus-ovdp-${now}`,
      type: 'BUY_OVDP',
      action: 'buy',
      code: '239081',
      units: ovdpLots,
      pricePerUnit: lotPrice,
      amount: exactOvdpSpent,
      currency: 'UAH',
      description: `Покупка ${ovdpLots} шт. ОВДП (~${exactOvdpSpent.toLocaleString('uk-UA')} ₴ под ${weightedOvdpRate}%)`,
    });
  }

  if (usdPurchased > 0) {
    mutations.push({
      id: `mut-bonus-usd-${now}`,
      type: 'JAR_UPDATE',
      target: 'usd',
      action: 'add',
      amount: usdPurchased,
      currency: 'USD',
      description: `Конвертация в банку «Доллары»: +$${usdPurchased.toFixed(2)} (по курсу ${usdRate.toFixed(2)})`,
    });
  }

  if (rewardAlloc > 0) {
    mutations.push({
      id: `mut-bonus-reward-${now}`,
      type: 'JAR_UPDATE',
      target: 'leisure',
      action: 'add',
      amount: rewardAlloc,
      currency: 'UAH',
      description: `Пополнение банки «Досуг и игры» на +${rewardAlloc.toLocaleString('uk-UA')} ₴ (фонд вознаграждения)`,
    });
  }

  const steps: BonusWaterfallStep[] = [
    {
      step: 1,
      category: 'cushion',
      title: 'Ликвидация дефицита подушки безопасности',
      badge: cushionAlloc >= cushionDeficit && cushionDeficit > 0 ? 'Дефицит закрыт на 100%' : `Покрытие дефицита на ${cushionDeficitClosedPercent}%`,
      amountUah: cushionAlloc,
      percentage: validBonus > 0 ? Math.round((cushionAlloc / validBonus) * 100) : 0,
      details: cushionDeficit > 0
        ? `Направлено ${cushionAlloc.toLocaleString('uk-UA')} ₴. Подушка вырастет до ${cushionNewBalance.toLocaleString('uk-UA')} ₴ (цель: ${cushionGoal.toLocaleString('uk-UA')} ₴). Добавлено +${runwayDaysAdded} дней автономности.`
        : 'Подушка уже полностью сформирована. Средства направлены в инвестиционный блок.',
      subValue: `+${runwayDaysAdded} дней Runway`,
    },
    {
      step: 2,
      category: 'ovdp',
      title: `Инвестиционный двигатель: ОВДП (${ovdpLots} целых лотов)`,
      badge: `0% налогов • ${weightedOvdpRate}% годовых`,
      amountUah: exactOvdpSpent,
      percentage: validBonus > 0 ? Math.round((exactOvdpSpent / validBonus) * 100) : 0,
      details: `Покупка ${ovdpLots} шт. облигаций по ~${lotPrice} ₴ с НКД. Прирост пассивного купона чистыми: +${ovdpAnnualCouponAdded.toLocaleString('uk-UA')} ₴/год (+${ovdpMonthlyCouponAdded.toLocaleString('uk-UA')} ₴/мес). Не облагается 23% налогом.`,
      subValue: `+${ovdpAnnualCouponAdded.toLocaleString('uk-UA')} ₴/год купонов`,
    },
    {
      step: 3,
      category: 'usd',
      title: 'Валютный щит: Покупка твердой валюты (USD)',
      badge: `Курс ${usdRate.toFixed(2)} ₴/$`,
      amountUah: usdAllocUah,
      percentage: validBonus > 0 ? Math.round((usdAllocUah / validBonus) * 100) : 0,
      details: `Конвертация ${usdAllocUah.toLocaleString('uk-UA')} ₴ в +$${usdPurchased.toFixed(2)}. Баланс USD вырастет до $${(usdBalance + usdPurchased).toFixed(2)}, приближая порог $1,000 для валютных ОВДП.`,
      subValue: `+$${usdPurchased.toFixed(2)} USD`,
    },
    {
      step: 4,
      category: 'reward',
      title: 'Психологический фонд вознаграждения (Reward Fund)',
      badge: `${Math.round(rewardPercent * 100)}% на радость без чувства вины`,
      amountUah: rewardAlloc,
      percentage: validBonus > 0 ? Math.round((rewardAlloc / validBonus) * 100) : 0,
      details: `Выделение ${rewardAlloc.toLocaleString('uk-UA')} ₴ в банку «Досуг и игры» или хобби. Фундаментальное правило капитала: вознаграждать себя за успехи, чтобы не допустить эмоционального выгорания от накоплений.`,
      subValue: 'Банка «Досуг»',
    },
    {
      step: 5,
      category: 'million',
      title: 'Ускорение дорожной карты к 1 000 000 ₴',
      badge: `Сокращение срока на ~${monthsAcceleratedToMillion} мес.`,
      amountUah: validBonus,
      percentage: 100,
      details: `Благодаря сложному проценту и реинвестированию купонов, распределение этой премии сокращает путь к первому миллиону на ~${monthsAcceleratedToMillion} мес.`,
      subValue: `Эффект сложного %`,
    },
  ];

  return {
    bonusAmount: validBonus,
    strategy,
    cushionAllocation: cushionAlloc,
    cushionNewBalance,
    cushionDeficitClosedPercent,
    rewardAllocation: rewardAlloc,
    rewardPercent: Math.round(rewardPercent * 100),
    usdAllocationUah: usdAllocUah,
    usdPurchased,
    usdNewBalance: Math.round((usdBalance + usdPurchased) * 100) / 100,
    ovdpAllocationUah: exactOvdpSpent,
    ovdpLots,
    ovdpAnnualCouponAdded,
    ovdpMonthlyCouponAdded,
    remainderBufferUah,
    runwayDaysAdded,
    monthsAcceleratedToMillion,
    steps,
    mutations,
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
 * Extracts deterministic portfolio mutations from natural language commands
 */
export function extractNaturalLanguageMutations(query: string | undefined, p: any): FinancialMutation[] {
  if (!query) return [];
  const q = query.toLowerCase();
  const mutations: FinancialMutation[] = [];

  const parseAmount = (text: string): number | null => {
    const kMatch = text.match(/(\d+(?:[.,]\d+)?)\s*k\b/i);
    if (kMatch) {
      return parseFloat(kMatch[1].replace(',', '.')) * 1000;
    }
    const dollarMatch = text.match(/\$\s*(\d+(?:[.,]\d+)?)/);
    if (dollarMatch) {
      return parseFloat(dollarMatch[1].replace(',', '.'));
    }
    const dollarAfterMatch = text.match(/(\d+(?:[.,]\d+)?)\s*(?:\$|долл|usd)/);
    if (dollarAfterMatch) {
      return parseFloat(dollarAfterMatch[1].replace(',', '.'));
    }
    const numMatch = text.match(/(\d[\d\s]*(?:[.,]\d+)?)/);
    if (numMatch) {
      const clean = numMatch[1].replace(/\s+/g, '').replace(',', '.');
      const val = parseFloat(clean);
      return Number.isFinite(val) ? val : null;
    }
    return null;
  };

  // 0. Bonus / Windfall Waterfall Split
  const isBonusDistribute =
    (q.includes('преми') || q.includes('бонус')) &&
    (q.includes('распредели') || q.includes('закинул') || q.includes('сплит') || q.includes('примени') || q.includes('раскидай'));

  if (isBonusDistribute) {
    const bonusAmt = parseAmount(q) || 25000;
    const result = calculateBonusAllocationWaterfall({
      bonusAmount: bonusAmt,
      cushionBalance: Number(p?.cushionBalance) || 0,
      cushionGoal: Number(p?.cushionGoal) || 50000,
      usdBalance: Number(p?.usdBalance) || 0,
      usdRate: Number(p?.usdRate) || 45.25,
      netWorthUah: Number(p?.netWorthUah) || 0,
      weightedOvdpRate: Number(p?.weightedOvdpRate) || 16.32,
      burnRate: Number(p?.burnRate) || 15000,
      strategy: p?.strategy || 'balanced',
    });
    return result.mutations;
  }

  const now = Date.now();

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
          description: `Перевод ${amt.toLocaleString('uk-UA')} ₴ с Чёрной карты в банку «Подушка»`,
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
            ? `Баланс банки «Подушка»: ${amt.toLocaleString('uk-UA')} ₴`
            : isSub
            ? `Списание из банки «Подушка»: -${amt.toLocaleString('uk-UA')} ₴`
            : `Пополнение банки «Подушка» на +${amt.toLocaleString('uk-UA')} ₴`,
        });
      }
    }
  }
  // 2. USD (Доллары / USD)
  else if (q.includes('доллар') || q.includes('usd') || q.includes('$')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isSet = q.includes('теперь') || q.includes('баланс');
      const isSub = q.includes('снял') || q.includes('продал') || q.includes('потратил');
      mutations.push({
        id: `mut-${now}-2`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'USD',
        description: isSet
          ? `Баланс банки «Доллары»: $${amt}`
          : isSub
          ? `Списание из банки «Доллары»: -$${amt}`
          : `Пополнение банки «Доллары» на +$${amt}`,
      });
    }
  }
  // 3. White / Black Card
  else if (q.includes('бел') || q.includes('черн') || q.includes('чёрн') || q.includes('карту') || q.includes('карте') || q.includes('карта')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const isWhite = q.includes('бел');
      const isSet = q.includes('теперь') || q.includes('баланс') || q.includes('осталось');
      const isSub = q.includes('снял') || q.includes('потратил') || q.includes('оплатил');
      const label = isWhite ? 'Белой карты' : 'Чёрной карты';
      mutations.push({
        id: `mut-${now}-3`,
        type: 'CARD_UPDATE',
        target: isWhite ? 'whiteCard' : 'blackCard',
        action: isSet ? 'set' : isSub ? 'subtract' : 'add',
        amount: amt,
        currency: 'UAH',
        description: isSet
          ? `Баланс ${label}: ${amt.toLocaleString('uk-UA')} ₴`
          : isSub
          ? `Списание с ${label}: -${amt.toLocaleString('uk-UA')} ₴`
          : `Пополнение ${label} на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  }
  // 4. OVDP (Облигации)
  else if (q.includes('овдп') || q.includes('облигац') || q.includes('бумаг') || q.includes('лот')) {
    const unitsMatch = q.match(/(\d+)\s*(?:шт|штук|бумаг|лотов|облигац)?/);
    const units = unitsMatch ? parseInt(unitsMatch[1], 10) : 1;
    if (units > 0 && (q.includes('купил') || q.includes('взял') || q.includes('добавил') || q.includes('+'))) {
      mutations.push({
        id: `mut-${now}-4`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units,
        pricePerUnit: 1050,
        amount: units * 1050,
        currency: 'UAH',
        deductCash: true,
        description: `Покупка ${units} шт. ОВДП (~${(units * 1050).toLocaleString('uk-UA')} ₴ с карты/транзита)`,
      });
    }
  }
  // 5. Other Jars
  else if (q.includes('техник') || q.includes('здоров')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      const target = q.includes('здоров') ? 'health' : 'tech';
      mutations.push({
        id: `mut-${now}-5`,
        type: 'JAR_UPDATE',
        target,
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «${target === 'health' ? "Здоров'я" : 'Техника'}» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('досуг') || q.includes('игр')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-6`,
        type: 'JAR_UPDATE',
        target: 'leisure',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «Досуг и игры» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('бензин')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-7`,
        type: 'JAR_UPDATE',
        target: 'gas',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «На бензин» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('spotify')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-8`,
        type: 'JAR_UPDATE',
        target: 'spotify',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «На Spotify» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  } else if (q.includes('сраклинк') || q.includes('starlink')) {
    const amt = parseAmount(q);
    if (amt && amt > 0) {
      mutations.push({
        id: `mut-${now}-9`,
        type: 'JAR_UPDATE',
        target: 'sracklink',
        action: 'add',
        amount: amt,
        currency: 'UAH',
        description: `Пополнение банки «На сраклинк» на +${amt.toLocaleString('uk-UA')} ₴`,
      });
    }
  }

  return mutations;
}
