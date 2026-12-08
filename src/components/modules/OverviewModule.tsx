import React, { Suspense, lazy, useState } from 'react';
import { CapitalBreakdownCard } from '../CapitalBreakdownCard';
import { Currency, MonobankJar, OvdpBond, SubCatalogId } from '../../types';
import {
  formatCurrency,
  formatEur,
  formatUah,
  formatUsd,
  getNearestBondCoupon,
} from '../../utils/finance';

const AnalyticsModule = lazy(() =>
  import('./AnalyticsModule').then((m) => ({ default: m.AnalyticsModule }))
);

const DISPLAY_CURRENCY_KEY = 'finmon_display_currency';

interface OverviewModuleProps {
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur: number;
  totalOvdpInvested: number;
  totalOvdpUnits: number;
  weightedOvdpRate: number;
  annualCoupon: number;
  monthlyCoupon: number;
  runwayMonths: number;
  runwayDays: number;
  burnRate: number;
  onUpdateBurnRate?: (val: number) => void;
  usdRate: number;
  eurRate: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  eurBalance: number;
  otherJarsBalance: number;
  jars: MonobankJar[];
  bonds: OvdpBond[];
  onNavigateToTab: (tab: SubCatalogId) => void;
}

export const OverviewModule: React.FC<OverviewModuleProps> = ({
  netWorthUah,
  netWorthUsd,
  netWorthEur,
  totalOvdpInvested,
  totalOvdpUnits,
  weightedOvdpRate,
  annualCoupon,
  monthlyCoupon,
  runwayMonths,
  runwayDays,
  burnRate,
  onUpdateBurnRate,
  usdRate,
  eurRate,
  blackCardBalance,
  whiteCardBalance,
  cushionBalance,
  cushionGoal,
  usdBalance,
  eurBalance,
  otherJarsBalance,
  jars,
  bonds,
  onNavigateToTab,
}) => {
  const [displayCurrency, setDisplayCurrency] = useState<Currency>(() => {
    try {
      const saved = localStorage.getItem(DISPLAY_CURRENCY_KEY);
      if (saved === 'USD' || saved === 'EUR' || saved === 'UAH') return saved;
    } catch {
      // ignore
    }
    return 'UAH';
  });

  const [editingBurn, setEditingBurn] = useState(false);
  const [burnDraft, setBurnDraft] = useState(String(burnRate));

  const handleSelectCurrency = (cur: Currency) => {
    setDisplayCurrency(cur);
    try {
      localStorage.setItem(DISPLAY_CURRENCY_KEY, cur);
    } catch {
      // ignore
    }
  };

  const commitBurn = () => {
    const val = parseFloat(burnDraft);
    if (Number.isFinite(val) && val >= 1000 && onUpdateBurnRate) {
      onUpdateBurnRate(val);
    }
    setEditingBurn(false);
  };

  const primaryNetWorth =
    displayCurrency === 'USD'
      ? formatUsd(netWorthUsd)
      : displayCurrency === 'EUR'
      ? formatEur(netWorthEur)
      : formatUah(netWorthUah);

  const secondaryEquivalents = [
    displayCurrency !== 'UAH' ? formatUah(netWorthUah) : null,
    displayCurrency !== 'USD' ? formatUsd(netWorthUsd) : null,
    displayCurrency !== 'EUR' ? formatEur(netWorthEur) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const millionProgress = Math.min(100, Math.max(0, (netWorthUah / 1000000) * 100));
  const nearestBond = getNearestBondCoupon(bonds);

  return (
    <div className="space-y-4">
      {/* 1. Calm Hero Capital Card */}
      <section className="fm-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">Чистый капитал</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[#0C111B] border border-slate-800 text-xs font-mono">
            {([
              { id: 'UAH', label: '₴' },
              { id: 'USD', label: '$' },
              { id: 'EUR', label: '€' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectCurrency(item.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  displayCurrency === item.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-2xl sm:text-3xl font-bold font-mono text-white tracking-tight">
            {primaryNetWorth}
          </div>
          <div className="text-xs sm:text-sm font-mono text-slate-400 mt-1">
            {secondaryEquivalents}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-slate-400">
            <span>Цель 1 000 000 ₴</span>
            <span className="text-emerald-400 font-semibold">{millionProgress.toFixed(1)}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${millionProgress}%` }}
            />
          </div>
        </div>

        {/* Quiet 3-column summary row */}
        <div className="pt-3.5 border-t border-slate-800/80 grid grid-cols-3 gap-2 sm:gap-4 text-xs">
          <div className="min-w-0">
            <div className="text-slate-400">Купоны</div>
            <div className="font-mono font-semibold text-emerald-400 mt-0.5 truncate">
              +{formatUah(monthlyCoupon)}/мес
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              +{formatUah(annualCoupon)}/год
            </div>
          </div>

          <div className="min-w-0">
            <div className="text-slate-400">Запас жизни</div>
            <div className="font-mono font-semibold text-white mt-0.5 truncate">
              {runwayMonths} мес {runwayDays} дн
            </div>
            {editingBurn && onUpdateBurnRate ? (
              <input
                type="number"
                min="1000"
                step="500"
                value={burnDraft}
                onChange={(e) => setBurnDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitBurn();
                  if (e.key === 'Escape') setEditingBurn(false);
                }}
                onBlur={commitBurn}
                autoFocus
                className="mt-0.5 w-24 bg-[#0C111B] border border-emerald-500/70 rounded px-1.5 py-0.5 text-[11px] font-mono text-white focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!onUpdateBurnRate) return;
                  setBurnDraft(String(burnRate));
                  setEditingBurn(true);
                }}
                className={`text-[11px] font-mono text-slate-500 truncate text-left ${
                  onUpdateBurnRate ? 'hover:text-emerald-400 cursor-pointer transition-colors' : ''
                }`}
                title={onUpdateBurnRate ? 'Изменить месячный расход' : undefined}
              >
                расход {Math.round(burnRate / 1000)}k ₴/м
              </button>
            )}
          </div>

          <div className="min-w-0">
            <div className="text-slate-400">Ближайшая выплата</div>
            <div className="font-mono font-semibold text-sky-400 mt-0.5 truncate">
              {nearestBond
                ? `+${formatCurrency(nearestBond.couponPayment, nearestBond.currency || 'UAH')}`
                : '—'}
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {nearestBond ? nearestBond.nextPaymentDate : 'нет выпусков'}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Clean Asset Breakdown List */}
      <CapitalBreakdownCard
        netWorthUah={netWorthUah}
        totalOvdpInvested={totalOvdpInvested}
        totalOvdpUnits={totalOvdpUnits}
        weightedOvdpRate={weightedOvdpRate}
        cushionBalance={cushionBalance}
        cushionGoal={cushionGoal}
        usdBalance={usdBalance}
        eurBalance={eurBalance}
        usdRate={usdRate}
        eurRate={eurRate}
        blackCardBalance={blackCardBalance}
        whiteCardBalance={whiteCardBalance}
        jars={jars}
        onNavigateToTab={onNavigateToTab}
      />

      {/* 3. Compact Capital History Chart (Lazy Loaded) */}
      <Suspense fallback={<div className="fm-card h-56 animate-pulse" />}>
        <AnalyticsModule
          ovdpInvested={totalOvdpInvested}
          cushionBalance={cushionBalance}
          usdBalance={usdBalance}
          eurBalance={eurBalance}
          usdRate={usdRate}
          eurRate={eurRate}
          otherJarsBalance={otherJarsBalance}
          blackCardBalance={blackCardBalance + whiteCardBalance}
          netWorthUah={netWorthUah}
          netWorthUsd={netWorthUsd}
          netWorthEur={netWorthEur}
        />
      </Suspense>
    </div>
  );
};
