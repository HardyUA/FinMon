import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
  TrendingUp,
  DollarSign,
  Trophy,
  CreditCard,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { AiFinancialTip, PortfolioStrategy, SubCatalogId } from '../types';
import { generateLocalAiRecommendations } from '../utils/finance';
import { fetchRecommendations } from '../services/aiService';

interface AiAdviceWidgetProps {
  portfolioData: {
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
  };
  strategy?: PortfolioStrategy;
  onUpdateStrategy?: (s: PortfolioStrategy) => void;
  onNavigateToTab?: (tab: SubCatalogId) => void;
  onApplyAction?: (actionType: string, payload?: any) => void;
  compact?: boolean;
}

export const AiAdviceWidget: React.FC<AiAdviceWidgetProps> = ({
  portfolioData,
  strategy = 'balanced',
  onUpdateStrategy,
  onNavigateToTab,
  onApplyAction,
  compact = false,
}) => {
  const activeStrategy = strategy || portfolioData.strategy || 'balanced';

  const [tips, setTips] = useState<AiFinancialTip[]>(() => {
    const local = generateLocalAiRecommendations({ ...portfolioData, strategy: activeStrategy });
    return local.tips;
  });
  const [aiSummary, setAiSummary] = useState<string>(() => {
    const local = generateLocalAiRecommendations({ ...portfolioData, strategy: activeStrategy });
    return local.summary;
  });

  const [loading, setLoading] = useState(false);
  const [sourceMode, setSourceMode] = useState<'local' | 'gemini4'>('local');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [expandedTipId, setExpandedTipId] = useState<string | null>(null);

  const portfolioHash = `${Math.round(portfolioData.netWorthUah)}_${Math.round(portfolioData.ovdpTotalInvested)}_${portfolioData.ovdpCount}_${Math.round(portfolioData.cushionBalance)}_${Math.round(portfolioData.usdBalance * 100)}_${Math.round(portfolioData.blackCardBalance)}_${Math.round(portfolioData.activeInstallmentsMonthly)}_${Math.round(portfolioData.freeCashForLots)}_${Math.round(portfolioData.burnRate)}_${Math.round(portfolioData.weightedOvdpRate * 100)}_${Math.round(portfolioData.usdRate * 100)}_${activeStrategy}`;

  // Instant 0ms local math evaluation whenever balances or strategy change
  useEffect(() => {
    const local = generateLocalAiRecommendations({ ...portfolioData, strategy: activeStrategy });
    setTips(local.tips);
    setAiSummary(local.summary);
    setSourceMode('local');
  }, [portfolioHash, activeStrategy]);

  const runGemini4Audit = async () => {
    setLoading(true);
    setErrorNotice(null);
    try {
      const data = await fetchRecommendations({ ...portfolioData, strategy: activeStrategy });
      setTips(data.tips);
      setAiSummary(data.summary || '');
      setSourceMode('gemini4');
    } catch (err: any) {
      setErrorNotice(err?.message || 'Не удалось получить ИИ-аудит. Показан локальный расчёт.');
    } finally {
      setLoading(false);
    }
  };

  const handleActionClick = (tip: AiFinancialTip) => {
    if (tip.actionType === 'navigate_tab' && tip.actionPayload && onNavigateToTab) {
      onNavigateToTab(tip.actionPayload as SubCatalogId);
    } else if ((tip.actionType === 'fund_cushion' || tip.actionType === 'buy_usd') && onNavigateToTab) {
      onNavigateToTab('jars');
    } else if (tip.actionType === 'buy_ovdp' && onNavigateToTab) {
      onNavigateToTab('ovdp');
    } else if (onApplyAction) {
      onApplyAction(tip.actionType || 'custom', tip.actionPayload);
    }
  };

  const filteredTips = tips.filter((tip) => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'urgent') return tip.priority === 'urgent' || tip.priority === 'high';
    return tip.category === selectedFilter;
  });

  const getPriorityStyle = (priority: AiFinancialTip['priority']) => {
    switch (priority) {
      case 'urgent':
        return { label: 'Приоритет', color: 'text-rose-400' };
      case 'high':
        return { label: 'Важно', color: 'text-amber-400' };
      case 'opportunity':
        return { label: 'Выгода', color: 'text-emerald-400' };
      default:
        return { label: 'План', color: 'text-sky-400' };
    }
  };

  const getCategoryIcon = (category: AiFinancialTip['category']) => {
    switch (category) {
      case 'safety':
        return <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'ovdp':
        return <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      case 'currency':
        return <DollarSign className="w-3.5 h-3.5 text-teal-400 shrink-0" />;
      case 'debt':
        return <CreditCard className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
      case 'million_goal':
        return <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
  };

  const displayedTips = compact ? filteredTips.slice(0, 3) : filteredTips;

  return (
    <section className="fm-card p-3.5 sm:p-4">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white tracking-tight truncate">
              Рекомендации
            </h3>
            <p className="text-[11px] text-slate-500 font-mono truncate">
              {sourceMode === 'gemini4' ? 'Gemini 4 · AI-аудит' : 'Локальная модель · 0 ms'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={runGemini4Audit}
            disabled={loading}
            className="min-h-[36px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors cursor-pointer disabled:opacity-50"
            title="Запустить глубокий аудит портфеля через Gemini 4"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Аудит...' : 'Gemini 4'}</span>
          </button>

          {compact && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('advisor')}
              className="min-h-[36px] flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white bg-[#0B0F17] border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
            >
              <span>Чат</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Strategy Segmented Control */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-500 shrink-0">Стратегия</span>
        <div className="inline-flex rounded-lg bg-[#0B0F17] border border-slate-800 p-0.5 text-[11px]">
          {[
            { id: 'balanced' as PortfolioStrategy, label: 'Баланс 8%' },
            { id: 'growth' as PortfolioStrategy, label: 'Рост 5%' },
            { id: 'safety' as PortfolioStrategy, label: 'Защита 5%' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateStrategy?.(opt.id)}
              className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                activeStrategy === opt.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Error Notice (Honest API feedback) */}
      {errorNotice && (
        <div className="mt-2.5 p-2.5 rounded-lg bg-amber-950/30 border border-amber-800/50 text-amber-300 text-[11px] flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorNotice}</span>
        </div>
      )}

      {/* Concise Summary */}
      {aiSummary && (
        <p className="mt-2.5 text-xs text-slate-300 leading-relaxed pb-2.5 border-b border-slate-800/70">
          {aiSummary}
        </p>
      )}

      {/* Category Filter Tabs (non-compact only) */}
      {!compact && tips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {[
            { id: 'all', label: `Все (${tips.length})` },
            { id: 'urgent', label: 'Важные' },
            { id: 'safety', label: 'Подушка' },
            { id: 'ovdp', label: 'ОВДП' },
            { id: 'currency', label: 'USD' },
            { id: 'debt', label: 'Рассрочки' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedFilter(tab.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer border ${
                selectedFilter === tab.id
                  ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Clean Hairline Tips List */}
      <div className="mt-1 divide-y divide-slate-800/70">
        {displayedTips.length === 0 ? (
          <div className="py-6 text-center text-slate-500 text-xs">
            В выбранной категории нет активных рекомендаций.
          </div>
        ) : (
          displayedTips.map((tip) => {
            const pStyle = getPriorityStyle(tip.priority);
            const isExpanded = expandedTipId === tip.id;

            return (
              <div key={tip.id} className="py-2.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                      {getCategoryIcon(tip.category)}
                      <span className="truncate">{tip.title}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono">
                      <span className={pStyle.color}>{pStyle.label}</span>
                      {tip.impact && (
                        <>
                          <span className="text-slate-700">·</span>
                          <span className="text-emerald-400 truncate">{tip.impact}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {tip.details && (
                      <button
                        type="button"
                        onClick={() => setExpandedTipId(isExpanded ? null : tip.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                        title={isExpanded ? 'Свернуть детали' : 'Подробнее'}
                      >
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}

                    {tip.actionText && (
                      <button
                        type="button"
                        onClick={() => handleActionClick(tip)}
                        className="px-2.5 py-1 rounded-md text-[11px] font-semibold text-emerald-300 hover:text-white bg-emerald-500/10 hover:bg-emerald-600 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {compact ? 'Открыть' : tip.actionText}
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">{tip.summary}</p>

                {isExpanded && tip.details && (
                  <p className="mt-1.5 pl-2.5 border-l border-slate-700 text-[11px] text-slate-400 leading-relaxed whitespace-pre-line">
                    {tip.details}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {compact && tips.length > 3 && onNavigateToTab && (
        <div className="pt-2.5 mt-1 border-t border-slate-800/80 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono">
            Ещё {tips.length - 3} советов
          </span>
          <button
            type="button"
            onClick={() => onNavigateToTab('advisor')}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Открыть советник</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
