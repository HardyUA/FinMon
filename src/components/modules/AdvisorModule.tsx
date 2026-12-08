import React, { useState, useRef, useMemo } from 'react';
import {
  Bot,
  Send,
  Copy,
  Check,
  Undo2,
  Globe,
  ExternalLink,
  AlertCircle,
  Square,
  CheckCircle2,
  Trophy,
} from 'lucide-react';
import {
  formatEur,
  formatUah,
  formatUsd,
  simulateTimeToTarget,
} from '../../utils/finance';
import { streamAdvisor } from '../../services/aiService';
import {
  FinancialMutation,
  GroundingSource,
  MonobankJar,
  ThinkingDepth,
} from '../../types';

interface AdvisorModuleProps {
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur: number;
  ovdpCount: number;
  ovdpTotalInvested: number;
  ovdpAnnualCoupon: number;
  ovdpMonthlyCoupon: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  eurBalance: number;
  usdRate: number;
  eurRate: number;
  blackCardBalance: number;
  whiteCardBalance?: number;
  jars?: MonobankJar[];
  activeInstallmentsMonthly: number;
  burnRate?: number;
  weightedOvdpRate?: number;
  bonusAmount?: number;
  onUpdateBonusAmount?: (amt: number) => void;
  onApplyMutations?: (mutations: FinancialMutation[]) => void;
  onUndoLastMutation?: () => void;
  onOpenSettings?: () => void;
  canUndo?: boolean;
}

type PlanTab = 'split' | 'goal' | 'ai';
type FxChoice = 'USD' | 'EUR' | 'BOTH';

const THINKING_OPTIONS: Array<{ id: ThinkingDepth; label: string }> = [
  { id: 'LOW', label: 'Быстро' },
  { id: 'MEDIUM', label: 'Стандарт' },
  { id: 'HIGH', label: 'Глубоко' },
];

export const AdvisorModule: React.FC<AdvisorModuleProps> = ({
  netWorthUah,
  netWorthUsd,
  netWorthEur,
  ovdpCount,
  ovdpTotalInvested,
  ovdpAnnualCoupon,
  ovdpMonthlyCoupon,
  cushionBalance,
  cushionGoal,
  usdBalance,
  eurBalance,
  usdRate,
  eurRate,
  blackCardBalance,
  whiteCardBalance = 0,
  jars = [],
  activeInstallmentsMonthly,
  burnRate = 15000,
  weightedOvdpRate = 16.32,
  bonusAmount = 30000,
  onUpdateBonusAmount,
  onApplyMutations,
  onUndoLastMutation,
  onOpenSettings,
  canUndo = false,
}) => {
  const [planTab, setPlanTab] = useState<PlanTab>('split');

  // Tab 1: Income Splitter state
  const [incomeInput, setIncomeInput] = useState<number>(bonusAmount);
  const [fxChoice, setFxChoice] = useState<FxChoice>('BOTH');
  const [splitApplied, setSplitApplied] = useState(false);

  // Tab 2: 1M Goal state
  const [monthlySave, setMonthlySave] = useState<number>(15000);

  // Tab 3: AI Assistant state
  const [query, setQuery] = useState('');
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>('MEDIUM');
  const [useWebSearch, setUseWebSearch] = useState<boolean>(false);
  const [adviceResponse, setAdviceResponse] = useState<string>('');
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [appliedMutations, setAppliedMutations] = useState<FinancialMutation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Compute clean 4-way income split
  const splitPlan = useMemo(() => {
    const valid = Math.max(0, incomeInput);
    const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
    const cushionAlloc = Math.min(cushionDeficit, Math.round(valid * 0.25));

    const ovdpBudget = Math.round(valid * 0.4);
    const ovdpLots = Math.floor(ovdpBudget / 1050);
    const ovdpSpent = ovdpLots * 1050;
    const ovdpMonthlyGain = Math.round(
      (ovdpSpent * ((weightedOvdpRate || 16.0) / 100)) / 12
    );

    const fxBudgetUah = Math.round(valid * 0.2);
    const usdBudgetUah =
      fxChoice === 'USD' ? fxBudgetUah : fxChoice === 'BOTH' ? Math.round(fxBudgetUah / 2) : 0;
    const eurBudgetUah = fxChoice === 'EUR' ? fxBudgetUah : fxChoice === 'BOTH' ? fxBudgetUah - usdBudgetUah : 0;

    const usdAdded = usdRate > 0 ? Math.round((usdBudgetUah / usdRate) * 100) / 100 : 0;
    const eurAdded = eurRate > 0 ? Math.round((eurBudgetUah / eurRate) * 100) / 100 : 0;

    const cardRemainder = Math.max(
      0,
      Math.round((valid - cushionAlloc - ovdpSpent - fxBudgetUah) * 100) / 100
    );

    return {
      valid,
      cushionAlloc,
      ovdpLots,
      ovdpSpent,
      ovdpMonthlyGain,
      fxBudgetUah,
      usdAdded,
      eurAdded,
      cardRemainder,
    };
  }, [incomeInput, fxChoice, cushionBalance, cushionGoal, usdRate, eurRate, weightedOvdpRate]);

  const handleApplySplit = () => {
    if (!onApplyMutations || splitPlan.valid <= 0) return;
    const now = Date.now();
    const mutations: FinancialMutation[] = [];

    if (splitPlan.cushionAlloc > 0) {
      mutations.push({
        id: `mut-split-c-${now}`,
        type: 'JAR_UPDATE',
        target: 'cushion',
        action: 'add',
        amount: splitPlan.cushionAlloc,
        currency: 'UAH',
        description: `Подушка +${formatUah(splitPlan.cushionAlloc)}`,
      });
    }
    if (splitPlan.ovdpLots > 0) {
      mutations.push({
        id: `mut-split-o-${now}`,
        type: 'BUY_OVDP',
        action: 'buy',
        code: '239081',
        units: splitPlan.ovdpLots,
        pricePerUnit: 1050,
        amount: splitPlan.ovdpSpent,
        currency: 'UAH',
        description: `ОВДП +${splitPlan.ovdpLots} шт.`,
      });
    }
    if (splitPlan.usdAdded > 0) {
      mutations.push({
        id: `mut-split-u-${now}`,
        type: 'JAR_UPDATE',
        target: 'usd',
        action: 'add',
        amount: splitPlan.usdAdded,
        currency: 'USD',
        description: `USD +${formatUsd(splitPlan.usdAdded)}`,
      });
    }
    if (splitPlan.eurAdded > 0) {
      mutations.push({
        id: `mut-split-e-${now}`,
        type: 'JAR_UPDATE',
        target: 'eur',
        action: 'add',
        amount: splitPlan.eurAdded,
        currency: 'EUR',
        description: `EUR +${formatEur(splitPlan.eurAdded)}`,
      });
    }
    if (splitPlan.cardRemainder > 0) {
      mutations.push({
        id: `mut-split-b-${now}`,
        type: 'CARD_UPDATE',
        target: 'blackCard',
        action: 'add',
        amount: splitPlan.cardRemainder,
        currency: 'UAH',
        description: `Чёрная карта +${formatUah(splitPlan.cardRemainder)}`,
      });
    }

    if (mutations.length > 0) {
      onApplyMutations(mutations);
      setSplitApplied(true);
    }
  };

  // Goal 1M stats
  const targetMillion = 1000000;
  const millionPercent = Math.min(100, Math.max(0, (netWorthUah / targetMillion) * 100));
  const goalProj = useMemo(
    () =>
      simulateTimeToTarget(
        netWorthUah,
        targetMillion,
        monthlySave,
        weightedOvdpRate > 0 ? weightedOvdpRate : 16.0
      ),
    [netWorthUah, monthlySave, weightedOvdpRate]
  );

  const quickChips = [
    { label: 'Аудит портфеля', text: 'Проведи краткий аудит моего портфеля и укажи главную точку роста' },
    { label: 'Куда вложить 20 000 ₴?', text: 'Есть свободные 20 000 грн. Куда лучше направить прямо сейчас?' },
    { label: 'Доля USD и EUR', text: 'Оцени баланс моих валютных резервов в USD и EUR' },
    { label: 'Купил 100 евро', text: 'Купил 100 евро на евро-счёт' },
  ];

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleConsult = async (promptOverride?: string) => {
    const q = (promptOverride ?? query).trim();
    if (!q || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setAdviceResponse('');
    setSources([]);
    setAppliedMutations([]);
    setErrorMsg(null);
    setCopied(false);

    const portfolioData = {
      netWorthUah,
      netWorthUsd,
      netWorthEur,
      ovdpCount,
      ovdpTotalInvested,
      ovdpAnnualCoupon,
      ovdpMonthlyCoupon,
      cushionBalance,
      cushionGoal,
      usdBalance,
      eurBalance,
      usdRate,
      eurRate,
      blackCardBalance,
      whiteCardBalance,
      jars: jars.map((j) => ({ id: j.id, name: j.name, balance: j.balance, currency: j.currency })),
      activeInstallmentsMonthly,
      burnRate,
      weightedOvdpRate,
    };

    try {
      const result = await streamAdvisor({
        query: q,
        portfolioData,
        thinkingDepth,
        useWebSearch,
        signal: controller.signal,
        onChunk: (delta) => setAdviceResponse((prev) => prev + delta),
      });
      setSources(result.sources);
      if (result.mutations.length > 0) {
        setAppliedMutations(result.mutations);
        onApplyMutations?.(result.mutations);
      }
    } catch (err: any) {
      if (Array.isArray(err?.mutations) && err.mutations.length > 0) {
        setAppliedMutations(err.mutations);
        onApplyMutations?.(err.mutations);
      }
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Не удалось связаться с Gemini API.');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleCopy = () => {
    if (!adviceResponse) return;
    navigator.clipboard.writeText(adviceResponse);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* Top 3-Tab Segmented Control */}
      <div className="fm-card p-2 sm:p-3 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg">
          {([
            { id: 'split', label: 'Распределить доход' },
            { id: 'goal', label: 'Цель 1 млн' },
            { id: 'ai', label: 'ИИ-помощник' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPlanTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                planTab === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Clean 4-Way Income Splitter */}
      {planTab === 'split' && (
        <section className="fm-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">Распределение поступления</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Разнести зарплату или премию по счетам в 1 нажатие
              </p>
            </div>

            <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg text-xs self-start">
              {([
                { id: 'USD', label: 'USD ($)' },
                { id: 'EUR', label: 'EUR (€)' },
                { id: 'BOTH', label: '50/50 ($+€)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setFxChoice(opt.id);
                    setSplitApplied(false);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    fxChoice === opt.id
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={incomeInput}
                  onChange={(e) => {
                    const val = Math.max(0, parseFloat(e.target.value) || 0);
                    setIncomeInput(val);
                    onUpdateBonusAmount?.(val);
                    setSplitApplied(false);
                  }}
                  className="w-full h-11 bg-[#0C111B] border border-slate-800 rounded-lg pl-3 pr-8 text-base font-bold font-mono text-white focus:outline-none focus:border-emerald-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  ₴
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[20000, 30000, 45000, 60000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setIncomeInput(preset);
                      onUpdateBonusAmount?.(preset);
                      setSplitApplied(false);
                    }}
                    className={`h-11 px-3 rounded-lg text-xs font-mono font-semibold border cursor-pointer transition-colors ${
                      incomeInput === preset
                        ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                        : 'bg-[#0C111B] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {(preset / 1000).toFixed(0)}k
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4-Row Plan Breakdown */}
          <div className="divide-y divide-slate-800/70 fm-inset px-3.5 py-1 text-xs">
            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-white">1. Подушка безопасности</div>
                <div className="text-slate-400">
                  {cushionBalance < cushionGoal
                    ? `До цели не хватает ${formatUah(cushionGoal - cushionBalance)}`
                    : 'Цель уже достигнута'}
                </div>
              </div>
              <span className="font-mono font-bold text-emerald-400">
                +{formatUah(splitPlan.cushionAlloc)}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-white">
                  2. ОВДП ({splitPlan.ovdpLots} шт.)
                </div>
                <div className="text-slate-400">
                  +{formatUah(splitPlan.ovdpMonthlyGain)}/мес пассивного дохода
                </div>
              </div>
              <span className="font-mono font-bold text-sky-400">
                +{formatUah(splitPlan.ovdpSpent)}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-white">3. Валютный резерв</div>
                <div className="text-slate-400 font-mono">
                  {[
                    splitPlan.usdAdded > 0 ? `+${formatUsd(splitPlan.usdAdded)}` : null,
                    splitPlan.eurAdded > 0 ? `+${formatEur(splitPlan.eurAdded)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <span className="font-mono font-bold text-indigo-400">
                +{formatUah(splitPlan.fxBudgetUah)}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-white">4. На Чёрную карту</div>
                <div className="text-slate-400">На жизнь и свободный остаток</div>
              </div>
              <span className="font-mono font-bold text-amber-300">
                +{formatUah(splitPlan.cardRemainder)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {canUndo && onUndoLastMutation ? (
              <button
                type="button"
                onClick={onUndoLastMutation}
                className="h-10 px-3.5 rounded-lg bg-[#0C111B] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Отменить последнее</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleApplySplit}
              disabled={splitPlan.valid <= 0}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {splitApplied ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Зачислено на счета</span>
                </>
              ) : (
                <span>Применить распределение</span>
              )}
            </button>
          </div>
        </section>
      )}

      {/* Tab 2: Simple 1,000,000 UAH Goal Tracker */}
      {planTab === 'goal' && (
        <section className="fm-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Путь к 1 000 000 ₴</h2>
                <p className="text-xs font-mono text-slate-400">
                  Сейчас {formatUah(netWorthUah)} ({formatUsd(netWorthUsd)} · {formatEur(netWorthEur)})
                </p>
              </div>
            </div>
            <span className="text-sm font-mono font-bold text-emerald-400">
              {millionPercent.toFixed(1)}%
            </span>
          </div>

          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-500"
              style={{ width: `${millionPercent}%` }}
            />
          </div>

          <div className="fm-inset p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between font-mono">
              <span className="text-slate-300">Откладываю в месяц</span>
              <strong className="text-emerald-400 text-sm">{formatUah(monthlySave)}</strong>
            </div>
            <input
              type="range"
              min="5000"
              max="60000"
              step="1000"
              value={monthlySave}
              onChange={(e) => setMonthlySave(Number(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg cursor-pointer accent-emerald-400"
            />
            <div className="flex justify-between text-[11px] font-mono text-slate-500">
              <span>5 000 ₴</span>
              <span>Ставка портфеля {(weightedOvdpRate || 16.0).toFixed(1)}%</span>
              <span>60 000 ₴</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="fm-inset p-3">
              <div className="text-slate-400">Осталось времени</div>
              <div className="text-base font-bold font-mono text-white mt-0.5">
                {goalProj.yearsLeft > 0 ? `${goalProj.yearsLeft}г ` : ''}
                {goalProj.monthsRemainingInYear}м
              </div>
              <div className="text-[11px] font-mono text-emerald-400 mt-0.5">
                {goalProj.projectedDateString}
              </div>
            </div>

            <div className="fm-inset p-3">
              <div className="text-slate-400">Купоны на финише</div>
              <div className="text-base font-bold font-mono text-sky-400 mt-0.5">
                +{formatUah(goalProj.projectedMonthlyCoupon)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">пассивно в месяц</div>
            </div>

            <div className="fm-inset p-3">
              <div className="text-slate-400">Прибыль от %</div>
              <div className="text-base font-bold font-mono text-amber-300 mt-0.5">
                +{formatUah(goalProj.totalCompoundGain)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">за счёт реинвеста</div>
            </div>
          </div>
        </section>
      )}

      {/* Tab 3: Clean AI Assistant */}
      {planTab === 'ai' && (
        <section className="fm-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-800/80">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">ИИ-помощник</h2>
                <p className="text-xs text-slate-400">Вопросы по портфелю и обновление счетов</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg bg-[#0C111B] border border-slate-800 p-0.5 text-xs">
                {THINKING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThinkingDepth(opt.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      thinkingDepth === opt.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                className={`h-8 flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  useWebSearch
                    ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                    : 'bg-[#0C111B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Поиск</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {quickChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={streaming}
                onClick={() => {
                  setQuery(chip.text);
                  void handleConsult(chip.text);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#0C111B] text-slate-300 border border-slate-800 hover:border-emerald-500/50 hover:text-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Спросите совет или напишите операцию («Купил 100 евро»)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleConsult()}
              className="flex-1 min-h-[44px] bg-[#0C111B] border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/70"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStopStream}
                className="min-h-[44px] flex items-center gap-1.5 px-4 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/60 border border-rose-800/60 rounded-lg cursor-pointer shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Стоп</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConsult()}
                disabled={!query.trim()}
                className="min-h-[44px] flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer disabled:opacity-40 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Спросить</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/50 text-rose-300 text-xs space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {onOpenSettings && errorMsg.includes('ключ') && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                >
                  Открыть настройки и ввести ключ →
                </button>
              )}
            </div>
          )}

          {appliedMutations.length > 0 && (
            <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-800/50 text-xs space-y-1">
              <div className="font-semibold text-emerald-300">Операции применены к счетам:</div>
              {appliedMutations.map((m) => (
                <div key={m.id} className="text-emerald-200/90 font-mono">
                  • {m.description}
                </div>
              ))}
            </div>
          )}

          {adviceResponse && (
            <div className="fm-inset p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Ответ ИИ</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Скопировано' : 'Копировать'}</span>
                </button>
              </div>
              <div className="text-xs sm:text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                {adviceResponse}
              </div>
              {sources.length > 0 && (
                <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                  {sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0B0F17] border border-slate-800 text-[11px] text-slate-300 hover:text-sky-300 max-w-[200px] truncate"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
