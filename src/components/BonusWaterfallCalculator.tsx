import React, { useState, useMemo } from 'react';
import {
  Calculator,
  Shield,
  TrendingUp,
  DollarSign,
  Smile,
  Zap,
  CheckCircle2,
  Undo2,
  Bot,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { calculateBonusAllocationWaterfall, formatUah } from '../utils/finance';
import { FinancialMutation, PortfolioStrategy } from '../types';

interface BonusWaterfallCalculatorProps {
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  usdRate: number;
  netWorthUah: number;
  weightedOvdpRate?: number;
  burnRate?: number;
  strategy?: PortfolioStrategy;
  onUpdateStrategy?: (s: PortfolioStrategy) => void;
  bonusAmount?: number;
  onUpdateBonusAmount?: (amt: number) => void;
  onApplyMutations?: (mutations: FinancialMutation[]) => void;
  onApplyBase26k?: () => void;
  onConsultAiWithPlan?: (prompt: string) => void;
  onUndoLastMutation?: () => void;
  canUndo?: boolean;
}

export const BonusWaterfallCalculator: React.FC<BonusWaterfallCalculatorProps> = ({
  cushionBalance,
  cushionGoal,
  usdBalance,
  usdRate,
  netWorthUah,
  weightedOvdpRate = 16.36,
  burnRate = 15000,
  strategy = 'balanced',
  onUpdateStrategy,
  bonusAmount: controlledBonusAmount,
  onUpdateBonusAmount,
  onApplyMutations,
  onApplyBase26k,
  onConsultAiWithPlan,
  onUndoLastMutation,
  canUndo = false,
}) => {
  const [localBonusAmount, setLocalBonusAmount] = useState<number>(() => {
    const saved = localStorage.getItem('finmon_bonus_amount');
    return saved ? parseInt(saved, 10) || 45000 : 45000;
  });
  const [localStrategy, setLocalStrategy] = useState<PortfolioStrategy>(strategy);
  const [mode, setMode] = useState<'bonus' | 'salary26k'>('bonus');

  const bonusAmount = controlledBonusAmount !== undefined ? controlledBonusAmount : localBonusAmount;
  const activeStrategy = onUpdateStrategy ? strategy : localStrategy;

  const [customInput, setCustomInput] = useState<string>(bonusAmount.toString());
  const [justApplied, setJustApplied] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  const presets = [15000, 25000, 35000, 45000, 50000];

  const handleSelectPreset = (amt: number) => {
    if (onUpdateBonusAmount) onUpdateBonusAmount(amt);
    else setLocalBonusAmount(amt);
    localStorage.setItem('finmon_bonus_amount', amt.toString());
    setCustomInput(amt.toString());
    setJustApplied(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '');
    setCustomInput(val);
    const num = parseInt(val, 10);
    const validNum = !isNaN(num) && num >= 0 ? num : 0;
    if (onUpdateBonusAmount) onUpdateBonusAmount(validNum);
    else setLocalBonusAmount(validNum);
    localStorage.setItem('finmon_bonus_amount', validNum.toString());
    setJustApplied(false);
  };

  const handleStrategyChange = (newStrat: PortfolioStrategy) => {
    setLocalStrategy(newStrat);
    onUpdateStrategy?.(newStrat);
  };

  const waterfall = useMemo(() => {
    return calculateBonusAllocationWaterfall({
      bonusAmount,
      cushionBalance,
      cushionGoal,
      usdBalance,
      usdRate,
      netWorthUah,
      weightedOvdpRate,
      burnRate,
      strategy: activeStrategy,
    });
  }, [bonusAmount, cushionBalance, cushionGoal, usdBalance, usdRate, netWorthUah, weightedOvdpRate, burnRate, activeStrategy]);

  const handleApply = () => {
    if (mode === 'salary26k') {
      onApplyBase26k?.();
      setJustApplied(true);
      return;
    }
    if (!onApplyMutations || waterfall.mutations.length === 0) return;
    onApplyMutations(waterfall.mutations);
    setJustApplied(true);
  };

  const handleAskAi = () => {
    if (!onConsultAiWithPlan) return;
    const stratLabel =
      activeStrategy === 'balanced'
        ? 'Баланс'
        : activeStrategy === 'growth'
        ? 'Рост'
        : 'Защита';
    const prompt = `Пришла премия ${bonusAmount.toLocaleString('uk-UA')} ₴ (стратегия «${stratLabel}»). План: в подушку ${formatUah(waterfall.cushionAllocation)}, ${waterfall.ovdpLots} шт. ОВДП (${formatUah(waterfall.ovdpAllocationUah)}), валюта $${waterfall.usdPurchased}, досуг ${formatUah(waterfall.rewardAllocation)}. Дай краткую оценку.`;
    onConsultAiWithPlan(prompt);
  };

  return (
    <div className="fm-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Каскад распределения дохода</h3>
            <p className="text-xs text-slate-400">Подушка, ОВДП, валюта USD и фонд досуга</p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {onApplyBase26k && (
            <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('bonus');
                  setJustApplied(false);
                }}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  mode === 'bonus' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Премия
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('salary26k');
                  setJustApplied(false);
                }}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  mode === 'salary26k' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                База 26k
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-8 px-2.5 rounded-lg text-xs text-slate-300 bg-[#0C111B] border border-slate-800 hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
          >
            <span>{isExpanded ? 'Свернуть' : 'Открыть'}</span>
            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {isExpanded && mode === 'salary26k' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: 'Быт и еда', val: '5 000 ₴', sub: 'текущие траты' },
              { label: 'Досуг', val: '4 000 ₴', sub: 'в банку Досуг' },
              { label: 'Техника / Здоровье', val: '3 000 ₴', sub: 'в резерв' },
              { label: 'Подушка', val: '5 000 ₴', sub: 'в банку Подушка' },
              { label: 'USD буфер', val: '3 000 ₴', sub: `+$${(3000 / (usdRate || 45.25)).toFixed(1)}` },
              { label: 'Чёрная карта', val: '6 000 ₴', sub: 'оперативный буфер' },
            ].map((item) => (
              <div key={item.label} className="fm-inset p-3">
                <span className="text-slate-400 block">{item.label}</span>
                <span className="text-sm font-bold font-mono text-white block mt-0.5">{item.val}</span>
                <span className="text-slate-500">{item.sub}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleApply}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>Применить базу 26 000 ₴</span>
            </button>
            {justApplied && (
              <span className="text-xs text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Балансы обновлены</span>
              </span>
            )}
          </div>
        </div>
      )}

      {isExpanded && mode === 'bonus' && (
        <div className="space-y-4">
          {/* Amount & Strategy */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 fm-inset p-3 space-y-2">
              <span className="text-xs font-medium text-slate-300 block">Сумма премии (₴)</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {presets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleSelectPreset(amt)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                      bonusAmount === amt
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {amt / 1000}k
                  </button>
                ))}
                <input
                  type="text"
                  value={customInput}
                  onChange={handleInputChange}
                  placeholder="Сумма"
                  className="flex-1 min-w-[96px] h-8 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 text-xs text-white font-mono text-right focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="lg:col-span-5 fm-inset p-3 space-y-2">
              <span className="text-xs font-medium text-slate-300 block">Стратегия</span>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {([
                  { id: 'balanced', label: 'Баланс 8%' },
                  { id: 'growth', label: 'Рост 5%' },
                  { id: 'safety', label: 'Защита 5%' },
                ] as const).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleStrategyChange(s.id)}
                    className={`h-8 px-2 rounded-lg font-semibold cursor-pointer ${
                      activeStrategy === s.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4 Waterfall Tiers */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="fm-inset p-3 space-y-1.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  Подушка
                </span>
                <span className="font-mono text-emerald-400">+{waterfall.runwayDaysAdded}д</span>
              </div>
              <div className="text-base font-mono font-bold text-white">{formatUah(waterfall.cushionAllocation)}</div>
              <div className="text-slate-400">
                {waterfall.cushionAllocation > 0
                  ? `Закрывает ${waterfall.cushionDeficitClosedPercent}% дефицита`
                  : 'Подушка 100%'}
              </div>
            </div>

            <div className="fm-inset p-3 space-y-1.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  ОВДП ({waterfall.ovdpLots} шт.)
                </span>
                <span className="font-mono text-emerald-400">0%</span>
              </div>
              <div className="text-base font-mono font-bold text-white">{formatUah(waterfall.ovdpAllocationUah)}</div>
              <div className="text-emerald-400 font-mono">+{formatUah(waterfall.ovdpAnnualCouponAdded)}/год</div>
            </div>

            <div className="fm-inset p-3 space-y-1.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-sky-400" />
                  Валюта USD
                </span>
                <span className="font-mono text-sky-400">{usdRate.toFixed(2)}</span>
              </div>
              <div className="text-base font-mono font-bold text-white">+${waterfall.usdPurchased.toFixed(2)}</div>
              <div className="text-slate-400 font-mono">Баланс ${waterfall.usdNewBalance.toFixed(0)}</div>
            </div>

            <div className="fm-inset p-3 space-y-1.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Smile className="w-3.5 h-3.5 text-amber-400" />
                  Досуг
                </span>
                <span className="font-mono text-amber-400">{waterfall.rewardPercent}%</span>
              </div>
              <div className="text-base font-mono font-bold text-white">{formatUah(waterfall.rewardAllocation)}</div>
              <div className="text-slate-400">В банку Досуг</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleApply}
                disabled={bonusAmount <= 0}
                className="h-10 px-4 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span>Применить сплит</span>
              </button>

              {onConsultAiWithPlan && (
                <button
                  type="button"
                  onClick={handleAskAi}
                  className="h-10 px-4 rounded-lg text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Bot className="w-4 h-4 text-emerald-400" />
                  <span>Оценить у ИИ</span>
                </button>
              )}
            </div>

            {justApplied && (
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Применено</span>
                {onUndoLastMutation && canUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUndoLastMutation();
                      setJustApplied(false);
                    }}
                    className="text-slate-300 hover:text-white underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" />
                    <span>Отменить</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
