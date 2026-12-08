import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  ShieldCheck,
  TrendingUp,
  ChevronRight,
  X,
  Check,
} from 'lucide-react';
import { CashFlowItem, OvdpBond } from '../../types';
import {
  formatUah,
  calculateFisherRealYield,
  calculateTaxArbitrage,
  getNearestBondCoupon,
} from '../../utils/finance';
import { CashFlowModule } from './CashFlowModule';

interface OvdpModuleProps {
  bonds: OvdpBond[];
  events: CashFlowItem[];
  inflationRate: number;
  initialSection?: 'bonds' | 'cashflow';
  onUpdateInflation: (rate: number) => void;
  onAddBond: (bond: OvdpBond) => void;
  onUpdateBond: (bond: OvdpBond) => void;
  onDeleteBond: (id: string) => void;
}

export const OvdpModule: React.FC<OvdpModuleProps> = ({
  bonds,
  events,
  inflationRate,
  initialSection = 'bonds',
  onUpdateInflation,
  onAddBond,
  onUpdateBond,
  onDeleteBond,
}) => {
  const [section, setSection] = useState<'bonds' | 'cashflow'>(initialSection);
  const [selectedBond, setSelectedBond] = useState<OvdpBond | null>(null);
  const [isEditing, setIsEditing] = useState<OvdpBond | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!selectedBond && !isAdding && !isEditing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedBond(null);
        setIsAdding(false);
        setIsEditing(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBond, isAdding, isEditing]);

  const totalInvested = bonds.reduce((s, b) => s + b.totalInvested, 0);
  const totalUnits = bonds.reduce((s, b) => s + b.units, 0);
  const totalNominal = bonds.reduce((s, b) => s + b.nominalValue, 0);
  const weightedRate =
    totalInvested > 0
      ? bonds.reduce((s, b) => s + b.nominalRate * b.totalInvested, 0) / totalInvested
      : 0;

  const nearestBond = getNearestBondCoupon(bonds);
  const realYield = calculateFisherRealYield(weightedRate, inflationRate);
  const taxArbitrage = calculateTaxArbitrage(totalInvested, weightedRate, 14.0);

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    units: 10,
    totalInvested: 10500,
    nominalValue: 10000,
    nominalRate: 16.2,
    couponPayment: 810,
    couponFrequencyMonths: 6,
    nextPaymentDate: '2027-01-15',
    maturityDate: '2029-04-18',
  });

  const openAdd = () => {
    setFormData({
      code: '239' + Math.floor(100 + Math.random() * 900),
      name: 'Військові ОВДП UA4000...',
      units: 10,
      totalInvested: 10500,
      nominalValue: 10000,
      nominalRate: 16.5,
      couponPayment: 825,
      couponFrequencyMonths: 6,
      nextPaymentDate: new Date().toISOString().slice(0, 10),
      maturityDate: '2029-10-15',
    });
    setIsAdding(true);
  };

  const openEdit = (bond: OvdpBond) => {
    setIsEditing(bond);
    setFormData({
      code: bond.code,
      name: bond.name,
      units: bond.units,
      totalInvested: bond.totalInvested,
      nominalValue: bond.nominalValue,
      nominalRate: bond.nominalRate,
      couponPayment: bond.couponPayment,
      couponFrequencyMonths: bond.couponFrequencyMonths,
      nextPaymentDate: bond.nextPaymentDate,
      maturityDate: bond.maturityDate,
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUnits = Math.max(1, formData.units);
    if (isEditing) {
      onUpdateBond({
        ...isEditing,
        ...formData,
        units: safeUnits,
        purchasePricePerUnit: formData.totalInvested / safeUnits,
      });
      setIsEditing(null);
    } else if (isAdding) {
      const newBond: OvdpBond = {
        id: 'ovdp-' + formData.code + '-' + Date.now(),
        ...formData,
        units: safeUnits,
        accruedInterest: 0,
        purchasePricePerUnit: formData.totalInvested / safeUnits,
        marketPricePerUnit: 1050,
        tranches: [
          {
            date: new Date().toISOString().split('T')[0],
            units: safeUnits,
            price: formData.totalInvested / safeUnits,
          },
        ],
      };
      onAddBond(newBond);
      setIsAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Segmented Section Switcher */}
      <div className="fm-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSection('bonds')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'bonds' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Выпуски ({bonds.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('cashflow')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'cashflow' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            График выплат ({events.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
          <span className="text-xs font-mono text-slate-400">
            {totalUnits} шт. · {formatUah(totalInvested)} · Номинал {formatUah(totalNominal)}
          </span>
          {section === 'bonds' && (
            <button
              type="button"
              onClick={openAdd}
              className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить выпуск</span>
            </button>
          )}
        </div>
      </div>

      {section === 'cashflow' ? (
        <CashFlowModule events={events} />
      ) : (
        <>
          {/* Bond Cards Registry */}
          {bonds.length === 0 ? (
            <div className="fm-card p-8 text-center space-y-3">
              <Landmark className="w-7 h-7 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-200">Нет добавленных выпусков ОВДП</div>
              <p className="text-xs text-slate-400">Добавьте облигации вручную или через сканер скриншотов.</p>
              <button
                type="button"
                onClick={openAdd}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                Добавить первый выпуск
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {bonds.map((bond) => {
                const isNearest = nearestBond?.id === bond.id;
                return (
                  <div
                    key={bond.id}
                    onClick={() => setSelectedBond(bond)}
                    className={`group fm-card p-4 transition-colors cursor-pointer hover:border-slate-600 ${
                      isNearest ? 'border-sky-500/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold font-mono text-white">ОВДП {bond.code}</span>
                          <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                            {bond.nominalRate}%
                          </span>
                          {isNearest && (
                            <span className="text-xs font-mono text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded">
                              Ближайший купон
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 truncate">{bond.name}</div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(bond);
                          }}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                          title="Редактировать"
                          aria-label="Редактировать выпуск"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteBond(bond.id);
                          }}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
                          title="Удалить (можно отменить)"
                          aria-label="Удалить выпуск"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mt-3.5 pt-3 border-t border-slate-800/70 text-xs">
                      <div>
                        <div className="text-slate-400">Штук</div>
                        <div className="text-sm font-bold font-mono text-white mt-0.5">{bond.units}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Вложено</div>
                        <div className="text-sm font-bold font-mono text-slate-200 mt-0.5">{formatUah(bond.totalInvested)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Купон / 6м</div>
                        <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">+{formatUah(bond.couponPayment)}</div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>Выплата: <strong className="text-slate-200 font-mono">{bond.nextPaymentDate}</strong></span>
                      </div>
                      <div className="flex items-center gap-1 group-hover:text-emerald-400 transition-colors">
                        <span>До <strong className="font-mono text-slate-300">{bond.maturityDate}</strong></span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tax Arbitrage & Fisher Real Yield */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <div className="fm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold text-white">Налоговый арбитраж</h3>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  +{formatUah(taxArbitrage.taxSavedAnnual)}/год
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 fm-inset p-3 text-xs">
                <div>
                  <div className="text-slate-400">ОВДП (0% налог)</div>
                  <div className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                    {taxArbitrage.ovdpRate.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Депозит 14% (−23%)</div>
                  <div className="text-base font-bold font-mono text-slate-300 mt-0.5">
                    {taxArbitrage.depositNetRate.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-300 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Экономия за счёт 0% НДФЛ и ВЗ: <strong>+{formatUah(taxArbitrage.taxSavedAnnual)}/год</strong></span>
              </div>
            </div>

            <div className="fm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">Реальная доходность (Фишер)</h3>
                </div>
                <span className="text-xs font-mono text-slate-400">Инфляция {inflationRate.toFixed(1)}%</span>
              </div>

              <input
                type="range"
                min="3"
                max="20"
                step="0.5"
                value={inflationRate}
                onChange={(e) => onUpdateInflation(parseFloat(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
              />

              <div className="grid grid-cols-2 gap-3 fm-inset p-3 text-xs">
                <div>
                  <div className="text-slate-400">Номинальная</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">{weightedRate.toFixed(2)}%</div>
                </div>
                <div>
                  <div className="text-slate-400">Реальная (сверх цен)</div>
                  <div className={`text-base font-bold font-mono mt-0.5 ${realYield > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {realYield > 0 ? '+' : ''}{realYield.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Bond Drill-Down Modal */}
      {selectedBond && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedBond(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Выпуск ${selectedBond.code}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-lg w-full p-5 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">ОВДП {selectedBond.code}</h3>
                <p className="text-xs text-slate-400 font-mono">{selectedBond.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBond(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="fm-inset p-3">
                <span className="text-slate-400">Ставка</span>
                <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">{selectedBond.nominalRate}%</div>
              </div>
              <div className="fm-inset p-3">
                <span className="text-slate-400">Следующий купон</span>
                <div className="text-sm font-bold font-mono text-white mt-0.5">
                  +{formatUah(selectedBond.couponPayment)} ({selectedBond.nextPaymentDate})
                </div>
              </div>
              <div className="fm-inset p-3">
                <span className="text-slate-400">Вложено ({selectedBond.units} шт.)</span>
                <div className="text-sm font-bold font-mono text-white mt-0.5">{formatUah(selectedBond.totalInvested)}</div>
              </div>
              <div className="fm-inset p-3">
                <span className="text-slate-400">Номинал ({selectedBond.maturityDate})</span>
                <div className="text-sm font-bold font-mono text-sky-300 mt-0.5">{formatUah(selectedBond.nominalValue)}</div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-300 mb-2">История покупок</h4>
              <div className="space-y-2 pl-3 border-l border-emerald-500/40 text-xs">
                {selectedBond.tranches.map((t, idx) => (
                  <div key={idx}>
                    <span className="text-slate-400 font-mono">{t.date}</span>
                    <div className="text-slate-200">{t.units} шт. по {formatUah(t.price)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bond Modal */}
      {(isAdding || isEditing) && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setIsAdding(false);
            setIsEditing(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Параметры выпуска ОВДП"
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-md w-full p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">
                {isEditing ? `Редактировать ОВДП ${formData.code}` : 'Новый выпуск ОВДП'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setIsEditing(null);
                }}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Код выпуска</label>
              <input
                type="text"
                required
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Название</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Штук</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.units}
                  onChange={(e) => {
                    const u = parseInt(e.target.value, 10) || 1;
                    setFormData({ ...formData, units: u, nominalValue: u * 1000 });
                  }}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Ставка (%)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.nominalRate}
                  onChange={(e) => setFormData({ ...formData, nominalRate: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Вложено (₴)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.totalInvested}
                  onChange={(e) => setFormData({ ...formData, totalInvested: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Купон за 6 мес (₴)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formData.couponPayment}
                  onChange={(e) => setFormData({ ...formData, couponPayment: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Ближайшая выплата</label>
                <input
                  type="date"
                  required
                  value={formData.nextPaymentDate}
                  onChange={(e) => setFormData({ ...formData, nextPaymentDate: e.target.value })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Погашение</label>
                <input
                  type="date"
                  required
                  value={formData.maturityDate}
                  onChange={(e) => setFormData({ ...formData, maturityDate: e.target.value })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setIsEditing(null);
                }}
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
    </div>
  );
};
