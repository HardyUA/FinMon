import React, { useState, useEffect } from 'react';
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
  TrendingUp,
  Plus,
  RotateCcw,
  Calendar,
  X,
  Trash2,
  Database,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from 'lucide-react';
import { NetWorthSnapshot } from '../../types';
import { INITIAL_NET_WORTH_HISTORY } from '../../data/initialData';
import { formatUah, formatUsd } from '../../utils/finance';

export const MONTHLY_SNAPSHOTS_STORAGE_KEY = 'finmon_monthly_networth_snapshots';
const LEGACY_STORAGE_KEY = 'finmon_networth_history';

const SHORT_MONTHS_RU = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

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
  usdRate: number;
  otherJarsBalance: number;
  blackCardBalance: number;
  netWorthUah: number;
  netWorthUsd: number;
  onOpenBackupModal?: (tab?: 'export' | 'import' | 'history') => void;
}

export const AnalyticsModule: React.FC<AnalyticsModuleProps> = ({
  ovdpInvested,
  cushionBalance,
  usdBalance,
  usdRate,
  otherJarsBalance,
  blackCardBalance,
  netWorthUah,
  netWorthUsd,
  onOpenBackupModal,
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

  const [chartView, setChartView] = useState<'uah' | 'usd' | 'stacked'>('uah');
  const [showTable, setShowTable] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const currentMeta = getCurrentMonthMeta();

  const [newSnapshot, setNewSnapshot] = useState({
    date: currentMeta.startDate,
    month: currentMeta.label,
    dateKey: currentMeta.monthKey,
    netWorthUah: Math.round(netWorthUah),
    netWorthUsd: Math.round(netWorthUsd),
    ovdpInvested: Math.round(ovdpInvested),
    jarsTotal: Math.round(cushionBalance + otherJarsBalance + usdBalance * usdRate),
    cashUah: Math.round(blackCardBalance),
    note: 'Фиксация капитала',
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const persistSnapshots = (updatedList: NetWorthSnapshot[]) => {
    try {
      localStorage.setItem(MONTHLY_SNAPSHOTS_STORAGE_KEY, JSON.stringify(updatedList));
    } catch {
      // ignore quota error
    }
  };

  useEffect(() => {
    if (!showAddModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddModal]);

  // Keep current month's snapshot synced with live Net Worth (debounced)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setHistory((prev) => {
        const { monthKey, startDate, label } = getCurrentMonthMeta();
        const existingIdx = prev.findIndex((h) => h.dateKey === monthKey);
        const totalJars = cushionBalance + otherJarsBalance + usdBalance * usdRate;
        const updatedList = [...prev];

        if (existingIdx >= 0) {
          const prevSnap = existingIdx > 0 ? updatedList[existingIdx - 1] : null;
          const growthUah = prevSnap ? Math.round(netWorthUah - prevSnap.netWorthUah) : 0;
          const growthPercent =
            prevSnap && prevSnap.netWorthUah > 0
              ? Number(((growthUah / prevSnap.netWorthUah) * 100).toFixed(2))
              : 0;

          updatedList[existingIdx] = {
            ...updatedList[existingIdx],
            date: updatedList[existingIdx].date || startDate,
            netWorthUah: Math.round(netWorthUah),
            netWorthUsd: Math.round(netWorthUsd),
            ovdpInvested: Math.round(ovdpInvested),
            jarsTotal: Math.round(totalJars),
            cashUah: Math.round(blackCardBalance),
            growthUah,
            growthPercent,
            loggedAt: new Date().toISOString(),
          };
        } else {
          const lastSnap = updatedList[updatedList.length - 1];
          const growthUah = lastSnap ? Math.round(netWorthUah - lastSnap.netWorthUah) : 0;
          const growthPercent =
            lastSnap && lastSnap.netWorthUah > 0
              ? Number(((growthUah / lastSnap.netWorthUah) * 100).toFixed(2))
              : 0;

          updatedList.push({
            id: `nw-${monthKey}`,
            date: startDate,
            month: label,
            dateKey: monthKey,
            netWorthUah: Math.round(netWorthUah),
            netWorthUsd: Math.round(netWorthUsd),
            ovdpInvested: Math.round(ovdpInvested),
            jarsTotal: Math.round(totalJars),
            cashUah: Math.round(blackCardBalance),
            growthUah,
            growthPercent,
            loggedAt: new Date().toISOString(),
            note: 'Текущий срез',
          });
        }

        persistSnapshots(updatedList);
        return updatedList;
      });
    }, 300);

    return () => window.clearTimeout(timer);
  }, [netWorthUah, netWorthUsd, ovdpInvested, cushionBalance, otherJarsBalance, usdBalance, usdRate, blackCardBalance]);

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const lastSnap = history[history.length - 1];
    const growthUah = lastSnap ? newSnapshot.netWorthUah - lastSnap.netWorthUah : 0;
    const growthPercent =
      lastSnap && lastSnap.netWorthUah > 0
        ? Number(((growthUah / lastSnap.netWorthUah) * 100).toFixed(2))
        : 0;

    const snapshot: NetWorthSnapshot = {
      id: 'nw-' + Date.now(),
      date: newSnapshot.date || `${newSnapshot.dateKey}-01`,
      month: newSnapshot.month,
      dateKey: newSnapshot.dateKey,
      netWorthUah: newSnapshot.netWorthUah,
      netWorthUsd: newSnapshot.netWorthUsd || Math.round(newSnapshot.netWorthUah / usdRate),
      ovdpInvested: newSnapshot.ovdpInvested,
      jarsTotal: newSnapshot.jarsTotal,
      cashUah: newSnapshot.cashUah,
      growthUah,
      growthPercent,
      loggedAt: new Date().toISOString(),
      note: newSnapshot.note,
    };

    const updated = [...history, snapshot];
    setHistory(updated);
    persistSnapshots(updated);
    setShowAddModal(false);
    showToast(`Срез ${snapshot.month} добавлен`);
  };

  const handleDeleteSnapshot = (id: string) => {
    const updated = history.filter((h) => h.id !== id);
    setHistory(updated);
    persistSnapshots(updated);
    showToast('Точка удалена');
  };

  const handleResetHistory = () => {
    setHistory(INITIAL_NET_WORTH_HISTORY);
    persistSnapshots(INITIAL_NET_WORTH_HISTORY);
    showToast('История сброшена к базовым срезам');
  };

  const firstSnapshot = history[0];
  const latestSnapshot = history[history.length - 1];
  const totalGrowthUah =
    latestSnapshot && firstSnapshot ? latestSnapshot.netWorthUah - firstSnapshot.netWorthUah : 0;
  const totalGrowthPct =
    latestSnapshot && firstSnapshot && firstSnapshot.netWorthUah > 0
      ? (totalGrowthUah / firstSnapshot.netWorthUah) * 100
      : 0;
  const averageMonthlyGain =
    history.length > 1 ? Math.round(totalGrowthUah / (history.length - 1)) : 0;

  const usdValueInUah = usdBalance * usdRate;
  const usdSharePercent = netWorthUah > 0 ? (usdValueInUah / netWorthUah) * 100 : 0;

  const CustomRechartsTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload || !payload.length) return null;
    const dataItem = payload[0]?.payload as NetWorthSnapshot | undefined;

    return (
      <div className="bg-[#0B0F17] border border-slate-700/80 rounded-lg p-3 shadow-xl text-xs font-mono z-50 min-w-[210px]">
        <div className="border-b border-slate-800 pb-1.5 mb-2 flex items-center justify-between gap-2">
          <span className="font-bold text-white">{label}</span>
          {dataItem?.date && <span className="text-slate-400">{dataItem.date}</span>}
        </div>
        <div className="space-y-1">
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center justify-between gap-3">
              <span className="text-slate-300">{entry.name}:</span>
              <span className="font-bold text-white">
                {entry.dataKey === 'netWorthUsd' ? formatUsd(entry.value) : formatUah(entry.value)}
              </span>
            </div>
          ))}
        </div>
        {dataItem?.growthUah !== undefined && dataItem.growthUah !== 0 && (
          <div className="mt-2 pt-1.5 border-t border-slate-800 flex items-center justify-between">
            <span className="text-slate-400">За месяц:</span>
            <span className={dataItem.growthUah >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {dataItem.growthUah >= 0 ? '+' : ''}
              {formatUah(dataItem.growthUah)} ({dataItem.growthPercent}%)
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-3">
      {toastMessage && (
        <div className="fixed top-4 right-4 z-50 fm-card px-3.5 py-2.5 text-xs text-emerald-300 border-emerald-500/40 shadow-xl">
          {toastMessage}
        </div>
      )}

      {/* Main Net Worth Dynamics Card */}
      <div className="fm-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Динамика капитала</h2>
              <p className="text-xs text-slate-400">Помесячная траектория на 1-е число</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 bg-[#0C111B] rounded-lg border border-slate-800 text-xs">
              {([
                { id: 'uah', label: 'UAH ₴' },
                { id: 'usd', label: 'USD $' },
                { id: 'stacked', label: 'Состав' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartView(tab.id)}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    chartView === tab.id ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="h-8 flex items-center gap-1 px-2.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Срез</span>
            </button>

            {onOpenBackupModal && (
              <button
                type="button"
                onClick={() => onOpenBackupModal('export')}
                className="h-8 flex items-center gap-1 px-2.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-sky-400" />
                <span>CSV</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetHistory}
              className="h-8 w-8 flex items-center justify-center text-slate-400 hover:text-slate-200 bg-[#0C111B] border border-slate-800 rounded-lg cursor-pointer"
              title="Сбросить историю"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="fm-inset p-3">
            <span className="text-slate-400 block">Прирост</span>
            <span className="text-sm sm:text-base font-bold font-mono text-emerald-400">
              +{formatUah(totalGrowthUah)}
            </span>
            <span className="block text-xs font-mono text-slate-400">+{totalGrowthPct.toFixed(1)}%</span>
          </div>
          <div className="fm-inset p-3">
            <span className="text-slate-400 block">Темп / мес</span>
            <span className="text-sm sm:text-base font-bold font-mono text-sky-400">
              +{formatUah(averageMonthlyGain)}
            </span>
            <span className="block text-xs font-mono text-slate-400">средний шаг</span>
          </div>
          <div className="fm-inset p-3">
            <span className="text-slate-400 block">Доля USD</span>
            <span className={`text-sm sm:text-base font-bold font-mono ${usdSharePercent < 15 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {usdSharePercent.toFixed(1)}%
            </span>
            <span className="block text-xs font-mono text-slate-400">{formatUsd(usdBalance)} / $1k</span>
          </div>
        </div>

        {usdSharePercent < 20 && (
          <div className="px-3 py-2 rounded-lg bg-amber-950/20 border border-amber-500/25 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Валютный буфер {usdSharePercent.toFixed(1)}% (целевой коридор 20–30%). Порог входа в USD-ОВДП — $1 000.
            </span>
          </div>
        )}

        {/* Recharts AreaChart */}
        <div className="h-64 sm:h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartView === 'uah' ? (
              <AreaChart data={history} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="uahNwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} fontFamily="JetBrains Mono" />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  fontFamily="JetBrains Mono"
                  tickFormatter={(val) => `${Math.round(val / 1000)}k`}
                  domain={['dataMin - 10000', 'dataMax + 10000']}
                />
                <Tooltip content={<CustomRechartsTooltip />} />
                <Area type="monotone" dataKey="netWorthUah" name="Капитал (₴)" stroke="#10B981" strokeWidth={2.5} fill="url(#uahNwGrad)" />
              </AreaChart>
            ) : chartView === 'usd' ? (
              <AreaChart data={history} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="usdNwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} fontFamily="JetBrains Mono" />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  fontFamily="JetBrains Mono"
                  tickFormatter={(val) => `$${Math.round(val)}`}
                  domain={['dataMin - 300', 'dataMax + 300']}
                />
                <Tooltip content={<CustomRechartsTooltip />} />
                <Area type="monotone" dataKey="netWorthUsd" name="Капитал ($)" stroke="#38BDF8" strokeWidth={2.5} fill="url(#usdNwGrad)" />
              </AreaChart>
            ) : (
              <AreaChart data={history} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                <XAxis dataKey="month" stroke="#64748B" fontSize={11} tickLine={false} fontFamily="JetBrains Mono" />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} fontFamily="JetBrains Mono" tickFormatter={(val) => `${Math.round(val / 1000)}k`} />
                <Tooltip content={<CustomRechartsTooltip />} />
                <Legend wrapperStyle={{ paddingTop: 8, fontSize: 11 }} />
                <Area type="monotone" dataKey="ovdpInvested" name="ОВДП" stackId="1" stroke="#10B981" fill="rgba(16, 185, 129, 0.35)" />
                <Area type="monotone" dataKey="jarsTotal" name="Банки" stackId="1" stroke="#38BDF8" fill="rgba(56, 189, 248, 0.3)" />
                <Area type="monotone" dataKey="cashUah" name="Карты" stackId="1" stroke="#F59E0B" fill="rgba(245, 158, 11, 0.25)" />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Collapsible Snapshot Table */}
        <div className="pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="w-full py-1.5 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              <span>Журнал срезов ({history.length})</span>
            </span>
            {showTable ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showTable && (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2">Период</th>
                    <th className="py-2 px-2">Капитал (₴)</th>
                    <th className="py-2 px-2">USD ($)</th>
                    <th className="py-2 px-2">Рост</th>
                    <th className="py-2 px-2">ОВДП</th>
                    <th className="py-2 px-2 text-right">Удалить</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-300">
                  {history.map((item, idx) => {
                    const isCurrent = item.dateKey === currentMeta.monthKey;
                    return (
                      <tr key={item.id || idx} className="hover:bg-slate-900/40">
                        <td className="py-2 px-2 font-semibold text-white">
                          {item.month} {isCurrent && <span className="text-emerald-400">· Live</span>}
                        </td>
                        <td className="py-2 px-2 text-emerald-400 font-semibold">{formatUah(item.netWorthUah)}</td>
                        <td className="py-2 px-2 text-sky-400">{formatUsd(item.netWorthUsd)}</td>
                        <td className="py-2 px-2">
                          {item.growthUah ? `${item.growthUah > 0 ? '+' : ''}${formatUah(item.growthUah)}` : '—'}
                        </td>
                        <td className="py-2 px-2">{formatUah(item.ovdpInvested)}</td>
                        <td className="py-2 px-2 text-right">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSnapshot(item.id)}
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                              aria-label="Удалить срез"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add Snapshot Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Новый срез капитала"
        >
          <form
            onSubmit={handleSaveSnapshot}
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-md w-full p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Добавить срез капитала</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Дата</label>
                <input
                  type="date"
                  required
                  value={newSnapshot.date}
                  onChange={(e) => setNewSnapshot({ ...newSnapshot, date: e.target.value, dateKey: e.target.value.slice(0, 7) })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Метка периода</label>
                <input
                  type="text"
                  required
                  value={newSnapshot.month}
                  onChange={(e) => setNewSnapshot({ ...newSnapshot, month: e.target.value })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Чистый капитал (₴)</label>
              <input
                type="number"
                required
                value={newSnapshot.netWorthUah}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  setNewSnapshot({ ...newSnapshot, netWorthUah: val, netWorthUsd: Math.round(val / usdRate) });
                }}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">ОВДП (₴)</label>
                <input
                  type="number"
                  value={newSnapshot.ovdpInvested}
                  onChange={(e) => setNewSnapshot({ ...newSnapshot, ovdpInvested: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Банки (₴)</label>
                <input
                  type="number"
                  value={newSnapshot.jarsTotal}
                  onChange={(e) => setNewSnapshot({ ...newSnapshot, jarsTotal: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                Сохранить
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
