import React, { useState, useMemo } from 'react';
import { Calendar, ChevronRight, Landmark, Minus, Plus } from 'lucide-react';
import { BondItem, Currency, PortfolioState } from '../types';
import {
  buildCouponTimeline,
  CURRENCY_SYMBOL,
  formatMoney,
  toUah,
} from '../utils/format';
import { BottomSheet } from './BottomSheet';

interface BondsTabProps {
  state: PortfolioState;
  onAddBond: (bond: BondItem) => void;
  onUpdateBond: (bond: BondItem) => void;
  onDeleteBond: (id: string) => void;
}

export const BondsTab: React.FC<BondsTabProps> = ({
  state,
  onAddBond,
  onUpdateBond,
  onDeleteBond,
}) => {
  const { bonds, rates, privacyMode } = state;

  const stats = useMemo(() => {
    let totalInvestedUah = 0;
    let totalUnits = 0;
    let weightedSum = 0;
    let annualCouponUah = 0;
    const byCurrency: Record<Currency, number> = { UAH: 0, EUR: 0, USD: 0 };

    for (const b of bonds) {
      const cur = b.currency || 'UAH';
      const invUah = toUah(b.totalInvested, cur, rates);
      totalInvestedUah += invUah;
      totalUnits += b.units;
      weightedSum += b.nominalRate * invUah;
      byCurrency[cur] += b.totalInvested;
      const mul = 12 / (b.couponFrequencyMonths || 6);
      annualCouponUah += toUah(b.couponPayment * mul, cur, rates);
    }

    return {
      totalInvestedUah,
      totalUnits,
      avgRate: totalInvestedUah > 0 ? weightedSum / totalInvestedUah : 0,
      annualCouponUah,
      monthlyCouponUah: annualCouponUah / 12,
      byCurrency,
    };
  }, [bonds, rates]);

  const timeline = useMemo(() => buildCouponTimeline(bonds, 12), [bonds]);

  const [selectedBond, setSelectedBond] = useState<BondItem | null>(null);
  const [addingBond, setAddingBond] = useState(false);
  const [draft, setDraft] = useState({
    code: '',
    name: '',
    currency: 'UAH' as Currency,
    units: '10',
    totalInvested: '10500',
    nominalRate: '16.5',
    couponPayment: '825',
    nextPaymentDate: '',
    maturityDate: '',
  });

  const openAdd = () => {
    setDraft({
      code: '239' + Math.floor(100 + Math.random() * 900),
      name: 'Військові ОВДП',
      currency: 'UAH',
      units: '10',
      totalInvested: '10500',
      nominalRate: '16.5',
      couponPayment: '825',
      nextPaymentDate: new Date().toISOString().slice(0, 10),
      maturityDate: '2029-10-15',
    });
    setAddingBond(true);
  };

  const openEdit = (bond: BondItem) => {
    setSelectedBond(bond);
    setDraft({
      code: bond.code,
      name: bond.name,
      currency: bond.currency,
      units: String(bond.units),
      totalInvested: String(bond.totalInvested),
      nominalRate: String(bond.nominalRate),
      couponPayment: String(bond.couponPayment),
      nextPaymentDate: bond.nextPaymentDate,
      maturityDate: bond.maturityDate,
    });
  };

  const handleStepUnits = (delta: number) => {
    const curUnits = Math.max(1, parseInt(draft.units, 10) || 1);
    const nextUnits = Math.max(1, curUnits + delta);
    const curInv = parseFloat(draft.totalInvested) || curUnits * 1050;
    const curCoupon = parseFloat(draft.couponPayment) || 0;

    const unitInv = curInv / curUnits;
    const unitCoupon = curCoupon / curUnits;

    setDraft({
      ...draft,
      units: String(nextUnits),
      totalInvested: String(Math.round(unitInv * nextUnits * 100) / 100),
      couponPayment: String(Math.round(unitCoupon * nextUnits * 100) / 100),
    });
  };

  const handleSelectDraftCurrency = (cur: Currency) => {
    if (!addingBond) {
      setDraft({ ...draft, currency: cur });
      return;
    }
    if (cur === 'EUR') {
      setDraft({
        ...draft,
        currency: 'EUR',
        units: '1',
        totalInvested: '1000',
        nominalRate: '3.2',
        couponPayment: '16',
      });
    } else if (cur === 'USD') {
      setDraft({
        ...draft,
        currency: 'USD',
        units: '1',
        totalInvested: '1000',
        nominalRate: '4.2',
        couponPayment: '21',
      });
    } else {
      setDraft({
        ...draft,
        currency: 'UAH',
        units: '10',
        totalInvested: '10500',
        nominalRate: '16.5',
        couponPayment: '825',
      });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parseDec = (s: string) => parseFloat(s.replace(',', '.')) || 0;
    const safeUnits = Math.max(1, parseInt(draft.units, 10) || 1);
    const payload = {
      code: draft.code.trim() || '000000',
      name: draft.name.trim() || `ОВДП ${draft.code}`,
      currency: draft.currency,
      units: safeUnits,
      totalInvested: Math.max(0, parseDec(draft.totalInvested)),
      nominalRate: Math.max(0, parseDec(draft.nominalRate)),
      couponPayment: Math.max(0, parseDec(draft.couponPayment)),
      couponFrequencyMonths: selectedBond?.couponFrequencyMonths || 6,
      nextPaymentDate: draft.nextPaymentDate.trim(),
      maturityDate: draft.maturityDate.trim(),
    };

    if (addingBond) {
      onAddBond({
        id: `bond-${payload.code}-${Date.now()}`,
        ...payload,
      });
      setAddingBond(false);
    } else if (selectedBond) {
      onUpdateBond({
        ...selectedBond,
        ...payload,
      });
      setSelectedBond(null);
    }
  };

  const formatDaysLabel = (days: number) => {
    if (days < 0) return `проср. ${Math.abs(days)} дн.`;
    if (days === 0) return 'сегодня';
    if (days === 1) return 'завтра';
    return `через ${days} дн.`;
  };

  return (
    <div className="space-y-4">
      {/* 1. OVDP Summary Hero */}
      <section className="wallet-card p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-slate-400">Портфель ОВДП (экв. ₴)</span>
            <div className="text-2xl sm:text-3xl font-bold font-mono text-white mt-0.5">
              {formatMoney(stats.totalInvestedUah, 'UAH', privacyMode)}
            </div>
            {(stats.byCurrency.EUR > 0 || stats.byCurrency.USD > 0) && (
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                {(['UAH', 'EUR', 'USD'] as Currency[])
                  .filter((c) => stats.byCurrency[c] > 0)
                  .map((c) => formatMoney(stats.byCurrency[c], c, privacyMode))
                  .join(' · ')}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={openAdd}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ОВДП</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-800/70 grid grid-cols-3 gap-2 text-xs">
          <div>
            <span className="text-slate-400 block">Бумаг</span>
            <strong className="font-mono text-white text-sm">{stats.totalUnits} шт.</strong>
          </div>
          <div>
            <span className="text-slate-400 block">Средняя ставка</span>
            <strong className="font-mono text-sky-400 text-sm">
              {stats.avgRate.toFixed(1)}%
            </strong>
          </div>
          <div>
            <span className="text-slate-400 block">Купоны</span>
            <strong className="font-mono text-emerald-400 text-sm">
              +{formatMoney(stats.monthlyCouponUah, 'UAH', privacyMode, true)}/м
            </strong>
          </div>
        </div>
      </section>

      {/* 2. Upcoming 12-Month Payment Timeline */}
      {timeline.length > 0 && (
        <section className="wallet-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Ближайшие выплаты (12 мес.)
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">{timeline.length} соб.</span>
          </div>

          <div className="divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
            {timeline.map((ev) => (
              <div
                key={ev.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-white">{ev.date}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        ev.daysFromNow < 0
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {formatDaysLabel(ev.daysFromNow)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    ОВДП {ev.code} · {ev.kind === 'maturity' ? 'Погашение номинала' : 'Купон 0%'}
                  </div>
                </div>

                <span
                  className={`font-mono font-bold text-sm shrink-0 ${
                    ev.kind === 'maturity' ? 'text-sky-400' : 'text-emerald-400'
                  }`}
                >
                  +{formatMoney(ev.amount, ev.currency, privacyMode)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Bond Holdings List */}
      <section className="wallet-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center gap-2">
          <Landmark className="w-4 h-4 text-emerald-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Выпуски в портфеле ({bonds.length})
          </h2>
        </div>

        {bonds.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <div className="text-xs text-slate-400">
              Выпусков ОВДП пока нет. Добавьте ваши облигации из Monobank.
            </div>
            <button
              type="button"
              onClick={openAdd}
              className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
            >
              Добавить ОВДП
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {bonds.map((bond) => (
              <button
                key={bond.id}
                type="button"
                onClick={() => openEdit(bond)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/35 active:bg-slate-800/60 transition-colors text-left cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold font-mono text-white">ОВДП {bond.code}</span>
                    {bond.currency !== 'UAH' && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold">
                        {bond.currency}
                      </span>
                    )}
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-semibold">
                      {bond.nominalRate}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5 truncate">
                    {bond.units} шт.
                    {bond.couponPayment > 0
                      ? ` · купон +${formatMoney(bond.couponPayment, bond.currency, privacyMode)}${
                          bond.nextPaymentDate ? ` (${bond.nextPaymentDate})` : ''
                        }`
                      : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-right">
                  <div>
                    <div className="text-sm font-bold font-mono text-white">
                      {formatMoney(bond.totalInvested, bond.currency, privacyMode)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {bond.currency !== 'UAH'
                        ? formatMoney(toUah(bond.totalInvested, bond.currency, rates), 'UAH', privacyMode)
                        : bond.maturityDate
                        ? `до ${bond.maturityDate}`
                        : ''}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bond Add / Edit + Quick Stepper BottomSheet */}
      <BottomSheet
        open={addingBond || selectedBond !== null}
        onClose={() => {
          setAddingBond(false);
          setSelectedBond(null);
        }}
        title={addingBond ? 'Добавить выпуск ОВДП' : `ОВДП ${selectedBond?.code || ''}`}
        subtitle={addingBond ? 'Доход 0% налога' : 'Изменение количества или параметров'}
      >
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          {/* Quick +/- Lot Stepper */}
          <div className="wallet-inset p-3 flex items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-white">Количество бумаг</div>
              <div className="text-[11px] text-slate-400">Автопересчёт суммы и купона</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleStepUnits(-1)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
                aria-label="Минус 1 лот"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-12 text-center font-mono text-sm font-bold text-white">
                {draft.units}
              </span>
              <button
                type="button"
                onClick={() => handleStepUnits(1)}
                className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
                aria-label="Плюс 1 лот"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <span className="text-slate-400 block mb-1">Валюта</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090D14] border border-slate-800 rounded-xl">
              {(['UAH', 'USD', 'EUR'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => handleSelectDraftCurrency(cur)}
                  className={`h-8 rounded-lg font-mono font-semibold cursor-pointer ${
                    draft.currency === cur
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {cur} {CURRENCY_SYMBOL[cur]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-400 block mb-1">Код (6 цифр)</span>
              <input
                type="text"
                required
                value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Ставка (%)</span>
              <input
                type="number"
                step="0.01"
                required
                value={draft.nominalRate}
                onChange={(e) => setDraft({ ...draft, nominalRate: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-400 block mb-1">
                Вложено ({CURRENCY_SYMBOL[draft.currency]})
              </span>
              <input
                type="number"
                step="0.01"
                required
                value={draft.totalInvested}
                onChange={(e) => setDraft({ ...draft, totalInvested: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">
                Купон за 6м ({CURRENCY_SYMBOL[draft.currency]})
              </span>
              <input
                type="number"
                step="0.01"
                value={draft.couponPayment}
                onChange={(e) => setDraft({ ...draft, couponPayment: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-400 block mb-1">Ближайший купон</span>
              <input
                type="date"
                value={draft.nextPaymentDate}
                onChange={(e) => setDraft({ ...draft, nextPaymentDate: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Погашение</span>
              <input
                type="date"
                value={draft.maturityDate}
                onChange={(e) => setDraft({ ...draft, maturityDate: e.target.value })}
                className="w-full h-10 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            {selectedBond && (
              <button
                type="button"
                onClick={() => {
                  onDeleteBond(selectedBond.id);
                  setSelectedBond(null);
                }}
                className="h-11 px-4 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-400 font-medium cursor-pointer"
              >
                Удалить
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
            >
              Сохранить
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
