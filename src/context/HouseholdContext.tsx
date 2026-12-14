import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_HOUSEHOLD_ITEMS } from '../data/householdItems';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
import {
  ArchiveRentOtherItem,
  BillDoc,
  BillType,
  DailySubscriptionEntry,
  DebtDoc,
  DebtPartialPayment,
  ExpenseDoc,
  HouseholdDoc,
  HouseholdItem,
  HouseholdMember,
  InventoryCategoryKey,
  ItemStatus,
  Language,
  MonthlyArchiveDoc,
  PurchaseLogEntry,
  SubscriptionDoc,
  TenantDoc,
  TenantPaymentRecord,
  UserProfile,
} from '../types/household';
import {
  createClientId,
  daysBetween,
  formatMonthLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getTodayISO,
} from '../utils/format';

interface HouseholdContextValue {
  lang: Language;
  toggleLang: () => void;
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  household: HouseholdDoc | null;
  members: HouseholdMember[];
  inventory: HouseholdItem[];
  expenses: ExpenseDoc[];
  subscriptions: SubscriptionDoc[];
  bills: BillDoc[];
  tenants: TenantDoc[];
  debts: DebtDoc[];
  archives: MonthlyArchiveDoc[];
  toast: string | null;
  showToast: (msg: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  createHouse: (houseName: string) => Promise<string>;
  joinHouse: (code: string) => Promise<{ ok: boolean; error?: string }>;
  leaveHouse: () => Promise<void>;
  updateHouseName: (houseName: string) => Promise<void>;
  dismissQuickStart: () => Promise<void>;
  logNewLpgCylinder: (installedDate: string) => Promise<void>;
  updateServiceDate: (service: 'ro' | 'ac', dateStr: string) => Promise<void>;
  updateItemStatus: (item: HouseholdItem, status: ItemStatus) => Promise<void>;
  markItemBought: (
    item: HouseholdItem,
    qty: number,
    unit: string,
    price: number,
    dateStr?: string
  ) => Promise<void>;
  addCustomItem: (input: {
    nameEn: string;
    nameHi: string;
    category: InventoryCategoryKey;
    emoji: string;
    defaultUnit: string;
  }) => Promise<void>;
  deleteCustomItem: (itemId: string) => Promise<void>;
  addExpense: (input: {
    date: string;
    category: 'grocery' | 'milk' | 'other';
    itemId?: string;
    title: string;
    qty: number;
    unit: string;
    amount: number;
  }) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  saveSubscription: (input: {
    id?: string;
    baseKey: string;
    monthKey: string;
    nameEn: string;
    nameHi: string;
    unit: string;
    defaultQty: number;
    ratePerUnit: number;
    dailyEntries?: Record<string, DailySubscriptionEntry>;
    isPaid?: boolean;
    paidDate?: string;
  }) => Promise<void>;
  updateSubscriptionDay: (
    sub: SubscriptionDoc,
    dayKey: string,
    entry: DailySubscriptionEntry
  ) => Promise<void>;
  updateSubscriptionSettings: (
    sub: SubscriptionDoc,
    defaultQty: number,
    ratePerUnit: number
  ) => Promise<void>;
  toggleSubscriptionPaid: (sub: SubscriptionDoc) => Promise<void>;
  deleteSubscription: (subId: string) => Promise<void>;
  saveBill: (input: {
    id?: string;
    monthKey: string;
    billType: BillType;
    name: string;
    amount: number;
    dueDate: string;
    status: 'paid' | 'pending';
    paidDate?: string;
    notes?: string;
  }) => Promise<void>;
  toggleBillPaid: (bill: BillDoc) => Promise<void>;
  deleteBill: (billId: string) => Promise<void>;
  addTenant: (input: {
    name: string;
    roomNumber: string;
    monthlyRent: number;
    dueDay: number;
    notes: string;
  }) => Promise<void>;
  recordTenantPayment: (
    tenant: TenantDoc,
    monthKey: string,
    amount: number,
    paidDate: string,
    status: 'paid' | 'pending'
  ) => Promise<void>;
  deleteTenant: (tenantId: string) => Promise<void>;
  addDebt: (input: {
    lenderName: string;
    principalAmount: number;
    dateTaken: string;
    notes: string;
    hasInterest: boolean;
    interestType: 'monthly' | 'yearly';
    interestRate: number;
  }) => Promise<void>;
  addDebtPartialPayment: (debt: DebtDoc, amount: number, date: string, note: string) => Promise<void>;
  toggleDebtSettled: (debt: DebtDoc) => Promise<void>;
  deleteDebt: (debtId: string) => Promise<void>;
  buildLiveMonthArchive: (monthKey: string) => MonthlyArchiveDoc;
  closeAndLockMonth: (monthKey: string) => Promise<void>;
  setArchiveLocked: (monthKey: string, isLocked: boolean) => Promise<void>;
  updateArchiveRecord: (archive: MonthlyArchiveDoc) => Promise<void>;
}

const HouseholdContext = createContext<HouseholdContextValue | null>(null);

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('apna_ghar_lang');
      return saved === 'en' ? 'en' : 'hi';
    } catch {
      return 'hi';
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [household, setHousehold] = useState<HouseholdDoc | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [inventoryOverrides, setInventoryOverrides] = useState<Record<string, HouseholdItem>>({});
  const [expenses, setExpenses] = useState<ExpenseDoc[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionDoc[]>([]);
  const [bills, setBills] = useState<BillDoc[]>([]);
  const [tenants, setTenants] = useState<TenantDoc[]>([]);
  const [debts, setDebts] = useState<DebtDoc[]>([]);
  const [archives, setArchives] = useState<MonthlyArchiveDoc[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // Startup connection validation
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setProfileLoading(false);
        setHousehold(null);
        setMembers([]);
        setInventoryOverrides({});
        setExpenses([]);
        setSubscriptions([]);
        setBills([]);
        setTenants([]);
        setDebts([]);
        setArchives([]);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const displayName = user?.displayName?.trim() || user?.email?.split('@')[0] || 'Family Member';
  const familyCode = profile?.familyCode || '';

  // Subscribe to current user's private profile
  useEffect(() => {
    if (!authReady || !uid) return;
    setProfileLoading(true);
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.preferredLang === 'hi' || data.preferredLang === 'en') {
            setLang(data.preferredLang);
          }
        } else {
          setProfile({
            uid,
            displayName,
            email: user?.email || '',
            familyCode: '',
            preferredLang: lang,
          });
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );

    return unsub;
  }, [authReady, uid]);

  // Subscribe to all Household collections when linked to a 6-digit Family Code
  useEffect(() => {
    if (!authReady || !uid || !familyCode || !/^[0-9]{6}$/.test(familyCode)) {
      setHousehold(null);
      setMembers([]);
      setInventoryOverrides({});
      setExpenses([]);
      setSubscriptions([]);
      setBills([]);
      setTenants([]);
      setDebts([]);
      setArchives([]);
      return;
    }

    const basePath = `households/${familyCode}`;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'households', familyCode),
        (snap) => {
          setHousehold(snap.exists() ? (snap.data() as HouseholdDoc) : null);
        },
        (error) => handleFirestoreError(error, OperationType.GET, basePath)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'members'), limit(30)),
        (snap) => {
          setMembers(snap.docs.map((d) => d.data() as HouseholdMember));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/members`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'inventory'), limit(400)),
        (snap) => {
          const map: Record<string, HouseholdItem> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as HouseholdItem;
            map[data.id || d.id] = { ...data, id: data.id || d.id, image: null };
          });
          setInventoryOverrides(map);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/inventory`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'expenses'), limit(300)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as ExpenseDoc);
          list.sort((a, b) => b.date.localeCompare(a.date));
          setExpenses(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/expenses`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'subscriptions'), limit(60)),
        (snap) => {
          setSubscriptions(snap.docs.map((d) => d.data() as SubscriptionDoc));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/subscriptions`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'bills'), limit(150)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as BillDoc);
          list.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
          setBills(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/bills`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'tenants'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as TenantDoc);
          list.sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));
          setTenants(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/tenants`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'debts'), limit(60)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as DebtDoc);
          list.sort((a, b) => b.dateTaken.localeCompare(a.dateTaken));
          setDebts(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/debts`)
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'households', familyCode, 'archives'), limit(48)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as MonthlyArchiveDoc);
          list.sort((a, b) => b.monthKey.localeCompare(a.monthKey));
          setArchives(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, `${basePath}/archives`)
      )
    );

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, familyCode]);

  // Merge static 300-item catalog with Firestore overrides + custom items
  const inventory = useMemo<HouseholdItem[]>(() => {
    const baseIds = new Set<string>();
    const merged = INITIAL_HOUSEHOLD_ITEMS.map((baseItem) => {
      baseIds.add(baseItem.id);
      const ov = inventoryOverrides[baseItem.id];
      if (!ov) return baseItem;
      return {
        ...baseItem,
        status: ov.status,
        lastBoughtDate: ov.lastBoughtDate || '',
        lastBoughtQty: ov.lastBoughtQty || 0,
        lastBoughtUnit: ov.lastBoughtUnit || baseItem.lastBoughtUnit,
        lastBoughtPrice: ov.lastBoughtPrice || 0,
        lastUpdatedBy: ov.lastUpdatedBy || '',
        lastUpdatedByUid: ov.lastUpdatedByUid,
        purchaseHistory: ov.purchaseHistory || [],
        image: null,
      };
    });

    const customItems = Object.values(inventoryOverrides).filter(
      (ov) => ov.isCustom && !baseIds.has(ov.id)
    );

    return [...customItems, ...merged];
  }, [inventoryOverrides]);

  const toggleLang = useCallback(() => {
    const next: Language = lang === 'hi' ? 'en' : 'hi';
    setLang(next);
    try {
      localStorage.setItem('apna_ghar_lang', next);
    } catch {
      // ignore storage errors
    }
    if (uid && profile && profile.createdAt) {
      updateDoc(doc(db, 'users', uid), {
        preferredLang: next,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // non-blocking preference sync
      });
    }
  }, [lang, uid, profile]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const createHouse = useCallback(
    async (rawHouseName: string): Promise<string> => {
      if (!uid || !user) throw new Error('Not signed in');
      const houseName = rawHouseName.trim().slice(0, 80) || (lang === 'hi' ? 'हमारा घर' : 'Our Home');

      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateSixDigitCode();
        const batch = writeBatch(db);
        const houseRef = doc(db, 'households', code);
        const memberRef = doc(db, 'households', code, 'members', uid);
        const userRef = doc(db, 'users', uid);

        batch.set(houseRef, {
          familyCode: code,
          houseName,
          createdByUid: uid,
          quickStartDismissed: false,
          lpgCurrentInstalledDate: '',
          lpgHistory: [],
          roLastServiceDate: '',
          acLastServiceDate: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(memberRef, {
          uid,
          displayName: displayName.slice(0, 100),
          role: 'creator',
          joinedAt: serverTimestamp(),
        });

        if (profile && profile.createdAt) {
          batch.update(userRef, {
            familyCode: code,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(userRef, {
            uid,
            displayName: displayName.slice(0, 100),
            email: (user.email || '').slice(0, 150),
            familyCode: code,
            preferredLang: lang,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          await batch.commit();
          return code;
        } catch (err) {
          if (attempt === 4) {
            handleFirestoreError(err, OperationType.WRITE, `households/${code}`);
          }
        }
      }
      throw new Error('Could not generate household code');
    },
    [uid, user, displayName, lang, profile]
  );

  const joinHouse = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; error?: string }> => {
      if (!uid || !user) return { ok: false, error: 'Not signed in' };
      const code = rawCode.replace(/\D/g, '').slice(0, 6);
      if (!/^[0-9]{6}$/.test(code)) {
        return { ok: false, error: 'invalid' };
      }

      const batch = writeBatch(db);
      const memberRef = doc(db, 'households', code, 'members', uid);
      const userRef = doc(db, 'users', uid);

      batch.set(memberRef, {
        uid,
        displayName: displayName.slice(0, 100),
        role: 'member',
        joinedAt: serverTimestamp(),
      });

      if (profile && profile.createdAt) {
        batch.update(userRef, {
          familyCode: code,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userRef, {
          uid,
          displayName: displayName.slice(0, 100),
          email: (user.email || '').slice(0, 150),
          familyCode: code,
          preferredLang: lang,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
        return { ok: true };
      } catch {
        return { ok: false, error: 'not_found' };
      }
    },
    [uid, user, displayName, lang, profile]
  );

  const leaveHouse = useCallback(async () => {
    if (!uid || !familyCode) return;
    const batch = writeBatch(db);
    batch.delete(doc(db, 'households', familyCode, 'members', uid));
    batch.update(doc(db, 'users', uid), {
      familyCode: '',
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `households/${familyCode}/members/${uid}`);
    }
  }, [uid, familyCode]);

  const updateHouseName = useCallback(
    async (houseName: string) => {
      if (!familyCode) return;
      const clean = houseName.trim().slice(0, 80);
      if (!clean) return;
      const path = `households/${familyCode}`;
      try {
        await updateDoc(doc(db, 'households', familyCode), {
          houseName: clean,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode]
  );

  const dismissQuickStart = useCallback(async () => {
    if (!familyCode) return;
    const path = `households/${familyCode}`;
    try {
      await updateDoc(doc(db, 'households', familyCode), {
        quickStartDismissed: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, [familyCode]);

  const logNewLpgCylinder = useCallback(
    async (installedDate: string) => {
      if (!familyCode || !household) return;
      const path = `households/${familyCode}`;
      const nextHistory = [...(household.lpgHistory || [])];
      if (household.lpgCurrentInstalledDate) {
        const lasted = daysBetween(household.lpgCurrentInstalledDate, installedDate);
        nextHistory.unshift({
          installedDate: household.lpgCurrentInstalledDate,
          replacedDate: installedDate,
          daysLasted: lasted,
          loggedByName: displayName,
        });
      }
      try {
        await updateDoc(doc(db, 'households', familyCode), {
          lpgCurrentInstalledDate: installedDate,
          lpgHistory: nextHistory.slice(0, 30),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, household, displayName]
  );

  const updateServiceDate = useCallback(
    async (service: 'ro' | 'ac', dateStr: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}`;
      try {
        await updateDoc(doc(db, 'households', familyCode), {
          [service === 'ro' ? 'roLastServiceDate' : 'acLastServiceDate']: dateStr,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode]
  );

  const updateItemStatus = useCallback(
    async (item: HouseholdItem, status: ItemStatus) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/inventory/${item.id}`;
      const existsInDb = Boolean(inventoryOverrides[item.id]);
      try {
        if (existsInDb) {
          await updateDoc(doc(db, 'households', familyCode, 'inventory', item.id), {
            status,
            lastUpdatedBy: displayName.slice(0, 100),
            lastUpdatedByUid: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'households', familyCode, 'inventory', item.id), {
            id: item.id,
            status,
            isCustom: Boolean(item.isCustom),
            nameEn: item.nameEn.slice(0, 120),
            nameHi: item.nameHi.slice(0, 120),
            category: item.category,
            emoji: item.emoji.slice(0, 16),
            searchKeywords: item.searchKeywords.slice(0, 300),
            lastBoughtDate: item.lastBoughtDate || '',
            lastBoughtQty: item.lastBoughtQty || 0,
            lastBoughtUnit: (item.lastBoughtUnit || 'kg').slice(0, 20),
            lastBoughtPrice: item.lastBoughtPrice || 0,
            purchaseHistory: (item.purchaseHistory || []).slice(0, 50),
            lastUpdatedBy: displayName.slice(0, 100),
            lastUpdatedByUid: uid,
            image: null,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [familyCode, uid, displayName, inventoryOverrides]
  );

  const markItemBought = useCallback(
    async (item: HouseholdItem, qty: number, unit: string, price: number, dateStr?: string) => {
      if (!familyCode || !uid) return;
      const buyDate = dateStr || getTodayISO();
      const monthKey = buyDate.slice(0, 7);
      const safeQty = Math.max(0, Number(qty) || 0);
      const safePrice = Math.max(0, Number(price) || 0);
      const safeUnit = (unit || item.lastBoughtUnit || 'kg').slice(0, 20);

      const newLog: PurchaseLogEntry = {
        date: buyDate,
        qty: safeQty,
        unit: safeUnit,
        price: safePrice,
        loggedByName: displayName.slice(0, 100),
        loggedByUid: uid,
        loggedAtIso: new Date().toISOString(),
      };
      const nextHistory = [newLog, ...(item.purchaseHistory || [])].slice(0, 50);

      const batch = writeBatch(db);
      const itemRef = doc(db, 'households', familyCode, 'inventory', item.id);
      const existsInDb = Boolean(inventoryOverrides[item.id]);

      if (existsInDb) {
        batch.update(itemRef, {
          status: 'available',
          lastBoughtDate: buyDate,
          lastBoughtQty: safeQty,
          lastBoughtUnit: safeUnit,
          lastBoughtPrice: safePrice,
          purchaseHistory: nextHistory,
          lastUpdatedBy: displayName.slice(0, 100),
          lastUpdatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(itemRef, {
          id: item.id,
          status: 'available',
          isCustom: Boolean(item.isCustom),
          nameEn: item.nameEn.slice(0, 120),
          nameHi: item.nameHi.slice(0, 120),
          category: item.category,
          emoji: item.emoji.slice(0, 16),
          searchKeywords: item.searchKeywords.slice(0, 300),
          lastBoughtDate: buyDate,
          lastBoughtQty: safeQty,
          lastBoughtUnit: safeUnit,
          lastBoughtPrice: safePrice,
          purchaseHistory: nextHistory,
          lastUpdatedBy: displayName.slice(0, 100),
          lastUpdatedByUid: uid,
          image: null,
          updatedAt: serverTimestamp(),
        });
      }

      if (safePrice > 0) {
        const expId = createClientId('exp');
        const expRef = doc(db, 'households', familyCode, 'expenses', expId);
        batch.set(expRef, {
          id: expId,
          monthKey,
          date: buyDate,
          category: 'grocery',
          itemId: item.id,
          title: `${item.nameHi} (${item.nameEn})`.slice(0, 150),
          qty: safeQty,
          unit: safeUnit,
          amount: safePrice,
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `households/${familyCode}/inventory/${item.id}`);
      }
    },
    [familyCode, uid, displayName, inventoryOverrides]
  );

  const addCustomItem = useCallback(
    async (input: {
      nameEn: string;
      nameHi: string;
      category: InventoryCategoryKey;
      emoji: string;
      defaultUnit: string;
    }) => {
      if (!familyCode || !uid) return;
      const id = createClientId('custom');
      const nameEn = input.nameEn.trim().slice(0, 120) || input.nameHi.trim().slice(0, 120);
      const nameHi = input.nameHi.trim().slice(0, 120) || nameEn;
      const path = `households/${familyCode}/inventory/${id}`;
      try {
        await setDoc(doc(db, 'households', familyCode, 'inventory', id), {
          id,
          status: 'available',
          isCustom: true,
          nameEn,
          nameHi,
          category: input.category,
          emoji: (input.emoji.trim() || '📦').slice(0, 16),
          searchKeywords: `${nameEn} ${nameHi}`.toLowerCase().slice(0, 300),
          lastBoughtDate: '',
          lastBoughtQty: 0,
          lastBoughtUnit: (input.defaultUnit || 'pcs').slice(0, 20),
          lastBoughtPrice: 0,
          purchaseHistory: [],
          lastUpdatedBy: displayName.slice(0, 100),
          lastUpdatedByUid: uid,
          image: null,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteCustomItem = useCallback(
    async (itemId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/inventory/${itemId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'inventory', itemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  const addExpense = useCallback(
    async (input: {
      date: string;
      category: 'grocery' | 'milk' | 'other';
      itemId?: string;
      title: string;
      qty: number;
      unit: string;
      amount: number;
    }) => {
      if (!familyCode || !uid) return;
      const id = createClientId('exp');
      const path = `households/${familyCode}/expenses/${id}`;
      try {
        await setDoc(doc(db, 'households', familyCode, 'expenses', id), {
          id,
          monthKey: input.date.slice(0, 7),
          date: input.date,
          category: input.category,
          itemId: (input.itemId || '').slice(0, 100),
          title: input.title.trim().slice(0, 150),
          qty: Math.max(0, Number(input.qty) || 0),
          unit: (input.unit || '').slice(0, 20),
          amount: Math.max(0, Number(input.amount) || 0),
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/expenses/${expenseId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'expenses', expenseId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  const saveSubscription = useCallback(
    async (input: {
      id?: string;
      baseKey: string;
      monthKey: string;
      nameEn: string;
      nameHi: string;
      unit: string;
      defaultQty: number;
      ratePerUnit: number;
      dailyEntries?: Record<string, DailySubscriptionEntry>;
      isPaid?: boolean;
      paidDate?: string;
    }) => {
      if (!familyCode || !uid) return;
      const id = input.id || `${input.baseKey}_${input.monthKey.replace('-', '_')}`;
      const path = `households/${familyCode}/subscriptions/${id}`;
      try {
        await setDoc(doc(db, 'households', familyCode, 'subscriptions', id), {
          id,
          baseKey: input.baseKey.slice(0, 60),
          monthKey: input.monthKey,
          nameEn: input.nameEn.trim().slice(0, 80),
          nameHi: input.nameHi.trim().slice(0, 80),
          unit: input.unit.trim().slice(0, 20),
          defaultQty: Math.max(0, Number(input.defaultQty) || 0),
          ratePerUnit: Math.max(0, Number(input.ratePerUnit) || 0),
          dailyEntries: input.dailyEntries || {},
          isPaid: Boolean(input.isPaid),
          paidDate: input.paidDate || '',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const updateSubscriptionDay = useCallback(
    async (sub: SubscriptionDoc, dayKey: string, entry: DailySubscriptionEntry) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/subscriptions/${sub.id}`;
      const nextEntries = {
        ...(sub.dailyEntries || {}),
        [dayKey]: {
          ...entry,
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAtIso: new Date().toISOString(),
        },
      };
      try {
        await updateDoc(doc(db, 'households', familyCode, 'subscriptions', sub.id), {
          dailyEntries: nextEntries,
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const updateSubscriptionSettings = useCallback(
    async (sub: SubscriptionDoc, defaultQty: number, ratePerUnit: number) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/subscriptions/${sub.id}`;
      try {
        await updateDoc(doc(db, 'households', familyCode, 'subscriptions', sub.id), {
          defaultQty: Math.max(0, Number(defaultQty) || 0),
          ratePerUnit: Math.max(0, Number(ratePerUnit) || 0),
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const toggleSubscriptionPaid = useCallback(
    async (sub: SubscriptionDoc) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/subscriptions/${sub.id}`;
      const nextPaid = !sub.isPaid;
      try {
        await updateDoc(doc(db, 'households', familyCode, 'subscriptions', sub.id), {
          isPaid: nextPaid,
          paidDate: nextPaid ? getTodayISO() : '',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteSubscription = useCallback(
    async (subId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/subscriptions/${subId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'subscriptions', subId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  const saveBill = useCallback(
    async (input: {
      id?: string;
      monthKey: string;
      billType: BillType;
      name: string;
      amount: number;
      dueDate: string;
      status: 'paid' | 'pending';
      paidDate?: string;
      notes?: string;
    }) => {
      if (!familyCode || !uid) return;
      const id = input.id || createClientId('bill');
      const path = `households/${familyCode}/bills/${id}`;
      const isEdit = Boolean(input.id);
      try {
        if (isEdit) {
          await updateDoc(doc(db, 'households', familyCode, 'bills', id), {
            monthKey: input.monthKey,
            billType: input.billType,
            name: input.name.trim().slice(0, 100),
            amount: Math.max(0, Number(input.amount) || 0),
            dueDate: input.dueDate || '',
            status: input.status,
            paidDate: input.status === 'paid' ? input.paidDate || getTodayISO() : '',
            notes: (input.notes || '').slice(0, 200),
            loggedByName: displayName.slice(0, 100),
            loggedByUid: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'households', familyCode, 'bills', id), {
            id,
            monthKey: input.monthKey,
            billType: input.billType,
            name: input.name.trim().slice(0, 100),
            amount: Math.max(0, Number(input.amount) || 0),
            dueDate: input.dueDate || '',
            status: input.status,
            paidDate: input.status === 'paid' ? input.paidDate || getTodayISO() : '',
            notes: (input.notes || '').slice(0, 200),
            loggedByName: displayName.slice(0, 100),
            loggedByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const toggleBillPaid = useCallback(
    async (bill: BillDoc) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/bills/${bill.id}`;
      const nextStatus = bill.status === 'paid' ? 'pending' : 'paid';
      try {
        await updateDoc(doc(db, 'households', familyCode, 'bills', bill.id), {
          status: nextStatus,
          paidDate: nextStatus === 'paid' ? getTodayISO() : '',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteBill = useCallback(
    async (billId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/bills/${billId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'bills', billId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  const addTenant = useCallback(
    async (input: {
      name: string;
      roomNumber: string;
      monthlyRent: number;
      dueDay: number;
      notes: string;
    }) => {
      if (!familyCode || !uid) return;
      const id = createClientId('tenant');
      const path = `households/${familyCode}/tenants/${id}`;
      try {
        await setDoc(doc(db, 'households', familyCode, 'tenants', id), {
          id,
          name: input.name.trim().slice(0, 100),
          roomNumber: input.roomNumber.trim().slice(0, 40),
          monthlyRent: Math.max(0, Number(input.monthlyRent) || 0),
          dueDay: Math.min(31, Math.max(1, Number(input.dueDay) || 5)),
          notes: input.notes.trim().slice(0, 300),
          payments: [],
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const recordTenantPayment = useCallback(
    async (
      tenant: TenantDoc,
      monthKey: string,
      amount: number,
      paidDate: string,
      status: 'paid' | 'pending'
    ) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/tenants/${tenant.id}`;
      const existing = [...(tenant.payments || [])].filter((p) => p.monthKey !== monthKey);
      if (status === 'paid') {
        const rec: TenantPaymentRecord = {
          monthKey,
          amount: Math.max(0, Number(amount) || 0),
          paidDate: paidDate || getTodayISO(),
          status: 'paid',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          loggedAtIso: new Date().toISOString(),
        };
        existing.unshift(rec);
      }
      try {
        await updateDoc(doc(db, 'households', familyCode, 'tenants', tenant.id), {
          payments: existing.slice(0, 60),
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteTenant = useCallback(
    async (tenantId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/tenants/${tenantId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'tenants', tenantId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  const addDebt = useCallback(
    async (input: {
      lenderName: string;
      principalAmount: number;
      dateTaken: string;
      notes: string;
      hasInterest: boolean;
      interestType: 'monthly' | 'yearly';
      interestRate: number;
    }) => {
      if (!familyCode || !uid) return;
      const id = createClientId('debt');
      const path = `households/${familyCode}/debts/${id}`;
      try {
        await setDoc(doc(db, 'households', familyCode, 'debts', id), {
          id,
          lenderName: input.lenderName.trim().slice(0, 100),
          principalAmount: Math.max(1, Number(input.principalAmount) || 1),
          dateTaken: input.dateTaken || getTodayISO(),
          notes: input.notes.trim().slice(0, 300),
          hasInterest: Boolean(input.hasInterest),
          interestType: input.interestType,
          interestRate: input.hasInterest ? Math.max(0, Math.min(100, Number(input.interestRate) || 0)) : 0,
          partialPayments: [],
          status: 'active',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const addDebtPartialPayment = useCallback(
    async (debt: DebtDoc, amount: number, date: string, note: string) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/debts/${debt.id}`;
      const newPay: DebtPartialPayment = {
        id: createClientId('pay'),
        amount: Math.max(0, Number(amount) || 0),
        date: date || getTodayISO(),
        note: note.trim().slice(0, 150),
        loggedByName: displayName.slice(0, 100),
        loggedByUid: uid,
        loggedAtIso: new Date().toISOString(),
      };
      const nextPayments = [newPay, ...(debt.partialPayments || [])].slice(0, 60);
      try {
        await updateDoc(doc(db, 'households', familyCode, 'debts', debt.id), {
          partialPayments: nextPayments,
          status: debt.status,
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const toggleDebtSettled = useCallback(
    async (debt: DebtDoc) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/debts/${debt.id}`;
      try {
        await updateDoc(doc(db, 'households', familyCode, 'debts', debt.id), {
          partialPayments: debt.partialPayments || [],
          status: debt.status === 'settled' ? 'active' : 'settled',
          loggedByName: displayName.slice(0, 100),
          loggedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const deleteDebt = useCallback(
    async (debtId: string) => {
      if (!familyCode) return;
      const path = `households/${familyCode}/debts/${debtId}`;
      try {
        await deleteDoc(doc(db, 'households', familyCode, 'debts', debtId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [familyCode]
  );

  // Compile live 6-section monthly summary for any monthKey
  const buildLiveMonthArchive = useCallback(
    (monthKey: string): MonthlyArchiveDoc => {
      const monthExpenses = expenses.filter((e) => e.monthKey === monthKey);
      const groceryItems = monthExpenses.filter((e) => e.category === 'grocery');
      const totalGroceries = groceryItems.reduce((s, e) => s + (Number(e.amount) || 0), 0);

      const monthSubs = subscriptions.filter((s) => s.monthKey === monthKey);
      const milkSub = monthSubs.find((s) => s.baseKey === 'milk') || monthSubs[0];
      const daysInMonth = getDaysInMonth(monthKey);
      let milkTotalQty = 0;
      const dailySummary: Array<{ day: string; qty: number; status: string }> = [];
      if (milkSub) {
        for (let d = 1; d <= daysInMonth; d++) {
          const dk = String(d).padStart(2, '0');
          const entry = milkSub.dailyEntries?.[dk];
          if (entry) {
            milkTotalQty += Number(entry.qty) || 0;
            dailySummary.push({ day: dk, qty: Number(entry.qty) || 0, status: entry.status });
          }
        }
      }
      const totalMilk = milkSub ? Math.round(milkTotalQty * milkSub.ratePerUnit * 100) / 100 : 0;

      // Also include any extra subscriptions in Rent & Other Bills
      const otherSubs = monthSubs.filter((s) => s !== milkSub);
      const extraSubTotal = otherSubs.reduce((sum, sub) => {
        const q = Object.values(sub.dailyEntries || {}).reduce((acc, e) => acc + (Number(e.qty) || 0), 0);
        return sum + q * sub.ratePerUnit;
      }, 0);

      const monthBills = bills.filter((b) => b.monthKey === monthKey);
      const elecBills = monthBills.filter((b) => b.billType === 'electricity');
      const waterBills = monthBills.filter((b) => b.billType === 'water');
      const otherBills = monthBills.filter((b) => b.billType !== 'electricity' && b.billType !== 'water');

      const elecAmount = elecBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const waterAmount = waterBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const totalBills = monthBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);

      let totalRentCollected = 0;
      let totalRentPending = 0;
      const rentAndOtherBills: ArchiveRentOtherItem[] = [];

      tenants.forEach((tenant) => {
        const pay = (tenant.payments || []).find((p) => p.monthKey === monthKey && p.status === 'paid');
        if (pay) {
          totalRentCollected += Number(pay.amount) || tenant.monthlyRent;
          rentAndOtherBills.push({
            category: 'rent',
            labelEn: `Rent — ${tenant.name} (${tenant.roomNumber})`,
            labelHi: `किराया — ${tenant.name} (${tenant.roomNumber})`,
            amount: Number(pay.amount) || tenant.monthlyRent,
            status: 'paid',
            meta: pay.paidDate,
          });
        } else {
          totalRentPending += tenant.monthlyRent;
          rentAndOtherBills.push({
            category: 'rent',
            labelEn: `Rent — ${tenant.name} (${tenant.roomNumber})`,
            labelHi: `किराया — ${tenant.name} (${tenant.roomNumber})`,
            amount: tenant.monthlyRent,
            status: 'pending',
            meta: `Due day ${tenant.dueDay}`,
          });
        }
      });

      otherBills.forEach((b) => {
        rentAndOtherBills.push({
          category: b.billType,
          labelEn: b.name,
          labelHi: b.name,
          amount: b.amount,
          status: b.status,
          meta: b.paidDate || b.dueDate || '',
        });
      });

      otherSubs.forEach((sub) => {
        const q = Object.values(sub.dailyEntries || {}).reduce((acc, e) => acc + (Number(e.qty) || 0), 0);
        const amt = Math.round(q * sub.ratePerUnit * 100) / 100;
        rentAndOtherBills.push({
          category: 'subscription',
          labelEn: `${sub.nameEn} (${q} ${sub.unit})`,
          labelHi: `${sub.nameHi} (${q} ${sub.unit})`,
          amount: amt,
          status: sub.isPaid ? 'paid' : 'pending',
          meta: sub.paidDate || '',
        });
      });

      const otherExpenses = monthExpenses.filter((e) => e.category === 'other');
      const otherExpTotal = otherExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      otherExpenses.forEach((e) => {
        rentAndOtherBills.push({
          category: 'other_expense',
          labelEn: e.title,
          labelHi: e.title,
          amount: e.amount,
          status: 'paid',
          meta: e.date,
        });
      });

      const totalExpenses = Math.round((totalGroceries + totalMilk + extraSubTotal + totalBills + otherExpTotal) * 100) / 100;
      const netBalance = Math.round((totalRentCollected - totalExpenses) * 100) / 100;

      return {
        monthKey,
        labelEn: formatMonthLabel(monthKey, 'en'),
        labelHi: formatMonthLabel(monthKey, 'hi'),
        isLocked: true,
        moneySettled: {
          totalRentCollected,
          totalRentPending,
          totalGroceries,
          totalMilk: totalMilk + extraSubTotal,
          totalBills,
          totalExpenses,
          netBalance,
        },
        milkSummary: {
          totalQty: Math.round(milkTotalQty * 100) / 100,
          unit: milkSub?.unit || 'L',
          ratePerUnit: milkSub?.ratePerUnit || 66,
          totalBill: totalMilk,
          isPaid: Boolean(milkSub?.isPaid),
          entriesCount: dailySummary.length,
          dailySummary,
        },
        groceriesSummary: {
          totalSpent: totalGroceries,
          itemsCount: groceryItems.length,
          items: groceryItems.slice(0, 60).map((g) => ({
            title: g.title,
            date: g.date,
            qty: g.qty,
            unit: g.unit,
            amount: g.amount,
            loggedByName: g.loggedByName,
          })),
        },
        electricityBill: {
          amount: elecAmount,
          status: elecBills.length === 0 ? 'none' : elecBills.every((b) => b.status === 'paid') ? 'paid' : 'pending',
          dueDate: elecBills[0]?.dueDate || '',
          paidDate: elecBills[0]?.paidDate || '',
          loggedByName: elecBills[0]?.loggedByName || '',
        },
        waterBill: {
          amount: waterAmount,
          status: waterBills.length === 0 ? 'none' : waterBills.every((b) => b.status === 'paid') ? 'paid' : 'pending',
          dueDate: waterBills[0]?.dueDate || '',
          paidDate: waterBills[0]?.paidDate || '',
          loggedByName: waterBills[0]?.loggedByName || '',
        },
        rentAndOtherBills: rentAndOtherBills.slice(0, 50),
        archivedByName: displayName.slice(0, 100),
        archivedByUid: uid || '',
      };
    },
    [expenses, subscriptions, bills, tenants, displayName, uid]
  );

  const closeAndLockMonth = useCallback(
    async (monthKey: string) => {
      if (!familyCode || !uid) return;
      const summary = buildLiveMonthArchive(monthKey);
      const existingArchive = archives.find((a) => a.monthKey === monthKey);
      const path = `households/${familyCode}/archives/${monthKey}`;
      try {
        if (existingArchive) {
          await updateDoc(doc(db, 'households', familyCode, 'archives', monthKey), {
            isLocked: true,
            moneySettled: summary.moneySettled,
            milkSummary: summary.milkSummary,
            groceriesSummary: summary.groceriesSummary,
            electricityBill: summary.electricityBill,
            waterBill: summary.waterBill,
            rentAndOtherBills: summary.rentAndOtherBills,
            archivedByName: displayName.slice(0, 100),
            archivedByUid: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'households', familyCode, 'archives', monthKey), {
            ...summary,
            isLocked: true,
            archivedByName: displayName.slice(0, 100),
            archivedByUid: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [familyCode, uid, buildLiveMonthArchive, archives, displayName]
  );

  const setArchiveLocked = useCallback(
    async (monthKey: string, isLocked: boolean) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/archives/${monthKey}`;
      try {
        await updateDoc(doc(db, 'households', familyCode, 'archives', monthKey), {
          isLocked,
          archivedByName: displayName.slice(0, 100),
          archivedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const updateArchiveRecord = useCallback(
    async (archive: MonthlyArchiveDoc) => {
      if (!familyCode || !uid) return;
      const path = `households/${familyCode}/archives/${archive.monthKey}`;
      try {
        await updateDoc(doc(db, 'households', familyCode, 'archives', archive.monthKey), {
          isLocked: archive.isLocked,
          moneySettled: archive.moneySettled,
          milkSummary: archive.milkSummary,
          groceriesSummary: archive.groceriesSummary,
          electricityBill: archive.electricityBill,
          waterBill: archive.waterBill,
          rentAndOtherBills: archive.rentAndOtherBills.slice(0, 50),
          archivedByName: displayName.slice(0, 100),
          archivedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [familyCode, uid, displayName]
  );

  const value = useMemo<HouseholdContextValue>(
    () => ({
      lang,
      toggleLang,
      authReady,
      user,
      profile,
      profileLoading,
      household,
      members,
      inventory,
      expenses,
      subscriptions,
      bills,
      tenants,
      debts,
      archives,
      toast,
      showToast,
      signInWithGoogle,
      signOutUser,
      createHouse,
      joinHouse,
      leaveHouse,
      updateHouseName,
      dismissQuickStart,
      logNewLpgCylinder,
      updateServiceDate,
      updateItemStatus,
      markItemBought,
      addCustomItem,
      deleteCustomItem,
      addExpense,
      deleteExpense,
      saveSubscription,
      updateSubscriptionDay,
      updateSubscriptionSettings,
      toggleSubscriptionPaid,
      deleteSubscription,
      saveBill,
      toggleBillPaid,
      deleteBill,
      addTenant,
      recordTenantPayment,
      deleteTenant,
      addDebt,
      addDebtPartialPayment,
      toggleDebtSettled,
      deleteDebt,
      buildLiveMonthArchive,
      closeAndLockMonth,
      setArchiveLocked,
      updateArchiveRecord,
    }),
    [
      lang,
      toggleLang,
      authReady,
      user,
      profile,
      profileLoading,
      household,
      members,
      inventory,
      expenses,
      subscriptions,
      bills,
      tenants,
      debts,
      archives,
      toast,
      showToast,
      signInWithGoogle,
      signOutUser,
      createHouse,
      joinHouse,
      leaveHouse,
      updateHouseName,
      dismissQuickStart,
      logNewLpgCylinder,
      updateServiceDate,
      updateItemStatus,
      markItemBought,
      addCustomItem,
      deleteCustomItem,
      addExpense,
      deleteExpense,
      saveSubscription,
      updateSubscriptionDay,
      updateSubscriptionSettings,
      toggleSubscriptionPaid,
      deleteSubscription,
      saveBill,
      toggleBillPaid,
      deleteBill,
      addTenant,
      recordTenantPayment,
      deleteTenant,
      addDebt,
      addDebtPartialPayment,
      toggleDebtSettled,
      deleteDebt,
      buildLiveMonthArchive,
      closeAndLockMonth,
      setArchiveLocked,
      updateArchiveRecord,
    ]
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold(): HouseholdContextValue {
  const ctx = useContext(HouseholdContext);
  if (!ctx) throw new Error('useHousehold must be used inside HouseholdProvider');
  return ctx;
}

export { getCurrentMonthKey };
