import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Plus, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { Currency, NetWorthSnapshot } from '../../types';
import { INITIAL_NET_WORTH_HISTORY } from '../../data/initialData';
import { formatCurrency } from '../../utils/finance';

export const MONTHLY_SNAPSHOTS_STORAGE_KEY = 'finmon_monthly_networth_snapshots';
const LEGACY_STORAGE_KEY = 'finmon_networth_history';

const SHORT_MONTHS_RU = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

function getCurrentMonthMeta() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;
  return {
    monthKey,
    startDate: `${monthKey}-01`,
    label: `${SHORT_MONTHS_RU[m]} ${y}`,
  };
}

interface AnalyticsModuleProps {
  ovdpInvested: number;
  cushionBalance: number;
  usdBalance: number;
  eurBalance: number;
  usdRate: number;
  eurRate: number;
  otherJarsBalance: number;
  blackCardBalance: number;
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur: number;
}

export const AnalyticsModule: React.FC<AnalyticsModuleProps> = ({
  ovdpInvested,
  cushionBalance,
  usdBalance,
  eurBalance,
  usdRate,
  eurRate,
  otherJarsBalance,
  blackCardBalance,
  netWorthUah,
  netWorthUsd,
  netWorthEur,
}) => {
  const [history, setHistory] = useState<NetWorthSnapshot[]>(() => {
    try {
      const saved =
        localStorage.getItem(MONTHLY_SNAPSHOTS_STORAGE_KEY) ||
        localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((item: NetWorthSnapshot) => ({
            ...item,
            date: item.date || (item.dateKey ? `${item.dateKey}-01` : '2026-05-01'),
            loggedAt: item.loggedAt || new Date().toISOString(),
          }));
        }
      }
    } catch {
      // ignore corrupted history
    }
    return INITIAL_NET_WORTH_HISTORY;
  });

  const [chartCurrency, setChartCurrency] = useState<Currency>('UAH');
  const [showPoints, setShowPoints] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const persistSnapshots = (updatedList: NetWorthSnapshot[]) => {
    try {
      localStorage.setItem(MONTHLY_SNAPSHOTS_STORAGE_KEY, JSON.stringify(updatedList));
    } catch {
      // ignore quota error
    }
  };

  const handleRecordCurrentMonth = () => {
    const meta = getCurrentMonthMeta();
    const jarsTotal = Math.round(
      cushionBalance + otherJarsBalance + usdBalance * usdRate + eurBalance * eurRate
    );
    const snapshot: NetWorthSnapshot = {
      id: `nw-${meta.monthKey}`,
      date: meta.startDate,
      month: meta.label,
      dateKey: meta.monthKey,
      netWorthUah: Math.round(netWorthUah * 100) / 100,
      netWorthUsd: Math.round(netWorthUsd * 100) / 100,
      netWorthEur: Math.round(netWorthEur * 100) / 100,
      ovdpInvested: Math.round(ovdpInvested * 100) / 100,
      jarsTotal,
      cashUah: Math.round(blackCardBalance * 100) / 100,
      loggedAt: new Date().toISOString(),
      note: 'Снимок месяца',
    };

    const existingIdx = history.findIndex((h) => h.dateKey === meta.monthKey);
    const next =
      existingIdx >= 0
        ? history.map((h, i) => (i === existingIdx ? snapshot : h))
        : [...history, snapshot];

    next.sort((a, b) => (a.dateKey || a.date || '').localeCompare(b.dateKey || b.date || ''));
    setHistory(next);
    persistSnapshots(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleDeletePoint = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    persistSnapshots(next);
  };

  const chartData = history.map((snap) => {
    const eurVal =
      typeof snap.netWorthEur === 'number' && snap.netWorthEur > 0
        ? snap.netWorthEur
        : eurRate > 0
        ? Math.round(snap.netWorthUah / eurRate)
        : 0;
    const value =
      chartCurrency === 'USD'
        ? Math.round(snap.netWorthUsd)
        : chartCurrency === 'EUR'
        ? Math.round(eurVal)
        : Math.round(snap.netWorthUah);

    return {
      label: snap.month,
      value,
    };
  });

  const accentColor =
    chartCurrency === 'USD' ? '#38BDF8' : chartCurrency === 'EUR' ? '#818CF8' : '#10B981';

  return (
    <section className="fm-card p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold text-white">История капитала</h2>
          <div className="inline-flex p-0.5 rounded-lg bg-[#0C111B] border border-slate-800 text-xs font-mono">
            {([
              { id: 'UAH', label: '₴' },
              { id: 'USD', label: '$' },
              { id: 'EUR', label: '€' },
            ] as const).map((cur) => (
              <button
                key={cur.id}
                type="button"
                onClick={() => setChartCurrency(cur.id)}
                className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                  chartCurrency === cur.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cur.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleRecordCurrentMonth}
          className="h-8 px-3 rounded-lg bg-[#0C111B] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{savedNotice ? 'Зафиксировано' : 'Зафиксировать месяц'}</span>
        </button>
      </div>

      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="finmonHistoryGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={accentColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={accentColor} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: '#64748B', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#64748B', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={54}
              tickFormatter={(v: number) =>
                chartCurrency === 'UAH'
                  ? `${Math.round(v / 1000)}k`
                  : `${chartCurrency === 'USD' ? '$' : '€'}${Math.round(v)}`
              }
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0C111B',
                borderColor: '#1E293B',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#F1F5F9',
              }}
              formatter={(value: unknown) => [
                formatCurrency(Number(value) || 0, chartCurrency),
                'Капитал',
              ]}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={accentColor}
              strokeWidth={2}
              fill="url(#finmonHistoryGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="pt-2 border-t border-slate-800/70">
        <button
          type="button"
          onClick={() => setShowPoints((v) => !v)}
          className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
        >
          {showPoints ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>Точки ({history.length})</span>
        </button>

        {showPoints && (
          <div className="mt-2.5 divide-y divide-slate-800/60 max-h-48 overflow-y-auto text-xs">
            {[...history].reverse().map((snap) => {
              const val =
                chartCurrency === 'USD'
                  ? snap.netWorthUsd
                  : chartCurrency === 'EUR'
                  ? snap.netWorthEur ?? (eurRate > 0 ? snap.netWorthUah / eurRate : 0)
                  : snap.netWorthUah;
              return (
                <div key={snap.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-300 font-medium">{snap.month}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-200">
                      {formatCurrency(val, chartCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeletePoint(snap.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                      aria-label={`Удалить точку ${snap.month}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
