export type Language = 'hi' | 'en';
export type NavTab = 'home' | 'inventory' | 'calculators' | 'bills' | 'history';
export type ItemStatus = 'available' | 'low' | 'out_of_stock';
export type ItemUnit = 'kg' | 'g' | 'L' | 'ml' | 'pcs' | 'packet' | 'dozen';

export type InventoryCategoryKey =
  | 'staples'
  | 'oils_dairy'
  | 'masalas'
  | 'vegetables_fruits'
  | 'utensils'
  | 'cleaning'
  | 'bath_care';

export interface PurchaseLogEntry {
  date: string;
  qty: number;
  unit: string;
  price: number;
  loggedByName: string;
  loggedByUid: string;
  loggedAtIso: string;
}

export interface HouseholdItem {
  id: string;
  nameEn: string;
  nameHi: string;
  searchKeywords: string;
  category: InventoryCategoryKey;
  emoji: string;
  status: ItemStatus;
  lastBoughtDate: string;
  lastBoughtQty: number;
  lastBoughtUnit: string;
  lastBoughtPrice: number;
  lastUpdatedBy: string;
  lastUpdatedByUid?: string;
  purchaseHistory?: PurchaseLogEntry[];
  isCustom?: boolean;
  image: null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  familyCode: string;
  preferredLang: Language;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LpgHistoryEntry {
  installedDate: string;
  replacedDate: string;
  daysLasted: number;
  loggedByName: string;
}

export interface HouseholdDoc {
  familyCode: string;
  houseName: string;
  createdByUid: string;
  quickStartDismissed: boolean;
  lpgCurrentInstalledDate: string;
  lpgHistory: LpgHistoryEntry[];
  roLastServiceDate: string;
  acLastServiceDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HouseholdMember {
  uid: string;
  displayName: string;
  role: 'creator' | 'member';
  joinedAt?: unknown;
}

export interface ExpenseDoc {
  id: string;
  monthKey: string;
  date: string;
  category: 'grocery' | 'milk' | 'other';
  itemId: string;
  title: string;
  qty: number;
  unit: string;
  amount: number;
  loggedByName: string;
  loggedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DailyEntryStatus = 'default' | 'extra' | 'less' | 'skipped';

export interface DailySubscriptionEntry {
  status: DailyEntryStatus;
  qty: number;
  loggedByName: string;
  loggedByUid: string;
  updatedAtIso: string;
}

export interface SubscriptionDoc {
  id: string;
  baseKey: string;
  monthKey: string;
  nameEn: string;
  nameHi: string;
  unit: string;
  defaultQty: number;
  ratePerUnit: number;
  dailyEntries: Record<string, DailySubscriptionEntry>;
  isPaid: boolean;
  paidDate: string;
  loggedByName: string;
  loggedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BillType = 'electricity' | 'water' | 'wifi' | 'gas' | 'custom';

export interface BillDoc {
  id: string;
  monthKey: string;
  billType: BillType;
  name: string;
  amount: number;
  dueDate: string;
  status: 'paid' | 'pending';
  paidDate: string;
  notes: string;
  loggedByName: string;
  loggedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TenantPaymentRecord {
  monthKey: string;
  amount: number;
  paidDate: string;
  status: 'paid' | 'pending';
  loggedByName: string;
  loggedByUid: string;
  loggedAtIso: string;
}

export interface TenantDoc {
  id: string;
  name: string;
  roomNumber: string;
  monthlyRent: number;
  dueDay: number;
  notes: string;
  payments: TenantPaymentRecord[];
  loggedByName: string;
  loggedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DebtPartialPayment {
  id: string;
  amount: number;
  date: string;
  note: string;
  loggedByName: string;
  loggedByUid: string;
  loggedAtIso: string;
}

export interface DebtDoc {
  id: string;
  lenderName: string;
  principalAmount: number;
  dateTaken: string;
  notes: string;
  hasInterest: boolean;
  interestType: 'monthly' | 'yearly';
  interestRate: number;
  partialPayments: DebtPartialPayment[];
  status: 'active' | 'settled';
  loggedByName: string;
  loggedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ArchiveRentOtherItem {
  category: string;
  labelEn: string;
  labelHi: string;
  amount: number;
  status: string;
  meta: string;
}

export interface MonthlyArchiveDoc {
  monthKey: string;
  labelEn: string;
  labelHi: string;
  isLocked: boolean;
  moneySettled: {
    totalRentCollected: number;
    totalRentPending: number;
    totalGroceries: number;
    totalMilk: number;
    totalBills: number;
    totalExpenses: number;
    netBalance: number;
  };
  milkSummary: {
    totalQty: number;
    unit: string;
    ratePerUnit: number;
    totalBill: number;
    isPaid: boolean;
    entriesCount: number;
    dailySummary: Array<{ day: string; qty: number; status: string }>;
  };
  groceriesSummary: {
    totalSpent: number;
    itemsCount: number;
    items: Array<{
      title: string;
      date: string;
      qty: number;
      unit: string;
      amount: number;
      loggedByName: string;
    }>;
  };
  electricityBill: {
    amount: number;
    status: string;
    dueDate: string;
    paidDate: string;
    loggedByName: string;
  };
  waterBill: {
    amount: number;
    status: string;
    dueDate: string;
    paidDate: string;
    loggedByName: string;
  };
  rentAndOtherBills: ArchiveRentOtherItem[];
  archivedByName: string;
  archivedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
