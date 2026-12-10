import React, { useState, useMemo } from 'react';
import {
  Plus,
  RefreshCw,
  ShieldCheck,
  CreditCard,
  PiggyBank,
  ShoppingBag,
  ChevronRight,
  EyeOff,
  Landmark,
} from 'lucide-react';
import {
  AccountItem,
  Currency,
  InstallmentItem,
  JarItem,
  PortfolioState,
} from '../types';
import {
  CURRENCY_SYMBOL,
  formatMoney,
  fromUah,
  toUah,
} from '../utils/format';
import { BottomSheet } from './BottomSheet';

interface WalletTabProps {
  state: PortfolioState;
  hasMonoToken: boolean;
  syncingMono: boolean;
  monoError: string | null;
  onSyncMono: () => Promise<void>;
  onOpenSettings: () => void;
  onOpenBondsTab: () => void;
  onSelectCurrency: (c: Currency) => void;
  onAddAccount: (acc: AccountItem) => void;
  onUpdateAccount: (acc: AccountItem) => void;
  onDeleteAccount: (id: string) => void;
  onHideMonoItem: (id: string) => void;
  onAddJar: (jar: JarItem) => void;
  onUpdateJar: (jar: JarItem) => void;
  onDeleteJar: (id: string) => void;
  onAddInstallment: (inst: InstallmentItem) => void;
  onPayInstallmentMonth: (id: string) => void;
  onDeleteInstallment: (id: string) => void;
}

const CURRENCY_BADGE: Record<Currency, string> = {
  UAH: 'bg-emerald-500/15 text-emerald-400',
  USD: 'bg-sky-500/15 text-sky-400',
  EUR: 'bg-indigo-500/15 text-indigo-400',
};

export const WalletTab: React.FC<WalletTabProps> = ({
  state,
  hasMonoToken,
  syncingMono,
  monoError,
  onSyncMono,
  onOpenSettings,
  onOpenBondsTab,
  onSelectCurrency,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onHideMonoItem,
  onAddJar,
  onUpdateJar,
  onDeleteJar,
  onAddInstallment,
  onPayInstallmentMonth,
  onDeleteInstallment,
}) => {
  const { accounts, jars, bonds, installments, rates, hiddenMonoIds, displayCurrency, privacyMode } =
    state;

  const [showEmptyItems, setShowEmptyItems] = useState(false);

  const visibleAccounts = useMemo(
    () =>
      accounts
        .filter((a) => !hiddenMonoIds.includes(a.id))
        .sort(
          (a, b) =>
            Math.abs(toUah(b.balance, b.currency, rates)) -
            Math.abs(toUah(a.balance, a.currency, rates))
        ),
    [accounts, hiddenMonoIds, rates]
  );
  const visibleJars = useMemo(
    () =>
      jars
        .filter((j) => !hiddenMonoIds.includes(j.id))
        .sort(
          (a, b) =>
            Math.abs(toUah(b.balance, b.currency, rates)) -
            Math.abs(toUah(a.balance, a.currency, rates))
        ),
    [jars, hiddenMonoIds, rates]
  );

  const emptyAccountsCount = visibleAccounts.filter((a) => Math.abs(a.balance) < 0.01).length;
  const emptyJarsCount = visibleJars.filter((j) => Math.abs(j.balance) < 0.01).length;

  const displayedAccounts = showEmptyItems
    ? visibleAccounts
    : visibleAccounts.filter((a) => Math.abs(a.balance) >= 0.01);
  const displayedJars = showEmptyItems
    ? visibleJars
    : visibleJars.filter((j) => Math.abs(j.balance) >= 0.01);

  const bondGroups = useMemo(() => {
    const groups: Array<{
      currency: Currency;
      units: number;
      invested: number;
      uahValue: number;
      weightedRate: number;
      count: number;
    }> = [];

    (['UAH', 'EUR', 'USD'] as Currency[]).forEach((cur) => {
      const items = bonds.filter((b) => (b.currency || 'UAH') === cur);
      if (items.length === 0) return;
      const invested = items.reduce((s, b) => s + b.totalInvested, 0);
      const units = items.reduce((s, b) => s + b.units, 0);
      const weightedRate =
        invested > 0
          ? items.reduce((s, b) => s + b.nominalRate * b.totalInvested, 0) / invested
          : 0;
      groups.push({
        currency: cur,
        units,
        invested,
        uahValue: toUah(invested, cur, rates),
        weightedRate,
        count: items.length,
      });
    });

    return groups;
  }, [bonds, rates]);

  // Portfolio valuation breakdown in UAH
  const totals = useMemo(() => {
    const ovdpUah = bonds.reduce(
      (s, b) => s + toUah(b.totalInvested, b.currency, rates),
      0
    );

    let cardsUah = 0;
    let fxUah = 0;
    let jarsUah = 0;

    for (const a of visibleAccounts) {
      const val = toUah(a.balance, a.currency, rates);
      if (a.currency === 'UAH') cardsUah += val;
      else fxUah += val;
    }

    for (const j of visibleJars) {
      const val = toUah(j.balance, j.currency, rates);
      if (j.currency === 'UAH') jarsUah += val;
      else fxUah += val;
    }

    const netWorthUah = ovdpUah + cardsUah + jarsUah + fxUah;
    const positiveTotal =
      Math.max(0, ovdpUah) + Math.max(0, jarsUah) + Math.max(0, fxUah) + Math.max(0, cardsUah);

    const pct = (val: number) =>
      positiveTotal > 0 ? Math.max(0, (Math.max(0, val) / positiveTotal) * 100) : 0;

    return {
      netWorthUah,
      netWorthDisplay: fromUah(netWorthUah, displayCurrency, rates),
      netWorthUsd: fromUah(netWorthUah, 'USD', rates),
      netWorthEur: fromUah(netWorthUah, 'EUR', rates),
      segments: [
        { id: 'ovdp', label: 'ОВДП', uah: ovdpUah, pct: pct(ovdpUah), color: 'bg-sky-400' },
        { id: 'jars', label: 'Банки', uah: jarsUah, pct: pct(jarsUah), color: 'bg-emerald-400' },
        { id: 'fx', label: 'Валюта', uah: fxUah, pct: pct(fxUah), color: 'bg-indigo-400' },
        { id: 'cards', label: 'Карты', uah: cardsUah, pct: pct(cardsUah), color: 'bg-amber-400' },
      ],
    };
  }, [visibleAccounts, visibleJars, bonds, rates, displayCurrency]);

  const secondaryLine = (['UAH', 'USD', 'EUR'] as Currency[])
    .filter((c) => c !== displayCurrency)
    .map((c) => formatMoney(fromUah(totals.netWorthUah, c, rates), c, privacyMode))
    .join(' · ');

  // Account bottom sheets state
  const [selectedAccount, setSelectedAccount] = useState<AccountItem | null>(null);
  const [accDraft, setAccDraft] = useState({ name: '', currency: 'UAH' as Currency, balance: '0' });
  const [addingAccount, setAddingAccount] = useState(false);

  // Jar bottom sheets state
  const [selectedJar, setSelectedJar] = useState<JarItem | null>(null);
  const [jarDraft, setJarDraft] = useState({
    name: '',
    currency: 'UAH' as Currency,
    balance: '0',
    goal: '0',
  });
  const [addingJar, setAddingJar] = useState(false);

  // Installment bottom sheets state
  const [selectedInst, setSelectedInst] = useState<InstallmentItem | null>(null);
  const [addingInst, setAddingInst] = useState(false);
  const [instDraft, setInstDraft] = useState({
    merchant: '',
    totalAmount: '6000',
    monthlyPayment: '1000',
    paymentDay: '15',
    remainingMonths: '6',
    totalMonths: '6',
  });

  const openAccountSheet = (acc: AccountItem) => {
    setSelectedAccount(acc);
    setAccDraft({
      name: acc.name,
      currency: acc.currency,
      balance: String(acc.balance),
    });
  };

  const openAddAccount = () => {
    setAddingAccount(true);
    setAccDraft({ name: '', currency: 'USD', balance: '0' });
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = parseFloat(accDraft.balance.replace(',', '.')) || 0;
    if (addingAccount) {
      if (!accDraft.name.trim()) return;
      onAddAccount({
        id: `man-acc-${Date.now()}`,
        name: accDraft.name.trim(),
        currency: accDraft.currency,
        balance: Math.round(bal * 100) / 100,
        source: 'manual',
      });
      setAddingAccount(false);
    } else if (selectedAccount && selectedAccount.source === 'manual') {
      onUpdateAccount({
        ...selectedAccount,
        name: accDraft.name.trim() || selectedAccount.name,
        currency: accDraft.currency,
        balance: Math.round(bal * 100) / 100,
        v1Migrated: false,
      });
      setSelectedAccount(null);
    }
  };

  const openJarSheet = (jar: JarItem) => {
    setSelectedJar(jar);
    setJarDraft({
      name: jar.name,
      currency: jar.currency,
      balance: String(jar.balance),
      goal: String(jar.goal || 0),
    });
  };

  const openAddJar = () => {
    setAddingJar(true);
    setJarDraft({ name: '', currency: 'UAH', balance: '0', goal: '10000' });
  };

  const handleSaveJar = (e: React.FormEvent) => {
    e.preventDefault();
    const bal = Math.max(0, parseFloat(jarDraft.balance.replace(',', '.')) || 0);
    const goal = Math.max(0, parseFloat(jarDraft.goal.replace(',', '.')) || 0);
    if (addingJar) {
      if (!jarDraft.name.trim()) return;
      onAddJar({
        id: `man-jar-${Date.now()}`,
        name: jarDraft.name.trim(),
        currency: jarDraft.currency,
        balance: Math.round(bal * 100) / 100,
        goal: Math.round(goal * 100) / 100,
        source: 'manual',
      });
      setAddingJar(false);
    } else if (selectedJar && selectedJar.source === 'manual') {
      onUpdateJar({
        ...selectedJar,
        name: jarDraft.name.trim() || selectedJar.name,
        currency: jarDraft.currency,
        balance: Math.round(bal * 100) / 100,
        goal: Math.round(goal * 100) / 100,
        v1Migrated: false,
      });
      setSelectedJar(null);
    }
  };

  const handleCreateInstallment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instDraft.merchant.trim()) return;
    const totalMonths = Math.max(1, parseInt(instDraft.totalMonths, 10) || 1);
    const remainingMonths = Math.max(0, parseInt(instDraft.remainingMonths, 10) || 0);
    onAddInstallment({
      id: `inst-${Date.now()}`,
      merchant: instDraft.merchant.trim(),
      totalAmount: Math.max(0, parseFloat(instDraft.totalAmount) || 0),
      monthlyPayment: Math.max(0, parseFloat(instDraft.monthlyPayment) || 0),
      paymentDay: Math.min(31, Math.max(1, parseInt(instDraft.paymentDay, 10) || 1)),
      remainingMonths,
      totalMonths,
    });
    setAddingInst(false);
    setInstDraft({
      merchant: '',
      totalAmount: '6000',
      monthlyPayment: '1000',
      paymentDay: '15',
      remainingMonths: '6',
      totalMonths: '6',
    });
  };

  const lastSyncStr = state.monoLastSyncAt
    ? new Date(state.monoLastSyncAt).toLocaleTimeString('ru-RU', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const monthlyInstallmentsTotal = installments.reduce((s, i) => s + i.monthlyPayment, 0);
  const remainingDebtTotal = installments.reduce(
    (s, i) => s + i.monthlyPayment * i.remainingMonths,
    0
  );

  return (
    <div className="space-y-4">
      {/* 1. Hero Net Worth Card */}
      <section className="wallet-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">Общий капитал</span>
          <div className="inline-flex p-0.5 rounded-xl bg-[#090D14] border border-slate-800/80 text-xs font-mono">
            {(['UAH', 'USD', 'EUR'] as Currency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => onSelectCurrency(cur)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  displayCurrency === cur
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {CURRENCY_SYMBOL[cur]} {cur}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-3xl sm:text-4xl font-bold font-mono text-white tracking-tight">
            {formatMoney(totals.netWorthDisplay, displayCurrency, privacyMode)}
          </div>
          <div className="text-xs sm:text-sm font-mono text-slate-400 mt-1">{secondaryLine}</div>
        </div>

        {/* Multi-segment allocation bar */}
        <div className="space-y-2 pt-1">
          <div className="h-2 w-full rounded-full bg-slate-800/90 overflow-hidden flex gap-0.5">
            {totals.segments.map((seg) =>
              seg.pct > 0.5 ? (
                <div
                  key={seg.id}
                  className={`h-full ${seg.color} transition-all duration-500`}
                  style={{ width: `${seg.pct}%` }}
                />
              ) : null
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-400">
            {totals.segments.map((seg) => (
              <span key={seg.id} className="inline-flex items-center gap-1.5 font-mono">
                <span className={`w-2 h-2 rounded-full ${seg.color}`} />
                <span className="font-sans text-slate-300">{seg.label}</span>
                <span>{seg.pct.toFixed(0)}%</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Monobank Live Connection Bar */}
      {!hasMonoToken ? (
        <section className="wallet-card p-4 bg-gradient-to-r from-emerald-950/35 to-[#111723] border-emerald-500/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-white truncate">
                Автосинхронизация Monobank
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Карты и банки подтянутся сами по Read-Only токену
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shrink-0 cursor-pointer"
          >
            Подключить
          </button>
        </section>
      ) : (
        <div className="wallet-card px-4 py-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="font-medium text-slate-200 truncate">
                Monobank{state.monoClientName ? ` · ${state.monoClientName}` : ''}
              </span>
              {lastSyncStr && <span className="text-slate-500 font-mono">{lastSyncStr}</span>}
            </div>
            <button
              type="button"
              onClick={() => void onSyncMono()}
              disabled={syncingMono}
              className="h-8 px-2.5 rounded-lg bg-[#090D14] hover:bg-slate-800 border border-slate-800 text-emerald-400 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingMono ? 'animate-spin' : ''}`} />
              <span>Обновить</span>
            </button>
          </div>
          {monoError && <div className="text-[11px] text-amber-300">{monoError}</div>}
        </div>
      )}

      {/* 3. Cards & Currency Accounts */}
      <section className="wallet-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-amber-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Карты и счета
            </h2>
          </div>
          <button
            type="button"
            onClick={openAddAccount}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Счёт</span>
          </button>
        </div>

        {displayedAccounts.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {visibleAccounts.length === 0
              ? 'Нет счетов. Подключите Monobank или добавьте наличные / внешний счёт.'
              : 'Все счета с ненулевым балансом отсутствуют.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {displayedAccounts.map((acc) => {
              const uahEquiv = toUah(acc.balance, acc.currency, rates);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => openAccountSheet(acc)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/35 active:bg-slate-800/60 transition-colors text-left cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${CURRENCY_BADGE[acc.currency]}`}
                    >
                      {CURRENCY_SYMBOL[acc.currency]}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white truncate">
                          {acc.name}
                        </span>
                        {acc.source === 'mono' && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                            mono
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        {[
                          acc.subtitle,
                          acc.creditLimit ? `лимит ${formatMoney(acc.creditLimit, 'UAH', privacyMode, true)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || acc.currency}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-right">
                    <div>
                      <div
                        className={`text-sm font-bold font-mono ${
                          acc.balance < 0 ? 'text-rose-400' : 'text-white'
                        }`}
                      >
                        {formatMoney(acc.balance, acc.currency, privacyMode)}
                      </div>
                      {acc.currency !== 'UAH' && (
                        <div className="text-[11px] font-mono text-slate-400">
                          {formatMoney(uahEquiv, 'UAH', privacyMode)}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {emptyAccountsCount > 0 && (
          <div className="px-4 py-2 border-t border-slate-800/60">
            <button
              type="button"
              onClick={() => setShowEmptyItems((v) => !v)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showEmptyItems ? 'Скрыть пустые' : `Показать пустые (${emptyAccountsCount})`}
            </button>
          </div>
        )}
      </section>

      {/* 4. Jars & Savings */}
      <section className="wallet-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Банки и накопления
            </h2>
          </div>
          <button
            type="button"
            onClick={openAddJar}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Банка</span>
          </button>
        </div>

        {displayedJars.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            {visibleJars.length === 0
              ? 'Банки появятся после подключения Monobank или добавления вручную.'
              : 'Все банки с ненулевым балансом отсутствуют.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {displayedJars.map((jar) => {
              const hasGoal = jar.goal > 0;
              const pct = hasGoal ? Math.min(100, (jar.balance / jar.goal) * 100) : 0;
              const uahEquiv = toUah(jar.balance, jar.currency, rates);

              return (
                <button
                  key={jar.id}
                  type="button"
                  onClick={() => openJarSheet(jar)}
                  className="w-full px-4 py-3 text-left hover:bg-slate-800/35 active:bg-slate-800/60 transition-colors cursor-pointer space-y-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${CURRENCY_BADGE[jar.currency]}`}
                      >
                        {jar.currency}
                      </span>
                      <span className="text-sm font-semibold text-white truncate">{jar.name}</span>
                      {jar.source === 'mono' && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                          mono
                        </span>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono text-white">
                        {formatMoney(jar.balance, jar.currency, privacyMode)}
                      </div>
                      {jar.currency !== 'UAH' && (
                        <div className="text-[11px] font-mono text-slate-400">
                          {formatMoney(uahEquiv, 'UAH', privacyMode)}
                        </div>
                      )}
                    </div>
                  </div>

                  {hasGoal && (
                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {pct.toFixed(0)}% от {formatMoney(jar.goal, jar.currency, privacyMode, true)}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {emptyJarsCount > 0 && (
          <div className="px-4 py-2 border-t border-slate-800/60">
            <button
              type="button"
              onClick={() => setShowEmptyItems((v) => !v)}
              className="text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showEmptyItems ? 'Скрыть пустые' : `Показать пустые (${emptyJarsCount})`}
            </button>
          </div>
        )}
      </section>

      {/* 5. Government Bonds (ОВДП) */}
      <section className="wallet-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-sky-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Облигации (ОВДП)
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenBondsTab}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ОВДП</span>
          </button>
        </div>

        {bondGroups.length === 0 ? (
          <div className="p-5 text-center space-y-2">
            <div className="text-xs text-slate-400">Выпусков ОВДП пока нет.</div>
            <button
              type="button"
              onClick={onOpenBondsTab}
              className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              Добавить во вкладке «ОВДП» →
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {bondGroups.map((g) => (
              <button
                key={g.currency}
                type="button"
                onClick={onOpenBondsTab}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/35 active:bg-slate-800/60 transition-colors text-left cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 ${CURRENCY_BADGE[g.currency]}`}
                  >
                    {CURRENCY_SYMBOL[g.currency]}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      ОВДП ({g.currency})
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {g.count} вып. · {g.units} шт. · {g.weightedRate.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-right">
                  <div>
                    <div className="text-sm font-bold font-mono text-white">
                      {formatMoney(g.invested, g.currency, privacyMode)}
                    </div>
                    {g.currency !== 'UAH' && (
                      <div className="text-[11px] font-mono text-slate-400">
                        {formatMoney(g.uahValue, 'UAH', privacyMode)}
                      </div>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-300" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 6. Installments (Покупка частями) */}
      <section className="wallet-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/70 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <ShoppingBag className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 truncate">
              Рассрочки 0%
            </h2>
            {installments.length > 0 && (
              <span className="text-[11px] font-mono text-slate-400">
                {formatMoney(monthlyInstallmentsTotal, 'UAH', privacyMode, true)}/м · долг{' '}
                {formatMoney(remainingDebtTotal, 'UAH', privacyMode, true)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setAddingInst(true)}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Рассрочка</span>
          </button>
        </div>

        {installments.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500">Активных рассрочек нет</div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {installments.map((inst) => (
              <button
                key={inst.id}
                type="button"
                onClick={() => setSelectedInst(inst)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/35 text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{inst.merchant}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    {inst.paymentDay}-го числа · осталось {inst.remainingMonths} из {inst.totalMonths} плат.
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono text-white">
                    {formatMoney(inst.monthlyPayment, 'UAH', privacyMode)}/м
                  </div>
                  <div className="text-[11px] font-mono text-slate-500">
                    долг {formatMoney(inst.monthlyPayment * inst.remainingMonths, 'UAH', privacyMode)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Account Edit / Details BottomSheet */}
      <BottomSheet
        open={addingAccount || selectedAccount !== null}
        onClose={() => {
          setAddingAccount(false);
          setSelectedAccount(null);
        }}
        title={
          addingAccount
            ? 'Новый счёт или наличные'
            : selectedAccount?.source === 'mono'
            ? selectedAccount.name
            : 'Изменить счёт'
        }
        subtitle={
          selectedAccount?.source === 'mono'
            ? `Синхронизируется через Monobank API${selectedAccount.subtitle ? ` (${selectedAccount.subtitle})` : ''}`
            : undefined
        }
      >
        {selectedAccount?.source === 'mono' ? (
          <div className="space-y-4 text-xs">
            <div className="wallet-inset p-3.5 space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Собственные средства</span>
                <strong className="text-white">
                  {formatMoney(selectedAccount.balance, selectedAccount.currency)}
                </strong>
              </div>
              {selectedAccount.creditLimit ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-400 font-sans">Кредитный лимит</span>
                    <span className="text-slate-300">
                      {formatMoney(selectedAccount.creditLimit, selectedAccount.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-800/80">
                    <span className="text-slate-400 font-sans">Доступно с лимитом</span>
                    <strong className="text-emerald-400">
                      {formatMoney(
                        selectedAccount.balance + selectedAccount.creditLimit,
                        selectedAccount.currency
                      )}
                    </strong>
                  </div>
                </>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                onHideMonoItem(selectedAccount.id);
                setSelectedAccount(null);
              }}
              className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Скрыть счёт из списка</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveAccount} className="space-y-3.5 text-xs">
            <label className="block">
              <span className="text-slate-400 block mb-1">Название</span>
              <input
                type="text"
                required
                placeholder="Наличные EUR, Наличные USD, Приват..."
                value={accDraft.name}
                onChange={(e) => setAccDraft({ ...accDraft, name: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 text-white focus:outline-none focus:border-emerald-500"
              />
            </label>

            <div>
              <span className="text-slate-400 block mb-1">Валюта</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090D14] border border-slate-800 rounded-xl">
                {(['UAH', 'USD', 'EUR'] as Currency[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setAccDraft({ ...accDraft, currency: cur })}
                    className={`h-9 rounded-lg font-mono font-semibold cursor-pointer ${
                      accDraft.currency === cur
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cur} {CURRENCY_SYMBOL[cur]}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-slate-400 block mb-1">
                Баланс ({CURRENCY_SYMBOL[accDraft.currency]})
              </span>
              <input
                type="number"
                step="0.01"
                value={accDraft.balance}
                onChange={(e) => setAccDraft({ ...accDraft, balance: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-base font-bold text-white focus:outline-none focus:border-emerald-500"
              />
            </label>

            <div className="flex gap-1.5">
              {(accDraft.currency === 'UAH' ? [500, 1000, -500] : [50, 100, -50]).map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => {
                    const curVal = parseFloat(accDraft.balance.replace(',', '.')) || 0;
                    setAccDraft({ ...accDraft, balance: String(Math.round((curVal + delta) * 100) / 100) });
                  }}
                  className="flex-1 h-9 rounded-xl bg-[#090D14] border border-slate-800 font-mono text-slate-300 hover:border-slate-700 cursor-pointer"
                >
                  {delta > 0 ? `+${delta}` : delta} {CURRENCY_SYMBOL[accDraft.currency]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-2">
              {selectedAccount && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAccount(selectedAccount.id);
                    setSelectedAccount(null);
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
        )}
      </BottomSheet>

      {/* Jar Edit / Details BottomSheet */}
      <BottomSheet
        open={addingJar || selectedJar !== null}
        onClose={() => {
          setAddingJar(false);
          setSelectedJar(null);
        }}
        title={
          addingJar
            ? 'Новая накопительная банка'
            : selectedJar?.source === 'mono'
            ? selectedJar.name
            : 'Изменить банку'
        }
        subtitle={
          selectedJar?.source === 'mono' ? 'Синхронизируется через Monobank API' : undefined
        }
      >
        {selectedJar?.source === 'mono' ? (
          <div className="space-y-4 text-xs">
            <div className="wallet-inset p-3.5 space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Накоплено</span>
                <strong className="text-white">
                  {formatMoney(selectedJar.balance, selectedJar.currency)}
                </strong>
              </div>
              {selectedJar.goal > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Цель</span>
                  <span className="text-emerald-400">
                    {formatMoney(selectedJar.goal, selectedJar.currency)}
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onHideMonoItem(selectedJar.id);
                setSelectedJar(null);
              }}
              className="w-full h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Скрыть банку из списка</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveJar} className="space-y-3.5 text-xs">
            <label className="block">
              <span className="text-slate-400 block mb-1">Название</span>
              <input
                type="text"
                required
                placeholder="Например: Подушка, Отпуск, Евро"
                value={jarDraft.name}
                onChange={(e) => setJarDraft({ ...jarDraft, name: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 text-white focus:outline-none focus:border-emerald-500"
              />
            </label>

            <div>
              <span className="text-slate-400 block mb-1">Валюта</span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090D14] border border-slate-800 rounded-xl">
                {(['UAH', 'USD', 'EUR'] as Currency[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setJarDraft({ ...jarDraft, currency: cur })}
                    className={`h-9 rounded-lg font-mono font-semibold cursor-pointer ${
                      jarDraft.currency === cur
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
                <span className="text-slate-400 block mb-1">
                  Баланс ({CURRENCY_SYMBOL[jarDraft.currency]})
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={jarDraft.balance}
                  onChange={(e) => setJarDraft({ ...jarDraft, balance: e.target.value })}
                  className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="block">
                <span className="text-slate-400 block mb-1">Цель (0 = без цели)</span>
                <input
                  type="number"
                  step="10"
                  min="0"
                  value={jarDraft.goal}
                  onChange={(e) => setJarDraft({ ...jarDraft, goal: e.target.value })}
                  className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 pt-2">
              {selectedJar && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteJar(selectedJar.id);
                    setSelectedJar(null);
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
        )}
      </BottomSheet>

      {/* Selected Installment BottomSheet */}
      <BottomSheet
        open={selectedInst !== null}
        onClose={() => setSelectedInst(null)}
        title={selectedInst?.merchant || ''}
        subtitle="Покупка частями (0%)"
      >
        {selectedInst && (
          <div className="space-y-4 text-xs">
            <div className="wallet-inset p-3.5 space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Ежемесячный платёж</span>
                <strong className="text-white">{formatMoney(selectedInst.monthlyPayment, 'UAH')}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Осталось платежей</span>
                <span className="text-sky-400">
                  {selectedInst.remainingMonths} / {selectedInst.totalMonths}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400 font-sans">Остаток долга</span>
                <span className="text-slate-200">
                  {formatMoney(selectedInst.monthlyPayment * selectedInst.remainingMonths, 'UAH')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteInstallment(selectedInst.id);
                  setSelectedInst(null);
                }}
                className="h-11 px-4 rounded-xl bg-rose-950/30 border border-rose-900/40 text-rose-400 font-medium cursor-pointer"
              >
                Удалить
              </button>
              <button
                type="button"
                disabled={selectedInst.remainingMonths <= 0}
                onClick={() => {
                  onPayInstallmentMonth(selectedInst.id);
                  setSelectedInst(null);
                }}
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer disabled:opacity-40"
              >
                Списать 1 платёж
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Add Installment BottomSheet */}
      <BottomSheet
        open={addingInst}
        onClose={() => setAddingInst(false)}
        title="Новая рассрочка"
      >
        <form onSubmit={handleCreateInstallment} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-slate-400 block mb-1">Магазин / покупка</span>
            <input
              type="text"
              required
              placeholder="Например: Comfy"
              value={instDraft.merchant}
              onChange={(e) => setInstDraft({ ...instDraft, merchant: e.target.value })}
              className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 text-white focus:outline-none focus:border-emerald-500"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-slate-400 block mb-1">Платёж / мес (₴)</span>
              <input
                type="number"
                step="0.01"
                required
                value={instDraft.monthlyPayment}
                onChange={(e) => setInstDraft({ ...instDraft, monthlyPayment: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">День списания</span>
              <input
                type="number"
                min="1"
                max="31"
                required
                value={instDraft.paymentDay}
                onChange={(e) => setInstDraft({ ...instDraft, paymentDay: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Осталось мес.</span>
              <input
                type="number"
                min="1"
                required
                value={instDraft.remainingMonths}
                onChange={(e) => setInstDraft({ ...instDraft, remainingMonths: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
            <label className="block">
              <span className="text-slate-400 block mb-1">Всего мес.</span>
              <input
                type="number"
                min="1"
                required
                value={instDraft.totalMonths}
                onChange={(e) => setInstDraft({ ...instDraft, totalMonths: e.target.value })}
                className="w-full h-11 bg-[#090D14] border border-slate-800 rounded-xl px-3 font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer mt-2"
          >
            Добавить рассрочку
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
