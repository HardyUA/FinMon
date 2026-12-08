import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Filter, Sparkles, Calendar } from 'lucide-react';
import { CashFlowItem } from '../../types';
import { formatUah } from '../../utils/finance';

interface CashFlowModuleProps {
  events: CashFlowItem[];
}

export const CashFlowModule: React.FC<CashFlowModuleProps> = ({ events }) => {
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterType, setFilterType] = useState<'all' | 'inflow' | 'outflow'>('all');

  const todayYm = new Date().toISOString().slice(0, 7);
  const sortedMonths = Array.from(new Set(events.map((e) => e.date.slice(0, 7)))).sort();
  const focusYm = sortedMonths.find((ym) => ym >= todayYm) || sortedMonths[sortedMonths.length - 1] || todayYm;

  const focusEvents = events.filter((e) => e.date.startsWith(focusYm));
  const focusInflows = focusEvents.filter((e) => e.type === 'inflow').reduce((s, e) => s + e.amount, 0);
  const focusOutflows = focusEvents.filter((e) => e.type === 'outflow').reduce((s, e) => s + e.amount, 0);
  const focusNet = focusInflows - focusOutflows;

  const years = Array.from(new Set(events.map((e) => e.date.slice(0, 4)))).sort();

  const filteredEvents = events.filter((e) => {
    if (filterYear !== 'all' && !e.date.startsWith(filterYear)) return false;
    if (filterType !== 'all' && e.type !== filterType) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Active Month Net Balance */}
      <div className="fm-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-emerald-400">Ближайший период</span>
              <span className="text-xs font-mono text-slate-400">· {focusYm}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white mt-0.5">
              Сальдо потока: {focusNet >= 0 ? '+' : ''}
              {formatUah(focusNet)}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          <div className="fm-inset px-3 py-2">
            <span className="text-slate-400 block">Приток</span>
            <span className="text-emerald-400 font-mono font-bold">+{formatUah(focusInflows)}</span>
          </div>
          <div className="fm-inset px-3 py-2">
            <span className="text-slate-400 block">Списания</span>
            <span className="text-rose-400 font-mono font-bold">-{formatUah(focusOutflows)}</span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="fm-card p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
          {['all', ...years].map((year) => (
            <button
              key={year}
              type="button"
              onClick={() => setFilterYear(year)}
              className={`px-2.5 py-1.5 rounded-lg font-mono font-medium transition-colors cursor-pointer ${
                filterYear === year
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0C111B] text-slate-400 hover:text-white'
              }`}
            >
              {year === 'all' ? 'Все' : year}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {([
            { id: 'all', label: 'Все' },
            { id: 'inflow', label: 'Приток (+)' },
            { id: 'outflow', label: 'Списания (-)' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterType(t.id)}
              className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                filterType === t.id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Events Timeline Table */}
      <div className="fm-card overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
            <Calendar className="w-6 h-6 text-slate-600" />
            <span>Нет событий по выбранному фильтру.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0C111B] text-slate-400 font-mono">
                  <th className="py-3 px-4">Дата</th>
                  <th className="py-3 px-4">Событие</th>
                  <th className="py-3 px-4">Тип</th>
                  <th className="py-3 px-4 text-right">Сумма</th>
                  <th className="py-3 px-4">Заметка</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredEvents.map((evt) => {
                  const isInflow = evt.type === 'inflow';
                  const isMaturity = evt.category === 'ovdp_maturity';

                  return (
                    <tr key={evt.id} className="hover:bg-slate-900/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap">
                        {evt.date}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-200">
                        <div className="flex items-center gap-2">
                          <div
                            className={`p-1 rounded ${
                              isInflow ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {isInflow ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                          </div>
                          <span>{evt.title}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-mono px-2 py-0.5 rounded ${
                            isMaturity
                              ? 'bg-sky-500/10 text-sky-300'
                              : isInflow
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-rose-500/10 text-rose-400'
                          }`}
                        >
                          {isMaturity ? 'Погашение' : isInflow ? 'Купон' : 'Рассрочка'}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap text-sm ${
                          isInflow ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatUah(evt.amount)}
                      </td>
                      <td className="py-3 px-4 text-slate-400">{evt.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
