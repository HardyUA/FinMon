import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  RotateCcw,
  Check,
  DatabaseBackup,
  Globe,
  SlidersHorizontal,
  MoreHorizontal,
  X,
  RefreshCw,
  ExternalLink,
  Landmark,
  AlertCircle,
  Settings,
} from 'lucide-react';
import { MarketPulseData } from '../types';
import { formatUah, formatUsd } from '../utils/finance';
import { fetchMarketPulse } from '../services/aiService';

interface HeaderConsoleProps {
  activeTitle: string;
  blackCardBalance: number;
  onUpdateBlackCard: (val: number) => void;
  whiteCardBalance: number;
  onUpdateWhiteCard: (val: number) => void;
  usdRate: number;
  onUpdateUsdRate: (val: number) => void;
  onOpenScanModal: () => void;
  onResetToBase: () => void;
  onOpenBackupModal: (tab?: 'export' | 'import' | 'history') => void;
  onOpenSettings: () => void;
  snapshotsCount?: number;
  netWorthUah?: number;
  netWorthUsd?: number;
  marketPulseOpen: boolean;
  onToggleMarketPulse: (open: boolean) => void;
}

export const HeaderConsole: React.FC<HeaderConsoleProps> = ({
  activeTitle,
  blackCardBalance,
  onUpdateBlackCard,
  whiteCardBalance,
  onUpdateWhiteCard,
  usdRate,
  onUpdateUsdRate,
  onOpenScanModal,
  onResetToBase,
  onOpenBackupModal,
  onOpenSettings,
  snapshotsCount = 0,
  netWorthUah = 0,
  netWorthUsd = 0,
  marketPulseOpen,
  onToggleMarketPulse,
}) => {
  const [editingField, setEditingField] = useState<'black' | 'white' | 'usd' | null>(null);
  const [tempVal, setTempVal] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [pulseData, setPulseData] = useState<MarketPulseData | null>(null);
  const [pulseLoading, setPulseLoading] = useState(false);
  const [pulseError, setPulseError] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setMobileSheetOpen(false);
        if (marketPulseOpen) onToggleMarketPulse(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [marketPulseOpen, onToggleMarketPulse]);

  const loadMarketPulse = async (force = false) => {
    setPulseLoading(true);
    setPulseError(null);
    try {
      const result = await fetchMarketPulse(force);
      setPulseData(result.data);
    } catch (err: any) {
      setPulseError(err?.message || 'Не удалось получить рыночные данные.');
    } finally {
      setPulseLoading(false);
    }
  };

  useEffect(() => {
    if (marketPulseOpen && !pulseData && !pulseLoading) {
      void loadMarketPulse(false);
    }
  }, [marketPulseOpen]);

  const startEdit = (field: 'black' | 'white' | 'usd', current: number) => {
    setEditingField(field);
    setTempVal(current.toString());
  };

  const commitEdit = () => {
    const parsed = parseFloat(tempVal.replace(',', '.'));
    if (!isNaN(parsed) && parsed >= 0) {
      if (editingField === 'black') onUpdateBlackCard(parsed);
      if (editingField === 'white') onUpdateWhiteCard(parsed);
      if (editingField === 'usd' && parsed > 10) onUpdateUsdRate(parsed);
    }
    setEditingField(null);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#0B0F17]/92 backdrop-blur-md border-b border-slate-800/80">
        {/* Desktop Top Bar */}
        <div className="hidden lg:flex h-14 max-w-6xl mx-auto px-5 items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-sm font-bold text-white tracking-tight truncate">
              {activeTitle}
            </h1>
            <span className="text-slate-700">/</span>
            <div className="flex items-baseline gap-2 font-mono text-xs whitespace-nowrap">
              <span className="font-semibold text-emerald-400">{formatUah(netWorthUah)}</span>
              <span className="text-slate-400">{formatUsd(netWorthUsd)}</span>
            </div>
          </div>

          {/* Inline Quick-Edit Balances */}
          <div className="flex items-center rounded-lg bg-[#111722] border border-slate-800/90 divide-x divide-slate-800/90 text-xs">
            <div className="px-2.5 py-1.5 flex items-center gap-1.5">
              <span className="text-xs text-slate-400">Чёрная</span>
              {editingField === 'black' ? (
                <input
                  type="number"
                  step="0.01"
                  value={tempVal}
                  onChange={(e) => setTempVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  onBlur={commitEdit}
                  autoFocus
                  className="w-20 bg-slate-950 border border-emerald-500/70 rounded px-1.5 py-0.5 text-xs font-mono text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit('black', blackCardBalance)}
                  className="font-mono font-semibold text-slate-200 hover:text-emerald-400 transition-colors cursor-pointer"
                  title="Изменить баланс Чёрной карты"
                >
                  {formatUah(blackCardBalance)}
                </button>
              )}
            </div>

            <div className="px-2.5 py-1.5 flex items-center gap-1.5">
              <span className="text-xs text-slate-400">Белая</span>
              {editingField === 'white' ? (
                <input
                  type="number"
                  step="0.01"
                  value={tempVal}
                  onChange={(e) => setTempVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  onBlur={commitEdit}
                  autoFocus
                  className="w-20 bg-slate-950 border border-sky-500/70 rounded px-1.5 py-0.5 text-xs font-mono text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit('white', whiteCardBalance)}
                  className="font-mono font-semibold text-slate-200 hover:text-sky-400 transition-colors cursor-pointer"
                  title="Изменить баланс Белой карты"
                >
                  {formatUah(whiteCardBalance)}
                </button>
              )}
            </div>

            <div className="px-2.5 py-1.5 flex items-center gap-1.5">
              <span className="text-xs text-slate-400">USD</span>
              {editingField === 'usd' ? (
                <input
                  type="number"
                  step="0.05"
                  value={tempVal}
                  onChange={(e) => setTempVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingField(null);
                  }}
                  onBlur={commitEdit}
                  autoFocus
                  className="w-16 bg-slate-950 border border-emerald-500/70 rounded px-1.5 py-0.5 text-xs font-mono text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit('usd', usdRate)}
                  className="font-mono font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
                  title="Изменить курс USD/UAH"
                >
                  {usdRate.toFixed(2)} ₴
                </button>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleMarketPulse(!marketPulseOpen)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                marketPulseOpen
                  ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                  : 'bg-[#111722] border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
              title="Курс USD и ставки ОВДП"
            >
              <Globe className="w-3.5 h-3.5 text-sky-400" />
              <span>Рынок</span>
            </button>

            <button
              type="button"
              onClick={onOpenScanModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Сканер</span>
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="p-2 rounded-lg text-slate-400 hover:text-white bg-[#111722] border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
                title="Действия"
                aria-label="Действия"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 fm-card shadow-2xl py-1.5 z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800/80 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Настройки и ключ ИИ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBackupModal('export');
                    }}
                    className="w-full px-3 py-2 text-left flex items-center justify-between text-slate-200 hover:bg-slate-800/80 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <DatabaseBackup className="w-3.5 h-3.5 text-sky-400" />
                      <span>Бэкап и экспорт</span>
                    </span>
                    {snapshotsCount > 0 && (
                      <span className="font-mono text-xs text-slate-400">{snapshotsCount}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onResetToBase();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-300 hover:bg-slate-800/80 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Сбросить к базовым</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Compact Top Bar */}
        <div className="lg:hidden h-12 px-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Landmark className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white leading-tight truncate">
                {activeTitle}
              </div>
              <div className="text-[11px] font-mono text-emerald-400 leading-tight truncate">
                {formatUah(netWorthUah)} · {formatUsd(netWorthUsd)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 active:bg-slate-800 cursor-pointer"
              aria-label="Счета, настройки и курс"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenScanModal}
              className="min-h-[44px] px-3 flex items-center gap-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 active:bg-emerald-500 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Скан</span>
            </button>
          </div>
        </div>
      </header>

      {/* Market Pulse Modal */}
      {marketPulseOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => onToggleMarketPulse(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Курс и ставки"
        >
          <div
            className="w-full sm:max-w-lg fm-card rounded-t-2xl sm:rounded-xl p-4 sm:p-5 shadow-2xl pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">Курс и ставки</h3>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void loadMarketPulse(true)}
                  disabled={pulseLoading}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Обновить"
                >
                  <RefreshCw className={`w-4 h-4 ${pulseLoading ? 'animate-spin text-sky-400' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleMarketPulse(false)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-3.5 space-y-3">
              {pulseLoading && !pulseData && (
                <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
                  <span>Запрос актуального курса НБУ и Monobank...</span>
                </div>
              )}

              {pulseError && (
                <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/50 text-rose-300 text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{pulseError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMarketPulse(false);
                      onOpenSettings();
                    }}
                    className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Открыть настройки ИИ →
                  </button>
                </div>
              )}

              {pulseData && (
                <>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 fm-inset">
                      <div className="text-xs text-slate-400">USD НБУ</div>
                      <div className="text-base font-bold font-mono text-white mt-0.5">
                        {pulseData.usdRateNbu ? `${pulseData.usdRateNbu.toFixed(2)} ₴` : '—'}
                      </div>
                      {pulseData.usdRateNbu && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateUsdRate(pulseData.usdRateNbu!);
                            onToggleMarketPulse(false);
                          }}
                          className="mt-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          Применить →
                        </button>
                      )}
                    </div>

                    <div className="p-3 fm-inset">
                      <div className="text-xs text-slate-400">Monobank продажа</div>
                      <div className="text-base font-bold font-mono text-sky-400 mt-0.5">
                        {pulseData.usdRateMonoSell ? `${pulseData.usdRateMonoSell.toFixed(2)} ₴` : '—'}
                      </div>
                      {pulseData.usdRateMonoSell && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateUsdRate(pulseData.usdRateMonoSell!);
                            onToggleMarketPulse(false);
                          }}
                          className="mt-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                        >
                          Применить →
                        </button>
                      )}
                    </div>

                    <div className="p-3 fm-inset">
                      <div className="text-xs text-slate-400">ОВДП (UAH)</div>
                      <div className="text-sm font-bold font-mono text-emerald-400 mt-0.5">
                        {pulseData.ovdpYieldRange}
                      </div>
                    </div>

                    <div className="p-3 fm-inset">
                      <div className="text-xs text-slate-400">Инфляция</div>
                      <div className="text-sm font-bold font-mono text-amber-300 mt-0.5">
                        {pulseData.inflationRate !== null ? `${pulseData.inflationRate.toFixed(1)}%` : '—'}
                      </div>
                    </div>
                  </div>

                  {pulseData.summary && (
                    <p className="text-xs text-slate-300 leading-relaxed">{pulseData.summary}</p>
                  )}

                  {pulseData.sources.length > 0 && (
                    <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap gap-1.5">
                      {pulseData.sources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0C111B] border border-slate-800 text-xs text-slate-300 hover:text-sky-300 max-w-[210px] truncate"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                        </a>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Quick Balances, Settings & Utilities Bottom Sheet */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end"
          onClick={() => setMobileSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Карты и параметры"
        >
          <div
            className="w-full fm-card rounded-t-2xl px-4 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto" />

            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Карты, курс и утилиты</h3>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 active:bg-slate-800 -mr-2 cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Чёрная карта (₴)</span>
                <input
                  type="number"
                  step="0.01"
                  value={blackCardBalance}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!isNaN(v) && v >= 0) onUpdateBlackCard(v);
                  }}
                  className="w-full h-11 px-3 rounded-lg bg-[#0C111B] border border-slate-800 font-mono text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Белая карта (₴)</span>
                <input
                  type="number"
                  step="0.01"
                  value={whiteCardBalance}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!isNaN(v) && v >= 0) onUpdateWhiteCard(v);
                  }}
                  className="w-full h-11 px-3 rounded-lg bg-[#0C111B] border border-slate-800 font-mono text-sm text-white focus:outline-none focus:border-sky-500"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Курс USD / UAH (₴)</span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.05"
                    value={usdRate}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v > 10) onUpdateUsdRate(v);
                    }}
                    className="flex-1 h-11 px-3 rounded-lg bg-[#0C111B] border border-slate-800 font-mono text-sm text-sky-400 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      onToggleMarketPulse(true);
                    }}
                    className="h-11 px-3.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-4 h-4" />
                    <span>НБУ</span>
                  </button>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onOpenSettings();
                }}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-2 rounded-lg bg-[#0C111B] border border-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-emerald-400" />
                <span>ИИ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onOpenBackupModal('export');
                }}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-2 rounded-lg bg-[#0C111B] border border-slate-800 text-xs font-medium text-sky-300 cursor-pointer"
              >
                <DatabaseBackup className="w-4 h-4" />
                <span>Бэкап</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onResetToBase();
                }}
                className="min-h-[44px] flex items-center justify-center gap-1.5 px-2 rounded-lg bg-[#0C111B] border border-slate-800 text-xs font-medium text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-slate-400" />
                <span>Сброс</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="w-full h-11 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Готово</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
