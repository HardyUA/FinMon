import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Sliders,
  TrendingUp,
  Target,
  Layers,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Download,
  Copy,
  Check,
  Zap,
  Building2,
  Wallet,
} from 'lucide-react';
import { formatUah, calculateFisherRealYield } from '../../utils/finance';

export interface SimulatorModuleProps {
  initialInvested?: number;
  initialUnits?: number;
  initialRate?: number;
  initialCashBuffer?: number;
  defaultInflation?: number;
}

interface MonthLog {
  month: number;
  dateStr: string;
  contribution: number;
  couponsReceived: number;
  couponsReinvested: number;
  couponsWithdrawn: number;
  bondsBought: number;
  changeRemainder: number;
  totalBonds: number;
  nominalCapital: number;
  fisherRealCapital: number;
  ownInvestedTotal: number;
  monthlyPassiveIncome: number;
  cumulativeCoupons: number;
  cumulativeWithdrawn: number;
}

type TabMode = 'simulator' | 'goal_seeker' | 'benchmark';
type ContributionMode = 'fixed' | 'range' | 'schedule';
type ReinvestStrategy = 'full' | 'payout' | 'split';
type ChartView = 'capital' | 'coupons' | 'bonds';

const BOND_PRESETS = [
  { label: '1 год', rate: 15.25 },
  { label: '2 года', rate: 16.36 },
  { label: '3+ года', rate: 17.40 },
  { label: 'USD', rate: 4.20 },
];

export const SimulatorModule: React.FC<SimulatorModuleProps> = ({
  initialInvested = 172481.48,
  initialUnits = 164,
  initialRate = 16.36,
  initialCashBuffer = 0,
  defaultInflation = 9.0,
}) => {
  const [activeTab, setActiveTab] = useState<TabMode>('simulator');
  const [useRealPortfolio, setUseRealPortfolio] = useState<boolean>(true);
  const [customStartInvested, setCustomStartInvested] = useState<number>(initialInvested);
  const [customStartUnits, setCustomStartUnits] = useState<number>(initialUnits);

  const [mode, setMode] = useState<ContributionMode>('fixed');
  const [fixedAmount, setFixedAmount] = useState<number>(5000);
  const [minContribution, setMinContribution] = useState<number>(1000);
  const [maxContribution, setMaxContribution] = useState<number>(8000);

  const [customSchedule, setCustomSchedule] = useState<number[]>(() =>
    Array.from({ length: 120 }, (_, i) => {
      const wave = [3000, 5000, 12000, 2000, 4000, 8000, 3000, 10000, 4000, 2000, 6000, 15000];
      return wave[i % 12];
    })
  );

  const [reinvestStrategy, setReinvestStrategy] = useState<ReinvestStrategy>('full');
  const [reinvestPercent, setReinvestPercent] = useState<number>(50);
  const [horizonMonths, setHorizonMonths] = useState<number>(36);
  const [nominalRate, setNominalRate] = useState<number>(initialRate);
  const [inflationRate, setInflationRate] = useState<number>(defaultInflation);
  const [lotPrice, setLotPrice] = useState<number>(1050);
  const [couponFrequency, setCouponFrequency] = useState<'monthly' | 'semi-annual'>('monthly');

  const [chartView, setChartView] = useState<ChartView>('capital');
  const [showLogTable, setShowLogTable] = useState<boolean>(false);
  const [logFilterYear, setLogFilterYear] = useState<'all' | number>('all');
  const [copiedNotification, setCopiedNotification] = useState<boolean>(false);

  const [goalType, setGoalType] = useState<'capital' | 'passive_income'>('passive_income');
  const [goalTargetAmount, setGoalTargetAmount] = useState<number>(15000);
  const [goalHorizonMonths, setGoalHorizonMonths] = useState<number>(36);

  const startUnits = useRealPortfolio ? initialUnits : customStartUnits;
  const startInvested = useRealPortfolio ? initialInvested : customStartInvested;

  const simLogs: MonthLog[] = useMemo(() => {
    const logs: MonthLog[] = [];
    let currentBonds = Math.max(0, startUnits);
    let cashBuffer = useRealPortfolio ? Math.max(0, initialCashBuffer) : 0;
    let totalOwnInvested = Math.max(0, startInvested);
    let cumulativeCoupons = 0;
    let cumulativeWithdrawn = 0;

    const monthlyYieldRate = nominalRate / 100 / 12;
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);

    for (let m = 1; m <= horizonMonths; m++) {
      const currentDate = new Date(startDate.getFullYear(), startDate.getMonth() + m, 1);
      const dateStr = currentDate.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' });

      let contribution = 0;
      if (mode === 'fixed') {
        contribution = fixedAmount;
      } else if (mode === 'range') {
        const waveFactor = 0.5 + 0.5 * Math.sin((m * Math.PI) / 3.5);
        contribution = Math.round(minContribution + (maxContribution - minContribution) * waveFactor);
      } else {
        contribution = customSchedule[m - 1] || 0;
      }

      totalOwnInvested += contribution;

      let couponsReceived = 0;
      if (couponFrequency === 'monthly') {
        couponsReceived = Math.round(currentBonds * 1000 * monthlyYieldRate * 100) / 100;
      } else if (m % 6 === 0) {
        couponsReceived = Math.round(currentBonds * 1000 * (nominalRate / 100 / 2) * 100) / 100;
      }

      cumulativeCoupons += couponsReceived;

      let couponsReinvested = couponsReceived;
      let couponsWithdrawn = 0;
      if (reinvestStrategy === 'payout') {
        couponsReinvested = 0;
        couponsWithdrawn = couponsReceived;
      } else if (reinvestStrategy === 'split') {
        const ratio = reinvestPercent / 100;
        couponsReinvested = Math.round(couponsReceived * ratio * 100) / 100;
        couponsWithdrawn = Math.round((couponsReceived - couponsReinvested) * 100) / 100;
      }

      cumulativeWithdrawn += couponsWithdrawn;

      const availableCash = cashBuffer + contribution + couponsReinvested;
      const bondsToBuy = lotPrice > 0 ? Math.floor(availableCash / lotPrice) : 0;
      const spentOnLots = bondsToBuy * lotPrice;
      const changeRemainder = Math.round((availableCash - spentOnLots) * 100) / 100;

      currentBonds += bondsToBuy;
      cashBuffer = changeRemainder;

      const nominalCapital = Math.round(currentBonds * lotPrice + changeRemainder);
      const discountFactor = Math.pow(1 + inflationRate / 100, m / 12);
      const fisherRealCapital = Math.round(nominalCapital / discountFactor);
      const monthlyPassiveIncome = Math.round(((currentBonds * 1000 * (nominalRate / 100)) / 12) * 100) / 100;

      logs.push({
        month: m,
        dateStr,
        contribution,
        couponsReceived,
        couponsReinvested,
        couponsWithdrawn,
        bondsBought: bondsToBuy,
        changeRemainder,
        totalBonds: currentBonds,
        nominalCapital,
        fisherRealCapital,
        ownInvestedTotal: Math.round(totalOwnInvested),
        monthlyPassiveIncome,
        cumulativeCoupons: Math.round(cumulativeCoupons),
        cumulativeWithdrawn: Math.round(cumulativeWithdrawn),
      });
    }

    return logs;
  }, [
    startUnits,
    startInvested,
    useRealPortfolio,
    initialCashBuffer,
    horizonMonths,
    mode,
    fixedAmount,
    minContribution,
    maxContribution,
    customSchedule,
    reinvestStrategy,
    reinvestPercent,
    nominalRate,
    inflationRate,
    lotPrice,
    couponFrequency,
  ]);

  const lastMonth = simLogs[simLogs.length - 1];
  const totalBondsGained = lastMonth ? lastMonth.totalBonds - startUnits : 0;
  const netCompoundGain = lastMonth
    ? lastMonth.nominalCapital + lastMonth.cumulativeWithdrawn - lastMonth.ownInvestedTotal
    : 0;

  const selfFundingMonth = useMemo(() => simLogs.find((l) => l.monthlyPassiveIncome >= lotPrice), [simLogs, lotPrice]);
  const crossoverMonth = useMemo(
    () => simLogs.find((l) => l.contribution > 0 && l.monthlyPassiveIncome >= l.contribution),
    [simLogs]
  );
  const millionMonth = useMemo(() => simLogs.find((l) => l.nominalCapital >= 1000000), [simLogs]);

  const taxComparison = useMemo(() => {
    const finalCapital = lastMonth ? lastMonth.nominalCapital : 0;
    const totalInvested = lastMonth ? lastMonth.ownInvestedTotal : 0;
    const ovdpProfit = finalCapital - totalInvested;
    const depositCapital = totalInvested * Math.pow(1 + 0.1078, horizonMonths / 12);
    const taxSaved = Math.max(0, ovdpProfit * 0.23);
    const cashAfterInf = totalInvested / Math.pow(1 + inflationRate / 100, horizonMonths / 12);
    return {
      depositCapital: Math.round(depositCapital),
      taxSaved: Math.round(taxSaved),
      cashLoss: Math.round(totalInvested - cashAfterInf),
    };
  }, [lastMonth, horizonMonths, inflationRate]);

  const goalSolution = useMemo(() => {
    const target = goalTargetAmount;
    const months = goalHorizonMonths;
    const monthlyRate = nominalRate / 100 / 12;

    if (goalType === 'passive_income') {
      const requiredBonds = Math.ceil((target * 12) / ((nominalRate / 100) * 1000));
      let low = 0;
      let high = 200000;
      let solved = high;
      for (let iter = 0; iter < 40; iter++) {
        const mid = (low + high) / 2;
        let b = startUnits;
        let buf = 0;
        for (let m = 1; m <= months; m++) {
          const cash = buf + mid + b * 1000 * monthlyRate;
          const buy = Math.floor(cash / lotPrice);
          b += buy;
          buf = cash - buy * lotPrice;
        }
        if (b >= requiredBonds) {
          solved = mid;
          high = mid;
        } else {
          low = mid;
        }
      }
      return { requiredBonds, requiredMonthlyContribution: Math.round(solved) };
    }

    const requiredBonds = Math.ceil(target / lotPrice);
    let low = 0;
    let high = 300000;
    let solved = high;
    for (let iter = 0; iter < 40; iter++) {
      const mid = (low + high) / 2;
      let b = startUnits;
      let buf = 0;
      for (let m = 1; m <= months; m++) {
        const cash = buf + mid + b * 1000 * monthlyRate;
        const buy = Math.floor(cash / lotPrice);
        b += buy;
        buf = cash - buy * lotPrice;
      }
      if (b * lotPrice + buf >= target) {
        solved = mid;
        high = mid;
      } else {
        low = mid;
      }
    }
    return { requiredBonds, requiredMonthlyContribution: Math.round(solved) };
  }, [goalType, goalTargetAmount, goalHorizonMonths, nominalRate, lotPrice, startUnits]);

  const applyGoalToSimulator = () => {
    setMode('fixed');
    setFixedAmount(goalSolution.requiredMonthlyContribution);
    setHorizonMonths(goalHorizonMonths);
    setReinvestStrategy('full');
    setActiveTab('simulator');
  };

  const handleExportCSV = () => {
    const headers = ['Месяц', 'Дата', 'Взнос', 'Купоны', 'Реинвест', 'Выплата', 'Куплено', 'Буфер', 'ОВДП шт', 'Капитал', 'Доход/мес'];
    const rows = simLogs.map((l) => [
      l.month,
      l.dateStr,
      l.contribution,
      l.couponsReceived,
      l.couponsReinvested,
      l.couponsWithdrawn,
      l.bondsBought,
      l.changeRemainder,
      l.totalBonds,
      l.nominalCapital,
      l.monthlyPassiveIncome,
    ]);
    const csv = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ovdp_simulation_${horizonMonths}m.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopySummary = () => {
    if (!lastMonth) return;
    const text = `Симуляция ОВДП FinMon (${horizonMonths} мес, ${nominalRate}%):
• Капитал: ${formatUah(lastMonth.nominalCapital)} (реал. ${formatUah(lastMonth.fisherRealCapital)})
• Бумаг: ${lastMonth.totalBonds} шт. (+${totalBondsGained})
• Пассивный доход: ${formatUah(lastMonth.monthlyPassiveIncome)}/мес
• Сложный %: +${formatUah(netCompoundGain)}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 2000);
    });
  };

  const SimTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    return (
      <div className="bg-[#0B0F17] border border-slate-700/80 rounded-lg p-3 shadow-xl text-xs font-mono space-y-1">
        <div className="font-bold text-white border-b border-slate-800 pb-1 mb-1">{label}</div>
        {payload.map((entry: any, i: number) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="text-slate-300">{entry.name}:</span>
            <span className="font-bold text-white">
              {chartView === 'bonds' ? `${entry.value} шт.` : formatUah(entry.value)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="fm-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Симулятор сложного процента (DRIP)</h2>
              <p className="text-xs text-slate-400">Квантование лотов ~{lotPrice} ₴ · 0% налог</p>
            </div>
          </div>

          <div className="inline-flex p-0.5 bg-[#0C111B] rounded-lg border border-slate-800 text-xs self-start lg:self-auto">
            {([
              { id: 'simulator', label: 'Симулятор', icon: TrendingUp },
              { id: 'goal_seeker', label: 'Расчёт цели', icon: Target },
              { id: 'benchmark', label: 'Сравнение', icon: Building2 },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  activeTab === t.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <t.icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {activeTab === 'simulator' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Base */}
              <div className="fm-inset p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                    Старт
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setUseRealPortfolio(true)}
                      className={`px-2 py-0.5 rounded cursor-pointer ${useRealPortfolio ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}
                    >
                      Портфель
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseRealPortfolio(false)}
                      className={`px-2 py-0.5 rounded cursor-pointer ${!useRealPortfolio ? 'bg-emerald-600 text-white' : 'text-slate-400'}`}
                    >
                      Свой
                    </button>
                  </div>
                </div>
                {useRealPortfolio ? (
                  <div className="font-mono">
                    <div className="font-bold text-white text-sm">{startUnits} шт.</div>
                    <div className="text-slate-400">{formatUah(startInvested)}</div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min="0"
                      value={customStartUnits}
                      onChange={(e) => {
                        const u = Math.max(0, parseInt(e.target.value, 10) || 0);
                        setCustomStartUnits(u);
                        setCustomStartInvested(u * lotPrice);
                      }}
                      className="h-8 bg-[#0B0F17] border border-slate-800 rounded px-2 text-white font-mono"
                    />
                    <input
                      type="number"
                      min="0"
                      value={customStartInvested}
                      onChange={(e) => setCustomStartInvested(Math.max(0, parseFloat(e.target.value) || 0))}
                      className="h-8 bg-[#0B0F17] border border-slate-800 rounded px-2 text-white font-mono"
                    />
                  </div>
                )}
              </div>

              {/* Coupons */}
              <div className="fm-inset p-3 space-y-2">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
                  Купоны
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'full', label: '100% DRIP' },
                    { id: 'payout', label: 'Рента' },
                    { id: 'split', label: `${reinvestPercent}%` },
                  ] as const).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setReinvestStrategy(s.id)}
                      className={`h-8 rounded-md font-semibold cursor-pointer ${
                        reinvestStrategy === s.id ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                {reinvestStrategy === 'split' && (
                  <input
                    type="range"
                    min="10"
                    max="90"
                    step="5"
                    value={reinvestPercent}
                    onChange={(e) => setReinvestPercent(parseInt(e.target.value, 10))}
                    className="w-full accent-sky-400 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                  />
                )}
              </div>

              {/* Monthly contributions */}
              <div className="fm-inset p-3 space-y-2">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  Довложения
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    { id: 'fixed', label: 'Фикс' },
                    { id: 'range', label: 'Волна' },
                    { id: 'schedule', label: 'График' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMode(m.id)}
                      className={`h-8 rounded-md font-semibold cursor-pointer ${
                        mode === m.id ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {mode === 'fixed' && (
                  <input
                    type="number"
                    step="500"
                    min="0"
                    value={fixedAmount}
                    onChange={(e) => setFixedAmount(parseFloat(e.target.value) || 0)}
                    className="w-full h-8 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                  />
                )}
                {mode === 'range' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="500"
                      value={minContribution}
                      onChange={(e) => setMinContribution(parseFloat(e.target.value) || 0)}
                      className="h-8 bg-[#0B0F17] border border-slate-800 rounded px-2 text-white font-mono"
                    />
                    <input
                      type="number"
                      step="500"
                      value={maxContribution}
                      onChange={(e) => setMaxContribution(parseFloat(e.target.value) || 0)}
                      className="h-8 bg-[#0B0F17] border border-slate-800 rounded px-2 text-white font-mono"
                    />
                  </div>
                )}
                {mode === 'schedule' && (
                  <button
                    type="button"
                    onClick={() => setCustomSchedule(Array(120).fill(0))}
                    className="h-8 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                  >
                    Только купоны (0 ₴)
                  </button>
                )}
              </div>
            </div>

            {/* Params row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-slate-400 block mb-1">Ставка (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={nominalRate}
                  onChange={(e) => setNominalRate(parseFloat(e.target.value) || 0)}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
                <div className="flex flex-wrap gap-1 mt-1">
                  {BOND_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setNominalRate(p.rate)}
                      className={`text-xs px-1.5 py-0.5 rounded cursor-pointer ${
                        nominalRate === p.rate ? 'bg-emerald-600/25 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Цена лота (₴)</label>
                <input
                  type="number"
                  step="10"
                  min="500"
                  value={lotPrice}
                  onChange={(e) => setLotPrice(parseFloat(e.target.value) || 1)}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">
                  Инфляция ({calculateFisherRealYield(nominalRate, inflationRate).toFixed(1)}% реал.)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={inflationRate}
                  onChange={(e) => setInflationRate(parseFloat(e.target.value) || 0)}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Горизонт</label>
                <select
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(parseInt(e.target.value, 10))}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                >
                  <option value="12">1 год</option>
                  <option value="24">2 года</option>
                  <option value="36">3 года</option>
                  <option value="60">5 лет</option>
                  <option value="120">10 лет</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCouponFrequency(couponFrequency === 'monthly' ? 'semi-annual' : 'monthly')}
                  className="text-xs text-slate-400 hover:text-white underline mt-1 cursor-pointer"
                >
                  Купон: {couponFrequency === 'monthly' ? 'помесячно' : 'раз в 6 мес'}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'goal_seeker' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="fm-inset p-3 space-y-2">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setGoalType('passive_income');
                    setGoalTargetAmount(15000);
                  }}
                  className={`flex-1 h-8 rounded-md font-semibold cursor-pointer ${
                    goalType === 'passive_income' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Доход / мес
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGoalType('capital');
                    setGoalTargetAmount(1000000);
                  }}
                  className={`flex-1 h-8 rounded-md font-semibold cursor-pointer ${
                    goalType === 'capital' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Капитал
                </button>
              </div>
              <input
                type="number"
                value={goalTargetAmount}
                onChange={(e) => setGoalTargetAmount(Math.max(100, parseFloat(e.target.value) || 0))}
                className="w-full h-9 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
              />
            </div>

            <div className="fm-inset p-3 space-y-2">
              <label className="text-slate-400 block">Срок (мес.)</label>
              <select
                value={goalHorizonMonths}
                onChange={(e) => setGoalHorizonMonths(parseInt(e.target.value, 10))}
                className="w-full h-9 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
              >
                <option value="12">12 мес</option>
                <option value="24">24 мес</option>
                <option value="36">36 мес</option>
                <option value="60">60 мес</option>
                <option value="120">120 мес</option>
              </select>
            </div>

            <div className="fm-inset p-3 flex flex-col justify-between">
              <div>
                <span className="text-slate-400">Нужный взнос/мес</span>
                <div className="text-lg font-bold font-mono text-emerald-400">
                  {formatUah(goalSolution.requiredMonthlyContribution)}
                </div>
                <span className="text-slate-400 font-mono">Цель: {goalSolution.requiredBonds} шт. ОВДП</span>
              </div>
              <button
                type="button"
                onClick={applyGoalToSimulator}
                className="mt-2 h-8 w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                В симулятор
              </button>
            </div>
          </div>
        )}

        {activeTab === 'benchmark' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="fm-inset p-3">
              <span className="text-emerald-400 font-semibold">ОВДП (0% налог)</span>
              <div className="text-lg font-bold font-mono text-white mt-1">
                {formatUah(lastMonth ? lastMonth.nominalCapital : 0)}
              </div>
              <span className="text-slate-400">Чистая ставка {nominalRate}%</span>
            </div>
            <div className="fm-inset p-3">
              <span className="text-slate-300 font-semibold">Депозит 14% (−23% налог)</span>
              <div className="text-lg font-bold font-mono text-slate-200 mt-1">
                {formatUah(taxComparison.depositCapital)}
              </div>
              <span className="text-emerald-400 font-mono">Выгода ОВДП: +{formatUah(taxComparison.taxSaved)}</span>
            </div>
            <div className="fm-inset p-3">
              <span className="text-amber-400 font-semibold">Кэш без вложений</span>
              <div className="text-lg font-bold font-mono text-rose-400 mt-1">
                −{formatUah(taxComparison.cashLoss)}
              </div>
              <span className="text-slate-400">Потеря на инфляции {inflationRate}%</span>
            </div>
          </div>
        )}
      </div>

      {/* Results Ribbon */}
      {lastMonth && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="fm-card p-3.5">
            <span className="text-slate-400 block">Через {horizonMonths} мес</span>
            <div className="text-lg font-bold font-mono text-emerald-400 mt-0.5">
              {formatUah(lastMonth.nominalCapital)}
            </div>
            <span className="text-slate-400 font-mono">Реал. {formatUah(lastMonth.fisherRealCapital)}</span>
          </div>
          <div className="fm-card p-3.5">
            <span className="text-slate-400 block">ОВДП в портфеле</span>
            <div className="text-lg font-bold font-mono text-white mt-0.5">
              {lastMonth.totalBonds} шт. <span className="text-xs text-emerald-400">(+{totalBondsGained})</span>
            </div>
            <span className="text-slate-400 font-mono">Буфер {formatUah(lastMonth.changeRemainder)}</span>
          </div>
          <div className="fm-card p-3.5">
            <span className="text-slate-400 block">Пассивный доход</span>
            <div className="text-lg font-bold font-mono text-sky-400 mt-0.5">
              {formatUah(lastMonth.monthlyPassiveIncome)}/м
            </div>
            <span className="text-slate-400 font-mono">{formatUah(lastMonth.monthlyPassiveIncome * 12)}/год</span>
          </div>
          <div className="fm-card p-3.5">
            <span className="text-slate-400 block">Сложный процент</span>
            <div className="text-lg font-bold font-mono text-white mt-0.5">+{formatUah(netCompoundGain)}</div>
            <span className="text-slate-400 font-mono">
              {millionMonth ? `1M: ${millionMonth.dateStr}` : crossoverMonth ? `Перелом: ${crossoverMonth.dateStr}` : selfFundingMonth ? `1 лот/м: ${selfFundingMonth.dateStr}` : 'Горизонт > ' + horizonMonths + 'м'}
            </span>
          </div>
        </div>
      )}

      {/* Recharts Trajectory Canvas */}
      <div className="fm-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-0.5 bg-[#0C111B] rounded-lg border border-slate-800 text-xs">
            {([
              { id: 'capital', label: 'Капитал' },
              { id: 'coupons', label: 'Купоны/мес' },
              { id: 'bonds', label: 'Бумаги (шт.)' },
            ] as const).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setChartView(v.id)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  chartView === v.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleCopySummary}
              className="h-8 flex items-center gap-1 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
            >
              {copiedNotification ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedNotification ? 'Скопировано' : 'Копировать'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="h-8 flex items-center gap-1 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartView === 'capital' ? (
              <AreaChart data={simLogs} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="dateStr" stroke="#64748B" fontSize={11} tickLine={false} minTickGap={24} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip content={<SimTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="nominalCapital" name="Капитал (₴)" stroke="#10B981" strokeWidth={2.5} fill="rgba(16, 185, 129, 0.18)" />
                <Area type="monotone" dataKey="fisherRealCapital" name="Реальная сила" stroke="#38BDF8" strokeWidth={2} strokeDasharray="4 4" fill="transparent" />
                <Area type="monotone" dataKey="ownInvestedTotal" name="Вложено своих" stroke="#94A3B8" strokeWidth={1.5} fill="transparent" />
              </AreaChart>
            ) : chartView === 'coupons' ? (
              <AreaChart data={simLogs} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="dateStr" stroke="#64748B" fontSize={11} tickLine={false} minTickGap={24} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip content={<SimTooltip />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="monthlyPassiveIncome" name="Доход (₴/мес)" stroke="#38BDF8" strokeWidth={2.5} fill="rgba(56, 189, 248, 0.18)" />
              </AreaChart>
            ) : (
              <AreaChart data={simLogs} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="dateStr" stroke="#64748B" fontSize={11} tickLine={false} minTickGap={24} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip content={<SimTooltip />} />
                <Area type="monotone" dataKey="totalBonds" name="Бумаг (шт.)" stroke="#10B981" strokeWidth={2.5} fill="rgba(16, 185, 129, 0.18)" />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Collapsible Sim Log */}
      <div className="fm-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLogTable(!showLogTable)}
          className="w-full flex items-center justify-between p-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-800/40 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>Помесячный журнал ({simLogs.length} мес.)</span>
          </span>
          {showLogTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showLogTable && (
          <div className="p-3.5 pt-0 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-2 border-b border-slate-800">
              <button
                type="button"
                onClick={() => setLogFilterYear('all')}
                className={`px-2 py-1 rounded cursor-pointer ${logFilterYear === 'all' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'}`}
              >
                Все
              </button>
              {Array.from({ length: Math.ceil(horizonMonths / 12) }, (_, i) => i + 1).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setLogFilterYear(yr)}
                  className={`px-2 py-1 rounded cursor-pointer ${logFilterYear === yr ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'}`}
                >
                  Год {yr}
                </button>
              ))}
            </div>

            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 sticky top-0 bg-[#111722]">
                    <th className="py-2 px-2">Месяц</th>
                    <th className="py-2 px-2">Взнос</th>
                    <th className="py-2 px-2">Купоны</th>
                    <th className="py-2 px-2">Покупка</th>
                    <th className="py-2 px-2">ОВДП</th>
                    <th className="py-2 px-2">Доход/м</th>
                    <th className="py-2 px-2 text-right">Капитал</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {simLogs
                    .filter((l) => logFilterYear === 'all' || Math.ceil(l.month / 12) === logFilterYear)
                    .map((l) => (
                      <tr key={l.month} className="hover:bg-slate-900/40">
                        <td className="py-1.5 px-2 text-white whitespace-nowrap">{l.dateStr}</td>
                        <td className="py-1.5 px-2">{formatUah(l.contribution)}</td>
                        <td className="py-1.5 px-2 text-emerald-400">+{formatUah(l.couponsReceived)}</td>
                        <td className="py-1.5 px-2 text-sky-400">{l.bondsBought > 0 ? `+${l.bondsBought}` : '—'}</td>
                        <td className="py-1.5 px-2">{l.totalBonds} шт.</td>
                        <td className="py-1.5 px-2 text-sky-300">{formatUah(l.monthlyPassiveIncome)}</td>
                        <td className="py-1.5 px-2 text-right text-emerald-400 font-semibold">{formatUah(l.nominalCapital)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
