import React, { useState } from 'react';
import { Layers, Sparkles, ArrowRight, CheckCircle2, Shield } from 'lucide-react';
import { calculateLotQuantization, formatUah, formatUsd, getNearestBondCoupon } from '../utils/finance';
import { OvdpBond, PortfolioStrategy } from '../types';

interface TopRadarWidgetsProps {
  freeCash: number;
  usdRate: number;
  bonds: OvdpBond[];
  cushionBalance?: number;
  cushionGoal?: number;
  strategy?: PortfolioStrategy;
  onApplyCouponSplit: (toUsd: boolean) => void;
  onQuickBuyLots: (lots: number, lotPrice: number) => void;
  onFundCushion?: (amount: number) => void;
  onApplyBalancedSplit?: (ovdpLots: number, cushionAmount: number) => void;
}

export const TopRadarWidgets: React.FC<TopRadarWidgetsProps> = ({
  freeCash,
  usdRate,
  bonds,
  cushionBalance = 25041.21,
  cushionGoal = 50000,
  strategy = 'balanced',
  onApplyCouponSplit,
  onQuickBuyLots,
  onFundCushion,
  onApplyBalancedSplit,
}) => {
  const lotPrice = 1050;
  const quantization = calculateLotQuantization(freeCash, lotPrice);
  const [splitApplied, setSplitApplied] = useState(false);
  const [lotsBought, setLotsBought] = useState(false);
  const [cushionFunded, setCushionFunded] = useState(false);
  const [balancedApplied, setBalancedApplied] = useState(false);

  const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
  const nearestBond = getNearestBondCoupon(bonds);
  const couponAmount = nearestBond ? nearestBond.couponPayment : 0;
  const couponWholeLots = Math.floor(couponAmount / lotPrice);
  const couponLotsTotal = couponWholeLots * lotPrice;
  const couponRemainder = Math.round((couponAmount - couponLotsTotal) * 100) / 100;
  const couponRemainderUsd = usdRate > 0 ? couponRemainder / usdRate : 0;

  const strategyLabel =
    strategy === 'balanced' ? 'Баланс' : strategy === 'growth' ? 'Рост' : 'Защита';

  const handleApplySplit = (toUsd: boolean) => {
    onApplyCouponSplit(toUsd);
    setSplitApplied(true);
    setTimeout(() => setSplitApplied(false), 3000);
  };

  const handleBuy = () => {
    if (quantization.lots > 0) {
      onQuickBuyLots(quantization.lots, lotPrice);
      setLotsBought(true);
      setTimeout(() => setLotsBought(false), 3000);
    }
  };

  const handleFundCushion = () => {
    if (onFundCushion && freeCash > 0) {
      onFundCushion(freeCash);
      setCushionFunded(true);
      setTimeout(() => setCushionFunded(false), 3000);
    }
  };

  const handleBalancedSplit = () => {
    if (onApplyBalancedSplit && quantization.lots > 0) {
      const ovdpLots = 1;
      const cushionAmt = Math.max(0, freeCash - lotPrice);
      onApplyBalancedSplit(ovdpLots, cushionAmt);
      setBalancedApplied(true);
      setTimeout(() => setBalancedApplied(false), 3000);
    } else {
      handleBuy();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {/* Widget 1: Lot Quantization & Cushion */}
      <div className="fm-card p-4 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-emerald-400">Квантование кэша</span>
                <span className="text-xs font-mono text-slate-400">· {strategyLabel}</span>
              </div>
              <h3 className="text-sm font-semibold text-white truncate">
                Свободно: {formatUah(freeCash)}
              </h3>
            </div>
          </div>
          <span className="text-xs font-mono text-slate-400 shrink-0">~1 050 ₴/лот</span>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {quantization.canBuy ? (
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                Доступно: <span className="font-mono text-emerald-400">{quantization.lots} шт. ОВДП</span>
              </div>
              <div className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                {strategy === 'balanced' && cushionDeficit > 0
                  ? `1 лот (1 050 ₴) + ${formatUah(freeCash - lotPrice)} в подушку`
                  : `Выкуп ${formatUah(quantization.lots * lotPrice)} · Сдача ${formatUah(quantization.change)}`}
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <div className="text-xs font-semibold text-amber-300">Недостаточно на 1 лот</div>
              <div className="text-xs text-slate-400 font-mono mt-0.5">
                Не хватает {formatUah(quantization.missingForNext)}
              </div>
            </div>
          )}

          {quantization.canBuy && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {strategy === 'balanced' && cushionDeficit > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={handleBalancedSplit}
                    disabled={balancedApplied}
                    className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {balancedApplied ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Применено</span>
                      </>
                    ) : (
                      <>
                        <span>Сплит: 1 лот + подушка</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleBuy}
                    disabled={lotsBought}
                    className="h-9 px-3 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {lotsBought ? 'Куплено' : `Все ${quantization.lots} шт.`}
                  </button>
                </>
              ) : strategy === 'safety' && cushionDeficit > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={handleFundCushion}
                    disabled={cushionFunded}
                    className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>{cushionFunded ? 'Пополнено' : 'В подушку'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleBuy}
                    disabled={lotsBought}
                    className="h-9 px-3 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                  >
                    {lotsBought ? 'Куплено' : `${quantization.lots} шт. ОВДП`}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleBuy}
                  disabled={lotsBought}
                  className="h-9 flex items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {lotsBought ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Куплено</span>
                    </>
                  ) : (
                    <>
                      <span>Выкупить {quantization.lots} шт.</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Widget 2: Dynamic Nearest Coupon Split */}
      <div className="fm-card p-4 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-400">Ближайший купон</span>
                {nearestBond && (
                  <span className="text-xs font-mono text-slate-400">· {nearestBond.nextPaymentDate}</span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-white truncate">
                {nearestBond
                  ? `+${formatUah(couponAmount)} · ОВДП ${nearestBond.code} (${nearestBond.units} шт.)`
                  : 'Нет активных выпусков ОВДП'}
              </h3>
            </div>
          </div>
          <span className="text-xs font-mono text-emerald-400 shrink-0">0% налог</span>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {nearestBond ? (
            <>
              <div className="min-w-0">
                <div className="text-xs text-slate-200">
                  План: <span className="font-semibold text-white font-mono">{couponWholeLots} шт. ОВДП</span> ({formatUah(couponLotsTotal)})
                </div>
                <div className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                  Остаток {formatUah(couponRemainder)} → в USD (~{formatUsd(couponRemainderUsd)})
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleApplySplit(true)}
                disabled={splitApplied || couponAmount <= 0}
                className="h-9 flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 shrink-0"
              >
                {splitApplied ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Применено</span>
                  </>
                ) : (
                  <>
                    <span>Разнести купон</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </>
          ) : (
            <span className="text-xs text-slate-400">Добавьте ОВДП во вкладке «ОВДП» для расчёта сплита.</span>
          )}
        </div>
      </div>
    </div>
  );
};
