import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  RotateCcw,
  DatabaseBackup,
  MoreHorizontal,
  RefreshCw,
  Landmark,
  Settings,
} from 'lucide-react';

interface HeaderConsoleProps {
  activeTitle: string;
  usdRate: number;
  eurRate: number;
  onUpdateUsdRate: (val: number) => void;
  onUpdateEurRate: (val: number) => void;
  onRefreshRates: () => Promise<boolean>;
  onOpenScanModal: () => void;
  onResetToBase: () => void;
  onOpenBackupModal: (tab?: 'export' | 'import' | 'history') => void;
  onOpenSettings: () => void;
  snapshotsCount?: number;
}

export const HeaderConsole: React.FC<HeaderConsoleProps> = ({
  activeTitle,
  usdRate,
  eurRate,
  onUpdateUsdRate,
  onUpdateEurRate,
  onRefreshRates,
  onOpenScanModal,
  onResetToBase,
  onOpenBackupModal,
  onOpenSettings,
  snapshotsCount = 0,
}) => {
  const [editingRate, setEditingRate] = useState<'usd' | 'eur' | null>(null);
  const [tempRate, setTempRate] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);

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
        setEditingRate(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const startEdit = (field: 'usd' | 'eur', current: number) => {
    setEditingRate(field);
    setTempRate(current.toFixed(2));
  };

  const commitEdit = () => {
    const parsed = parseFloat(tempRate.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 10) {
      if (editingRate === 'usd') onUpdateUsdRate(Math.round(parsed * 100) / 100);
      if (editingRate === 'eur') onUpdateEurRate(Math.round(parsed * 100) / 100);
    }
    setEditingRate(null);
  };

  const handleRefresh = async () => {
    if (refreshingRates) return;
    setRefreshingRates(true);
    try {
      const ok = await onRefreshRates();
      if (ok) {
        setJustRefreshed(true);
        window.setTimeout(() => setJustRefreshed(false), 1800);
      }
    } finally {
      setRefreshingRates(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0B0F17]/92 backdrop-blur-md border-b border-slate-800/80">
      <div className="h-14 max-w-5xl mx-auto px-3 sm:px-5 flex items-center justify-between gap-2.5">
        {/* Left: Active Screen Title */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="lg:hidden w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Landmark className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
            {activeTitle}
          </h1>
        </div>

        {/* Right: Compact Live Rate Capsule + Scanner + More Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* USD / EUR Monobank Rate Capsule */}
          <div className="flex items-center rounded-lg bg-[#111722] border border-slate-800/90 divide-x divide-slate-800/90 text-xs font-mono">
            <div className="px-2 sm:px-2.5 py-1.5 flex items-center gap-1">
              <span className="text-slate-400">$</span>
              {editingRate === 'usd' ? (
                <input
                  type="number"
                  step="0.05"
                  value={tempRate}
                  onChange={(e) => setTempRate(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingRate(null);
                  }}
                  onBlur={commitEdit}
                  autoFocus
                  className="w-14 bg-slate-950 border border-sky-500/70 rounded px-1 py-0.5 text-xs text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit('usd', usdRate)}
                  className={`font-semibold transition-colors cursor-pointer ${
                    justRefreshed ? 'text-emerald-400' : 'text-sky-400 hover:text-sky-300'
                  }`}
                  title="Изменить курс USD/UAH"
                >
                  {usdRate.toFixed(2)}
                </button>
              )}
            </div>

            <div className="px-2 sm:px-2.5 py-1.5 flex items-center gap-1">
              <span className="text-slate-400">€</span>
              {editingRate === 'eur' ? (
                <input
                  type="number"
                  step="0.05"
                  value={tempRate}
                  onChange={(e) => setTempRate(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditingRate(null);
                  }}
                  onBlur={commitEdit}
                  autoFocus
                  className="w-14 bg-slate-950 border border-indigo-500/70 rounded px-1 py-0.5 text-xs text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => startEdit('eur', eurRate)}
                  className={`font-semibold transition-colors cursor-pointer ${
                    justRefreshed ? 'text-emerald-400' : 'text-indigo-400 hover:text-indigo-300'
                  }`}
                  title="Изменить курс EUR/UAH"
                >
                  {eurRate.toFixed(2)}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshingRates}
              className="px-2 py-1.5 flex items-center justify-center text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
              title="Обновить курс Monobank"
              aria-label="Обновить курс Monobank"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshingRates ? 'animate-spin text-emerald-400' : justRefreshed ? 'text-emerald-400' : ''
                }`}
              />
            </button>
          </div>

          {/* Scanner Button */}
          <button
            type="button"
            onClick={onOpenScanModal}
            className="h-9 sm:h-8 px-2.5 sm:px-3 flex items-center gap-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
            title="Сканер скриншотов Monobank"
            aria-label="Сканер скриншотов"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Сканер</span>
          </button>

          {/* Overflow Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-white bg-[#111722] border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
              title="Меню"
              aria-label="Меню действий"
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
                  className="w-full px-3 py-2.5 text-left flex items-center gap-2 text-slate-200 hover:bg-slate-800/80 cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Настройки и ИИ</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenBackupModal('export');
                  }}
                  className="w-full px-3 py-2.5 text-left flex items-center justify-between text-slate-200 hover:bg-slate-800/80 cursor-pointer"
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
                  className="w-full px-3 py-2.5 text-left flex items-center gap-2 text-slate-300 hover:bg-slate-800/80 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                  <span>Сбросить к базовым</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
