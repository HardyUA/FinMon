import React from 'react';
import {
  Landmark,
  ShieldCheck,
  Coins,
  PiggyBank,
  Wallet,
  ChevronRight,
} from 'lucide-react';
import { formatEur, formatUah, formatUsd } from '../utils/finance';
import { MonobankJar, SubCatalogId } from '../types';

interface CapitalBreakdownCardProps {
  netWorthUah: number;
  totalOvdpInvested: number;
  totalOvdpUnits: number;
  weightedOvdpRate: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  eurBalance: number;
  usdRate: number;
  eurRate: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  jars: MonobankJar[];
  onNavigateToTab: (tab: SubCatalogId) => void;
}

export const CapitalBreakdownCard: React.FC<CapitalBreakdownCardProps> = ({
  netWorthUah,
  totalOvdpInvested,
  totalOvdpUnits,
  weightedOvdpRate,
  cushionBalance,
  cushionGoal,
  usdBalance,
  eurBalance,
  usdRate,
  eurRate,
  blackCardBalance,
  whiteCardBalance,
  jars,
  onNavigateToTab,
}) => {
  const fxTotalUah = usdBalance * usdRate + eurBalance * eurRate;
  const cardsTotal = blackCardBalance + whiteCardBalance;

  const otherJars = jars.filter(
    (j) => j.id !== 'cushion' && j.currency === 'UAH' && j.id !== 'capital_transit'
  );
  const otherJarsTotal = otherJars.reduce((sum, j) => sum + j.balance, 0);

  const shareOf = (uahVal: number) => (netWorthUah > 0 ? (uahVal / netWorthUah) * 100 : 0);

  const rows = [
    {
      id: 'ovdp',
      tab: 'ovdp' as SubCatalogId,
      icon: <Landmark className="w-4 h-4 text-sky-400" />,
      iconBg: 'bg-sky-500/10',
      title: 'ОВДП',
      subtitle: `${totalOvdpUnits} шт. · ${weightedOvdpRate.toFixed(1)}% годовых`,
      value: formatUah(totalOvdpInvested),
      share: shareOf(totalOvdpInvested),
      shareColor: 'text-sky-400',
    },
    {
      id: 'fx',
      tab: 'jars' as SubCatalogId,
      icon: <Coins className="w-4 h-4 text-indigo-400" />,
      iconBg: 'bg-indigo-500/10',
      title: 'Валюта ($ и €)',
      subtitle: `${formatUsd(usdBalance)} · ${formatEur(eurBalance)}`,
      value: formatUah(fxTotalUah),
      share: shareOf(fxTotalUah),
      shareColor: 'text-indigo-400',
    },
    {
      id: 'cushion',
      tab: 'jars' as SubCatalogId,
      icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
      iconBg: 'bg-emerald-500/10',
      title: 'Подушка безопасности',
      subtitle: `${formatUah(cushionBalance)} из ${formatUah(cushionGoal)}`,
      value: formatUah(cushionBalance),
      share: shareOf(cushionBalance),
      shareColor: 'text-emerald-400',
    },
    {
      id: 'cards',
      tab: 'jars' as SubCatalogId,
      icon: <Wallet className="w-4 h-4 text-amber-400" />,
      iconBg: 'bg-amber-500/10',
      title: 'Карты Monobank',
      subtitle: `Чёрная ${formatUah(blackCardBalance)} · Белая ${formatUah(whiteCardBalance)}`,
      value: formatUah(cardsTotal),
      share: shareOf(cardsTotal),
      shareColor: 'text-amber-400',
    },
    ...(otherJarsTotal > 0
      ? [
          {
            id: 'other_jars',
            tab: 'jars' as SubCatalogId,
            icon: <PiggyBank className="w-4 h-4 text-teal-400" />,
            iconBg: 'bg-teal-500/10',
            title: 'Накопительные банки',
            subtitle: otherJars
              .filter((j) => j.balance > 0)
              .map((j) => j.name)
              .join(' · '),
            value: formatUah(otherJarsTotal),
            share: shareOf(otherJarsTotal),
            shareColor: 'text-teal-400',
          },
        ]
      : []),
  ];

  return (
    <section className="fm-card p-3.5 sm:p-4">
      <div className="pb-2.5 border-b border-slate-800/80 flex items-center justify-between">
        <h2 className="text-sm font-bold text-white tracking-tight">Активы и счета</h2>
        <span className="text-xs text-slate-500">Доля от капитала</span>
      </div>

      <div className="divide-y divide-slate-800/60">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onNavigateToTab(row.tab)}
            className="w-full py-3 px-1.5 -mx-1.5 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-slate-800/40 active:bg-slate-800/60 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg ${row.iconBg} flex items-center justify-center shrink-0`}
              >
                {row.icon}
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white truncate">
                  {row.title}
                </div>
                <div className="text-xs text-slate-400 truncate mt-0.5">{row.subtitle}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 text-right">
              <div>
                <div className="text-xs sm:text-sm font-bold font-mono text-white">
                  {row.value}
                </div>
                <div className={`text-xs font-mono ${row.shareColor}`}>
                  {row.share.toFixed(1)}%
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300 transition-colors" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
