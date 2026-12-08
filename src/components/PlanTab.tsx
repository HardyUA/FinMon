import React, { useState, useMemo } from 'react';
import { ShieldCheck, Trophy } from 'lucide-react';
import { PortfolioState } from '../types';
import {
  formatMoney,
  getEffectiveRates,
  projectGoal,
  toUah,
} from '../utils/format';

interface PlanTabProps {
  state: PortfolioState;
  onUpdateBurnRate: (val: number) => void;
  onUpdateTargetGoal: (val: number) => void;
}

type PlanMode = 'split' | 'goal';
type FxChoice = 'USD' | 'EUR' | 'BOTH';

export const PlanTab: React.FC<PlanTabProps> = ({
  state,
  onUpdateBurnRate,
  onUpdateTargetGoal,
}) => {
  const { accounts, jars, bonds, rates, hiddenMonoIds, burnRateUah, targetGoalUah, privacyMode } =
    state;

  const [mode, setMode] = useState<PlanMode>('split');

  // Mode 1: Income Splitter (pure planning helper — live Monobank balances come from API)
  const [income, setIncome] = useState<number>(30000);
  const [fxChoice, setFxChoice] = useState<FxChoice>('BOTH');
  const [pctCushion, setPctCushion] = useState<number>(20);
  const [pctOvdp, setPctOvdp] = useState<number>(40);
  const [pctFx, setPctFx] = useState<number>(20);

  // Mode 2: Goal & Runway
  const [monthlySave, setMonthlySave] = useState<number>(15000);

  const effRates = getEffectiveRates(rates);

  const portfolio = useMemo(() => {
    const visAcc = accounts.filter((a) => !hiddenMonoIds.includes(a.id));
    const visJars = jars.filter((j) => !hiddenMonoIds.includes(j.id));

    let ovdpUah = 0;
    let weightedSum = 0;
    let annualCouponUah = 0;
    for (const b of bonds) {
      const inv = toUah(b.totalInvested, b.currency, rates);
      ovdpUah += inv;
      weightedSum += b.nominalRate * inv;
      annualCouponUah += toUah(b.couponPayment * (12 / (b.couponFrequencyMonths || 6)), b.currency, rates);
    }

    const liquidAccountsUah = visAcc.reduce(
      (s, a) => s + Math.max(0, toUah(a.balance, a.currency, rates)),
      0
    );
    const liquidJarsUah = visJars.reduce(
      (s, j) => s + toUah(j.balance, j.currency, rates),
      0
    );
    const allAccountsUah = visAcc.reduce(
      (s, a) => s + toUah(a.balance, a.currency, rates),
      0
    );

    const netWorthUah = ovdpUah + allAccountsUah + liquidJarsUah;
    const liquidTotalUah = liquidAccountsUah + liquidJarsUah;
    const avgRate = ovdpUah > 0 ? weightedSum / ovdpUah : 16.0;
    const monthlyCouponUah = annualCouponUah / 12;

    const exactMonths = burnRateUah > 0 ? liquidTotalUah / burnRateUah : 0;
    const runwayMonths = Math.floor(exactMonths);
    const runwayDays = Math.round((exactMonths - runwayMonths) * 30);
    const couponCoverPct = burnRateUah > 0 ? Math.min(100, (monthlyCouponUah / burnRateUah) * 100) : 0;

    return {
      netWorthUah,
      liquidTotalUah,
      avgRate,
      monthlyCouponUah,
      runwayMonths,
      runwayDays,
      couponCoverPct,
    };
  }, [accounts, jars, bonds, rates, hiddenMonoIds, burnRateUah]);

  // Keep total percentage <= 100
  const safeCushionPct = Math.min(100, Math.max(0, pctCushion));
  const safeOvdpPct = Math.min(100 - safeCushionPct, Math.max(0, pctOvdp));
  const safeFxPct = Math.min(100 - safeCushionPct - safeOvdpPct, Math.max(0, pctFx));

  const split = useMemo(() => {
    const valid = Math.max(0, income);
    const cushionUah = Math.round((valid * safeCushionPct) / 100);
    const ovdpBudget = Math.round((valid * safeOvdpPct) / 100);
    const ovdpLots = Math.floor(ovdpBudget / 1050);
    const ovdpUah = ovdpLots * 1050;
    const fxUah = Math.round((valid * safeFxPct) / 100);

    const usdBudget = fxChoice === 'USD' ? fxUah : fxChoice === 'BOTH' ? fxUah / 2 : 0;
    const eurBudget = fxChoice === 'EUR' ? fxUah : fxChoice === 'BOTH' ? fxUah / 2 : 0;

    const usdAmt = effRates.usd > 0 ? usdBudget / effRates.usd : 0;
    const eurAmt = effRates.eur > 0 ? eurBudget / effRates.eur : 0;
    const lifeUah = Math.max(0, Math.round(valid - cushionUah - ovdpUah - fxUah));

    return { cushionUah, ovdpLots, ovdpUah, fxUah, usdAmt, eurAmt, lifeUah };
  }, [income, safeCushionPct, safeOvdpPct, safeFxPct, fxChoice, effRates]);

  const goalProj = useMemo(
    () =>
      projectGoal(
        portfolio.netWorthUah,
        targetGoalUah,
        monthlySave,
        portfolio.avgRate || 16.0
      ),
    [portfolio.netWorthUah, targetGoalUah, monthlySave, portfolio.avgRate]
  );

  const goalPct =
    targetGoalUah > 0 ? Math.min(100, Math.max(0, (portfolio.netWorthUah / targetGoalUah) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* 2-Way Mode Toggle */}
      <div className="p-1 rounded-2xl bg-[#111723] border border-slate-800/80 grid grid-cols-2 gap-1 text-xs">
        <button
          type="button"
          onClick={() => setMode('split')}
          className={`h-9 rounded-xl font-semibold transition-colors cursor-pointer ${
            mode === 'split' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Распределить доход
        </button>
        <button
          type="button"
          onClick={() => setMode('goal')}
          className={`h-9 rounded-xl font-semibold transition-colors cursor-pointer ${
            mode === 'goal' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Цель и запас
        </button>
      </div>

      {mode === 'split' ? (
        <section className="wallet-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Калькулятор поступления</h2>
              <p className="text-[11px] text-slate-400">Сколько куда отправить с зарплаты или премии</p>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-[#090D14] border border-slate-800 text-xs font-mono">
              {([
                { id: 'USD', label: '$' },
                { id: 'EUR', label: '€' },
                { id: 'BOTH', label: '$+€' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFxChoice(opt.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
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

          <div className="space-y-2">
            <div className="relative">
              <input
                type="number"
                min="0"
                step="500"
                value={income}
                onChange={(e) => setIncome(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl pl-3.5 pr-8 text-base font-bold font-mono text-white focus:outline-none focus:border-emerald-500"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                ₴
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-xs font-mono">
              {[20000, 30000, 45000, 60000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setIncome(preset)}
                  className={`h-9 rounded-xl border font-semibold cursor-pointer ${
                    income === preset
                      ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#090D14] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {preset / 1000}k
                </button>
              ))}
            </div>
          </div>

          {/* Adjustable Percentage Controls */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="wallet-inset p-2.5 block">
              <span className="text-[11px] text-slate-400 block">Подушка %</span>
              <input
                type="number"
                min="0"
                max="100"
                value={safeCushionPct}
                onChange={(e) => setPctCushion(parseInt(e.target.value, 10) || 0)}
                className="w-full mt-1 bg-transparent font-mono font-bold text-emerald-400 focus:outline-none"
              />
            </label>
            <label className="wallet-inset p-2.5 block">
              <span className="text-[11px] text-slate-400 block">ОВДП %</span>
              <input
                type="number"
                min="0"
                max="100"
                value={safeOvdpPct}
                onChange={(e) => setPctOvdp(parseInt(e.target.value, 10) || 0)}
                className="w-full mt-1 bg-transparent font-mono font-bold text-sky-400 focus:outline-none"
              />
            </label>
            <label className="wallet-inset p-2.5 block">
              <span className="text-[11px] text-slate-400 block">Валюта %</span>
              <input
                type="number"
                min="0"
                max="100"
                value={safeFxPct}
                onChange={(e) => setPctFx(parseInt(e.target.value, 10) || 0)}
                className="w-full mt-1 bg-transparent font-mono font-bold text-indigo-400 focus:outline-none"
              />
            </label>
          </div>

          {/* 4 Result Lines */}
          <div className="wallet-inset px-4 py-1 divide-y divide-slate-800/70 text-xs">
            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-300">Подушка / банки ({safeCushionPct}%)</span>
              <strong className="font-mono text-emerald-400">
                {formatMoney(split.cushionUah, 'UAH')}
              </strong>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-slate-300">ОВДП · {split.ovdpLots} шт.</div>
                <div className="text-[11px] text-slate-500">по ~1 050 ₴ за лот</div>
              </div>
              <strong className="font-mono text-sky-400">{formatMoney(split.ovdpUah, 'UAH')}</strong>
            </div>

            <div className="py-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-slate-300">Валюта ({safeFxPct}%)</div>
                <div className="text-[11px] font-mono text-indigo-300">
                  {[
                    split.usdAmt > 0 ? `+${formatMoney(split.usdAmt, 'USD')}` : null,
                    split.eurAmt > 0 ? `+${formatMoney(split.eurAmt, 'EUR')}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <strong className="font-mono text-indigo-400">
                {formatMoney(split.fxUah, 'UAH')}
              </strong>
            </div>

            <div className="py-3 flex items-center justify-between">
              <span className="text-slate-300">На карту на расходы</span>
              <strong className="font-mono text-amber-300">
                {formatMoney(split.lifeUah, 'UAH')}
              </strong>
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Runway Card */}
          <section className="wallet-card p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Запас жизни</h2>
                  <p className="text-[11px] text-slate-400">
                    Ликвидный резерв {formatMoney(portfolio.liquidTotalUah, 'UAH', privacyMode, true)}
                  </p>
                </div>
              </div>
              <span className="text-lg font-bold font-mono text-white">
                {portfolio.runwayMonths}м {portfolio.runwayDays}д
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="wallet-inset p-3 block">
                <span className="text-[11px] text-slate-400 block mb-1">Расход в месяц (₴)</span>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  value={burnRateUah}
                  onChange={(e) => onUpdateBurnRate(Math.max(1000, parseFloat(e.target.value) || 1000))}
                  className="w-full bg-transparent font-mono font-bold text-sm text-white focus:outline-none"
                />
              </label>

              <div className="wallet-inset p-3">
                <span className="text-[11px] text-slate-400 block mb-1">Купоны покрывают</span>
                <div className="font-mono font-bold text-sm text-emerald-400">
                  {portfolio.couponCoverPct.toFixed(0)}% расходов
                </div>
              </div>
            </div>
          </section>

          {/* Target Goal Calculator */}
          <section className="wallet-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Финансовая цель</h2>
                  <p className="text-[11px] font-mono text-slate-400">
                    {formatMoney(portfolio.netWorthUah, 'UAH', privacyMode, true)} /{' '}
                    {formatMoney(targetGoalUah, 'UAH', false, true)}
                  </p>
                </div>
              </div>
              <span className="font-mono font-bold text-emerald-400 text-sm">
                {goalPct.toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 text-xs font-mono">
              {[
                { label: '500k ₴', value: 500000 },
                { label: '1M ₴', value: 1000000 },
                { label: '2M ₴', value: 2000000 },
              ].map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onUpdateTargetGoal(preset.value)}
                  className={`h-8 rounded-xl border font-semibold cursor-pointer ${
                    targetGoalUah === preset.value
                      ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                      : 'bg-[#090D14] border-slate-800 text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${goalPct}%` }}
              />
            </div>

            <div className="wallet-inset p-3.5 space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-slate-300 font-sans">Откладываю в месяц</span>
                <strong className="text-emerald-400">{formatMoney(monthlySave, 'UAH')}</strong>
              </div>
              <input
                type="range"
                min="5000"
                max="60000"
                step="1000"
                value={monthlySave}
                onChange={(e) => setMonthlySave(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="wallet-inset p-3">
                <span className="text-slate-400 block text-[11px]">Финиш</span>
                <strong className="font-mono text-white text-sm block mt-0.5">
                  {goalProj.yearsPart > 0 ? `${goalProj.yearsPart}г ` : ''}
                  {goalProj.monthsPart}м
                </strong>
                <span className="text-[11px] font-mono text-emerald-400">
                  {goalProj.finishLabel}
                </span>
              </div>
              <div className="wallet-inset p-3">
                <span className="text-slate-400 block text-[11px]">Пассивно/м</span>
                <strong className="font-mono text-sky-400 text-sm block mt-0.5">
                  +{formatMoney(goalProj.passiveMonthlyAtGoal, 'UAH', false, true)}
                </strong>
                <span className="text-[11px] text-slate-500">при {portfolio.avgRate.toFixed(1)}%</span>
              </div>
              <div className="wallet-inset p-3">
                <span className="text-slate-400 block text-[11px]">Процентами</span>
                <strong className="font-mono text-amber-300 text-sm block mt-0.5">
                  +{formatMoney(goalProj.compoundGain, 'UAH', false, true)}
                </strong>
                <span className="text-[11px] text-slate-500">сложный %</span>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
