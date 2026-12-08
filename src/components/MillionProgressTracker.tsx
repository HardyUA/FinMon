import React, { useState } from 'react';
import { Trophy, Calendar, Clock, Flame, Target, ChevronRight } from 'lucide-react';
import { calculateMillionMilestoneStats, formatUah, formatUsd, MillionStats } from '../utils/finance';

interface MillionProgressTrackerProps {
  netWorthUah: number;
  usdRate?: number;
  annualOvdpRate?: number;
  compact?: boolean;
  onNavigateToRoadmap?: () => void;
}

export const MillionProgressTracker: React.FC<MillionProgressTrackerProps> = ({
  netWorthUah,
  usdRate = 45.25,
  annualOvdpRate = 16.36,
  compact = false,
  onNavigateToRoadmap,
}) => {
  const [monthlyContribution, setMonthlyContribution] = useState<number>(15000);
  const [isCustomMode, setIsCustomMode] = useState<boolean>(false);

  const stats: MillionStats = calculateMillionMilestoneStats(
    netWorthUah,
    usdRate,
    annualOvdpRate
  );

  const currentProj = stats.calculateCustom(monthlyContribution, annualOvdpRate);
  const dailyNeeded = Math.round(monthlyContribution / 30.4);

  const checkpoints = [
    { target: 250000, label: '250k' },
    { target: 500000, label: '500k' },
    { target: 750000, label: '750k' },
    { target: 1000000, label: '1 000 000 ₴' },
  ];

  if (compact) {
    return (
      <div className="fm-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-mono text-amber-400 block">Цель 1 000 000 ₴</span>
              <div className="text-sm font-bold text-white font-mono truncate">
                Осталось {formatUah(stats.remainingUah)}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0 font-mono">
            <span className="text-xs font-bold text-emerald-400">~{currentProj.daysLeft} дн.</span>
            <span className="text-xs text-slate-400 block">
              {currentProj.yearsLeft}г {currentProj.monthsRemainingInYear}м
            </span>
          </div>
        </div>

        <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-700"
            style={{ width: `${stats.percentCompleted}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Пройдено {stats.percentCompleted.toFixed(1)}%</span>
          {onNavigateToRoadmap ? (
            <button
              type="button"
              onClick={onNavigateToRoadmap}
              className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
            >
              <span>К симулятору</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <span>Финиш: {currentProj.projectedDateString}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fm-card p-4 sm:p-5 space-y-4">
      {/* Header & Speed Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-amber-400">Цель 1 000 000 ₴</span>
              <span className="text-xs font-mono text-emerald-400">· {stats.percentCompleted.toFixed(1)}%</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">Путь к первому миллиону</h2>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg self-start lg:self-auto text-xs font-mono">
          {[
            { label: '10k/м', value: 10000 },
            { label: '15k/м', value: 15000 },
            { label: '25k/м', value: 25000 },
          ].map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => {
                setMonthlyContribution(preset.value);
                setIsCustomMode(false);
              }}
              className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                monthlyContribution === preset.value && !isCustomMode
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsCustomMode(!isCustomMode)}
            className={`px-2.5 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              isCustomMode ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            Свой
          </button>
        </div>
      </div>

      {isCustomMode && (
        <div className="fm-inset p-3 flex flex-col sm:flex-row items-center gap-3 text-xs">
          <div className="flex-1 w-full">
            <div className="flex justify-between text-slate-300 font-mono mb-1">
              <span>Пополнение в месяц</span>
              <strong className="text-amber-400">{formatUah(monthlyContribution)}</strong>
            </div>
            <input
              type="range"
              min="5000"
              max="60000"
              step="2500"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContribution(Number(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg cursor-pointer accent-amber-400"
            />
          </div>
          <span className="text-slate-400 font-mono shrink-0">~{dailyNeeded} ₴/день</span>
        </div>
      )}

      {/* 4 Key Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="fm-inset p-3 space-y-0.5">
          <div className="text-slate-400">Осталось</div>
          <div className="text-base sm:text-lg font-bold font-mono text-white">{formatUah(stats.remainingUah)}</div>
          <div className="text-slate-400 font-mono">≈ {formatUsd(stats.remainingUsd)}</div>
        </div>

        <div className="fm-inset p-3 space-y-0.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            <span>Срок</span>
          </div>
          <div className="text-base sm:text-lg font-bold font-mono text-sky-400">
            {currentProj.yearsLeft}г {currentProj.monthsRemainingInYear}м
          </div>
          <div className="text-slate-400 font-mono flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{currentProj.projectedDateString}</span>
          </div>
        </div>

        <div className="fm-inset p-3 space-y-0.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-emerald-400" />
            <span>Эффект % ОВДП</span>
          </div>
          <div className="text-base sm:text-lg font-bold font-mono text-emerald-400">
            +{formatUah(currentProj.totalCompoundGain)}
          </div>
          <div className="text-slate-400 font-mono">−{currentProj.daysSavedByCoupons} дн. ожидания</div>
        </div>

        <div className="fm-inset p-3 space-y-0.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Target className="w-3.5 h-3.5 text-amber-400" />
            <span>Ближайший рубеж</span>
          </div>
          <div className="text-sm sm:text-base font-bold font-mono text-white truncate">
            {formatUah(stats.nextMilestoneUah)}
          </div>
          <div className="text-slate-400 font-mono">Осталось {formatUah(stats.remainingToNextMilestoneUah)}</div>
        </div>
      </div>

      {/* Checkpoints Progress Bar */}
      <div className="space-y-2">
        <div className="h-2.5 w-full bg-[#0C111B] rounded-full overflow-hidden border border-slate-800">
          <div
            className="h-full rounded-full bg-emerald-500 transition-all duration-700"
            style={{ width: `${stats.percentCompleted}%` }}
          />
        </div>
        <div className="grid grid-cols-4 text-center text-xs font-mono">
          {checkpoints.map((cp) => {
            const isReached = netWorthUah >= cp.target;
            return (
              <span key={cp.target} className={isReached ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                {cp.label}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
};
