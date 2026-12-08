export type Currency = 'UAH' | 'USD' | 'EUR';

export type TabId = 'wallet' | 'bonds' | 'plan';

export interface FxRates {
  usdBuy: number;
  usdSell: number;
  eurBuy: number;
  eurSell: number;
  customUsd?: number | null;
  customEur?: number | null;
  updatedAt: number;
}

export interface AccountItem {
  id: string;
  name: string;
  subtitle?: string;
  currency: Currency;
  balance: number; // own funds in native currency (can be negative if inside credit limit)
  creditLimit?: number;
  source: 'mono' | 'manual';
  monoType?: string;
  v1Migrated?: boolean;
}

export interface JarItem {
  id: string;
  name: string;
  currency: Currency;
  balance: number;
  goal: number;
  source: 'mono' | 'manual';
  v1Migrated?: boolean;
}

export interface BondItem {
  id: string;
  code: string;
  name: string;
  currency: Currency;
  units: number;
  totalInvested: number;
  nominalRate: number;
  couponPayment: number;
  couponFrequencyMonths: number;
  nextPaymentDate: string; // YYYY-MM-DD
  maturityDate: string; // YYYY-MM-DD
}

export interface InstallmentItem {
  id: string;
  merchant: string;
  totalAmount: number;
  monthlyPayment: number;
  paymentDay: number;
  remainingMonths: number;
  totalMonths: number;
}

export interface PortfolioState {
  version: 2;
  updatedAt: number;
  monoClientName?: string;
  monoLastSyncAt?: number;
  rates: FxRates;
  accounts: AccountItem[];
  jars: JarItem[];
  bonds: BondItem[];
  installments: InstallmentItem[];
  hiddenMonoIds: string[];
  burnRateUah: number;
  targetGoalUah: number;
  displayCurrency: Currency;
  privacyMode: boolean;
}
