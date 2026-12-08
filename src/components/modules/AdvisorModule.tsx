import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Sparkles,
  Send,
  RefreshCw,
  Copy,
  Check,
  Undo2,
  Globe,
  ExternalLink,
  AlertCircle,
  Square,
} from 'lucide-react';
import { formatUah, formatUsd, calculateHealthScore } from '../../utils/finance';
import { AiAdviceWidget } from '../AiAdviceWidget';
import { BonusWaterfallCalculator } from '../BonusWaterfallCalculator';
import { MillionProgressTracker } from '../MillionProgressTracker';
import { SimulatorModule } from './SimulatorModule';
import { streamAdvisor } from '../../services/aiService';
import {
  FinancialMutation,
  GroundingSource,
  MonobankJar,
  PortfolioStrategy,
  SubCatalogId,
  ThinkingDepth,
} from '../../types';

interface AdvisorModuleProps {
  netWorthUah: number;
  netWorthUsd: number;
  ovdpCount: number;
  ovdpTotalInvested: number;
  ovdpAnnualCoupon: number;
  ovdpMonthlyCoupon: number;
  cushionBalance: number;
  cushionGoal: number;
  usdBalance: number;
  usdRate: number;
  blackCardBalance: number;
  whiteCardBalance?: number;
  jars?: MonobankJar[];
  activeInstallmentsMonthly: number;
  freeCashForLots?: number;
  burnRate?: number;
  weightedOvdpRate?: number;
  defaultInflation?: number;
  strategy?: PortfolioStrategy;
  initialSection?: 'consilium' | 'simulator';
  onUpdateStrategy?: (s: PortfolioStrategy) => void;
  bonusAmount?: number;
  onUpdateBonusAmount?: (amt: number) => void;
  onNavigateToTab?: (tab: SubCatalogId) => void;
  onApplyMutations?: (mutations: FinancialMutation[]) => void;
  onApplyBase26k?: () => void;
  onUndoLastMutation?: () => void;
  onOpenSettings?: () => void;
  canUndo?: boolean;
}

const THINKING_OPTIONS: Array<{ id: ThinkingDepth; label: string }> = [
  { id: 'LOW', label: 'Быстро' },
  { id: 'MEDIUM', label: 'Стандарт' },
  { id: 'HIGH', label: 'Глубоко' },
];

export const AdvisorModule: React.FC<AdvisorModuleProps> = ({
  netWorthUah,
  netWorthUsd,
  ovdpCount,
  ovdpTotalInvested,
  ovdpAnnualCoupon,
  ovdpMonthlyCoupon,
  cushionBalance,
  cushionGoal,
  usdBalance,
  usdRate,
  blackCardBalance,
  whiteCardBalance = 0,
  jars = [],
  activeInstallmentsMonthly,
  freeCashForLots = 0,
  burnRate = 15000,
  weightedOvdpRate = 16.32,
  defaultInflation = 9.0,
  strategy = 'balanced',
  initialSection = 'consilium',
  onUpdateStrategy,
  bonusAmount,
  onUpdateBonusAmount,
  onNavigateToTab,
  onApplyMutations,
  onApplyBase26k,
  onUndoLastMutation,
  onOpenSettings,
  canUndo = false,
}) => {
  const [section, setSection] = useState<'consilium' | 'simulator'>(initialSection);
  const [query, setQuery] = useState('');
  const [thinkingDepth, setThinkingDepth] = useState<ThinkingDepth>('MEDIUM');
  const [useWebSearch, setUseWebSearch] = useState<boolean>(false);
  const [adviceResponse, setAdviceResponse] = useState<string>('');
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [appliedMutations, setAppliedMutations] = useState<FinancialMutation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [engineUsed, setEngineUsed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const health = calculateHealthScore({
    cushionBalance,
    cushionGoal,
    usdBalance,
    totalNetWorthUsd: netWorthUsd,
    monthlyCoupon: ovdpMonthlyCoupon,
    monthlyInstallments: activeInstallmentsMonthly,
    blackCardBalance,
  });

  const quickActionChips = [
    { label: 'Аудит портфеля', text: 'Проведи краткий аудит моего портфеля и укажи главную точку роста' },
    { label: 'План при премии 25k', text: 'Пришла премия 25000 грн, распиши каскадный план действий' },
    { label: 'Рассрочки vs ОВДП', text: 'Гасить ли рассрочки досрочно или держать деньги в ОВДП?' },
    { label: '+5k в подушку', text: 'Закинул 5000 грн в банку подушка' },
  ];

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleConsult = async (scenarioPrompt?: string) => {
    const q = (scenarioPrompt ?? query).trim();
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
      ovdpCount,
      ovdpTotalInvested,
      ovdpAnnualCoupon,
      ovdpMonthlyCoupon,
      cushionBalance,
      cushionGoal,
      usdBalance,
      usdRate,
      blackCardBalance,
      whiteCardBalance,
      jars: jars.map((j) => ({ id: j.id, name: j.name, balance: j.balance, currency: j.currency })),
      activeInstallmentsMonthly,
      usdSharePercent: health.usdSharePercent,
      freeCashForLots,
      burnRate,
      weightedOvdpRate,
      strategy,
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
      setEngineUsed(result.engine);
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
    setTimeout(() => setCopied(false), 2000);
  };

  const cushionDeficit = Math.max(0, cushionGoal - cushionBalance);
  const cushionPercent = ((cushionBalance / cushionGoal) * 100).toFixed(0);
  const usdSharePercent = ((usdBalance * usdRate / (netWorthUah || 1)) * 100).toFixed(1);
  const debtCoverageRatio =
    activeInstallmentsMonthly > 0
      ? Math.round((ovdpMonthlyCoupon / activeInstallmentsMonthly) * 100)
      : 100;

  return (
    <div className="space-y-4">
      {/* Top Switcher: Consilium & Cascade | DRIP Simulator & 1M */}
      <div className="fm-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSection('consilium')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'consilium' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            ИИ и каскад дохода
          </button>
          <button
            type="button"
            onClick={() => setSection('simulator')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'simulator' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Симулятор DRIP и 1M ₴
          </button>
        </div>

        <span className="text-xs font-mono text-slate-400">
          Индекс портфеля: <strong className="text-emerald-400">{health.total}/100</strong>
        </span>
      </div>

      {section === 'simulator' ? (
        <div className="space-y-4">
          <MillionProgressTracker
            netWorthUah={netWorthUah}
            usdRate={usdRate}
            annualOvdpRate={weightedOvdpRate}
          />
          <SimulatorModule
            initialInvested={ovdpTotalInvested}
            initialUnits={ovdpCount}
            initialRate={weightedOvdpRate}
            initialCashBuffer={freeCashForLots}
            defaultInflation={defaultInflation}
          />
        </div>
      ) : (
        <>
          {/* 1. AI Consilium Console */}
          <section className="fm-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">ИИ-советник</h2>
                  <p className="text-xs text-slate-400">Анализ портфеля и команды обновления счетов</p>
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
              {quickActionChips.map((chip) => (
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
                placeholder="Вопрос по портфелю или операция («Закинул 5000 в подушку»)..."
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
              <div className="p-3 rounded-lg border border-emerald-500/40 bg-emerald-950/25 flex items-start justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Применено к портфелю:</span>
                  </div>
                  {appliedMutations.map((m, idx) => (
                    <div key={idx} className="text-emerald-300 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{m.description}</span>
                    </div>
                  ))}
                </div>

                {onUndoLastMutation && canUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUndoLastMutation();
                      setAppliedMutations([]);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 rounded-lg cursor-pointer shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Отменить</span>
                  </button>
                )}
              </div>
            )}

            {(adviceResponse || streaming) && (
              <div className="fm-inset p-3.5 text-xs text-slate-200 leading-relaxed">
                <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-slate-800/80 text-xs font-mono text-slate-400">
                  <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
                    {streaming && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>{engineUsed || 'Gemini'} · {thinkingDepth}</span>
                  </span>
                  {adviceResponse && !streaming && (
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Скопировано' : 'Копировать'}</span>
                    </button>
                  )}
                </div>

                <div className="whitespace-pre-wrap leading-relaxed text-slate-200">
                  {adviceResponse || 'Формирую расчёт...'}
                </div>

                {sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                    {sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 hover:text-sky-300 max-w-[220px] truncate"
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

          {/* 2. Health Score & Compact Diagnostics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-4 fm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300">Индекс портфеля</span>
                <span className="text-base font-bold font-mono text-emerald-400">{health.total}/100</span>
              </div>
              <div className="space-y-2 text-xs font-mono">
                {[
                  { label: 'Подушка', val: health.breakdown.cushionScore, max: 30, color: 'bg-emerald-500' },
                  { label: 'Валюта USD', val: health.breakdown.usdScore, max: 25, color: 'bg-sky-500' },
                  { label: 'Рассрочки', val: health.breakdown.debtScore, max: 25, color: 'bg-emerald-400' },
                  { label: 'Кэш-эффект', val: health.breakdown.cashDragScore, max: 20, color: 'bg-amber-400' },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>{row.label}</span>
                      <span className="text-slate-200">{row.val}/{row.max}</span>
                    </div>
                    <div className="h-1 w-full bg-[#0C111B] rounded-full overflow-hidden">
                      <div className={`h-full ${row.color}`} style={{ width: `${(row.val / row.max) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 fm-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="fm-inset p-3">
                <div className="flex justify-between">
                  <span className="font-semibold text-white">Подушка</span>
                  <span className={`font-mono font-semibold ${cushionDeficit > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                    {cushionPercent}%
                  </span>
                </div>
                <p className="text-slate-400 mt-1">
                  {formatUah(cushionBalance)} / {formatUah(cushionGoal)}
                </p>
              </div>

              <div className="fm-inset p-3">
                <div className="flex justify-between">
                  <span className="font-semibold text-white">Валютный щит</span>
                  <span className="font-mono font-semibold text-sky-400">{usdSharePercent}%</span>
                </div>
                <p className="text-slate-400 mt-1">
                  {formatUsd(usdBalance)} {usdBalance < 1000 ? `(до $1 000: $${(1000 - usdBalance).toFixed(0)})` : '· Порог $1k взят'}
                </p>
              </div>

              <div className="fm-inset p-3">
                <div className="flex justify-between">
                  <span className="font-semibold text-white">ОВДП · 0% налог</span>
                  <span className="font-mono font-semibold text-emerald-400">{weightedOvdpRate.toFixed(2)}%</span>
                </div>
                <p className="text-slate-400 mt-1">
                  {ovdpCount} шт. · {formatUah(ovdpAnnualCoupon)}/год
                </p>
              </div>

              <div className="fm-inset p-3">
                <div className="flex justify-between">
                  <span className="font-semibold text-white">Покрытие рассрочек</span>
                  <span className="font-mono font-semibold text-emerald-400">{debtCoverageRatio}%</span>
                </div>
                <p className="text-slate-400 mt-1">
                  Купоны {formatUah(ovdpMonthlyCoupon)}/м vs {formatUah(activeInstallmentsMonthly)}/м
                </p>
              </div>
            </div>
          </div>

          {/* 3. Bonus & Salary Waterfall */}
          <BonusWaterfallCalculator
            cushionBalance={cushionBalance}
            cushionGoal={cushionGoal}
            usdBalance={usdBalance}
            usdRate={usdRate}
            netWorthUah={netWorthUah}
            weightedOvdpRate={weightedOvdpRate}
            burnRate={burnRate}
            strategy={strategy}
            onUpdateStrategy={onUpdateStrategy}
            bonusAmount={bonusAmount}
            onUpdateBonusAmount={onUpdateBonusAmount}
            onApplyMutations={onApplyMutations}
            onApplyBase26k={onApplyBase26k}
            onUndoLastMutation={onUndoLastMutation}
            canUndo={canUndo}
            onConsultAiWithPlan={(prompt) => {
              setQuery(prompt);
              void handleConsult(prompt);
            }}
          />

          {/* 4. Structured Recommendations */}
          <AiAdviceWidget
            portfolioData={{
              netWorthUah,
              netWorthUsd,
              ovdpTotalInvested,
              ovdpCount,
              ovdpAnnualCoupon,
              ovdpMonthlyCoupon,
              cushionBalance,
              cushionGoal,
              usdBalance,
              usdRate,
              blackCardBalance,
              activeInstallmentsMonthly,
              freeCashForLots,
              burnRate,
              weightedOvdpRate,
              strategy,
            }}
            strategy={strategy}
            onUpdateStrategy={onUpdateStrategy}
            onNavigateToTab={onNavigateToTab}
            compact={false}
          />
        </>
      )}
    </div>
  );
};
