import React, { Suspense, lazy } from 'react';
import { KpiCardsGrid } from '../KpiCardsGrid';
import { CapitalBreakdownCard } from '../CapitalBreakdownCard';
import { AiAdviceWidget } from '../AiAdviceWidget';
import { TopRadarWidgets } from '../TopRadarWidgets';
import { MonobankJar, OvdpBond, PortfolioStrategy, SubCatalogId } from '../../types';

const AnalyticsModule = lazy(() =>
  import('./AnalyticsModule').then((m) => ({ default: m.AnalyticsModule }))
);

interface OverviewModuleProps {
  netWorthUah: number;
  netWorthUsd: number;
  totalOvdpInvested: number;
  totalOvdpUnits: number;
  weightedOvdpRate: number;
  inflationRate: number;
  annualCoupon: number;
  monthlyCoupon: number;
  runwayMonths: number;
  runwayDays: number;
  burnRate: number;
  onUpdateBurnRate?: (val: number) => void;
  freeCashForLots: number;
  usdRate: number;
  blackCardBalance: number;
  whiteCardBalance: number;
  cushionBalance: number;
  usdBalance: number;
  capitalTransitBalance: number;
  otherJarsBalance: number;
  jars?: MonobankJar[];
  bonds: OvdpBond[];
  monthlyInstallments: number;
  strategy?: PortfolioStrategy;
  onUpdateStrategy?: (s: PortfolioStrategy) => void;
  onApplyCouponSplit: (toUsd: boolean) => void;
  onQuickBuyLots: (lots: number, lotPrice: number) => void;
  onFundCushion?: (amount: number) => void;
  onApplyBalancedSplit?: (ovdpLots: number, cushionAmount: number) => void;
  onNavigateToTab: (tab: SubCatalogId) => void;
  onOpenBackupModal?: (tab?: 'export' | 'import' | 'history') => void;
}

export const OverviewModule: React.FC<OverviewModuleProps> = ({
  netWorthUah,
  netWorthUsd,
  totalOvdpInvested,
  totalOvdpUnits,
  weightedOvdpRate,
  inflationRate,
  annualCoupon,
  monthlyCoupon,
  runwayMonths,
  runwayDays,
  burnRate,
  onUpdateBurnRate,
  freeCashForLots,
  usdRate,
  blackCardBalance,
  whiteCardBalance,
  cushionBalance,
  usdBalance,
  capitalTransitBalance,
  otherJarsBalance,
  jars = [],
  bonds,
  monthlyInstallments,
  strategy = 'balanced',
  onUpdateStrategy,
  onApplyCouponSplit,
  onQuickBuyLots,
  onFundCushion,
  onApplyBalancedSplit,
  onNavigateToTab,
  onOpenBackupModal,
}) => {
  return (
    <div className="space-y-4">
      {/* 1. Compact Uniform KPI Strip */}
      <KpiCardsGrid
        netWorthUah={netWorthUah}
        netWorthUsd={netWorthUsd}
        totalOvdpInvested={totalOvdpInvested}
        totalOvdpUnits={totalOvdpUnits}
        weightedOvdpRate={weightedOvdpRate}
        inflationRate={inflationRate}
        annualCoupon={annualCoupon}
        monthlyCoupon={monthlyCoupon}
        runwayMonths={runwayMonths}
        runwayDays={runwayDays}
        burnRate={burnRate}
        onUpdateBurnRate={onUpdateBurnRate}
      />

      {/* 2. Smart Quantization & Dynamic Nearest Coupon Radar */}
      <TopRadarWidgets
        freeCash={freeCashForLots}
        usdRate={usdRate}
        bonds={bonds}
        cushionBalance={cushionBalance}
        cushionGoal={50000}
        strategy={strategy}
        onApplyCouponSplit={onApplyCouponSplit}
        onQuickBuyLots={onQuickBuyLots}
        onFundCushion={onFundCushion}
        onApplyBalancedSplit={onApplyBalancedSplit}
      />

      {/* 3. Capital Breakdown + AI Recommendations */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-7">
          <CapitalBreakdownCard
            netWorthUah={netWorthUah}
            netWorthUsd={netWorthUsd}
            totalOvdpInvested={totalOvdpInvested}
            totalOvdpUnits={totalOvdpUnits}
            weightedOvdpRate={weightedOvdpRate}
            cushionBalance={cushionBalance}
            cushionGoal={50000}
            usdBalance={usdBalance}
            usdRate={usdRate}
            blackCardBalance={blackCardBalance}
            whiteCardBalance={whiteCardBalance}
            capitalTransitBalance={capitalTransitBalance}
            jars={jars}
            monthlyInstallments={monthlyInstallments}
            monthlyCoupon={monthlyCoupon}
            annualCoupon={annualCoupon}
            runwayMonths={runwayMonths}
            runwayDays={runwayDays}
            onNavigateToTab={onNavigateToTab}
          />
        </div>

        <div className="xl:col-span-5">
          <AiAdviceWidget
            portfolioData={{
              netWorthUah,
              netWorthUsd,
              ovdpTotalInvested: totalOvdpInvested,
              ovdpCount: totalOvdpUnits,
              ovdpAnnualCoupon: annualCoupon,
              ovdpMonthlyCoupon: monthlyCoupon,
              cushionBalance,
              cushionGoal: 50000,
              usdBalance,
              usdRate,
              blackCardBalance,
              activeInstallmentsMonthly: monthlyInstallments,
              freeCashForLots,
              burnRate,
              weightedOvdpRate,
              strategy,
            }}
            strategy={strategy}
            onUpdateStrategy={onUpdateStrategy}
            onNavigateToTab={onNavigateToTab}
            compact={true}
          />
        </div>
      </div>

      {/* 4. Net Worth Dynamics Chart (Lazy Loaded) */}
      <Suspense fallback={<div className="fm-card h-64 animate-pulse" />}>
        <AnalyticsModule
          ovdpInvested={totalOvdpInvested}
          cushionBalance={cushionBalance}
          usdBalance={usdBalance}
          usdRate={usdRate}
          otherJarsBalance={otherJarsBalance}
          blackCardBalance={blackCardBalance + whiteCardBalance}
          netWorthUah={netWorthUah}
          netWorthUsd={netWorthUsd}
          onOpenBackupModal={onOpenBackupModal}
        />
      </Suspense>
    </div>
  );
};
