import React, { useState } from 'react';
import {
  Landmark,
  ShieldCheck,
  DollarSign,
  PiggyBank,
  CreditCard,
  Wallet,
  ChevronDown,
  ChevronUp,
  Info,
  ChevronRight,
} from 'lucide-react';
import { formatUah, formatUsd } from '../utils/finance';
import { MonobankJar, SubCatalogId } from '../types';

interface CapitalBreakdownCardProps {
  netWorthUah: number;
  netWorthUsd: number;
  totalOvdpInvested: number;
  totalOvdpUnits: number;
  weightedOvdpRate: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  usdRate: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  capitalTransitBalance?: number;
  jars?: MonobankJar[];
  monthlyInstallments: number;
  monthlyCoupon: number;
  annualCoupon: number;
  runwayMonths: number;
  runwayDays: number;
  onNavigateToTab?: (tab: SubCatalogId) => void;
}

export const CapitalBreakdownCard: React.FC<CapitalBreakdownCardProps> = ({
  netWorthUah,
  netWorthUsd,
  totalOvdpInvested,
  totalOvdpUnits,
  weightedOvdpRate,
  cushionBalance,
  cushionGoal,
  usdBalance,
  usdRate,
  blackCardBalance,
  whiteCardBalance,
  jars = [],
  monthlyInstallments,
  monthlyCoupon,
  annualCoupon,
  runwayMonths,
  runwayDays,
  onNavigateToTab,
}) => {
  const [showFormulaDetails, setShowFormulaDetails] = useState(false);

  const usdValueInUah = usdBalance * usdRate;
  const cardsTotal = blackCardBalance + whiteCardBalance;

  const otherJars = jars.filter(
    (j) => j.id !== 'cushion' && j.id !== 'usd_buffer' && j.currency !== 'USD'
  );
  const otherJarsTotal = otherJars.reduce((sum, j) => sum + j.balance, 0);

  const ovdpShare = netWorthUah > 0 ? (totalOvdpInvested / netWorthUah) * 100 : 0;
  const cushionShare = netWorthUah > 0 ? (cushionBalance / netWorthUah) * 100 : 0;
  const usdShare = netWorthUah > 0 ? (usdValueInUah / netWorthUah) * 100 : 0;
  const cardsShare = netWorthUah > 0 ? (cardsTotal / netWorthUah) * 100 : 0;
  const otherJarsShare = netWorthUah > 0 ? (otherJarsTotal / netWorthUah) * 100 : 0;

  const coverageRatio =
    monthlyInstallments > 0 ? Math.round((monthlyCoupon / monthlyInstallments) * 100) : 100;

  const rows = [
    {
      id: 'ovdp',
      tab: 'ovdp' as SubCatalogId,
      icon: <Landmark className="w-4 h-4 text-sky-400" />,
      iconBg: 'bg-sky-500/10',
      title: 'ОВДП (Облигации)',
      share: ovdpShare,
      shareColor: 'text-sky-400',
      subtitle: `${totalOvdpUnits} шт. · ${weightedOvdpRate.toFixed(2)}% · +${formatUah(annualCoupon)}/год`,
      value: formatUah(totalOvdpInvested),
      meta: '0% налог',
    },
    {
      id: 'cushion',
      tab: 'jars' as SubCatalogId,
      icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
      iconBg: 'bg-emerald-500/10',
      title: 'Подушка безопасности',
      share: cushionShare,
      shareColor: 'text-emerald-400',
      subtitle: `${((cushionBalance / cushionGoal) * 100).toFixed(0)}% от ${formatUah(cushionGoal)} · ${runwayMonths}м ${runwayDays}д`,
      value: formatUah(cushionBalance),
      meta: cushionBalance < cushionGoal ? `Дефицит ${formatUah(cushionGoal - cushionBalance)}` : 'Цель 100%',
    },
    {
      id: 'usd',
      tab: 'jars' as SubCatalogId,
      icon: <DollarSign className="w-4 h-4 text-teal-400" />,
      iconBg: 'bg-emerald-500/10',
      title: 'Валютный буфер (USD)',
      share: usdShare,
      shareColor: 'text-emerald-400',
      subtitle: `Курс ${usdRate.toFixed(2)} ₴/$ · Цель $1 000`,
      value: formatUsd(usdBalance),
      meta: `~${formatUah(usdValueInUah)}`,
    },
    {
      id: 'cards',
      tab: 'jars' as SubCatalogId,
      icon: <Wallet className="w-4 h-4 text-amber-400" />,
      iconBg: 'bg-amber-500/10',
      title: 'Карты Monobank',
      share: cardsShare,
      shareColor: 'text-amber-400',
      subtitle: `Чёрная ${formatUah(blackCardBalance)} · Белая ${formatUah(whiteCardBalance)}`,
      value: formatUah(cardsTotal),
      meta: 'Ликвидность',
    },
    ...(otherJarsTotal > 0
      ? [
          {
            id: 'other_jars',
            tab: 'jars' as SubCatalogId,
            icon: <PiggyBank className="w-4 h-4 text-sky-400" />,
            iconBg: 'bg-sky-500/10',
            title: 'Целевые банки',
            share: otherJarsShare,
            shareColor: 'text-sky-400',
            subtitle: otherJars
              .filter((j) => j.balance > 0)
              .map((j) => `${j.name} ${Math.round(j.balance).toLocaleString('uk-UA')} ₴`)
              .join(' · '),
            value: formatUah(otherJarsTotal),
            meta: `${otherJars.length} шт.`,
          },
        ]
      : []),
  ];

  return (
    <section className="fm-card p-3.5 sm:p-4">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-white tracking-tight">Структура капитала</h2>
          <p className="text-[11px] text-slate-400 font-mono truncate">
            {formatUah(netWorthUah)} · {formatUsd(netWorthUsd)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowFormulaDetails(!showFormulaDetails)}
          className="min-h-[36px] flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-white px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <Info className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Формула</span>
          {showFormulaDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Formula Drawer */}
      {showFormulaDetails && (
        <div className="mt-3 p-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
          <div className="font-mono text-emerald-300">
            Net Worth = ОВДП + Подушка + USD × курс + Целевые банки + Карты
          </div>
          <p>
            ОВДП освобождены от НДФЛ (18%) и ВЗ (5%). Беспроцентные рассрочки Monobank (0.00001%) полностью покрываются купонным потоком.
          </p>
        </div>
      )}

      {/* Segmented Composition Bar */}
      <div className="mt-3">
        <div className="h-2 w-full bg-[#0B0F17] rounded-full overflow-hidden flex gap-0.5">
          <div style={{ width: `${ovdpShare}%` }} className="bg-sky-500 transition-all duration-500" title={`ОВДП: ${ovdpShare.toFixed(1)}%`} />
          <div style={{ width: `${cushionShare}%` }} className="bg-emerald-500 transition-all duration-500" title={`Подушка: ${cushionShare.toFixed(1)}%`} />
          <div style={{ width: `${usdShare}%` }} className="bg-emerald-400 transition-all duration-500" title={`USD: ${usdShare.toFixed(1)}%`} />
          <div style={{ width: `${cardsShare}%` }} className="bg-amber-400 transition-all duration-500" title={`Карты: ${cardsShare.toFixed(1)}%`} />
          <div style={{ width: `${otherJarsShare}%` }} className="bg-sky-400 transition-all duration-500" title={`Банки: ${otherJarsShare.toFixed(1)}%`} />
        </div>
      </div>

      {/* Clean Hairline Rows */}
      <div className="mt-2.5 divide-y divide-slate-800/70">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onNavigateToTab?.(row.tab)}
            className="w-full py-2.5 min-h-[52px] flex items-center justify-between gap-2.5 text-left hover:bg-slate-800/25 -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className={`w-8 h-8 rounded-lg ${row.iconBg} flex items-center justify-center shrink-0`}>
                {row.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-100 truncate">
                    {row.title}
                  </span>
                  <span className={`text-[11px] font-mono font-semibold shrink-0 ${row.shareColor}`}>
                    {row.share.toFixed(1)}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{row.subtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="text-right">
                <div className="text-xs sm:text-[13px] font-bold font-mono text-white">
                  {row.value}
                </div>
                <div className="text-[10px] font-mono text-slate-500">{row.meta}</div>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 transition-colors" />
            </div>
          </button>
        ))}

        {/* Installments Row */}
        <button
          type="button"
          onClick={() => onNavigateToTab?.('installments')}
          className="w-full py-2.5 min-h-[52px] flex items-center justify-between gap-2.5 text-left hover:bg-slate-800/25 -mx-2 px-2 rounded-lg transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-slate-800/80 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4 text-slate-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs sm:text-[13px] font-semibold text-slate-200 truncate">
                  Рассрочки 0%
                </span>
                <span className="text-xs font-mono font-semibold text-emerald-400 shrink-0">
                  Покрытие {coverageRatio}%
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                Гасятся купонами ОВДП ({formatUah(monthlyCoupon)}/мес)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="text-right">
              <div className="text-xs sm:text-[13px] font-bold font-mono text-slate-200">
                {formatUah(monthlyInstallments)}/м
              </div>
              <div className="text-xs font-mono text-emerald-400">0.00001%</div>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 transition-colors" />
          </div>
        </button>
      </div>
    </section>
  );
};
