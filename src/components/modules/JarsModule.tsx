import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  ArrowRightLeft,
  CreditCard,
  Trash2,
  X,
  Edit2,
  Check,
} from 'lucide-react';
import { Currency, Installment, MonobankJar } from '../../types';
import { formatCurrency, formatUah, fromUah, toUah } from '../../utils/finance';
import { InstallmentsModule } from './InstallmentsModule';

interface JarsModuleProps {
  jars: MonobankJar[];
  installments: Installment[];
  monthlyCoupon: number;
  creditLimit?: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  usdRate: number;
  eurRate: number;
  initialSection?: 'accounts' | 'installments';
  onUpdateJarBalance: (id: string, newBalance: number) => void;
  onUpdateJarGoal: (id: string, newGoal: number) => void;
  onDeleteJar: (id: string) => void;
  onUpdateBlackCard: (val: number) => void;
  onUpdateWhiteCard: (val: number) => void;
  onTransfer: (fromId: string, toId: string, amountInSourceCurrency: number) => void;
  onAddJar: (jar: MonobankJar) => void;
  onAddInstallment: (inst: Installment) => void;
  onDeleteInstallment: (id: string) => void;
  onPayInstallmentMonth: (id: string) => void;
}

const CURRENCY_BADGE: Record<Currency, string> = {
  UAH: 'bg-emerald-500/15 text-emerald-400',
  USD: 'bg-sky-500/15 text-sky-400',
  EUR: 'bg-indigo-500/15 text-indigo-400',
};

const CURRENCY_SYMBOL: Record<Currency, string> = {
  UAH: '₴',
  USD: '$',
  EUR: '€',
};

export const JarsModule: React.FC<JarsModuleProps> = ({
  jars,
  installments,
  monthlyCoupon,
  creditLimit = 75000,
  blackCardBalance,
  whiteCardBalance,
  usdRate,
  eurRate,
  initialSection = 'accounts',
  onUpdateJarBalance,
  onUpdateJarGoal,
  onDeleteJar,
  onUpdateBlackCard,
  onUpdateWhiteCard,
  onTransfer,
  onAddJar,
  onAddInstallment,
  onDeleteInstallment,
  onPayInstallmentMonth,
}) => {
  const [section, setSection] = useState<'accounts' | 'installments'>(initialSection);
  const [transferModal, setTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState<string>('card_black');
  const [transferTo, setTransferTo] = useState<string>('eur_buffer');
  const [transferAmount, setTransferAmount] = useState<number>(1000);

  const [addModal, setAddModal] = useState(false);
  const [newJarData, setNewJarData] = useState({
    name: '',
    currency: 'EUR' as Currency,
    balance: 0,
    goal: 0,
  });

  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState<string>('0');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!transferModal && !addModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTransferModal(false);
        setAddModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transferModal, addModal]);

  const rates = { usdRate, eurRate };
  const remainingDebt = installments.reduce((s, i) => s + i.monthlyPayment * i.remainingMonths, 0);
  const availableCredit = Math.max(0, creditLimit - remainingDebt);

  const sortedJars = useMemo(() => {
    const priority = (j: MonobankJar) => {
      if (j.currency === 'USD') return 0;
      if (j.currency === 'EUR') return 1;
      if (j.id === 'cushion') return 2;
      return 3;
    };
    return [...jars].sort((a, b) => priority(a) - priority(b));
  }, [jars]);

  const getAccountCurrency = (id: string): Currency => {
    if (id === 'card_black' || id === 'card_white') return 'UAH';
    return jars.find((j) => j.id === id)?.currency || 'UAH';
  };

  const getAccountLabel = (id: string): string => {
    if (id === 'card_black') return `Чёрная (${formatUah(blackCardBalance)})`;
    if (id === 'card_white') return `Белая (${formatUah(whiteCardBalance)})`;
    const jar = jars.find((j) => j.id === id);
    if (!jar) return id;
    return `${jar.name} (${formatCurrency(jar.balance, jar.currency)})`;
  };

  const fromCurrency = getAccountCurrency(transferFrom);
  const toCurrency = getAccountCurrency(transferTo);
  const transferPreviewTarget =
    fromCurrency === toCurrency
      ? transferAmount
      : fromUah(toUah(transferAmount, fromCurrency, rates), toCurrency, rates);

  const handleQuickAdd = (jar: MonobankJar, delta: number) => {
    onUpdateJarBalance(jar.id, Math.max(0, Math.round((jar.balance + delta) * 100) / 100));
  };

  const handleExecuteTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (transferAmount <= 0 || transferFrom === transferTo) return;
    onTransfer(transferFrom, transferTo, transferAmount);
    setTransferModal(false);
  };

  const handleCreateJar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJarData.name.trim()) return;
    const colorMap: Record<Currency, string> = {
      UAH: '#10B981',
      USD: '#38BDF8',
      EUR: '#818CF8',
    };
    const newJar: MonobankJar = {
      id: 'jar-' + Date.now(),
      name: newJarData.name.trim(),
      cluster: newJarData.currency === 'UAH' ? 'safety' : 'sweep',
      balance: Math.max(0, Number(newJarData.balance) || 0),
      goal: Math.max(0, Number(newJarData.goal) || 0),
      currency: newJarData.currency,
      color: colorMap[newJarData.currency],
    };
    onAddJar(newJar);
    setNewJarData({ name: '', currency: 'EUR', balance: 0, goal: 0 });
    setAddModal(false);
  };

  const accountIds = ['card_black', 'card_white', ...sortedJars.map((j) => j.id)];

  return (
    <div className="space-y-4">
      {/* Top Switcher & Global Account Actions */}
      <div className="fm-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSection('accounts')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'accounts' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Карты и банки
          </button>
          <button
            type="button"
            onClick={() => setSection('installments')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'installments' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Рассрочки ({installments.length})
          </button>
        </div>

        {section === 'accounts' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const defaultTarget =
                  jars.find((j) => j.currency === 'EUR')?.id ||
                  jars.find((j) => j.id === 'cushion')?.id ||
                  'card_white';
                setTransferFrom('card_black');
                setTransferTo(defaultTarget);
                setTransferModal(true);
              }}
              className="h-9 px-3 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
              <span>Перевод</span>
            </button>
            <button
              type="button"
              onClick={() => setAddModal(true)}
              className="h-9 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Счёт</span>
            </button>
          </div>
        )}
      </div>

      {section === 'installments' ? (
        <InstallmentsModule
          installments={installments}
          monthlyCoupon={monthlyCoupon}
          creditLimit={creditLimit}
          onAddInstallment={onAddInstallment}
          onDeleteInstallment={onDeleteInstallment}
          onPayMonth={onPayInstallmentMonth}
        />
      ) : (
        <>
          {/* Cards Monobank */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Black Card */}
            <div className="fm-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-emerald-400">UAH · Основная</span>
                  <h3 className="text-base font-bold text-white mt-0.5">Чёрная карта</h3>
                </div>
                <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
              </div>

              <div className="flex items-end justify-between gap-3 pt-2 border-t border-slate-800/70">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={blackCardBalance}
                    onChange={(e) => onUpdateBlackCard(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-32 h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-base font-bold font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-xs font-mono text-slate-400">₴</span>
                </div>
                <div className="text-right text-xs font-mono">
                  <span className="text-slate-500 block">Кредит. лимит</span>
                  <span className="text-emerald-400">{formatUah(availableCredit)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateBlackCard(Math.round((blackCardBalance + 1000) * 100) / 100)}
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    +1 000 ₴
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBlackCard(Math.max(0, Math.round((blackCardBalance - 500) * 100) / 100))
                    }
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    −500 ₴
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom('card_black');
                    setTransferTo('card_white');
                    setTransferModal(true);
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Перевод</span>
                </button>
              </div>
            </div>

            {/* White Card */}
            <div className="fm-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-sky-400">UAH · Дебетовая</span>
                  <h3 className="text-base font-bold text-white mt-0.5">Белая карта</h3>
                </div>
                <CreditCard className="w-4 h-4 text-sky-400 shrink-0" />
              </div>

              <div className="flex items-end justify-between gap-3 pt-2 border-t border-slate-800/70">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    value={whiteCardBalance}
                    onChange={(e) => onUpdateWhiteCard(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-32 h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-base font-bold font-mono text-white focus:outline-none focus:border-sky-500"
                  />
                  <span className="text-xs font-mono text-slate-400">₴</span>
                </div>
                <span className="text-xs text-slate-500">Выплаты и резерв</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateWhiteCard(Math.round((whiteCardBalance + 1000) * 100) / 100)}
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    +1 000 ₴
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateWhiteCard(Math.max(0, Math.round((whiteCardBalance - 500) * 100) / 100))
                    }
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    −500 ₴
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom('card_white');
                    setTransferTo('card_black');
                    setTransferModal(true);
                  }}
                  className="h-8 px-2.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                  <span>Перевод</span>
                </button>
              </div>
            </div>
          </div>

          {/* Multi-currency Accounts & Jars */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {sortedJars.map((jar) => {
              const cur = jar.currency;
              const isFx = cur === 'USD' || cur === 'EUR';
              const balanceUah = toUah(jar.balance, cur, rates);
              const hasGoal = jar.goal > 0;
              const progress = hasGoal ? Math.min(100, (jar.balance / jar.goal) * 100) : 0;
              const quickStepSmall = isFx ? 50 : 500;
              const quickStepLarge = isFx ? 100 : 1000;
              const sym = CURRENCY_SYMBOL[cur];

              return (
                <div key={jar.id} className="fm-card p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`inline-block text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${CURRENCY_BADGE[cur]}`}
                      >
                        {cur}
                      </span>
                      <h3 className="text-sm font-bold text-white mt-1 truncate">{jar.name}</h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGoalId(jar.id);
                          setGoalDraft(String(jar.goal || 0));
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                        title="Изменить цель"
                        aria-label={`Изменить цель для ${jar.name}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJar(jar.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 cursor-pointer"
                        title="Удалить счёт"
                        aria-label={`Удалить ${jar.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.01"
                          value={jar.balance}
                          onChange={(e) =>
                            onUpdateJarBalance(jar.id, Math.max(0, parseFloat(e.target.value) || 0))
                          }
                          className="w-28 h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-2.5 text-sm font-bold font-mono text-white focus:outline-none focus:border-emerald-500"
                        />
                        <span className="text-xs font-mono text-slate-400">{sym}</span>
                      </div>

                      {isFx && (
                        <span className="text-xs font-mono text-slate-400 truncate">
                          ~{formatUah(balanceUah)}
                        </span>
                      )}
                    </div>

                    {editingGoalId === jar.id ? (
                      <div className="mt-2.5 flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400">Цель:</span>
                        <input
                          type="number"
                          min="0"
                          step={isFx ? '50' : '500'}
                          value={goalDraft}
                          onChange={(e) => setGoalDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              onUpdateJarGoal(jar.id, Math.max(0, parseFloat(goalDraft) || 0));
                              setEditingGoalId(null);
                            }
                            if (e.key === 'Escape') setEditingGoalId(null);
                          }}
                          autoFocus
                          className="w-24 h-7 bg-[#0C111B] border border-emerald-500 rounded px-2 font-mono text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateJarGoal(jar.id, Math.max(0, parseFloat(goalDraft) || 0));
                            setEditingGoalId(null);
                          }}
                          className="h-7 px-2 rounded bg-emerald-600 text-white cursor-pointer"
                          aria-label="Сохранить цель"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : hasGoal ? (
                      <div className="mt-2.5 space-y-1">
                        <div className="flex justify-between text-[11px] font-mono text-slate-400">
                          <span>Цель {formatCurrency(jar.goal, cur)}</span>
                          <span className="text-emerald-400">{progress.toFixed(0)}%</span>
                        </div>
                        <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${progress}%`,
                              backgroundColor: jar.color || '#10B981',
                            }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800/70">
                    <button
                      type="button"
                      onClick={() => handleQuickAdd(jar, quickStepSmall)}
                      className="flex-1 h-8 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                    >
                      +{quickStepSmall} {sym}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAdd(jar, quickStepLarge)}
                      className="flex-1 h-8 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                    >
                      +{quickStepLarge} {sym}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferFrom('card_black');
                        setTransferTo(jar.id);
                        setTransferModal(true);
                      }}
                      className="h-8 px-2.5 text-xs text-slate-400 hover:text-emerald-400 bg-[#0C111B] border border-slate-800 rounded-lg cursor-pointer"
                      title="Перевести сюда"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Multi-currency Transfer Modal */}
      {transferModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setTransferModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Перевод между счетами"
        >
          <form
            onSubmit={handleExecuteTransfer}
            onClick={(e) => e.stopPropagation()}
            className="fm-card w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-5 shadow-2xl space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Перевод между счетами</h3>
              <button
                type="button"
                onClick={() => setTransferModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="text-slate-400 block mb-1">Откуда</span>
                <select
                  value={transferFrom}
                  onChange={(e) => setTransferFrom(e.target.value)}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white focus:outline-none focus:border-emerald-500"
                >
                  {accountIds.map((id) => (
                    <option key={id} value={id}>
                      {getAccountLabel(id)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-slate-400 block mb-1">Куда</span>
                <select
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white focus:outline-none focus:border-emerald-500"
                >
                  {accountIds.map((id) => (
                    <option key={id} value={id}>
                      {getAccountLabel(id)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-slate-400 block mb-1">
                  Сумма списания ({fromCurrency} {CURRENCY_SYMBOL[fromCurrency]})
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              {fromCurrency !== toCurrency && transferAmount > 0 && (
                <div className="fm-inset p-2.5 font-mono text-xs text-slate-300 flex items-center justify-between">
                  <span>Зачисление по курсу:</span>
                  <strong className="text-emerald-400">
                    +{formatCurrency(transferPreviewTarget, toCurrency)}
                  </strong>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferModal(false)}
                className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                disabled={transferAmount <= 0 || transferFrom === transferTo}
                className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
              >
                Перевести
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Account / Jar Modal */}
      {addModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setAddModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Добавить счёт или банку"
        >
          <form
            onSubmit={handleCreateJar}
            onClick={(e) => e.stopPropagation()}
            className="fm-card w-full sm:max-w-md rounded-t-2xl sm:rounded-xl p-5 shadow-2xl space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Новый счёт или банка</h3>
              <button
                type="button"
                onClick={() => setAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="text-slate-400 block mb-1">Название</span>
                <input
                  type="text"
                  required
                  placeholder="Например: Евро счёт, Отпуск, Подушка"
                  value={newJarData.name}
                  onChange={(e) => setNewJarData({ ...newJarData, name: e.target.value })}
                  className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <div>
                <span className="text-slate-400 block mb-1">Валюта</span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0C111B] border border-slate-800 rounded-lg">
                  {([
                    { id: 'UAH', label: 'UAH ₴' },
                    { id: 'USD', label: 'USD $' },
                    { id: 'EUR', label: 'EUR €' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewJarData({ ...newJarData, currency: opt.id })}
                      className={`h-8 rounded-md font-mono font-semibold cursor-pointer ${
                        newJarData.currency === opt.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-slate-400 block mb-1">
                    Баланс ({CURRENCY_SYMBOL[newJarData.currency]})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={newJarData.balance}
                    onChange={(e) =>
                      setNewJarData({ ...newJarData, balance: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>

                <label className="block">
                  <span className="text-slate-400 block mb-1">Цель (0 = без цели)</span>
                  <input
                    type="number"
                    step="10"
                    min="0"
                    value={newJarData.goal}
                    onChange={(e) =>
                      setNewJarData({ ...newJarData, goal: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full h-10 bg-[#0C111B] border border-slate-800 rounded-lg px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddModal(false)}
                className="h-10 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                Создать
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
