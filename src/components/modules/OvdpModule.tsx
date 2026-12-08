import React, { useState, useEffect, useMemo } from 'react';
import {
  Landmark,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  ChevronRight,
  X,
} from 'lucide-react';
import { Currency, OvdpBond } from '../../types';
import {
  calculateCouponFlow,
  calculateWeightedAverageRate,
  formatCurrency,
  formatUah,
  getNearestBondCoupon,
  toUah,
} from '../../utils/finance';

interface OvdpModuleProps {
  bonds: OvdpBond[];
  usdRate: number;
  eurRate: number;
  onAddBond: (bond: OvdpBond) => void;
  onUpdateBond: (bond: OvdpBond) => void;
  onDeleteBond: (id: string) => void;
}

export const OvdpModule: React.FC<OvdpModuleProps> = ({
  bonds,
  usdRate,
  eurRate,
  onAddBond,
  onUpdateBond,
  onDeleteBond,
}) => {
  const [selectedBond, setSelectedBond] = useState<OvdpBond | null>(null);
  const [isEditing, setIsEditing] = useState<OvdpBond | null>(null);
  const [isAdding, setIsAdding] = useState(false);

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

  const rates = { usdRate, eurRate };
  const totalInvestedUah = bonds.reduce(
    (s, b) => s + toUah(b.totalInvested, b.currency, rates),
    0
  );
  const totalUnits = bonds.reduce((s, b) => s + b.units, 0);
  const weightedRate = calculateWeightedAverageRate(bonds, rates);
  const couponFlow = calculateCouponFlow(bonds, rates);
  const nearestBond = getNearestBondCoupon(bonds);

  const upcomingPayments = useMemo(
    () =>
      [...bonds]
        .filter((b) => b.couponPayment > 0)
        .sort((a, b) => a.nextPaymentDate.localeCompare(b.nextPaymentDate)),
    [bonds]
  );

  const [formData, setFormData] = useState({
    code: '',
    name: '',
    currency: 'UAH' as Currency,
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
      name: 'Військові ОВДП',
      currency: 'UAH',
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
      currency: bond.currency || 'UAH',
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
        marketPricePerUnit: formData.currency === 'UAH' ? 1050 : 1000,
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
      {/* Top Portfolio Summary */}
      <div className="fm-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs">
          <div>
            <span className="text-slate-400 block">Вложено (экв. ₴)</span>
            <strong className="text-base font-mono text-white">{formatUah(totalInvestedUah)}</strong>
          </div>
          <div>
            <span className="text-slate-400 block">Бумаг / ставка</span>
            <strong className="text-sm font-mono text-sky-400">
              {totalUnits} шт. · {weightedRate.toFixed(1)}%
            </strong>
          </div>
          <div>
            <span className="text-slate-400 block">Купоны в год</span>
            <strong className="text-sm font-mono text-emerald-400">
              +{formatUah(couponFlow.annual)}
            </strong>
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="h-9 px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Добавить выпуск</span>
        </button>
      </div>

      {/* Automatic Upcoming Coupon Strip */}
      {upcomingPayments.length > 0 && (
        <div className="fm-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-sky-400" />
              <span>Ближайшие выплаты</span>
            </span>
            <span className="text-slate-500 font-mono">{upcomingPayments.length} вып.</span>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {upcomingPayments.map((bond) => {
              const cur = bond.currency || 'UAH';
              const isNext = nearestBond?.id === bond.id;
              return (
                <div
                  key={bond.id}
                  onClick={() => setSelectedBond(bond)}
                  className={`shrink-0 px-3 py-2 rounded-lg border text-xs font-mono cursor-pointer transition-colors ${
                    isNext
                      ? 'bg-sky-500/10 border-sky-500/40'
                      : 'bg-[#0C111B] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className={isNext ? 'text-sky-300 font-semibold' : 'text-slate-400'}>
                      {bond.nextPaymentDate}
                    </span>
                    <span className="text-slate-500">#{bond.code}</span>
                  </div>
                  <div className="text-sm font-bold text-emerald-400 mt-0.5">
                    +{formatCurrency(bond.couponPayment, cur)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bond Cards List */}
      {bonds.length === 0 ? (
        <div className="fm-card p-8 text-center space-y-3">
          <Landmark className="w-7 h-7 text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-200">Нет добавленных выпусков ОВДП</div>
          <p className="text-xs text-slate-400">Добавьте облигации вручную или через сканер.</p>
          <button
            type="button"
            onClick={openAdd}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
          >
            Добавить выпуск
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {bonds.map((bond) => {
            const cur = bond.currency || 'UAH';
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
                      {cur !== 'UAH' && (
                        <span className="text-[11px] font-mono font-semibold text-indigo-300 bg-indigo-500/15 px-1.5 py-0.5 rounded">
                          {cur}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                        {bond.nominalRate}%
                      </span>
                      {isNearest && (
                        <span className="text-xs font-mono text-sky-400 bg-sky-500/10 px-2 py-0.5 rounded">
                          Скоро купон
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
                      className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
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
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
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
                    <div className="text-sm font-bold font-mono text-slate-200 mt-0.5 truncate">
                      {formatCurrency(bond.totalInvested, cur)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Купон / 6м</div>
                    <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5 truncate">
                      +{formatCurrency(bond.couponPayment, cur)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-800/50 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Выплата: <strong className="text-slate-200 font-mono">{bond.nextPaymentDate}</strong>
                  </span>
                  <div className="flex items-center gap-1 group-hover:text-emerald-400 transition-colors">
                    <span>
                      Погашение <strong className="font-mono text-slate-300">{bond.maturityDate}</strong>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bond Detail Modal */}
      {selectedBond && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setSelectedBond(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`ОВДП ${selectedBond.code}`}
        >
          <div
            className="fm-card w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-5 shadow-2xl space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <div className="text-xs font-mono text-emerald-400">
                  ОВДП {selectedBond.code} · {selectedBond.currency || 'UAH'}
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{selectedBond.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBond(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="fm-inset p-3">
                <div className="text-slate-400">Вложено</div>
                <div className="text-sm font-bold font-mono text-white mt-0.5">
                  {formatCurrency(selectedBond.totalInvested, selectedBond.currency || 'UAH')}
                </div>
              </div>
              <div className="fm-inset p-3">
                <div className="text-slate-400">Номинал ({selectedBond.units} шт.)</div>
                <div className="text-sm font-bold font-mono text-white mt-0.5">
                  {formatCurrency(selectedBond.nominalValue, selectedBond.currency || 'UAH')}
                </div>
              </div>
              <div className="fm-inset p-3">
                <div className="text-slate-400">Ставка</div>
                <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                  {selectedBond.nominalRate}%
                </div>
              </div>
              <div className="fm-inset p-3">
                <div className="text-slate-400">Следующий купон</div>
                <div className="text-sm font-bold font-mono text-sky-400 mt-0.5">
                  +{formatCurrency(selectedBond.couponPayment, selectedBond.currency || 'UAH')}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const b = selectedBond;
                  setSelectedBond(null);
                  openEdit(b);
                }}
                className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer"
              >
                Редактировать
              </button>
              <button
                type="button"
                onClick={() => setSelectedBond(null)}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bond Modal */}
      {(isAdding || isEditing) && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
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
            className="fm-card w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {isEditing ? `Редактировать ${isEditing.code}` : 'Добавить выпуск ОВДП'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setIsEditing(null);
                }}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 block mb-1">Валюта выпуска</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0C111B] border border-slate-800 rounded-lg">
                  {([
                    { id: 'UAH', label: 'UAH ₴' },
                    { id: 'USD', label: 'USD $' },
                    { id: 'EUR', label: 'EUR €' },
                  ] as const).map((cur) => (
                    <button
                      key={cur.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, currency: cur.id })}
                      className={`h-8 rounded-md font-mono font-semibold cursor-pointer ${
                        formData.currency === cur.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {cur.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-slate-400 block mb-1">Код (6 цифр)</span>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 block mb-1">Ставка (%)</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.nominalRate}
                    onChange={(e) =>
                      setFormData({ ...formData, nominalRate: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-slate-400 block mb-1">Название</span>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-slate-400 block mb-1">Штук</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.units}
                    onChange={(e) => {
                      const units = Math.max(1, parseInt(e.target.value, 10) || 1);
                      setFormData({ ...formData, units, nominalValue: units * 1000 });
                    }}
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 block mb-1">Вложено ({formData.currency})</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.totalInvested}
                    onChange={(e) =>
                      setFormData({ ...formData, totalInvested: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-slate-400 block mb-1">Купон за 6м ({formData.currency})</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.couponPayment}
                    onChange={(e) =>
                      setFormData({ ...formData, couponPayment: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 block mb-1">Ближайшая выплата</span>
                  <input
                    type="date"
                    required
                    value={formData.nextPaymentDate}
                    onChange={(e) =>
                      setFormData({ ...formData, nextPaymentDate: e.target.value })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-slate-400 block mb-1">Дата погашения</span>
                <input
                  type="date"
                  required
                  value={formData.maturityDate}
                  onChange={(e) => setFormData({ ...formData, maturityDate: e.target.value })}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setIsEditing(null);
                }}
                className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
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
