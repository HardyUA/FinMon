export type CoreTabId = 'overview' | 'ovdp' | 'jars' | 'advisor';

export type SubCatalogId =
  | CoreTabId
  | 'installments'
  | 'cashflow'
  | 'simulator'
  | 'milestones'
  | 'runway'
  | 'analytics';

export type Currency = 'UAH' | 'USD' | 'EUR';

export interface OvdpBond {
  id: string;
  code: string; // e.g. "239081"
  name: string; // e.g. "Військові ОВДП UA4000239081"
  currency?: Currency; // defaults to 'UAH'
  units: number; // e.g. 42
  totalInvested: number; // e.g. 44983.42
  nominalValue: number; // usually 1000 per unit, total e.g. 42000
  nominalRate: number; // in percent, e.g. 16.8
  couponPayment: number; // semi-annual coupon e.g. 3452.40
  couponFrequencyMonths: number; // 6
  nextPaymentDate: string; // YYYY-MM-DD
  maturityDate: string; // YYYY-MM-DD
  accruedInterest: number; // НКД
  purchasePricePerUnit: number; // e.g. 1071.03
  marketPricePerUnit: number; // e.g. 1050.00
  tranches: {
    date: string;
    units: number;
    price: number;
  }[];
}

export type JarCluster = 'safety' | 'revolving' | 'sweep';

export interface MonobankJar {
  id: string;
  name: string;
  cluster: JarCluster;
  balance: number;
  goal: number;
  currency: Currency;
  color?: string;
  description?: string;
  monthlyTarget?: number;
}

export interface Installment {
  id: string;
  merchant: string;
  totalAmount: number;
  monthlyPayment: number;
  paymentDay: number;
  remainingMonths: number;
  totalMonths: number;
  startDate: string;
  category: string;
}

export interface JoyPurchase {
  id: string;
  name: string;
  price: number;
  joyHours: number;
  category: string;
  date: string;
}

export interface WishlistItem {
  id: string;
  name: string;
  price: number;
  addedDate: string;
  category: string;
  intendedUsageDays: number;
  status: 'waiting' | 'purchased' | 'dismissed';
}

export interface CashFlowItem {
  id: string;
  date: string;
  title: string;
  amount: number;
  type: 'inflow' | 'outflow';
  category: 'ovdp_coupon' | 'ovdp_maturity' | 'installment' | 'subscription' | 'salary' | 'bonus';
  note?: string;
}

export interface NetWorthSnapshot {
  id: string;
  month: string; // e.g. "Май 2026"
  dateKey: string; // "2026-05"
  date?: string; // "2026-05-01" (start of month)
  netWorthUah: number;
  netWorthUsd: number;
  netWorthEur?: number;
  ovdpInvested: number;
  jarsTotal: number;
  cashUah: number;
  growthUah?: number;
  growthPercent?: number;
  loggedAt?: string;
  note?: string;
}

export interface AiFinancialTip {
  id: string;
  category: 'ovdp' | 'safety' | 'currency' | 'debt' | 'million_goal' | 'cashflow';
  priority: 'urgent' | 'high' | 'opportunity' | 'growth';
  title: string;
  summary: string;
  details: string;
  impact?: string;
  actionText?: string;
  actionType?: 'buy_ovdp' | 'fund_cushion' | 'buy_usd' | 'navigate_tab' | 'custom';
  actionPayload?: any;
}

export type PortfolioStrategy = 'balanced' | 'growth' | 'safety';

export type MutationType =
  | 'JAR_UPDATE'
  | 'CARD_UPDATE'
  | 'BUY_OVDP'
  | 'TRANSFER'
  | 'INSTALLMENT_UPDATE';

export interface FinancialMutation {
  id: string;
  type: MutationType;
  target?: string;
  from?: string;
  to?: string;
  action: 'add' | 'subtract' | 'set' | 'buy' | 'pay_month';
  amount: number;
  currency?: Currency;
  description: string;
  units?: number;
  pricePerUnit?: number;
  code?: string;
  deductCash?: boolean;
  previousValue?: any;
  appliedAt?: string;
}

export type ThinkingDepth = 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MarketPulseData {
  usdRateNbu: number | null;
  usdRateMonoSell: number | null;
  ovdpYieldRange: string;
  inflationRate: number | null;
  summary: string;
  sources: GroundingSource[];
  updatedAt: string;
  engine: string;
}



