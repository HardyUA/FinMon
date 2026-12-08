import React, { useState, useEffect, Suspense, lazy, useRef } from 'react';
import {
  OvdpBond,
  MonobankJar,
  Installment,
  CashFlowItem,
  FinancialMutation,
  PortfolioStrategy,
  CoreTabId,
  SubCatalogId,
} from './types';
import {
  INITIAL_BLACK_CARD_BALANCE,
  INITIAL_WHITE_CARD_BALANCE,
  INITIAL_USD_RATE,
  INITIAL_BURN_RATE,
  INITIAL_INFLATION_RATE,
  INITIAL_OVDP_BONDS,
  INITIAL_JARS,
  INITIAL_INSTALLMENTS,
  INITIAL_CASH_FLOW_EVENTS,
} from './data/initialData';

import {
  calculateCouponFlow,
  calculateWeightedAverageRate,
  getNearestBondCoupon,
} from './utils/finance';

import { HeaderConsole } from './components/HeaderConsole';
import { DesktopSidebar, getNavItemById } from './components/DesktopSidebar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OverviewModule } from './components/modules/OverviewModule';
import { UndoToast, UndoActionInfo } from './components/UndoToast';
import { FinmonBackupData, SnapshotTrigger } from './types/backup';
import { saveRecoverySnapshot, getStoredRecoverySnapshots } from './utils/backupManager';
import {
  cloudLoadPortfolio,
  cloudSavePortfolio,
  initTelegramWebApp,
  triggerHaptic,
} from './services/telegram';
import { hydrateAiSettingsFromCloud } from './services/aiService';

const OvdpModule = lazy(() =>
  import('./components/modules/OvdpModule').then((m) => ({ default: m.OvdpModule }))
);
const JarsModule = lazy(() =>
  import('./components/modules/JarsModule').then((m) => ({ default: m.JarsModule }))
);
const AdvisorModule = lazy(() =>
  import('./components/modules/AdvisorModule').then((m) => ({ default: m.AdvisorModule }))
);
const ScreenshotScanModal = lazy(() =>
  import('./components/ScreenshotScanModal').then((m) => ({ default: m.ScreenshotScanModal }))
);
const DataBackupRestoreModal = lazy(() =>
  import('./components/DataBackupRestoreModal').then((m) => ({ default: m.DataBackupRestoreModal }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

function readJsonStorage<T>(key: string, fallback: T, isValid?: (v: unknown) => boolean): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (isValid && !isValid(parsed)) return fallback;
    return parsed as T;
  } catch {
    return fallback;
  }
}

function readNumberStorage(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const num = parseFloat(raw);
    return Number.isFinite(num) ? num : fallback;
  } catch {
    return fallback;
  }
}

function normalizeCoreTab(raw: string | null): CoreTabId {
  if (raw === 'ovdp' || raw === 'jars' || raw === 'advisor' || raw === 'overview') return raw;
  return 'overview';
}

export default function App() {
  const [blackCardBalance, setBlackCardBalance] = useState<number>(() =>
    readNumberStorage('finmon_blackCard', INITIAL_BLACK_CARD_BALANCE)
  );
  const [whiteCardBalance, setWhiteCardBalance] = useState<number>(() =>
    readNumberStorage('finmon_whiteCard', INITIAL_WHITE_CARD_BALANCE)
  );
  const [usdRate, setUsdRate] = useState<number>(() =>
    readNumberStorage('finmon_usdRate', INITIAL_USD_RATE)
  );
  const [burnRate, setBurnRate] = useState<number>(() =>
    readNumberStorage('finmon_burnRate', INITIAL_BURN_RATE)
  );
  const [inflationRate, setInflationRate] = useState<number>(() =>
    readNumberStorage('finmon_inflationRate', INITIAL_INFLATION_RATE)
  );
  const [creditLimit, setCreditLimit] = useState<number>(() =>
    readNumberStorage('finmon_creditLimit', 75000)
  );

  const [bonds, setBonds] = useState<OvdpBond[]>(() =>
    readJsonStorage('finmon_bonds', INITIAL_OVDP_BONDS, Array.isArray)
  );
  const [jars, setJars] = useState<MonobankJar[]>(() =>
    readJsonStorage('finmon_jars', INITIAL_JARS, Array.isArray)
  );
  const [installments, setInstallments] = useState<Installment[]>(() =>
    readJsonStorage('finmon_installments', INITIAL_INSTALLMENTS, Array.isArray)
  );
  const [events, setEvents] = useState<CashFlowItem[]>(() =>
    readJsonStorage('finmon_events', INITIAL_CASH_FLOW_EVENTS, Array.isArray)
  );

  const [portfolioStrategy, setPortfolioStrategy] = useState<PortfolioStrategy>(() => {
    const saved = localStorage.getItem('finmon_strategy');
    return saved === 'growth' || saved === 'safety' ? saved : 'balanced';
  });
  const [bonusAmount, setBonusAmount] = useState<number>(() =>
    readNumberStorage('finmon_bonus_amount', 45000)
  );

  const [activeTab, setActiveTab] = useState<CoreTabId>(() =>
    normalizeCoreTab(localStorage.getItem('finmon_activeTab'))
  );
  const [ovdpSection, setOvdpSection] = useState<'bonds' | 'cashflow'>('bonds');
  const [jarsSection, setJarsSection] = useState<'accounts' | 'installments'>('accounts');
  const [advisorSection, setAdvisorSection] = useState<'consilium' | 'simulator'>('consilium');

  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupModalTab, setBackupModalTab] = useState<'export' | 'import' | 'history'>('export');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [marketPulseOpen, setMarketPulseOpen] = useState(false);
  const [undoActionInfo, setUndoActionInfo] = useState<UndoActionInfo | null>(null);
  const [lastUndoSnapshot, setLastUndoSnapshot] = useState<FinmonBackupData | null>(null);
  const [recoverySnapshotsCount, setRecoverySnapshotsCount] = useState<number>(
    () => getStoredRecoverySnapshots().length
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('finmon_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const cloudHydratedRef = useRef(false);

  const refreshRecoverySnapshotsCount = () => {
    setRecoverySnapshotsCount(getStoredRecoverySnapshots().length);
  };

  // Initialize Telegram Mini App & hydrate from Telegram CloudStorage if newer
  useEffect(() => {
    initTelegramWebApp();
    void (async () => {
      await hydrateAiSettingsFromCloud();
      const cloud = await cloudLoadPortfolio();
      if (cloud?.jsonStr) {
        try {
          const parsed = JSON.parse(cloud.jsonStr) as FinmonBackupData;
          const localUpdatedAt = readNumberStorage('finmon_updated_at', 0);
          if (cloud.updatedAt > localUpdatedAt && Array.isArray(parsed.bonds) && Array.isArray(parsed.jars)) {
            setBlackCardBalance(Number(parsed.blackCardBalance) || 0);
            setWhiteCardBalance(Number(parsed.whiteCardBalance) || 0);
            setUsdRate(Number(parsed.usdRate) || INITIAL_USD_RATE);
            setBurnRate(Number(parsed.burnRate) || INITIAL_BURN_RATE);
            setInflationRate(Number(parsed.inflationRate) || INITIAL_INFLATION_RATE);
            if (parsed.creditLimit) setCreditLimit(Number(parsed.creditLimit));
            setPortfolioStrategy(parsed.portfolioStrategy || 'balanced');
            setBonusAmount(Number(parsed.bonusAmount) || 45000);
            setBonds(parsed.bonds);
            setJars(parsed.jars);
            setInstallments(Array.isArray(parsed.installments) ? parsed.installments : []);
            if (Array.isArray(parsed.events)) setEvents(parsed.events);
            localStorage.setItem('finmon_updated_at', String(cloud.updatedAt));
          }
        } catch {
          // ignore invalid cloud payload
        }
      }
      cloudHydratedRef.current = true;
    })();
  }, []);

  // Single debounced persistence to localStorage + Telegram CloudStorage
  useEffect(() => {
    const localTimer = window.setTimeout(() => {
      try {
        localStorage.setItem('finmon_blackCard', blackCardBalance.toString());
        localStorage.setItem('finmon_whiteCard', whiteCardBalance.toString());
        localStorage.setItem('finmon_usdRate', usdRate.toString());
        localStorage.setItem('finmon_burnRate', burnRate.toString());
        localStorage.setItem('finmon_inflationRate', inflationRate.toString());
        localStorage.setItem('finmon_creditLimit', creditLimit.toString());
        localStorage.setItem('finmon_strategy', portfolioStrategy);
        localStorage.setItem('finmon_bonus_amount', bonusAmount.toString());
        localStorage.setItem('finmon_activeTab', activeTab);
        localStorage.setItem('finmon_bonds', JSON.stringify(bonds));
        localStorage.setItem('finmon_jars', JSON.stringify(jars));
        localStorage.setItem('finmon_installments', JSON.stringify(installments));
        localStorage.setItem('finmon_events', JSON.stringify(events));
        localStorage.setItem('finmon_updated_at', String(Date.now()));
      } catch {
        // ignore quota errors
      }
    }, 250);

    const cloudTimer = window.setTimeout(() => {
      if (!cloudHydratedRef.current) return;
      const payload: FinmonBackupData = {
        blackCardBalance,
        whiteCardBalance,
        usdRate,
        burnRate,
        inflationRate,
        creditLimit,
        portfolioStrategy,
        bonusAmount,
        bonds,
        jars,
        installments,
        events,
      };
      void cloudSavePortfolio(JSON.stringify(payload), Date.now());
    }, 800);

    return () => {
      window.clearTimeout(localTimer);
      window.clearTimeout(cloudTimer);
    };
  }, [
    blackCardBalance,
    whiteCardBalance,
    usdRate,
    burnRate,
    inflationRate,
    creditLimit,
    portfolioStrategy,
    bonusAmount,
    activeTab,
    bonds,
    jars,
    installments,
    events,
  ]);

  // Derived Financial Computations
  const totalOvdpInvested = bonds.reduce((sum, b) => sum + b.totalInvested, 0);
  const totalOvdpUnits = bonds.reduce((sum, b) => sum + b.units, 0);
  const weightedOvdpRate = calculateWeightedAverageRate(bonds);
  const couponFlow = calculateCouponFlow(bonds);

  const cushionJar = jars.find((j) => j.id === 'cushion');
  const cushionBalance = cushionJar ? cushionJar.balance : 0;
  const cushionGoal = cushionJar ? cushionJar.goal : 50000;

  const usdJar = jars.find((j) => j.id === 'usd_buffer' || j.currency === 'USD');
  const usdBalance = usdJar ? usdJar.balance : 0;

  const capitalTransitJar = jars.find((j) => j.id === 'capital_transit');
  const capitalTransitBalance = capitalTransitJar ? capitalTransitJar.balance : 0;

  const leisureJar = jars.find((j) => j.id === 'leisure');
  const leisureBalance = leisureJar ? leisureJar.balance : 0;

  const totalJarsUah = jars.reduce(
    (sum, j) => sum + (j.currency === 'USD' ? j.balance * usdRate : j.balance),
    0
  );
  const otherJarsBalance = Math.max(0, totalJarsUah - cushionBalance - usdBalance * usdRate);

  const totalCardsCash = blackCardBalance + whiteCardBalance;
  const netWorthUah = totalOvdpInvested + totalJarsUah + totalCardsCash;
  const netWorthUsd = usdRate > 0 ? netWorthUah / usdRate : 0;

  const totalLiquidityReserve = cushionBalance + totalCardsCash;
  const exactRunwayMonths = burnRate > 0 ? totalLiquidityReserve / burnRate : 0;
  const runwayMonths = Math.floor(exactRunwayMonths);
  const runwayDays = Math.round((exactRunwayMonths - runwayMonths) * 30);

  const monthlyInstallments = installments.reduce((sum, i) => sum + i.monthlyPayment, 0);
  const freeCashForLots = blackCardBalance + capitalTransitBalance;

  const getCurrentBackupData = (): FinmonBackupData => ({
    blackCardBalance,
    whiteCardBalance,
    usdRate,
    burnRate,
    inflationRate,
    creditLimit,
    portfolioStrategy,
    bonusAmount,
    bonds,
    jars,
    installments,
    events,
  });

  // Periodic background safety snapshot (every 25 minutes)
  useEffect(() => {
    const timer = window.setInterval(() => {
      saveRecoverySnapshot(
        `Авто-снимок от ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
        'auto_interval',
        getCurrentBackupData(),
        { netWorthUah, netWorthUsd }
      );
      refreshRecoverySnapshotsCount();
    }, 25 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [blackCardBalance, whiteCardBalance, usdRate, bonds, jars, installments]);

  const handleRestoreData = (restored: FinmonBackupData, sourceTitle: string) => {
    const prevData = getCurrentBackupData();
    saveRecoverySnapshot(`Перед откатом: ${sourceTitle}`, 'before_mutation', prevData, {
      netWorthUah,
      netWorthUsd,
    });

    setBlackCardBalance(restored.blackCardBalance);
    setWhiteCardBalance(restored.whiteCardBalance);
    setUsdRate(restored.usdRate);
    setBurnRate(restored.burnRate);
    setInflationRate(restored.inflationRate);
    if (restored.creditLimit) setCreditLimit(restored.creditLimit);
    setPortfolioStrategy(restored.portfolioStrategy);
    setBonusAmount(restored.bonusAmount);
    setBonds(restored.bonds);
    setJars(restored.jars);
    setInstallments(restored.installments);
    if (restored.events) setEvents(restored.events);
    if (restored.monthlySnapshots) {
      localStorage.setItem('finmon_monthly_networth_snapshots', JSON.stringify(restored.monthlySnapshots));
    }
    refreshRecoverySnapshotsCount();
    triggerHaptic('success');

    setUndoActionInfo({
      id: `undo-restore-${Date.now()}`,
      message: `Восстановлено: ${sourceTitle}`,
      subMessage: 'Можно отменить в любой момент.',
      onUndo: () => handleRestoreData(prevData, 'Откат'),
      onOpenHistory: () => {
        setBackupModalTab('history');
        setBackupModalOpen(true);
      },
      durationMs: 12000,
    });
  };

  const recordUndoableAction = (
    message: string,
    subMessage: string,
    trigger: SnapshotTrigger,
    prevData: FinmonBackupData
  ) => {
    setLastUndoSnapshot(JSON.parse(JSON.stringify(prevData)));
    saveRecoverySnapshot(message, trigger, prevData, { netWorthUah, netWorthUsd });
    refreshRecoverySnapshotsCount();
    triggerHaptic('success');

    setUndoActionInfo({
      id: `undo-${Date.now()}`,
      message,
      subMessage,
      onUndo: () => {
        setBlackCardBalance(prevData.blackCardBalance);
        setWhiteCardBalance(prevData.whiteCardBalance);
        setUsdRate(prevData.usdRate);
        setBurnRate(prevData.burnRate);
        setInflationRate(prevData.inflationRate);
        if (prevData.creditLimit) setCreditLimit(prevData.creditLimit);
        setPortfolioStrategy(prevData.portfolioStrategy);
        setBonusAmount(prevData.bonusAmount);
        setBonds(prevData.bonds);
        setJars(prevData.jars);
        setInstallments(prevData.installments);
        setEvents(prevData.events);
      },
      onOpenHistory: () => {
        setBackupModalTab('history');
        setBackupModalOpen(true);
      },
      durationMs: 12000,
    });
  };

  const handleNavigateTo = (target: SubCatalogId) => {
    if (target === 'overview' || target === 'analytics') {
      setActiveTab('overview');
    } else if (target === 'ovdp') {
      setOvdpSection('bonds');
      setActiveTab('ovdp');
    } else if (target === 'cashflow') {
      setOvdpSection('cashflow');
      setActiveTab('ovdp');
    } else if (target === 'jars') {
      setJarsSection('accounts');
      setActiveTab('jars');
    } else if (target === 'installments') {
      setJarsSection('installments');
      setActiveTab('jars');
    } else if (target === 'advisor') {
      setAdvisorSection('consilium');
      setActiveTab('advisor');
    } else if (target === 'simulator' || target === 'milestones' || target === 'runway') {
      setAdvisorSection('simulator');
      setActiveTab('advisor');
    }
  };

  const handleDeleteBond = (id: string) => {
    const target = bonds.find((b) => b.id === id);
    const prevData = getCurrentBackupData();
    setBonds((prev) => prev.filter((b) => b.id !== id));
    recordUndoableAction(
      `Удалён выпуск ${target?.code || id}`,
      'Облигация убрана из портфеля.',
      'before_delete',
      prevData
    );
  };

  const handleDeleteInstallment = (id: string) => {
    const target = installments.find((i) => i.id === id);
    const prevData = getCurrentBackupData();
    setInstallments((prev) => prev.filter((i) => i.id !== id));
    recordUndoableAction(
      `Закрыта рассрочка ${target?.merchant || id}`,
      'Платежи убраны из календаря.',
      'before_delete',
      prevData
    );
  };

  const handleResetToBase = () => {
    const prevData = getCurrentBackupData();
    setBlackCardBalance(INITIAL_BLACK_CARD_BALANCE);
    setWhiteCardBalance(INITIAL_WHITE_CARD_BALANCE);
    setUsdRate(INITIAL_USD_RATE);
    setBurnRate(INITIAL_BURN_RATE);
    setInflationRate(INITIAL_INFLATION_RATE);
    setCreditLimit(75000);
    setBonds(INITIAL_OVDP_BONDS);
    setJars(INITIAL_JARS);
    setInstallments(INITIAL_INSTALLMENTS);
    setEvents(INITIAL_CASH_FLOW_EVENTS);

    recordUndoableAction(
      'Портфель сброшен к базовым данным',
      'Предыдущее состояние сохранено.',
      'before_reset',
      prevData
    );
  };

  const addOvdpLotsToPortfolio = (lots: number, lotPrice: number, code = '239081') => {
    const totalCost = lots * lotPrice;
    setBonds((prev) => {
      const idx = prev.findIndex((b) => b.code === code) >= 0 ? prev.findIndex((b) => b.code === code) : 0;
      return prev.map((b, i) => {
        if (i !== idx) return b;
        const newUnits = b.units + lots;
        const newNominal = b.nominalValue + lots * 1000;
        const newCoupon = (newNominal * (b.nominalRate / 100)) / (12 / b.couponFrequencyMonths);
        return {
          ...b,
          units: newUnits,
          totalInvested: Math.round((b.totalInvested + totalCost) * 100) / 100,
          nominalValue: newNominal,
          couponPayment: Math.round(newCoupon * 100) / 100,
        };
      });
    });
  };

  const handleApplyCouponSplit = (toUsd: boolean) => {
    const nearest = getNearestBondCoupon(bonds);
    if (!nearest || nearest.couponPayment <= 0) return;
    const prevData = getCurrentBackupData();
    const lotPrice = 1050;
    const wholeLotsCost = Math.floor(nearest.couponPayment / lotPrice) * lotPrice;
    const remainderUah = Math.round((nearest.couponPayment - wholeLotsCost) * 100) / 100;
    const remainderUsd = usdRate > 0 ? remainderUah / usdRate : 0;

    setJars((prev) =>
      prev.map((j) => {
        if (j.id === 'capital_transit') {
          return { ...j, balance: Math.round((j.balance + wholeLotsCost) * 100) / 100 };
        }
        if (toUsd && (j.id === 'usd_buffer' || j.currency === 'USD')) {
          return { ...j, balance: Math.round((j.balance + remainderUsd) * 100) / 100 };
        }
        if (!toUsd && j.id === 'cushion') {
          return { ...j, balance: Math.round((j.balance + remainderUah) * 100) / 100 };
        }
        return j;
      })
    );

    recordUndoableAction(
      `Разнесён купон ОВДП ${nearest.code}`,
      `${wholeLotsCost.toLocaleString('uk-UA')} ₴ в транзит, остаток в ${toUsd ? 'USD' : 'Подушку'}.`,
      'before_mutation',
      prevData
    );
  };

  const handleQuickBuyLots = (lots: number, lotPrice: number) => {
    if (lots <= 0) return;
    const prevData = getCurrentBackupData();
    const totalCost = lots * lotPrice;
    const fromCard = Math.min(blackCardBalance, totalCost);
    const fromTransit = Math.max(0, totalCost - fromCard);

    setBlackCardBalance(Math.round((blackCardBalance - fromCard) * 100) / 100);
    if (fromTransit > 0) {
      setJars((prev) =>
        prev.map((j) =>
          j.id === 'capital_transit'
            ? { ...j, balance: Math.max(0, Math.round((j.balance - fromTransit) * 100) / 100) }
            : j
        )
      );
    }
    addOvdpLotsToPortfolio(lots, lotPrice);
    recordUndoableAction(`Куплено ${lots} шт. ОВДП`, 'Списано с карты и транзита.', 'before_mutation', prevData);
  };

  const handleFundCushion = (amountUah: number) => {
    if (amountUah <= 0) return;
    const toDeduct = Math.min(blackCardBalance, amountUah);
    if (toDeduct <= 0) return;
    const prevData = getCurrentBackupData();
    setBlackCardBalance((prev) => Math.max(0, Math.round((prev - toDeduct) * 100) / 100));
    setJars((prev) =>
      prev.map((j) => (j.id === 'cushion' ? { ...j, balance: Math.round((j.balance + toDeduct) * 100) / 100 } : j))
    );
    recordUndoableAction(`Подушка пополнена на ${toDeduct.toFixed(0)} ₴`, 'Перевод с Чёрной карты.', 'before_mutation', prevData);
  };

  const handleBalancedSplit = (ovdpLots: number, cushionAmount: number) => {
    const prevData = getCurrentBackupData();
    const lotPrice = 1050;
    const lotsCost = Math.max(0, ovdpLots) * lotPrice;
    const cardForLots = Math.min(blackCardBalance, lotsCost);
    const transitForLots = Math.max(0, lotsCost - cardForLots);
    const remainingCard = Math.max(0, blackCardBalance - cardForLots);
    const actualCushionAdd = Math.max(0, Math.min(remainingCard, cushionAmount));

    setBlackCardBalance(Math.round((remainingCard - actualCushionAdd) * 100) / 100);
    setJars((prev) =>
      prev.map((j) => {
        if (j.id === 'capital_transit' && transitForLots > 0) {
          return { ...j, balance: Math.max(0, Math.round((j.balance - transitForLots) * 100) / 100) };
        }
        if (j.id === 'cushion' && actualCushionAdd > 0) {
          return { ...j, balance: Math.round((j.balance + actualCushionAdd) * 100) / 100 };
        }
        return j;
      })
    );
    if (ovdpLots > 0) {
      addOvdpLotsToPortfolio(ovdpLots, lotPrice);
    }
    recordUndoableAction('Сбалансированный сплит выполнен', `ОВДП: ${ovdpLots} шт., Подушка: +${actualCushionAdd.toFixed(0)} ₴`, 'before_mutation', prevData);
  };

  const handleUpdateJarBalance = (id: string, newBalance: number) => {
    setJars((prev) => prev.map((j) => (j.id === id ? { ...j, balance: newBalance } : j)));
  };

  const handleTransfer = (fromId: string, toId: string, amountUah: number) => {
    if (amountUah <= 0 || fromId === toId) return;
    if (fromId === 'card_black' && blackCardBalance < amountUah) return;
    if (fromId === 'card_white' && whiteCardBalance < amountUah) return;

    const prevData = getCurrentBackupData();
    if (fromId === 'card_black') {
      setBlackCardBalance((prev) => Math.round((prev - amountUah) * 100) / 100);
    } else if (fromId === 'card_white') {
      setWhiteCardBalance((prev) => Math.round((prev - amountUah) * 100) / 100);
    }

    if (toId === 'card_black') {
      setBlackCardBalance((prev) => Math.round((prev + amountUah) * 100) / 100);
    } else if (toId === 'card_white') {
      setWhiteCardBalance((prev) => Math.round((prev + amountUah) * 100) / 100);
    }

    setJars((prev) =>
      prev.map((j) => {
        let next = j.balance;
        if (j.id === fromId) {
          const cost = j.currency === 'USD' && usdRate > 0 ? amountUah / usdRate : amountUah;
          next = Math.max(0, next - cost);
        }
        if (j.id === toId) {
          const add = j.currency === 'USD' && usdRate > 0 ? amountUah / usdRate : amountUah;
          next = next + add;
        }
        return { ...j, balance: Math.round(next * 100) / 100 };
      })
    );

    recordUndoableAction(`Перевод ${amountUah.toLocaleString('uk-UA')} ₴`, 'Балансы счетов обновлены.', 'before_mutation', prevData);
  };

  const handleResetRevolvingCycle = (mode: 'empty' | 'fill') => {
    const prevData = getCurrentBackupData();
    setJars((prev) =>
      prev.map((j) => (j.cluster === 'revolving' ? { ...j, balance: mode === 'empty' ? 0 : j.goal } : j))
    );
    recordUndoableAction(
      mode === 'empty' ? 'Револьверные банки обнулены' : 'Револьверные банки наполнены',
      'Цикл спринта обновлён.',
      'before_mutation',
      prevData
    );
  };

  const handleApplyBase26k = () => {
    const prevData = getCurrentBackupData();
    const usdAdded = usdRate > 0 ? 3000 / usdRate : 0;
    setBlackCardBalance((prev) => Math.round((prev + 6000) * 100) / 100);
    setJars((prev) =>
      prev.map((j) => {
        if (j.id === 'leisure') return { ...j, balance: j.balance + 4000 };
        if (j.id === 'health') return { ...j, balance: j.balance + 3000 };
        if (j.id === 'cushion') return { ...j, balance: j.balance + 5000 };
        if (j.id === 'usd_buffer' || j.currency === 'USD') {
          return { ...j, balance: Math.round((j.balance + usdAdded) * 100) / 100 };
        }
        return j;
      })
    );
    recordUndoableAction('База 26 000 ₴ распределена', 'Средства зачислены на карты и в банки.', 'before_mutation', prevData);
  };

  const handleApplyExtractedData = (extracted: any) => {
    if (!extracted) return;
    const prevData = getCurrentBackupData();

    if (extracted.cardBalance !== null && extracted.cardBalance !== undefined && !isNaN(Number(extracted.cardBalance))) {
      setBlackCardBalance(Number(extracted.cardBalance));
    }
    if (extracted.whiteCardBalance !== null && extracted.whiteCardBalance !== undefined && !isNaN(Number(extracted.whiteCardBalance))) {
      setWhiteCardBalance(Number(extracted.whiteCardBalance));
    }
    if (Array.isArray(extracted.jars) && extracted.jars.length > 0) {
      setJars((prev) =>
        prev.map((j) => {
          const match = extracted.jars.find((ej: any) => {
            const ejName = String(ej.name || '').toLowerCase();
            const jName = j.name.toLowerCase();
            return (
              ej.id === j.id ||
              (ej.currency === 'USD' && j.currency === 'USD') ||
              (ejName && (ejName.includes(jName) || jName.includes(ejName)))
            );
          });
          if (match && match.balance !== undefined && match.balance !== null && !isNaN(Number(match.balance))) {
            return { ...j, balance: Number(match.balance) };
          }
          return j;
        })
      );
    }
    if (Array.isArray(extracted.ovdp) && extracted.ovdp.length > 0) {
      setBonds((prev) =>
        prev.map((b) => {
          const match = extracted.ovdp.find(
            (eo: any) => String(eo.code || '').includes(b.code) || b.code.includes(String(eo.code || ''))
          );
          if (match && match.totalInvested !== undefined && !isNaN(Number(match.totalInvested))) {
            const updatedUnits = match.units && Number(match.units) > 0 ? Math.round(Number(match.units)) : b.units;
            const updatedRate = match.rate && Number(match.rate) > 0 ? Number(match.rate) : b.nominalRate;
            const updatedNominal = updatedUnits * 1000;
            const updatedCoupon =
              Math.round(((updatedNominal * (updatedRate / 100)) / (12 / b.couponFrequencyMonths)) * 100) / 100;
            return {
              ...b,
              units: updatedUnits,
              totalInvested: Number(match.totalInvested),
              nominalValue: updatedNominal,
              nominalRate: updatedRate,
              couponPayment: updatedCoupon,
            };
          }
          return b;
        })
      );
    }

    recordUndoableAction('Данные скриншотов применены', 'Балансы и портфель обновлены.', 'before_mutation', prevData);
  };

  const handleApplyMutations = (mutations: FinancialMutation[]) => {
    if (!mutations || mutations.length === 0) return;
    const prevData = getCurrentBackupData();

    let nextBlackCard = blackCardBalance;
    let nextWhiteCard = whiteCardBalance;
    let nextJars = jars.map((j) => ({ ...j }));
    let nextBonds = bonds.map((b) => ({ ...b }));
    let nextInstallments = installments.map((i) => ({ ...i }));

    const matchJar = (j: MonobankJar, targetRaw: string) => {
      const t = targetRaw.toLowerCase();
      const jId = j.id.toLowerCase();
      const jName = j.name.toLowerCase();
      return (
        jId === t ||
        jName.includes(t) ||
        (t.includes('подушк') && jId === 'cushion') ||
        ((t.includes('usd') || t.includes('доллар')) && j.currency === 'USD') ||
        (t.includes('техник') && jId === 'tech') ||
        (t.includes('здоров') && jId === 'health') ||
        ((t.includes('сраклинк') || t.includes('starlink')) && jId === 'sracklink') ||
        (t.includes('spotify') && jId === 'spotify') ||
        (t.includes('досуг') && jId === 'leisure') ||
        (t.includes('бензин') && jId === 'gas')
      );
    };

    mutations.forEach((mut) => {
      if (mut.type === 'JAR_UPDATE') {
        const targetId = mut.target || '';
        nextJars = nextJars.map((j) => {
          if (!matchJar(j, targetId)) return j;
          let val = j.balance;
          if (mut.action === 'add') val += mut.amount;
          else if (mut.action === 'subtract') val = Math.max(0, val - mut.amount);
          else if (mut.action === 'set') val = mut.amount;
          return { ...j, balance: Math.round(val * 100) / 100 };
        });
      } else if (mut.type === 'CARD_UPDATE') {
        const targetLower = (mut.target || '').toLowerCase();
        const isWhite = targetLower.includes('white') || targetLower.includes('бел');
        const applyOp = (cur: number) => {
          let v = cur;
          if (mut.action === 'add') v += mut.amount;
          else if (mut.action === 'subtract') v = Math.max(0, v - mut.amount);
          else if (mut.action === 'set') v = mut.amount;
          return Math.round(v * 100) / 100;
        };
        if (isWhite) nextWhiteCard = applyOp(nextWhiteCard);
        else nextBlackCard = applyOp(nextBlackCard);
      } else if (mut.type === 'TRANSFER') {
        const fromTarget = (mut.from || 'blackCard').toLowerCase();
        const toTarget = (mut.to || 'cushion').toLowerCase();
        const amtUah = mut.amount;

        if (fromTarget.includes('white') || fromTarget.includes('бел')) {
          nextWhiteCard = Math.max(0, Math.round((nextWhiteCard - amtUah) * 100) / 100);
        } else if (fromTarget.includes('card') || fromTarget.includes('карт')) {
          nextBlackCard = Math.max(0, Math.round((nextBlackCard - amtUah) * 100) / 100);
        } else {
          nextJars = nextJars.map((j) => {
            if (!matchJar(j, fromTarget)) return j;
            const deduct = j.currency === 'USD' && usdRate > 0 ? amtUah / usdRate : amtUah;
            return { ...j, balance: Math.max(0, Math.round((j.balance - deduct) * 100) / 100) };
          });
        }

        if (toTarget.includes('white') || toTarget.includes('бел')) {
          nextWhiteCard = Math.round((nextWhiteCard + amtUah) * 100) / 100;
        } else if (toTarget.includes('card') || toTarget.includes('карт')) {
          nextBlackCard = Math.round((nextBlackCard + amtUah) * 100) / 100;
        } else {
          nextJars = nextJars.map((j) => {
            if (!matchJar(j, toTarget)) return j;
            const addVal = j.currency === 'USD' && usdRate > 0 ? amtUah / usdRate : amtUah;
            return { ...j, balance: Math.round((j.balance + addVal) * 100) / 100 };
          });
        }
      } else if (mut.type === 'BUY_OVDP') {
        const units = mut.units || Math.max(1, Math.floor(mut.amount / (mut.pricePerUnit || 1050)));
        const pricePerUnit = mut.pricePerUnit || 1050;
        const totalCost = units * pricePerUnit;

        if (mut.deductCash) {
          const fromCard = Math.min(nextBlackCard, totalCost);
          const fromTransit = Math.max(0, totalCost - fromCard);
          nextBlackCard = Math.round((nextBlackCard - fromCard) * 100) / 100;
          if (fromTransit > 0) {
            nextJars = nextJars.map((j) =>
              j.id === 'capital_transit'
                ? { ...j, balance: Math.max(0, Math.round((j.balance - fromTransit) * 100) / 100) }
                : j
            );
          }
        }

        const idx = nextBonds.findIndex((b) => b.code === mut.code || b.code === '239081');
        const targetIdx = idx >= 0 ? idx : 0;
        if (nextBonds[targetIdx]) {
          const b = nextBonds[targetIdx];
          const newUnits = b.units + units;
          const newNominal = b.nominalValue + units * 1000;
          const newCoupon = (newNominal * (b.nominalRate / 100)) / (12 / b.couponFrequencyMonths);
          nextBonds[targetIdx] = {
            ...b,
            units: newUnits,
            totalInvested: Math.round((b.totalInvested + totalCost) * 100) / 100,
            nominalValue: newNominal,
            couponPayment: Math.round(newCoupon * 100) / 100,
          };
        }
      } else if (mut.type === 'INSTALLMENT_UPDATE' && mut.action === 'pay_month') {
        const merchantTarget = (mut.target || '').toLowerCase();
        nextInstallments = nextInstallments.map((inst) =>
          inst.merchant.toLowerCase().includes(merchantTarget) || !merchantTarget
            ? { ...inst, remainingMonths: Math.max(0, inst.remainingMonths - 1) }
            : inst
        );
      }
    });

    setBlackCardBalance(nextBlackCard);
    setWhiteCardBalance(nextWhiteCard);
    setJars(nextJars);
    setBonds(nextBonds);
    setInstallments(nextInstallments);

    recordUndoableAction(
      `Выполнено операций: ${mutations.length}`,
      mutations.map((m) => m.description).join('; '),
      'before_mutation',
      prevData
    );
  };

  const handleUndoLastMutation = () => {
    if (!lastUndoSnapshot) return;
    setBlackCardBalance(lastUndoSnapshot.blackCardBalance);
    setWhiteCardBalance(lastUndoSnapshot.whiteCardBalance);
    setJars(lastUndoSnapshot.jars);
    setBonds(lastUndoSnapshot.bonds);
    setInstallments(lastUndoSnapshot.installments);
    setLastUndoSnapshot(null);
    setUndoActionInfo(null);
  };

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('finmon_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const activeNavMeta = getNavItemById(activeTab);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex selection:bg-emerald-500/30 selection:text-emerald-200">
      <DesktopSidebar
        activeTab={activeTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        onSelectTab={handleNavigateTo}
        onOpenBackupModal={(tab) => {
          setBackupModalTab(tab || 'export');
          setBackupModalOpen(true);
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
        snapshotsCount={recoverySnapshotsCount}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <HeaderConsole
          activeTitle={activeNavMeta.label}
          blackCardBalance={blackCardBalance}
          onUpdateBlackCard={setBlackCardBalance}
          whiteCardBalance={whiteCardBalance}
          onUpdateWhiteCard={setWhiteCardBalance}
          usdRate={usdRate}
          onUpdateUsdRate={setUsdRate}
          onOpenScanModal={() => setScanModalOpen(true)}
          onResetToBase={handleResetToBase}
          onOpenBackupModal={(tab) => {
            setBackupModalTab(tab || 'export');
            setBackupModalOpen(true);
          }}
          onOpenSettings={() => setSettingsModalOpen(true)}
          snapshotsCount={recoverySnapshotsCount}
          netWorthUah={netWorthUah}
          netWorthUsd={netWorthUsd}
          marketPulseOpen={marketPulseOpen}
          onToggleMarketPulse={setMarketPulseOpen}
        />

        <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-5 py-4 pb-24 lg:pb-6">
          {activeTab === 'overview' && (
            <OverviewModule
              netWorthUah={netWorthUah}
              netWorthUsd={netWorthUsd}
              totalOvdpInvested={totalOvdpInvested}
              totalOvdpUnits={totalOvdpUnits}
              weightedOvdpRate={weightedOvdpRate}
              inflationRate={inflationRate}
              annualCoupon={couponFlow.annual}
              monthlyCoupon={couponFlow.monthly}
              runwayMonths={runwayMonths}
              runwayDays={runwayDays}
              burnRate={burnRate}
              onUpdateBurnRate={setBurnRate}
              freeCashForLots={freeCashForLots}
              usdRate={usdRate}
              blackCardBalance={blackCardBalance}
              whiteCardBalance={whiteCardBalance}
              cushionBalance={cushionBalance}
              usdBalance={usdBalance}
              capitalTransitBalance={capitalTransitBalance}
              otherJarsBalance={otherJarsBalance}
              jars={jars}
              bonds={bonds}
              monthlyInstallments={monthlyInstallments}
              strategy={portfolioStrategy}
              onUpdateStrategy={setPortfolioStrategy}
              onApplyCouponSplit={handleApplyCouponSplit}
              onQuickBuyLots={handleQuickBuyLots}
              onFundCushion={handleFundCushion}
              onApplyBalancedSplit={handleBalancedSplit}
              onNavigateToTab={handleNavigateTo}
              onOpenBackupModal={(tab) => {
                setBackupModalTab(tab || 'export');
                setBackupModalOpen(true);
              }}
            />
          )}

          {activeTab === 'ovdp' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <OvdpModule
                bonds={bonds}
                events={events}
                inflationRate={inflationRate}
                initialSection={ovdpSection}
                onUpdateInflation={setInflationRate}
                onAddBond={(bond) => setBonds((prev) => [...prev, bond])}
                onUpdateBond={(bond) => setBonds((prev) => prev.map((b) => (b.id === bond.id ? bond : b)))}
                onDeleteBond={handleDeleteBond}
              />
            </Suspense>
          )}

          {activeTab === 'jars' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <JarsModule
                jars={jars}
                installments={installments}
                monthlyCoupon={couponFlow.monthly}
                creditLimit={creditLimit}
                blackCardBalance={blackCardBalance}
                whiteCardBalance={whiteCardBalance}
                usdRate={usdRate}
                initialSection={jarsSection}
                onUpdateJarBalance={handleUpdateJarBalance}
                onUpdateBlackCard={setBlackCardBalance}
                onUpdateWhiteCard={setWhiteCardBalance}
                onTransfer={handleTransfer}
                onAddJar={(jar) => setJars((prev) => [...prev, jar])}
                onResetRevolvingCycle={handleResetRevolvingCycle}
                onAddInstallment={(inst) => setInstallments((prev) => [...prev, inst])}
                onDeleteInstallment={handleDeleteInstallment}
                onPayInstallmentMonth={(id) =>
                  setInstallments((prev) =>
                    prev.map((i) =>
                      i.id === id ? { ...i, remainingMonths: Math.max(0, i.remainingMonths - 1) } : i
                    )
                  )
                }
              />
            </Suspense>
          )}

          {activeTab === 'advisor' && (
            <Suspense fallback={<div className="fm-card h-72 animate-pulse" />}>
              <AdvisorModule
                netWorthUah={netWorthUah}
                netWorthUsd={netWorthUsd}
                ovdpCount={totalOvdpUnits}
                ovdpTotalInvested={totalOvdpInvested}
                ovdpAnnualCoupon={couponFlow.annual}
                ovdpMonthlyCoupon={couponFlow.monthly}
                cushionBalance={cushionBalance}
                cushionGoal={cushionGoal}
                usdBalance={usdBalance}
                usdRate={usdRate}
                blackCardBalance={blackCardBalance}
                whiteCardBalance={whiteCardBalance}
                jars={jars}
                activeInstallmentsMonthly={monthlyInstallments}
                freeCashForLots={freeCashForLots}
                burnRate={burnRate}
                weightedOvdpRate={weightedOvdpRate}
                defaultInflation={inflationRate}
                strategy={portfolioStrategy}
                initialSection={advisorSection}
                onUpdateStrategy={setPortfolioStrategy}
                bonusAmount={bonusAmount}
                onUpdateBonusAmount={setBonusAmount}
                onNavigateToTab={handleNavigateTo}
                onApplyMutations={handleApplyMutations}
                onApplyBase26k={handleApplyBase26k}
                onUndoLastMutation={handleUndoLastMutation}
                onOpenSettings={() => setSettingsModalOpen(true)}
                canUndo={!!lastUndoSnapshot}
              />
            </Suspense>
          )}
        </main>
      </div>

      <MobileBottomNav activeTab={activeTab} onSelectTab={handleNavigateTo} />

      {scanModalOpen && (
        <Suspense fallback={null}>
          <ScreenshotScanModal
            isOpen={scanModalOpen}
            onClose={() => setScanModalOpen(false)}
            onApplyExtractedData={handleApplyExtractedData}
            onOpenSettings={() => setSettingsModalOpen(true)}
            currentContext={{
              cushionBalance,
              usdBalance,
              blackCardBalance,
              whiteCardBalance,
              leisureBalance,
            }}
          />
        </Suspense>
      )}

      {backupModalOpen && (
        <Suspense fallback={null}>
          <DataBackupRestoreModal
            isOpen={backupModalOpen}
            onClose={() => {
              setBackupModalOpen(false);
              refreshRecoverySnapshotsCount();
            }}
            currentData={getCurrentBackupData()}
            netWorthUah={netWorthUah}
            netWorthUsd={netWorthUsd}
            cushionBalance={cushionBalance}
            onRestoreData={handleRestoreData}
            initialTab={backupModalTab}
          />
        </Suspense>
      )}

      {settingsModalOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            isOpen={settingsModalOpen}
            onClose={() => setSettingsModalOpen(false)}
            burnRate={burnRate}
            onUpdateBurnRate={setBurnRate}
            creditLimit={creditLimit}
            onUpdateCreditLimit={setCreditLimit}
            onSyncTelegramCloud={() => cloudSavePortfolio(JSON.stringify(getCurrentBackupData()), Date.now())}
          />
        </Suspense>
      )}

      <UndoToast actionInfo={undoActionInfo} onDismiss={() => setUndoActionInfo(null)} />
    </div>
  );
}
