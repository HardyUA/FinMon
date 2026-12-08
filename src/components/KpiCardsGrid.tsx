import React, { useState } from 'react';
import { Wallet, Landmark, TrendingUp, ShieldCheck } from 'lucide-react';
import { formatUah, formatUsd } from '../utils/finance';

interface KpiCardsGridProps {
  netWorthUah: number;
  netWorthUsd: number;
  totalOvdpInvested: number;
  totalOvdpUnits: number;
  weightedOvdpRate: number;
  inflationRate: number;
  annualCoupon: number;
  monthlyCoupon: number;
  runwayMonths: number;
  runwayDays: number;
  burnRate: number;
  onUpdateBurnRate?: (val: number) => void;
}

export const KpiCardsGrid: React.FC<KpiCardsGridProps> = ({
  netWorthUah,
  netWorthUsd,
  totalOvdpInvested,
  totalOvdpUnits,
  weightedOvdpRate,
  inflationRate,
  annualCoupon,
  monthlyCoupon,
  runwayMonths,
  runwayDays,
  burnRate,
  onUpdateBurnRate,
}) => {
  const [editingBurn, setEditingBurn] = useState(false);
  const [burnDraft, setBurnDraft] = useState(burnRate.toString());

  const realRate = weightedOvdpRate - inflationRate;
  const millionProgress = Math.min(100, (netWorthUah / 1000000) * 100);
  const ovdpShare = netWorthUah > 0 ? Math.min(100, (totalOvdpInvested / netWorthUah) * 100) : 0;
  const runwayProgress = Math.min(100, ((runwayMonths + runwayDays / 30) / 6) * 100);
  const couponBurnRatio = burnRate > 0 ? Math.min(100, (monthlyCoupon / burnRate) * 100) : 0;

  const commitBurn = () => {
    const val = parseFloat(burnDraft);
    if (!isNaN(val) && val >= 1000 && onUpdateBurnRate) {
      onUpdateBurnRate(val);
    }
    setEditingBurn(false);
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {/* 1. Net Worth */}
      <div className="fm-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-medium text-slate-400 truncate">Чистый капитал</span>
          <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
        </div>

        <div>
          <div className="text-lg sm:text-xl font-bold font-mono text-white tracking-tight truncate">
            {formatUah(netWorthUah)}
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mt-0.5">
            <span>{formatUsd(netWorthUsd)}</span>
            <span className="text-emerald-400">{millionProgress.toFixed(1)}% к 1M</span>
          </div>
        </div>

        <div className="w-full h-1 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-500"
            style={{ width: `${millionProgress}%` }}
          />
        </div>
      </div>

      {/* 2. OVDP Portfolio */}
      <div className="fm-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-medium text-slate-400 truncate">ОВДП · 0% налог</span>
          <Landmark className="w-4 h-4 text-sky-400 shrink-0" />
        </div>

        <div>
          <div className="text-lg sm:text-xl font-bold font-mono text-white tracking-tight truncate">
            {formatUah(totalOvdpInvested)}
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mt-0.5">
            <span>{totalOvdpUnits} шт.</span>
            <span className="text-sky-400">
              {weightedOvdpRate.toFixed(1)}% ({realRate > 0 ? `+${realRate.toFixed(1)}%` : `${realRate.toFixed(1)}%`})
            </span>
          </div>
        </div>

        <div className="w-full h-1 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full bg-sky-500 transition-all duration-500"
            style={{ width: `${ovdpShare}%` }}
          />
        </div>
      </div>

      {/* 3. Coupon Cash Flow */}
      <div className="fm-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-medium text-slate-400 truncate">Купоны / год</span>
          <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
        </div>

        <div>
          <div className="text-lg sm:text-xl font-bold font-mono text-emerald-400 tracking-tight truncate">
            +{formatUah(annualCoupon)}
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mt-0.5">
            <span>{formatUah(monthlyCoupon)}/м</span>
            <span className="text-slate-300">{couponBurnRatio.toFixed(0)}% расх.</span>
          </div>
        </div>

        <div className="w-full h-1 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${couponBurnRatio}%` }}
          />
        </div>
      </div>

      {/* 4. Safety Runway */}
      <div className="fm-card p-3.5 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-xs font-medium text-slate-400 truncate">Автономия</span>
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
        </div>

        <div>
          <div className="text-lg sm:text-xl font-bold font-mono text-white tracking-tight truncate">
            {runwayMonths}м {runwayDays}д
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-slate-400 mt-0.5 gap-1">
            {editingBurn && onUpdateBurnRate ? (
              <input
                type="number"
                step="500"
                min="1000"
                value={burnDraft}
                onChange={(e) => setBurnDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitBurn();
                  if (e.key === 'Escape') setEditingBurn(false);
                }}
                onBlur={commitBurn}
                autoFocus
                className="w-20 bg-[#0C111B] border border-amber-500/70 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!onUpdateBurnRate) return;
                  setBurnDraft(burnRate.toString());
                  setEditingBurn(true);
                }}
                className={onUpdateBurnRate ? 'hover:text-amber-300 cursor-pointer transition-colors' : ''}
                title={onUpdateBurnRate ? 'Нажмите, чтобы изменить месячные расходы' : undefined}
              >
                База {Math.round(burnRate / 1000)}k/м
              </button>
            )}
            <span className="text-amber-400">Цель 6м</span>
          </div>
        </div>

        <div className="w-full h-1 bg-slate-800/90 rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-400 transition-all duration-500"
            style={{ width: `${runwayProgress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
