import React, { useState, useEffect } from 'react';
import {
  Shield,
  RefreshCw,
  Zap,
  Plus,
  ArrowRightLeft,
  CreditCard,
  X,
} from 'lucide-react';
import { Installment, JarCluster, MonobankJar } from '../../types';
import { formatUah, formatUsd } from '../../utils/finance';
import { InstallmentsModule } from './InstallmentsModule';

interface JarsModuleProps {
  jars: MonobankJar[];
  installments: Installment[];
  monthlyCoupon: number;
  creditLimit?: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  usdRate: number;
  initialSection?: 'accounts' | 'installments';
  onUpdateJarBalance: (id: string, newBalance: number) => void;
  onUpdateBlackCard: (val: number) => void;
  onUpdateWhiteCard: (val: number) => void;
  onTransfer: (fromId: string, toId: string, amount: number) => void;
  onAddJar: (jar: MonobankJar) => void;
  onResetRevolvingCycle: (mode: 'empty' | 'fill') => void;
  onAddInstallment: (inst: Installment) => void;
  onDeleteInstallment: (id: string) => void;
  onPayInstallmentMonth: (id: string) => void;
}

export const JarsModule: React.FC<JarsModuleProps> = ({
  jars,
  installments,
  monthlyCoupon,
  creditLimit = 75000,
  blackCardBalance,
  whiteCardBalance,
  usdRate,
  initialSection = 'accounts',
  onUpdateJarBalance,
  onUpdateBlackCard,
  onUpdateWhiteCard,
  onTransfer,
  onAddJar,
  onResetRevolvingCycle,
  onAddInstallment,
  onDeleteInstallment,
  onPayInstallmentMonth,
}) => {
  const [section, setSection] = useState<'accounts' | 'installments'>(initialSection);
  const [activeCluster, setActiveCluster] = useState<'all' | JarCluster>('all');
  const [transferModal, setTransferModal] = useState(false);
  const [transferFrom, setTransferFrom] = useState<string>('card_black');
  const [transferTo, setTransferTo] = useState<string>('card_white');
  const [transferAmount, setTransferAmount] = useState<number>(1000);

  const [addJarModal, setAddJarModal] = useState(false);
  const [newJarData, setNewJarData] = useState({
    name: '',
    cluster: 'safety' as JarCluster,
    goal: 5000,
    balance: 0,
    currency: 'UAH' as 'UAH' | 'USD',
    description: '',
  });

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!transferModal && !addJarModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTransferModal(false);
        setAddJarModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transferModal, addJarModal]);

  const remainingDebt = installments.reduce((s, i) => s + i.monthlyPayment * i.remainingMonths, 0);
  const availableCredit = Math.max(0, creditLimit - remainingDebt);

  const filteredJars =
    activeCluster === 'all' ? jars : jars.filter((j) => j.cluster === activeCluster);

  const handleQuickAdd = (jarId: string, delta: number) => {
    const jar = jars.find((j) => j.id === jarId);
    if (!jar) return;
    onUpdateJarBalance(jarId, Math.max(0, Math.round((jar.balance + delta) * 100) / 100));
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
    const newJar: MonobankJar = {
      id: 'jar-' + Date.now(),
      ...newJarData,
      color: newJarData.currency === 'USD' ? '#38BDF8' : '#10B981',
    };
    onAddJar(newJar);
    setAddJarModal(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Switcher: Accounts & Jars | Installments */}
      <div className="fm-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-0.5 bg-[#0C111B] border border-slate-800 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSection('accounts')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'accounts' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Карты и банки ({jars.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('installments')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              section === 'installments' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Рассрочки 0% ({installments.length})
          </button>
        </div>

        <span className="text-xs font-mono text-slate-400">
          На картах: <strong className="text-white">{formatUah(blackCardBalance + whiteCardBalance)}</strong>
        </span>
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
          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Black Card */}
            <div className="fm-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-emerald-400">Основная · Кредитная</span>
                  <h3 className="text-base font-bold text-white mt-0.5">Чёрная карта</h3>
                </div>
                <CreditCard className="w-5 h-5 text-emerald-400 shrink-0" />
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-end justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Личные средства</span>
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
                </div>

                <div className="text-right text-xs font-mono">
                  <span className="text-slate-400 block">Лимит {formatUah(creditLimit)}</span>
                  <span className="text-emerald-400">Доступно {formatUah(availableCredit)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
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
                    onClick={() => onUpdateBlackCard(Math.max(0, Math.round((blackCardBalance - 500) * 100) / 100))}
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    -500 ₴
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom('card_black');
                    setTransferTo('card_white');
                    setTransferModal(true);
                  }}
                  className="h-8 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Перевод</span>
                </button>
              </div>
            </div>

            {/* White Card */}
            <div className="fm-card p-4 sm:p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-sky-400">Дебетовая · 0% комиссия</span>
                  <h3 className="text-base font-bold text-white mt-0.5">Белая карта</h3>
                </div>
                <CreditCard className="w-5 h-5 text-sky-400 shrink-0" />
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-end justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-400 block mb-1">Остаток</span>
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
                </div>

                <div className="text-right text-xs font-mono text-slate-400">
                  <span>Выплаты и резерв</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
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
                    onClick={() => onUpdateWhiteCard(Math.max(0, Math.round((whiteCardBalance - 500) * 100) / 100))}
                    className="h-8 px-2.5 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                  >
                    -500 ₴
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTransferFrom('card_white');
                    setTransferTo('card_black');
                    setTransferModal(true);
                  }}
                  className="h-8 flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400" />
                  <span>Перевод</span>
                </button>
              </div>
            </div>
          </div>

          {/* Cluster Filter & Actions */}
          <div className="fm-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-0.5 bg-[#0C111B] rounded-lg border border-slate-800 overflow-x-auto">
              {([
                { id: 'all', label: `Все (${jars.length})` },
                { id: 'safety', label: 'Резерв' },
                { id: 'revolving', label: 'Спринты' },
                { id: 'sweep', label: 'Транзит' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCluster(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    activeCluster === tab.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setTransferModal(true)}
                className="h-9 flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-400" />
                <span>Перевод</span>
              </button>
              <button
                type="button"
                onClick={() => setAddJarModal(true)}
                className="h-9 flex items-center gap-1 px-3 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Банка</span>
              </button>
            </div>
          </div>

          {/* Revolving Cycle Quick Controls */}
          {(activeCluster === 'revolving' || activeCluster === 'all') && (
            <div className="fm-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <RefreshCw className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-slate-300">
                  Револьверные спринты (Бензин, Spotify, Starlink)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onResetRevolvingCycle('empty')}
                  className="h-8 px-2.5 text-xs font-medium text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                >
                  Обнулить
                </button>
                <button
                  type="button"
                  onClick={() => onResetRevolvingCycle('fill')}
                  className="h-8 px-2.5 text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                >
                  Наполнить до цели
                </button>
              </div>
            </div>
          )}

          {/* Jars Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredJars.map((jar) => {
              const isUsd = jar.currency === 'USD';
              const balanceInUah = isUsd ? jar.balance * usdRate : jar.balance;
              const progress = jar.goal > 0 ? Math.min(100, (jar.balance / jar.goal) * 100) : 100;
              const deficit = Math.max(0, jar.goal - jar.balance);

              return (
                <div key={jar.id} className="fm-card p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
                          {jar.cluster === 'safety' && <Shield className="w-3 h-3 text-emerald-400" />}
                          {jar.cluster === 'revolving' && <RefreshCw className="w-3 h-3 text-amber-400" />}
                          {jar.cluster === 'sweep' && <Zap className="w-3 h-3 text-sky-400" />}
                          <span>
                            {jar.cluster === 'safety' ? 'Резерв' : jar.cluster === 'revolving' ? 'Спринт' : 'Транзит'}
                          </span>
                        </span>
                        <h3 className="text-sm font-bold text-white mt-0.5">{jar.name}</h3>
                      </div>
                      <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${isUsd ? 'bg-sky-500/10 text-sky-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                        {jar.currency}
                      </span>
                    </div>

                    <div className="mt-2.5">
                      <div className="text-xl font-bold font-mono text-white">
                        {isUsd ? formatUsd(jar.balance) : formatUah(jar.balance)}
                      </div>
                      {isUsd && (
                        <div className="text-xs font-mono text-slate-400">
                          ≈ {formatUah(balanceInUah)}
                        </div>
                      )}
                    </div>

                    {jar.goal > 0 && (
                      <div className="mt-3 space-y-1">
                        <div className="flex justify-between text-xs font-mono text-slate-400">
                          <span>Цель {isUsd ? formatUsd(jar.goal) : formatUah(jar.goal)}</span>
                          <span className={progress >= 100 ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                            {progress.toFixed(0)}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 ${
                              progress >= 100
                                ? 'bg-emerald-400'
                                : jar.cluster === 'revolving'
                                ? 'bg-amber-400'
                                : jar.cluster === 'sweep'
                                ? 'bg-sky-400'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        {deficit > 0 && (
                          <div className="text-xs font-mono text-slate-400">
                            Дефицит {isUsd ? formatUsd(deficit) : formatUah(deficit)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(jar.id, isUsd ? 10 : 500)}
                        className="h-8 px-2 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                      >
                        +{isUsd ? '$10' : '500'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(jar.id, isUsd ? 25 : 1000)}
                        className="h-8 px-2 text-xs font-mono text-slate-300 bg-[#0C111B] hover:bg-slate-800 border border-slate-800 rounded-lg cursor-pointer"
                      >
                        +{isUsd ? '$25' : '1k'}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.01"
                        value={jar.balance}
                        onChange={(e) => onUpdateJarBalance(jar.id, Math.max(0, parseFloat(e.target.value) || 0))}
                        className="w-24 h-8 bg-[#0C111B] border border-slate-800 rounded-lg px-2 text-right font-mono text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                      />
                      <span className="text-xs text-slate-400 font-mono">
                        {isUsd ? '$' : '₴'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Transfer Modal */}
      {transferModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setTransferModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Перевод между счетами"
        >
          <form
            onSubmit={handleExecuteTransfer}
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-md w-full p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Перевод средств</h3>
              <button type="button" onClick={() => setTransferModal(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Откуда</label>
              <select
                value={transferFrom}
                onChange={(e) => setTransferFrom(e.target.value)}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
              >
                <option value="card_black">Чёрная карта ({formatUah(blackCardBalance)})</option>
                <option value="card_white">Белая карта ({formatUah(whiteCardBalance)})</option>
                {jars.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.currency === 'USD' ? formatUsd(j.balance) : formatUah(j.balance)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Куда</label>
              <select
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
              >
                <option value="card_black">Чёрная карта ({formatUah(blackCardBalance)})</option>
                <option value="card_white">Белая карта ({formatUah(whiteCardBalance)})</option>
                {jars.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Сумма (₴)</label>
              <input
                type="number"
                step="10"
                min="1"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(parseFloat(e.target.value) || 0)}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
              />
              {jars.find((j) => j.id === transferTo)?.currency === 'USD' && (
                <p className="text-xs text-sky-400 font-mono mt-1">
                  Зачислится: ~{formatUsd(transferAmount / usdRate)}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferModal(false)}
                className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
              >
                Перевести
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Jar Modal */}
      {addJarModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAddJarModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Новая банка"
        >
          <form
            onSubmit={handleCreateJar}
            onClick={(e) => e.stopPropagation()}
            className="fm-card max-w-md w-full p-5 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Новая банка</h3>
              <button type="button" onClick={() => setAddJarModal(false)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Название</label>
              <input
                type="text"
                required
                placeholder="например: Резерв"
                value={newJarData.name}
                onChange={(e) => setNewJarData({ ...newJarData, name: e.target.value })}
                className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Кластер</label>
                <select
                  value={newJarData.cluster}
                  onChange={(e) => setNewJarData({ ...newJarData, cluster: e.target.value as JarCluster })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
                >
                  <option value="safety">Резерв</option>
                  <option value="revolving">Спринт</option>
                  <option value="sweep">Транзит</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Валюта</label>
                <select
                  value={newJarData.currency}
                  onChange={(e) => setNewJarData({ ...newJarData, currency: e.target.value as 'UAH' | 'USD' })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white"
                >
                  <option value="UAH">UAH</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-slate-400 block mb-1">Цель</label>
                <input
                  type="number"
                  value={newJarData.goal}
                  onChange={(e) => setNewJarData({ ...newJarData, goal: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Старт</label>
                <input
                  type="number"
                  value={newJarData.balance}
                  onChange={(e) => setNewJarData({ ...newJarData, balance: parseFloat(e.target.value) || 0 })}
                  className="w-full h-9 bg-[#0C111B] border border-slate-800 rounded-lg px-3 text-white font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddJarModal(false)}
                className="h-9 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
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
