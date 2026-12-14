import React, { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Calendar,
  CheckCircle2,
  Milk,
  Plus,
  Save,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useHousehold } from '../../context/HouseholdContext';
import { getT } from '../../i18n/translations';
import { DailyEntryStatus, SubscriptionDoc } from '../../types/household';
import {
  formatDisplayDate,
  formatINR,
  formatLoggedStamp,
  formatMonthLabel,
  getCurrentMonthKey,
  getDaysInMonth,
  getFirstWeekdayOfMonth,
  getTodayISO,
  isPastDate,
} from '../../utils/format';
import { PastDayConfirmRequest } from '../PastDayConfirmModal';

interface CalculatorsTabProps {
  initialSubTab?: 'rate' | 'milk';
  onRequestPastDayConfirm: (req: PastDayConfirmRequest) => void;
}

type RateUnitType = 'kg' | 'L' | 'dozen' | 'pcs';
type InputQtyUnit = 'g' | 'kg' | 'ml' | 'L' | 'pcs';

export function CalculatorsTab({
  initialSubTab = 'rate',
  onRequestPastDayConfirm,
}: CalculatorsTabProps) {
  const {
    lang,
    inventory,
    subscriptions,
    markItemBought,
    addExpense,
    saveSubscription,
    updateSubscriptionDay,
    updateSubscriptionSettings,
    toggleSubscriptionPaid,
    deleteSubscription,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const [subTab, setSubTab] = useState<'rate' | 'milk'>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // --- SUB-TAB A: RATE x QUANTITY CALCULATOR ---
  const [calcMode, setCalcMode] = useState<'byWeight' | 'byMoney'>('byWeight');
  const [rateValue, setRateValue] = useState('40');
  const [rateUnit, setRateUnit] = useState<RateUnitType>('kg');
  const [qtyValue, setQtyValue] = useState('500');
  const [qtyUnit, setQtyUnit] = useState<InputQtyUnit>('g');
  const [moneyBudget, setMoneyBudget] = useState('50');

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [customSaveName, setCustomSaveName] = useState('');
  const [savingCalc, setSavingCalc] = useState(false);

  const numericRate = Math.max(0, Number(rateValue) || 0);
  const numericQty = Math.max(0, Number(qtyValue) || 0);
  const numericMoney = Math.max(0, Number(moneyBudget) || 0);

  // Compute exact result live
  const calcResult = useMemo(() => {
    if (calcMode === 'byWeight') {
      let normalizedInRateUnit = numericQty;
      if (rateUnit === 'kg') {
        normalizedInRateUnit = qtyUnit === 'g' ? numericQty / 1000 : numericQty;
      } else if (rateUnit === 'L') {
        normalizedInRateUnit = qtyUnit === 'ml' ? numericQty / 1000 : numericQty;
      } else if (rateUnit === 'dozen') {
        normalizedInRateUnit = qtyUnit === 'pcs' ? numericQty / 12 : numericQty;
      }
      const cost = Math.round(numericRate * normalizedInRateUnit * 100) / 100;
      return {
        cost,
        qtyInBase: Math.round(normalizedInRateUnit * 1000) / 1000,
        displayQty: `${numericQty} ${qtyUnit}`,
        saveQty: numericQty,
        saveUnit: qtyUnit,
      };
    } else {
      const baseQty = numericRate > 0 ? numericMoney / numericRate : 0;
      let displayQty = '0';
      let saveQty = Math.round(baseQty * 1000) / 1000;
      let saveUnit: string = rateUnit;
      if (rateUnit === 'kg') {
        const grams = Math.round(baseQty * 1000);
        displayQty =
          grams >= 1000
            ? `${(grams / 1000).toFixed(2).replace(/\.?0+$/, '')} kg (${grams} g)`
            : `${grams} g`;
        if (grams < 1000) {
          saveQty = grams;
          saveUnit = 'g';
        }
      } else if (rateUnit === 'L') {
        const ml = Math.round(baseQty * 1000);
        displayQty =
          ml >= 1000
            ? `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L (${ml} ml)`
            : `${ml} ml`;
        if (ml < 1000) {
          saveQty = ml;
          saveUnit = 'ml';
        }
      } else if (rateUnit === 'dozen') {
        const pcs = Math.round(baseQty * 12 * 10) / 10;
        displayQty = `${pcs} pcs`;
        saveQty = pcs;
        saveUnit = 'pcs';
      } else {
        const pcs = Math.round(baseQty * 100) / 100;
        displayQty = `${pcs} pcs`;
        saveQty = pcs;
        saveUnit = 'pcs';
      }
      return {
        cost: numericMoney,
        qtyInBase: baseQty,
        displayQty,
        saveQty,
        saveUnit,
      };
    }
  }, [calcMode, numericRate, rateUnit, numericQty, qtyUnit, numericMoney]);

  const matchingCatalogItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return inventory.filter((i) => i.category === 'vegetables_fruits' || i.category === 'staples').slice(0, 12);
    return inventory.filter((i) => i.searchKeywords.includes(q)).slice(0, 12);
  }, [inventory, itemSearch]);

  const handleSaveCalculation = async (e: React.FormEvent) => {
    e.preventDefault();
    const matched = inventory.find((i) => i.id === selectedItemId);
    const title = matched
      ? `${matched.nameHi} (${matched.nameEn})`
      : customSaveName.trim() || itemSearch.trim();
    if (!title) return;

    setSavingCalc(true);
    try {
      if (matched) {
        await markItemBought(matched, calcResult.saveQty, calcResult.saveUnit, calcResult.cost);
      } else {
        await addExpense({
          date: getTodayISO(),
          category: 'grocery',
          title,
          qty: calcResult.saveQty,
          unit: calcResult.saveUnit,
          amount: calcResult.cost,
        });
      }
      showToast(t.savedToExpense);
      setSaveModalOpen(false);
      setItemSearch('');
      setSelectedItemId('');
      setCustomSaveName('');
    } finally {
      setSavingCalc(false);
    }
  };

  // --- SUB-TAB B: DAILY MILK & SUBSCRIPTIONS ---
  const currentMonthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();
  const monthSubs = useMemo(
    () => subscriptions.filter((s) => s.monthKey === currentMonthKey),
    [subscriptions, currentMonthKey]
  );

  const [activeSubId, setActiveSubId] = useState<string>('');
  const [creatingMilk, setCreatingMilk] = useState(false);

  const activeSub: SubscriptionDoc | null = useMemo(() => {
    if (monthSubs.length === 0) return null;
    return monthSubs.find((s) => s.id === activeSubId) || monthSubs.find((s) => s.baseKey === 'milk') || monthSubs[0];
  }, [monthSubs, activeSubId]);

  const [editSettingsOpen, setEditSettingsOpen] = useState(false);
  const [settingsQty, setSettingsQty] = useState('2');
  const [settingsRate, setSettingsRate] = useState('66');

  const [addSubModalOpen, setAddSubModalOpen] = useState(false);
  const [newSubEn, setNewSubEn] = useState('');
  const [newSubHi, setNewSubHi] = useState('');
  const [newSubUnit, setNewSubUnit] = useState('pcs');
  const [newSubQty, setNewSubQty] = useState('1');
  const [newSubRate, setNewSubRate] = useState('10');

  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [customDayQty, setCustomDayQty] = useState('1');

  const handleInitDefaultMilk = async () => {
    setCreatingMilk(true);
    try {
      await saveSubscription({
        baseKey: 'milk',
        monthKey: currentMonthKey,
        nameEn: 'Milk (Doodh)',
        nameHi: 'दूध (Doodh)',
        unit: 'L',
        defaultQty: 2,
        ratePerUnit: 66,
      });
      showToast(lang === 'hi' ? 'दूध का मासिक कैलेंडर तैयार हो गया!' : 'Milk calendar initialized!');
    } finally {
      setCreatingMilk(false);
    }
  };

  const handleAddSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubEn.trim() && !newSubHi.trim()) return;
    const baseKey = `sub_${Date.now()}`;
    await saveSubscription({
      baseKey,
      monthKey: currentMonthKey,
      nameEn: newSubEn.trim() || newSubHi.trim(),
      nameHi: newSubHi.trim() || newSubEn.trim(),
      unit: newSubUnit || 'pcs',
      defaultQty: Number(newSubQty) || 1,
      ratePerUnit: Number(newSubRate) || 0,
    });
    setAddSubModalOpen(false);
    setNewSubEn('');
    setNewSubHi('');
    showToast(lang === 'hi' ? 'नया रोज़ाना हिसाब जुड़ गया' : 'Daily subscription added');
  };

  const daysInMonth = getDaysInMonth(currentMonthKey);
  const firstWeekday = getFirstWeekdayOfMonth(currentMonthKey);

  const subTotals = useMemo(() => {
    if (!activeSub) return { totalQty: 0, totalBill: 0, loggedDays: 0 };
    let totalQty = 0;
    let loggedDays = 0;
    Object.values(activeSub.dailyEntries || {}).forEach((entry) => {
      totalQty += Number(entry.qty) || 0;
      loggedDays += 1;
    });
    const roundedQty = Math.round(totalQty * 100) / 100;
    const totalBill = Math.round(roundedQty * activeSub.ratePerUnit * 100) / 100;
    return { totalQty: roundedQty, totalBill, loggedDays };
  }, [activeSub]);

  const applyDayStatus = async (dayNum: number, status: DailyEntryStatus, qty: number) => {
    if (!activeSub) return;
    const dayKey = String(dayNum).padStart(2, '0');
    const dateStr = `${currentMonthKey}-${dayKey}`;
    const existingEntry = activeSub.dailyEntries?.[dayKey];

    const doSave = async () => {
      await updateSubscriptionDay(activeSub, dayKey, {
        status,
        qty: Math.max(0, Math.round(qty * 100) / 100),
        loggedByName: '',
        loggedByUid: '',
        updatedAtIso: new Date().toISOString(),
      });
      setSelectedDay(null);
    };

    // SAFETY RULE 1: Past-day edits require 3-Step Confirmation
    if (isPastDate(dateStr)) {
      const originalText = existingEntry
        ? `${existingEntry.qty} ${activeSub.unit} (${existingEntry.status})`
        : lang === 'hi'
          ? 'दर्ज नहीं था'
          : 'Not logged';
      const newText = `${qty} ${activeSub.unit} (${status})`;
      setSelectedDay(null);
      onRequestPastDayConfirm({
        dateStr,
        originalSummary: originalText,
        newSummary: newText,
        onConfirm: doSave,
      });
      return;
    }

    await doSave();
  };

  const weekdays =
    lang === 'hi'
      ? ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="space-y-5">
      {/* Dual Calculator Sub-Tab Selector */}
      <div className="inline-flex p-1 bg-[#F4EFE6] rounded-2xl border border-[#E6DDD0]">
        <button
          type="button"
          onClick={() => setSubTab('rate')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'rate' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
          }`}
        >
          <Calculator className="w-4 h-4 text-[#C25E00]" />
          {t.calcRateQty}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('milk')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'milk' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
          }`}
        >
          <Milk className="w-4 h-4 text-[#1B6B46]" />
          {t.calcMilk}
        </button>
      </div>

      {subTab === 'rate' ? (
        /* A) RATE x QUANTITY SABZI / KIRANA CALCULATOR */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E6DDD0] rounded-2xl p-5 sm:p-6 space-y-5">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#FBF8F3] border border-[#E6DDD0] rounded-xl">
              <button
                type="button"
                onClick={() => setCalcMode('byWeight')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer ${
                  calcMode === 'byWeight'
                    ? 'bg-[#C25E00] text-white'
                    : 'text-[#63594D] hover:text-[#1F1A14]'
                }`}
              >
                {t.modeByWeight}
              </button>
              <button
                type="button"
                onClick={() => setCalcMode('byMoney')}
                className={`min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer ${
                  calcMode === 'byMoney'
                    ? 'bg-[#C25E00] text-white'
                    : 'text-[#63594D] hover:text-[#1F1A14]'
                }`}
              >
                {t.modeByMoney}
              </button>
            </div>

            {/* Rate Input */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.ratePerUnit}</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rateValue}
                  onChange={(e) => setRateValue(e.target.value)}
                  className="w-full min-h-[52px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xl font-bold font-mono tabular-nums"
                  placeholder="40"
                />
                <select
                  value={rateUnit}
                  onChange={(e) => {
                    const next = e.target.value as RateUnitType;
                    setRateUnit(next);
                    if (next === 'kg') setQtyUnit('g');
                    else if (next === 'L') setQtyUnit('ml');
                    else setQtyUnit('pcs');
                  }}
                  className="w-full min-h-[52px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base font-semibold"
                >
                  <option value="kg">{t.perKg}</option>
                  <option value="L">{t.perL}</option>
                  <option value="dozen">{t.perDozen}</option>
                  <option value="pcs">{t.perPc}</option>
                </select>
              </div>
            </div>

            {calcMode === 'byWeight' ? (
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.enterQty}</label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={qtyValue}
                    onChange={(e) => setQtyValue(e.target.value)}
                    className="w-full min-h-[52px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xl font-bold font-mono tabular-nums"
                    placeholder="500"
                  />
                  <select
                    value={qtyUnit}
                    onChange={(e) => setQtyUnit(e.target.value as InputQtyUnit)}
                    className="w-full min-h-[52px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base font-semibold"
                  >
                    {rateUnit === 'kg' && (
                      <>
                        <option value="g">g (ग्राम)</option>
                        <option value="kg">kg (किलो)</option>
                      </>
                    )}
                    {rateUnit === 'L' && (
                      <>
                        <option value="ml">ml (मिली)</option>
                        <option value="L">L (लीटर)</option>
                      </>
                    )}
                    {(rateUnit === 'dozen' || rateUnit === 'pcs') && (
                      <option value="pcs">pcs (पीस)</option>
                    )}
                  </select>
                </div>

                {/* Quick weight presets for parents */}
                {rateUnit === 'kg' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {[
                      { label: '250 g (पाव)', val: '250', u: 'g' as InputQtyUnit },
                      { label: '500 g (आधा किलो)', val: '500', u: 'g' as InputQtyUnit },
                      { label: '750 g', val: '750', u: 'g' as InputQtyUnit },
                      { label: '1 kg', val: '1', u: 'kg' as InputQtyUnit },
                      { label: '2 kg', val: '2', u: 'kg' as InputQtyUnit },
                    ].map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setQtyValue(p.val);
                          setQtyUnit(p.u);
                        }}
                        className="min-h-[38px] px-3 rounded-lg border border-[#E6DDD0] bg-[#FBF8F3] hover:bg-[#FEF3E2] text-xs font-semibold text-[#1F1A14] cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.enterMoney}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={moneyBudget}
                  onChange={(e) => setMoneyBudget(e.target.value)}
                  className="w-full min-h-[52px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xl font-bold font-mono tabular-nums"
                  placeholder="50"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  {['20', '50', '100', '200', '500'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setMoneyBudget(amt)}
                      className="min-h-[38px] px-3.5 rounded-lg border border-[#E6DDD0] bg-[#FBF8F3] hover:bg-[#FEF3E2] text-xs font-semibold font-mono text-[#1F1A14] cursor-pointer"
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Live Output Card */}
          <div className="lg:col-span-5 bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-5">
            <p className="text-sm font-semibold text-[#63594D]">
              {calcMode === 'byWeight' ? t.totalCost : t.exactQuantity}
            </p>
            <div className="rounded-2xl bg-[#FEF3E2] border border-[#F3D5A5] p-5 text-center space-y-1">
              <p className="text-4xl font-bold font-mono tabular-nums text-[#C25E00]">
                {calcMode === 'byWeight' ? formatINR(calcResult.cost) : calcResult.displayQty}
              </p>
              <p className="text-sm font-medium text-[#63594D]">
                {calcMode === 'byWeight'
                  ? `${calcResult.displayQty} @ ₹${numericRate}/${rateUnit}`
                  : `${formatINR(calcResult.cost)} @ ₹${numericRate}/${rateUnit}`}
              </p>
            </div>

            <button
              type="button"
              disabled={calcResult.cost <= 0}
              onClick={() => setSaveModalOpen(true)}
              className="w-full min-h-[52px] rounded-xl bg-[#1B6B46] hover:bg-[#145537] disabled:opacity-40 text-white text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-5 h-5" />
              {t.saveToExpenseInv}
            </button>
          </div>
        </div>
      ) : (
        /* B) DAILY MILK & SUBSCRIPTION CALCULATOR */
        <div className="space-y-5">
          {monthSubs.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#E8F5EE] text-[#1B6B46] mx-auto flex items-center justify-center">
                <Milk className="w-7 h-7" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-xl font-bold text-[#1F1A14]">
                  {lang === 'hi' ? 'दूध का रोज़ाना कैलेंडर शुरू करें' : 'Start Your Daily Milk Calendar'}
                </h2>
                <p className="text-sm text-[#63594D]">
                  {lang === 'hi'
                    ? `${formatMonthLabel(currentMonthKey, lang)} के लिए रोज़ाना दूध (2 L @ ₹66/L) का हिसाब एक टैप में शुरू करें।`
                    : `Start tracking daily Milk (default 2 L @ ₹66/L) for ${formatMonthLabel(currentMonthKey, lang)} in one tap.`}
                </p>
              </div>
              <button
                type="button"
                disabled={creatingMilk}
                onClick={() => void handleInitDefaultMilk()}
                className="min-h-[50px] px-6 rounded-xl bg-[#1B6B46] hover:bg-[#145537] text-white text-base font-semibold cursor-pointer"
              >
                {creatingMilk
                  ? '...'
                  : lang === 'hi'
                    ? 'दूध कैलेंडर शुरू करें (2 L @ ₹66)'
                    : 'Start Milk Tracker (2 L @ ₹66)'}
              </button>
            </div>
          ) : (
            activeSub && (
              <>
                {/* Subscription Switcher + Add New */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 overflow-x-auto">
                    {monthSubs.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveSubId(sub.id)}
                        className={`min-h-[44px] px-4 rounded-xl border text-sm font-semibold whitespace-nowrap cursor-pointer ${
                          activeSub.id === sub.id
                            ? 'bg-[#1F1A14] text-white border-[#1F1A14]'
                            : 'bg-white text-[#63594D] border-[#E6DDD0]'
                        }`}
                      >
                        {lang === 'hi' ? sub.nameHi : sub.nameEn}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddSubModalOpen(true)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#E6DDD0] bg-white hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#C25E00]" />
                    {t.addSubscription}
                  </button>
                </div>

                {/* Live Summary + Rate Bar */}
                <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                  <div>
                    <p className="text-xs font-semibold text-[#63594D]">
                      {formatMonthLabel(currentMonthKey, lang)} · {t.totalMonthQty}
                    </p>
                    <p className="text-2xl font-bold font-mono tabular-nums text-[#1F1A14] mt-0.5">
                      {subTotals.totalQty} {activeSub.unit}
                    </p>
                    <p className="text-xs text-[#63594D] mt-0.5">
                      {t.defaultDailyQty}: {activeSub.defaultQty} {activeSub.unit} · {formatINR(activeSub.ratePerUnit)}/{activeSub.unit}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#63594D]">{t.totalMonthBill}</p>
                    <p className="text-3xl font-bold font-mono tabular-nums text-[#C25E00] mt-0.5">
                      {formatINR(subTotals.totalBill)}
                    </p>
                    {activeSub.loggedByName && (
                      <p className="text-xs text-[#63594D] mt-0.5">
                        {formatLoggedStamp(activeSub.loggedByName, activeSub.updatedAt, lang)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 md:justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsQty(String(activeSub.defaultQty));
                        setSettingsRate(String(activeSub.ratePerUnit));
                        setEditSettingsOpen(true);
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-sm font-semibold text-[#1F1A14] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Settings2 className="w-4 h-4" />
                      {t.edit}
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleSubscriptionPaid(activeSub)}
                      className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        activeSub.isPaid
                          ? 'bg-[#1B6B46] text-white'
                          : 'bg-[#FEF7E0] border border-[#E6C57A] text-[#B45309]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {activeSub.isPaid ? t.paid : t.pending}
                    </button>

                    {activeSub.baseKey !== 'milk' && (
                      <button
                        type="button"
                        onClick={() => void deleteSubscription(activeSub.id)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#F3C5C5] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                        aria-label={t.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Interactive Monthly Calendar */}
                <div className="bg-white border border-[#E6DDD0] rounded-2xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-[#C25E00]" />
                      <h3 className="text-base font-bold text-[#1F1A14]">
                        {formatMonthLabel(currentMonthKey, lang)}
                      </h3>
                    </div>
                    <p className="text-xs text-[#63594D]">{t.tapDateHint}</p>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#63594D]">
                    {weekdays.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {Array.from({ length: firstWeekday }).map((_, i) => (
                      <div key={`empty_${i}`} />
                    ))}
                    {Array.from({ length: daysInMonth }, (_, idx) => {
                      const dayNum = idx + 1;
                      const dayKey = String(dayNum).padStart(2, '0');
                      const dateStr = `${currentMonthKey}-${dayKey}`;
                      const entry = activeSub.dailyEntries?.[dayKey];
                      const isToday = dateStr === todayISO;

                      let cellStyle = 'bg-[#FBF8F3] border-[#E6DDD0] text-[#1F1A14]';
                      if (entry?.status === 'default') {
                        cellStyle = 'bg-[#E8F5EE] border-[#A7D7BC] text-[#1B6B46]';
                      } else if (entry?.status === 'extra') {
                        cellStyle = 'bg-[#FEF3E2] border-[#E8B76E] text-[#9A4A00]';
                      } else if (entry?.status === 'less') {
                        cellStyle = 'bg-[#FEF7E0] border-[#E6C57A] text-[#B45309]';
                      } else if (entry?.status === 'skipped') {
                        cellStyle = 'bg-[#FDECEC] border-[#F3BABA] text-[#B91C1C]';
                      }

                      return (
                        <button
                          key={dayKey}
                          type="button"
                          onClick={() => {
                            setSelectedDay(dayNum);
                            setCustomDayQty(String(entry ? entry.qty : activeSub.defaultQty));
                          }}
                          className={`min-h-[58px] sm:min-h-[66px] rounded-xl border p-1.5 flex flex-col items-center justify-center transition-transform active:scale-95 cursor-pointer ${cellStyle} ${
                            isToday ? 'ring-2 ring-[#C25E00]' : ''
                          }`}
                        >
                          <span className="text-sm font-bold tabular-nums">{dayNum}</span>
                          <span className="text-[11px] font-mono font-semibold tabular-nums mt-0.5">
                            {entry ? (entry.qty === 0 ? '0' : `${entry.qty}${activeSub.unit}`) : '—'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* Save Calculation to Expense & Inventory Modal */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSaveCalculation(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.saveToExpenseInv}</h3>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] p-3.5 flex items-center justify-between text-sm">
              <span className="font-semibold text-[#1F1A14]">
                {calcResult.saveQty} {calcResult.saveUnit}
              </span>
              <span className="font-bold font-mono tabular-nums text-[#C25E00] text-base">
                {formatINR(calcResult.cost)}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">
                {t.selectOrTypeItem}
              </label>
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => {
                  setItemSearch(e.target.value);
                  setCustomSaveName(e.target.value);
                  setSelectedItemId('');
                }}
                placeholder={t.searchPlaceholder}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
            </div>

            <div className="max-h-44 overflow-y-auto divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-xl">
              {matchingCatalogItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    setSelectedItemId(it.id);
                    setItemSearch(lang === 'hi' ? it.nameHi : it.nameEn);
                  }}
                  className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between cursor-pointer ${
                    selectedItemId === it.id ? 'bg-[#FEF3E2] font-bold text-[#C25E00]' : 'bg-white'
                  }`}
                >
                  <span>
                    {it.emoji} {lang === 'hi' ? it.nameHi : it.nameEn}
                  </span>
                  <span className="text-xs text-[#63594D]">
                    {lang === 'hi' ? it.nameEn : it.nameHi}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingCalc || (!selectedItemId && !customSaveName.trim() && !itemSearch.trim())}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {savingCalc ? '...' : t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Day Entry Action Modal (Milk / Subscription) */}
      {selectedDay !== null && activeSub && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#1F1A14]">
                  {formatDisplayDate(
                    `${currentMonthKey}-${String(selectedDay).padStart(2, '0')}`,
                    lang
                  )}
                </h3>
                <p className="text-xs text-[#63594D]">
                  {lang === 'hi' ? activeSub.nameHi : activeSub.nameEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void applyDayStatus(selectedDay, 'default', activeSub.defaultQty)}
                className="min-h-[52px] rounded-xl bg-[#E8F5EE] border border-[#A7D7BC] text-[#1B6B46] font-bold text-sm cursor-pointer"
              >
                {t.dayDefault} ({activeSub.defaultQty} {activeSub.unit})
              </button>
              <button
                type="button"
                onClick={() => void applyDayStatus(selectedDay, 'skipped', 0)}
                className="min-h-[52px] rounded-xl bg-[#FDECEC] border border-[#F3BABA] text-[#B91C1C] font-bold text-sm cursor-pointer"
              >
                {t.daySkipped}
              </button>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#F0E9DE]">
              <label className="block text-sm font-semibold text-[#1F1A14]">
                {t.dayExtra} / {t.dayLess} ({activeSub.unit})
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={customDayQty}
                  onChange={(e) => setCustomDayQty(e.target.value)}
                  className="flex-1 min-h-[48px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-lg font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const q = Math.max(0, Number(customDayQty) || 0);
                    const status: DailyEntryStatus =
                      q === 0
                        ? 'skipped'
                        : q > activeSub.defaultQty
                          ? 'extra'
                          : q < activeSub.defaultQty
                            ? 'less'
                            : 'default';
                    void applyDayStatus(selectedDay, status, q);
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Milk / Subscription Settings Modal */}
      {editSettingsOpen && activeSub && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.milkSettings}</h3>
              <button
                type="button"
                onClick={() => setEditSettingsOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">
                  {t.defaultDailyQty} ({activeSub.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={settingsQty}
                  onChange={(e) => setSettingsQty(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono text-base"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">
                  {t.ratePerUnitShort}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={settingsRate}
                  onChange={(e) => setSettingsRate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono text-base"
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEditSettingsOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await updateSubscriptionSettings(
                    activeSub,
                    Number(settingsQty) || 0,
                    Number(settingsRate) || 0
                  );
                  setEditSettingsOpen(false);
                  showToast(lang === 'hi' ? 'सेटिंग अपडेट हो गई' : 'Settings updated');
                }}
                className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Daily Subscription Modal */}
      {addSubModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleAddSubscription(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.addSubscription}</h3>
              <button
                type="button"
                onClick={() => setAddSubModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.itemNameHi}</label>
              <input
                type="text"
                value={newSubHi}
                onChange={(e) => setNewSubHi(e.target.value)}
                placeholder="जैसे: अख़बार / पानी कैन"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.itemNameEn}</label>
              <input
                type="text"
                value={newSubEn}
                onChange={(e) => setNewSubEn(e.target.value)}
                placeholder="e.g., Newspaper / Water Can"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1F1A14]">{t.qtyLabel}</label>
                <input
                  type="number"
                  step="any"
                  value={newSubQty}
                  onChange={(e) => setNewSubQty(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1F1A14]">{t.unitLabel}</label>
                <input
                  type="text"
                  value={newSubUnit}
                  onChange={(e) => setNewSubUnit(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#1F1A14]">{t.ratePerUnitShort}</label>
                <input
                  type="number"
                  step="any"
                  value={newSubRate}
                  onChange={(e) => setNewSubRate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAddSubModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={!newSubEn.trim() && !newSubHi.trim()}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
