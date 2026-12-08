import React, { useState, useEffect } from 'react';
import { CreditCard, Plus, ShoppingBag, ShieldCheck, X } from 'lucide-react';
import { Installment } from '../../types';
import { formatUah } from '../../utils/finance';

interface InstallmentsModuleProps {
  installments: Installment[];
  monthlyCoupon: number;
  creditLimit?: number;
  onAddInstallment: (inst: Installment) => void;
  onDeleteInstallment: (id: string) => void;
  onPayMonth: (id: string) => void;
}

export const InstallmentsModule: React.FC<InstallmentsModuleProps> = ({
  installments,
  monthlyCoupon,
  creditLimit = 75000,
  onAddInstallment,
  onDeleteInstallment,
  onPayMonth,
}) => {
  const totalMonthly = installments.reduce((s, i) => s + i.monthlyPayment, 0);
  const remainingDebt = installments.reduce((s, i) => s + i.monthlyPayment * i.remainingMonths, 0);
  const usedLimit = Math.min(creditLimit, remainingDebt);
  const availableLimit = Math.max(0, creditLimit - usedLimit);
  const coveragePct = totalMonthly > 0 ? Math.round((monthlyCoupon / totalMonthly) * 100) : 100;

  const [addModal, setAddModal] = useState(false);
  const [formData, setFormData] = useState({
    merchant: '',
    totalAmount: 3000,
    monthlyPayment: 500,
    paymentDay: 15,
    remainingMonths: 6,
    totalMonths: 6,
    category: 'Техника',
  });

  useEffect(() => {
    if (!addModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addModal]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.merchant.trim()) return;
    onAddInstallment({
      id: 'inst-' + Date.now(),
      ...formData,
      startDate: new Date().toISOString().split('T')[0],
    });
    setAddModal(false);
  };

  return (
    <div className="space-y-4">
      {/* Credit Limit Widget */}
      <div className="fm-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-sky-500/10 text-sky-400 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-400">Покупка частинами 0%</span>
                <span className="text-xs font-mono text-slate-400">· Лимит {formatUah(creditLimit)}</span>
              </div>
              <h2 className="text-lg font-bold text-white">
                Доступно: {formatUah(availableLimit)}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs fm-inset px-3 py-2">
            <div>
              <span className="text-slate-400 block">Задействовано</span>
              <span className="font-mono font-bold text-rose-400">{formatUah(usedLimit)}</span>
            </div>
            <div className="h-7 w-px bg-slate-800" />
            <div>
              <span className="text-slate-400 block">Платёж/мес</span>
              <span className="font-mono font-bold text-white">{formatUah(totalMonthly)}</span>
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Свободно кредитной линии</span>
            <span className="font-mono text-emerald-400 font-semibold">
              {creditLimit > 0 ? ((availableLimit / creditLimit) * 100).toFixed(1) : '0'}%
            </span>
          </div>
          <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-500"
              style={{ width: `${creditLimit > 0 ? (usedLimit / creditLimit) * 100 : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Active Installments Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">Активные рассрочки ({installments.length})</h3>
          <p className="text-xs text-slate-400">Остаток долга: {formatUah(remainingDebt)}</p>
        </div>

        <button
          type="button"
          onClick={() => setAddModal(true)}
          className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить</span>
        </button>
      </div>

      {/* Installments Cards or Empty State */}
      {installments.length === 0 ? (
        <div className="fm-card p-8 text-center space-y-2">
          <ShoppingBag className="w-6 h-6 text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-200">Активных рассрочек нет</div>
          <p className="text-xs text-slate-400">Весь кредитный лимит {formatUah(creditLimit)} полностью свободен.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {installments.map((inst) => {
            const paidMonths = inst.totalMonths - inst.remainingMonths;
            const progress = inst.totalMonths > 0 ? (paidMonths / inst.totalMonths) * 100 : 100;

            return (
              <div key={inst.id} className="fm-card p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-white truncate">{inst.merchant}</h4>
                        <span className="text-xs text-slate-400">{inst.category}</span>
                      </div>
                    </div>

                    <span className="text-xs font-mono text-slate-300 fm-inset px-2 py-0.5 shrink-0">
                      {inst.paymentDay}-е число
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-3.5 pt-3 border-t border-slate-800/80 text-xs font-mono">
                    <div>
                      <span className="text-slate-400 font-sans">В месяц</span>
                      <div className="text-base font-bold text-rose-400 mt-0.5">
                        {formatUah(inst.monthlyPayment)}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400 font-sans">Остаток</span>
                      <div className="text-base font-bold text-white mt-0.5">
                        {formatUah(inst.monthlyPayment * inst.remainingMonths)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Выплачено {paidMonths} из {inst.totalMonths} мес.</span>
                      <span className="font-mono text-emerald-400 font-semibold">{progress.toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onPayMonth(inst.id)}
                    disabled={inst.remainingMonths <= 0}
                    className="h-9 px-3 text-xs font-medium text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg cursor-pointer disabled:opacity-40"
                  >
                    Списать месяц
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteInstallment(inst.id)}
                    className="h-9 px-2.5 text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    Закрыть
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Verdict */}
      <div className="fm-card p-4 flex items-start gap-3 text-xs">
        <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-bold text-white">Не гасите рассрочки 0% досрочно</span>
          <p className="text-slate-400 mt-1 leading-relaxed">
            Купонный поток ({formatUah(monthlyCoupon)}/мес) покрывает текущие списания ({formatUah(totalMonthly)}/мес) на{' '}
            <strong className="text-emerald-400 font-mono">{coveragePct}%</strong>. Свободные деньги выгоднее держать в ОВДП под 0% налога.
          </p>
        </div>
      </div>

      {/* Add Modal */}
      {addModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAddModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Новая рассрочка"
        >
          <form
            onSubmit={handleAdd}
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-md w-full p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Новая покупка частями</h3>
              <button type="button" onClick={() => setAddModal(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Магазин</label>
              <input
                type="text"
                required
                placeholder="например: Rozetka"
                value={formData.merchant}
                onChange={(e) => setFormData({ ...formData, merchant: e.target.value })}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Сумма (₴)</label>
                <input
                  type="number"
                  required
                  value={formData.totalAmount}
                  onChange={(e) => setFormData({ ...formData, totalAmount: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Платёж/мес (₴)</label>
                <input
                  type="number"
                  required
                  value={formData.monthlyPayment}
                  onChange={(e) => setFormData({ ...formData, monthlyPayment: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Всего мес.</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.totalMonths}
                  onChange={(e) => setFormData({ ...formData, totalMonths: parseInt(e.target.value, 10) || 1 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Осталось</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={formData.remainingMonths}
                  onChange={(e) => setFormData({ ...formData, remainingMonths: parseInt(e.target.value, 10) || 1 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">День (1–31)</label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={formData.paymentDay}
                  onChange={(e) => setFormData({ ...formData, paymentDay: parseInt(e.target.value, 10) || 1 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModal(false)}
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
