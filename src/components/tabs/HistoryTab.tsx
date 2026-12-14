import React, { useMemo, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Lock,
  Printer,
  Share2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useHousehold } from '../../context/HouseholdContext';
import { getT } from '../../i18n/translations';
import { MonthlyArchiveDoc } from '../../types/household';
import {
  buildMonthlySummaryWhatsAppText,
  formatDisplayDate,
  formatINR,
  formatMonthLabel,
  getCurrentMonthKey,
  isPastDate,
} from '../../utils/format';
import { PastDayConfirmRequest } from '../PastDayConfirmModal';

interface HistoryTabProps {
  onRequestPastDayConfirm: (req: PastDayConfirmRequest) => void;
}

type ArchiveSectionKey =
  | 'money_settled'
  | 'milkman'
  | 'groceries'
  | 'electricity'
  | 'water'
  | 'rent_other';

export function HistoryTab({ onRequestPastDayConfirm }: HistoryTabProps) {
  const {
    lang,
    household,
    archives,
    expenses,
    bills,
    subscriptions,
    buildLiveMonthArchive,
    closeAndLockMonth,
    setArchiveLocked,
    updateArchiveRecord,
    deleteExpense,
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const currentMonthKey = getCurrentMonthKey();
  const liveCurrentMonth = useMemo(
    () => buildLiveMonthArchive(currentMonthKey),
    [buildLiveMonthArchive, currentMonthKey]
  );

  // Detect any past months that have raw data not yet archived
  const unarchivedPastMonths = useMemo(() => {
    const keys = new Set<string>();
    expenses.forEach((e) => {
      if (e.monthKey && e.monthKey < currentMonthKey) keys.add(e.monthKey);
    });
    bills.forEach((b) => {
      if (b.monthKey && b.monthKey < currentMonthKey) keys.add(b.monthKey);
    });
    subscriptions.forEach((s) => {
      if (s.monthKey && s.monthKey < currentMonthKey) keys.add(s.monthKey);
    });
    const archivedSet = new Set(archives.map((a) => a.monthKey));
    return Array.from(keys)
      .filter((k) => !archivedSet.has(k))
      .sort((a, b) => b.localeCompare(a));
  }, [expenses, bills, subscriptions, archives, currentMonthKey]);

  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [selectedIsLiveCurrent, setSelectedIsLiveCurrent] = useState(false);
  const [activeSection, setActiveSection] = useState<ArchiveSectionKey>('money_settled');

  // Password Unlock State (House9236)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [unlockedMonths, setUnlockedMonths] = useState<Record<string, boolean>>({});

  // Editable past-month overrides when unlocked
  const [editElecAmt, setEditElecAmt] = useState('');
  const [editWaterAmt, setEditWaterAmt] = useState('');
  const [editMilkAmt, setEditMilkAmt] = useState('');
  const [editGrocAmt, setEditGrocAmt] = useState('');
  const [closingMonth, setClosingMonth] = useState(false);

  const activeArchive: MonthlyArchiveDoc | null = useMemo(() => {
    if (!selectedMonthKey) return null;
    if (selectedIsLiveCurrent) {
      return { ...liveCurrentMonth, isLocked: false };
    }
    const found = archives.find((a) => a.monthKey === selectedMonthKey);
    return found || null;
  }, [selectedMonthKey, selectedIsLiveCurrent, liveCurrentMonth, archives]);

  const isCurrentArchiveUnlocked = useMemo(() => {
    if (!activeArchive) return false;
    if (selectedIsLiveCurrent) return true;
    return !activeArchive.isLocked || Boolean(unlockedMonths[activeArchive.monthKey]);
  }, [activeArchive, selectedIsLiveCurrent, unlockedMonths]);

  const openMonthFolder = (monthKey: string, isLiveCurrent: boolean) => {
    setSelectedMonthKey(monthKey);
    setSelectedIsLiveCurrent(isLiveCurrent);
    setActiveSection('money_settled');
    const target = isLiveCurrent
      ? liveCurrentMonth
      : archives.find((a) => a.monthKey === monthKey);
    if (target) {
      setEditElecAmt(String(target.electricityBill.amount));
      setEditWaterAmt(String(target.waterBill.amount));
      setEditMilkAmt(String(target.milkSummary.totalBill));
      setEditGrocAmt(String(target.groceriesSummary.totalSpent));
    }
  };

  const handleCloseAndLock = async (monthKey: string) => {
    setClosingMonth(true);
    try {
      await closeAndLockMonth(monthKey);
      showToast(
        lang === 'hi'
          ? `${formatMonthLabel(monthKey, 'hi')} लॉक और आर्काइव हो गया 🔒`
          : `${formatMonthLabel(monthKey, 'en')} closed & locked 🔒`
      );
    } finally {
      setClosingMonth(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeArchive) return;
    if (passwordInput === 'House9236') {
      setUnlockedMonths((prev) => ({ ...prev, [activeArchive.monthKey]: true }));
      await setArchiveLocked(activeArchive.monthKey, false);
      setPasswordModalOpen(false);
      setPasswordInput('');
      setPasswordError('');
      setEditElecAmt(String(activeArchive.electricityBill.amount));
      setEditWaterAmt(String(activeArchive.waterBill.amount));
      setEditMilkAmt(String(activeArchive.milkSummary.totalBill));
      setEditGrocAmt(String(activeArchive.groceriesSummary.totalSpent));
      showToast(lang === 'hi' ? 'रिकॉर्ड एडिट के लिए अनलॉक हो गया 🔓' : 'Unlocked for editing 🔓');
    } else {
      setPasswordError(t.wrongPassword);
    }
  };

  const handleRelock = async () => {
    if (!activeArchive) return;
    setUnlockedMonths((prev) => ({ ...prev, [activeArchive.monthKey]: false }));
    await setArchiveLocked(activeArchive.monthKey, true);
    showToast(lang === 'hi' ? 'महीना दोबारा लॉक हो गया 🔒' : 'Month re-locked 🔒');
  };

  const handleSaveUnlockedArchivePatch = async () => {
    if (!activeArchive || selectedIsLiveCurrent || !isCurrentArchiveUnlocked) return;
    const elec = Math.max(0, Number(editElecAmt) || 0);
    const water = Math.max(0, Number(editWaterAmt) || 0);
    const milk = Math.max(0, Number(editMilkAmt) || 0);
    const groc = Math.max(0, Number(editGrocAmt) || 0);

    const otherBillsSum = activeArchive.rentAndOtherBills
      .filter((r) => r.category !== 'rent')
      .reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const totalBills = elec + water + otherBillsSum;
    const totalExpenses = Math.round((groc + milk + totalBills) * 100) / 100;
    const netBalance =
      Math.round((activeArchive.moneySettled.totalRentCollected - totalExpenses) * 100) / 100;

    await updateArchiveRecord({
      ...activeArchive,
      electricityBill: { ...activeArchive.electricityBill, amount: elec },
      waterBill: { ...activeArchive.waterBill, amount: water },
      milkSummary: { ...activeArchive.milkSummary, totalBill: milk },
      groceriesSummary: { ...activeArchive.groceriesSummary, totalSpent: groc },
      moneySettled: {
        ...activeArchive.moneySettled,
        totalGroceries: groc,
        totalMilk: milk,
        totalBills,
        totalExpenses,
        netBalance,
      },
    });
    showToast(lang === 'hi' ? 'बदलाव सेव हो गए' : 'Archive edits saved');
  };

  const handleShareWhatsApp = (archive: MonthlyArchiveDoc) => {
    const text = buildMonthlySummaryWhatsAppText(
      archive,
      household?.houseName || 'Apna Ghar'
    );
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(
      lang === 'hi'
        ? 'मासिक सारांश WhatsApp के लिए तैयार और कॉपी हो गया!'
        : 'Monthly summary ready for WhatsApp & copied!'
    );
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const sectionButtons: Array<{ key: ArchiveSectionKey; label: string }> = [
    { key: 'money_settled', label: t.secMoneySettled },
    { key: 'milkman', label: t.secMilkman },
    { key: 'groceries', label: t.secGroceries },
    { key: 'electricity', label: t.secElectricity },
    { key: 'water', label: t.secWater },
    { key: 'rent_other', label: t.secRentOther },
  ];

  // Live current month grocery expenses (with Safety Rule 1 delete guard for past days)
  const currentMonthGroceryDocs = useMemo(
    () => expenses.filter((e) => e.monthKey === currentMonthKey && e.category === 'grocery'),
    [expenses, currentMonthKey]
  );

  // --- DETAIL FOLDER VIEW (6-Section Menu + Lock + Bilingual Print/WhatsApp) ---
  if (activeArchive) {
    return (
      <div className="space-y-5">
        {/* Top Action Bar (Hidden on Print) */}
        <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedMonthKey(null)}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-sm font-semibold text-[#1F1A14] hover:bg-[#F4EFE6] inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
            {t.historyTitle}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {!selectedIsLiveCurrent && (
              isCurrentArchiveUnlocked ? (
                <button
                  type="button"
                  onClick={() => void handleRelock()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1F1A14] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {t.relockMonth}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPasswordInput('');
                    setPasswordError('');
                    setPasswordModalOpen(true);
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#E6C57A] bg-[#FEF7E0] text-[#B45309] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  {t.unlockToEdit}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => handleShareWhatsApp(activeArchive)}
              className="min-h-[44px] px-4 rounded-xl bg-[#1B6B46] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              {t.shareWhatsApp}
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="min-h-[44px] px-4 rounded-xl border border-[#E6DDD0] bg-white hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {t.downloadPrintPdf}
            </button>
          </div>
        </div>

        {/* Folder Title & Lock Status */}
        <div className="no-print bg-white border border-[#E6DDD0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-[#1F1A14]">
              {lang === 'hi' ? activeArchive.labelHi : activeArchive.labelEn}
            </h2>
            <p className="text-xs text-[#63594D] mt-0.5">
              {selectedIsLiveCurrent
                ? t.currentMonthLive
                : isCurrentArchiveUnlocked
                  ? t.unlockedBadge
                  : t.lockedBadge}
              {activeArchive.archivedByName ? ` · ${activeArchive.archivedByName}` : ''}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-[#63594D]">
              {lang === 'hi' ? 'शुद्ध शेष (Net Settled)' : 'Net Settled'}
            </p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums ${
                activeArchive.moneySettled.netBalance >= 0 ? 'text-[#1B6B46]' : 'text-[#B91C1C]'
              }`}
            >
              {formatINR(activeArchive.moneySettled.netBalance)}
            </p>
          </div>
        </div>

        {/* 6-Section Menu Navigation */}
        <div className="no-print grid grid-cols-2 sm:grid-cols-3 gap-2">
          {sectionButtons.map((sec) => (
            <button
              key={sec.key}
              type="button"
              onClick={() => setActiveSection(sec.key)}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                activeSection === sec.key
                  ? 'bg-[#C25E00] text-white border-[#C25E00]'
                  : 'bg-white text-[#1F1A14] border-[#E6DDD0] hover:bg-[#FBF8F3]'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        {/* Active Section Panel */}
        <div className="no-print bg-white border border-[#E6DDD0] rounded-2xl p-5 sm:p-6 space-y-4">
          {activeSection === 'money_settled' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.secMoneySettled}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#E8F5EE] p-4">
                  <p className="text-xs font-semibold text-[#1B6B46]">{t.rentCollected}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#1B6B46] mt-1">
                    {formatINR(activeArchive.moneySettled.totalRentCollected)}
                  </p>
                  <p className="text-xs text-[#1B6B46]/80 mt-0.5">
                    {t.rentPending}: {formatINR(activeArchive.moneySettled.totalRentPending)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FEF3E2] p-4">
                  <p className="text-xs font-semibold text-[#9A4A00]">{t.totalSpentMonth}</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#9A4A00] mt-1">
                    {formatINR(activeArchive.moneySettled.totalExpenses)}
                  </p>
                  <p className="text-xs text-[#9A4A00]/80 mt-0.5">
                    {lang === 'hi' ? 'राशन' : 'Groceries'}{' '}
                    {formatINR(activeArchive.moneySettled.totalGroceries)} ·{' '}
                    {lang === 'hi' ? 'दूध' : 'Milk'}{' '}
                    {formatINR(activeArchive.moneySettled.totalMilk)} ·{' '}
                    {lang === 'hi' ? 'बिल' : 'Bills'}{' '}
                    {formatINR(activeArchive.moneySettled.totalBills)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'milkman' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.secMilkman}</h3>
              <div className="grid grid-cols-3 gap-3 rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 text-center">
                <div>
                  <p className="text-xs text-[#63594D]">{t.totalMonthQty}</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#1F1A14]">
                    {activeArchive.milkSummary.totalQty} {activeArchive.milkSummary.unit}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#63594D]">{t.ratePerUnitShort}</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#1F1A14]">
                    {formatINR(activeArchive.milkSummary.ratePerUnit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#63594D]">{t.totalMonthBill}</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#C25E00]">
                    {formatINR(activeArchive.milkSummary.totalBill)}
                  </p>
                </div>
              </div>

              {!selectedIsLiveCurrent && isCurrentArchiveUnlocked && (
                <div className="flex items-end gap-3 pt-2">
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {lang === 'hi' ? 'दूध का अंतिम बिल बदलें (₹)' : 'Edit Final Milk Bill (₹)'}
                    </label>
                    <input
                      type="number"
                      value={editMilkAmt}
                      onChange={(e) => setEditMilkAmt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveUnlockedArchivePatch()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.save}
                  </button>
                </div>
              )}

              {activeArchive.milkSummary.dailySummary.length > 0 && (
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {activeArchive.milkSummary.dailySummary.map((d) => (
                    <div
                      key={d.day}
                      className="rounded-lg border border-[#E6DDD0] bg-[#FBF8F3] p-2 text-center text-xs"
                    >
                      <span className="font-bold text-[#1F1A14]">{d.day}</span>
                      <p className="font-mono text-[#63594D]">
                        {d.qty} {activeArchive.milkSummary.unit}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === 'groceries' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#1F1A14]">{t.secGroceries}</h3>
                <span className="text-lg font-bold font-mono tabular-nums text-[#C25E00]">
                  {formatINR(activeArchive.groceriesSummary.totalSpent)}
                </span>
              </div>

              {!selectedIsLiveCurrent && isCurrentArchiveUnlocked && (
                <div className="flex items-end gap-3">
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {lang === 'hi' ? 'कुल राशन राशि बदलें (₹)' : 'Edit Groceries Total (₹)'}
                    </label>
                    <input
                      type="number"
                      value={editGrocAmt}
                      onChange={(e) => setEditGrocAmt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveUnlockedArchivePatch()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.save}
                  </button>
                </div>
              )}

              {selectedIsLiveCurrent ? (
                currentMonthGroceryDocs.length > 0 ? (
                  <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-xl overflow-hidden">
                    {currentMonthGroceryDocs.map((g) => (
                      <div key={g.id} className="p-3.5 bg-white flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#1F1A14]">{g.title}</p>
                          <p className="text-xs text-[#63594D]">
                            {formatDisplayDate(g.date, lang)} · {g.qty} {g.unit} · {g.loggedByName}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold font-mono tabular-nums text-sm text-[#1F1A14]">
                            {formatINR(g.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isPastDate(g.date)) {
                                onRequestPastDayConfirm({
                                  dateStr: g.date,
                                  originalSummary: `${g.title} (${formatINR(g.amount)})`,
                                  newSummary: lang === 'hi' ? 'खर्च हटाना' : 'Delete expense',
                                  onConfirm: () => deleteExpense(g.id),
                                });
                              } else {
                                void deleteExpense(g.id);
                              }
                            }}
                            className="min-h-[38px] min-w-[38px] rounded-lg border border-[#E6DDD0] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                            aria-label={t.delete}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[#63594D]">—</p>
                )
              ) : activeArchive.groceriesSummary.items.length > 0 ? (
                <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-xl overflow-hidden">
                  {activeArchive.groceriesSummary.items.map((g, idx) => (
                    <div key={`${g.date}_${idx}`} className="p-3.5 bg-white flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1F1A14]">{g.title}</p>
                        <p className="text-xs text-[#63594D]">
                          {formatDisplayDate(g.date, lang)} · {g.qty} {g.unit} · {g.loggedByName}
                        </p>
                      </div>
                      <span className="font-bold font-mono tabular-nums text-sm text-[#1F1A14]">
                        {formatINR(g.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#63594D]">—</p>
              )}
            </div>
          )}

          {activeSection === 'electricity' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.secElectricity}</h3>
              <div className="rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#1F1A14]">{t.billElectricity}</p>
                  <p className="text-xs text-[#63594D] mt-0.5">
                    {activeArchive.electricityBill.paidDate
                      ? `${t.paid}: ${formatDisplayDate(activeArchive.electricityBill.paidDate, lang)}`
                      : activeArchive.electricityBill.status}
                  </p>
                </div>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#1F1A14]">
                  {formatINR(activeArchive.electricityBill.amount)}
                </span>
              </div>

              {!selectedIsLiveCurrent && isCurrentArchiveUnlocked && (
                <div className="flex items-end gap-3">
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {lang === 'hi' ? 'बिजली बिल बदलें (₹)' : 'Edit Electricity Bill (₹)'}
                    </label>
                    <input
                      type="number"
                      value={editElecAmt}
                      onChange={(e) => setEditElecAmt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveUnlockedArchivePatch()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.save}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeSection === 'water' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.secWater}</h3>
              <div className="rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#1F1A14]">{t.billWater}</p>
                  <p className="text-xs text-[#63594D] mt-0.5">
                    {activeArchive.waterBill.paidDate
                      ? `${t.paid}: ${formatDisplayDate(activeArchive.waterBill.paidDate, lang)}`
                      : activeArchive.waterBill.status}
                  </p>
                </div>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#1F1A14]">
                  {formatINR(activeArchive.waterBill.amount)}
                </span>
              </div>

              {!selectedIsLiveCurrent && isCurrentArchiveUnlocked && (
                <div className="flex items-end gap-3">
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs font-semibold text-[#1F1A14]">
                      {lang === 'hi' ? 'पानी बिल बदलें (₹)' : 'Edit Water Bill (₹)'}
                    </label>
                    <input
                      type="number"
                      value={editWaterAmt}
                      onChange={(e) => setEditWaterAmt(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveUnlockedArchivePatch()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                  >
                    {t.save}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeSection === 'rent_other' && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.secRentOther}</h3>
              {activeArchive.rentAndOtherBills.length > 0 ? (
                <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-xl overflow-hidden">
                  {activeArchive.rentAndOtherBills.map((item, i) => (
                    <div key={`${item.category}_${i}`} className="p-3.5 bg-white flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1F1A14]">
                          {lang === 'hi' ? item.labelHi : item.labelEn}
                        </p>
                        <p className="text-xs text-[#63594D]">
                          {item.status} {item.meta ? `· ${item.meta}` : ''}
                        </p>
                      </div>
                      <span
                        className={`font-bold font-mono tabular-nums text-sm ${
                          item.category === 'rent' ? 'text-[#1B6B46]' : 'text-[#1F1A14]'
                        }`}
                      >
                        {formatINR(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#63594D]">—</p>
              )}
            </div>
          )}
        </div>

        {/* PRINT-ONLY BILINGUAL (HINDI + ENGLISH) PDF STATEMENT */}
        <div className="hidden print-only space-y-6 p-4 text-black">
          <div className="border-b-2 border-black pb-3 flex justify-between items-end">
            <div>
              <h1 className="text-2xl font-bold">
                {household?.houseName || 'Apna Ghar'} — अपना घर
              </h1>
              <p className="text-sm">
                मासिक घरेलू हिसाब / Monthly Household Report
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold">
                {activeArchive.labelHi} / {activeArchive.labelEn}
              </p>
              <p className="text-xs">Family Code: {household?.familyCode}</p>
            </div>
          </div>

          <table className="w-full border-collapse text-sm">
            <tbody>
              <tr className="border-b">
                <td className="py-2 font-semibold">किराया प्राप्त / Total Rent Collected</td>
                <td className="py-2 text-right font-mono font-bold">
                  {formatINR(activeArchive.moneySettled.totalRentCollected)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-semibold">बकाया किराया / Rent Pending</td>
                <td className="py-2 text-right font-mono">
                  {formatINR(activeArchive.moneySettled.totalRentPending)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-semibold">
                  दूध का हिसाब / Milkman ({activeArchive.milkSummary.totalQty} {activeArchive.milkSummary.unit})
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINR(activeArchive.milkSummary.totalBill)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-semibold">
                  राशन और सब्ज़ी / Groceries ({activeArchive.groceriesSummary.itemsCount} items)
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINR(activeArchive.groceriesSummary.totalSpent)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-semibold">बिजली बिल / Electricity Bill</td>
                <td className="py-2 text-right font-mono">
                  {formatINR(activeArchive.electricityBill.amount)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-semibold">पानी बिल / Water Bill</td>
                <td className="py-2 text-right font-mono">
                  {formatINR(activeArchive.waterBill.amount)}
                </td>
              </tr>
              <tr className="border-b">
                <td className="py-2 font-bold">कुल खर्च / Total Expenses</td>
                <td className="py-2 text-right font-mono font-bold">
                  {formatINR(activeArchive.moneySettled.totalExpenses)}
                </td>
              </tr>
              <tr>
                <td className="py-3 text-base font-bold">शुद्ध शेष / Net Settled</td>
                <td className="py-3 text-right font-mono text-base font-bold">
                  {formatINR(activeArchive.moneySettled.netBalance)}
                </td>
              </tr>
            </tbody>
          </table>

          {activeArchive.rentAndOtherBills.length > 0 && (
            <div className="pt-2">
              <h2 className="text-base font-bold border-b pb-1 mb-2">
                किराया और अन्य बिल / Rent & Other Bills
              </h2>
              {activeArchive.rentAndOtherBills.map((r, i) => (
                <div key={i} className="flex justify-between text-xs py-1 border-b border-gray-200">
                  <span>
                    {r.labelHi} / {r.labelEn} ({r.status})
                  </span>
                  <span className="font-mono">{formatINR(r.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Unlock Password Modal (House9236) */}
        {passwordModalOpen && (
          <div className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <form
              onSubmit={(e) => void handlePasswordSubmit(e)}
              className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#1F1A14]">{t.enterPasswordTitle}</h3>
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-[#63594D]">{t.enterPasswordHint}</p>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setPasswordError('');
                }}
                placeholder="••••••••"
                autoFocus
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base font-mono"
              />
              {passwordError && (
                <p className="text-sm font-semibold text-[#B91C1C] bg-[#FDECEC] rounded-xl px-3.5 py-2.5">
                  {passwordError}
                </p>
              )}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(false)}
                  className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.unlockBtn}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- MAIN HISTORY MONTH LIST VIEW ---
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#1F1A14]">{t.historyTitle}</h1>
        <button
          type="button"
          disabled={closingMonth}
          onClick={() => void handleCloseAndLock(currentMonthKey)}
          className="min-h-[46px] px-4 rounded-xl bg-[#1F1A14] hover:bg-[#3A3128] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
        >
          <Lock className="w-4 h-4" />
          {closingMonth ? '...' : t.closeLockMonth}
        </button>
      </div>

      {/* Live Current Month Card */}
      <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => openMonthFolder(currentMonthKey, true)}
          className="text-left flex-1 space-y-1 cursor-pointer"
        >
          <p className="text-xs font-semibold text-[#C25E00]">{t.currentMonthLive}</p>
          <h2 className="text-xl font-bold text-[#1F1A14]">
            {formatMonthLabel(currentMonthKey, lang)}
          </h2>
          <p className="text-sm text-[#63594D] tabular-nums">
            {t.rentCollected}: {formatINR(liveCurrentMonth.moneySettled.totalRentCollected)} ·{' '}
            {t.totalSpentMonth}: {formatINR(liveCurrentMonth.moneySettled.totalExpenses)}
          </p>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleShareWhatsApp(liveCurrentMonth)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#1B6B46] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            WhatsApp
          </button>
          <button
            type="button"
            onClick={() => openMonthFolder(currentMonthKey, true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xs font-semibold text-[#1F1A14] inline-flex items-center gap-1 cursor-pointer"
          >
            {lang === 'hi' ? 'खोलें' : 'Open'}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Unarchived Previous Months Detected */}
      {unarchivedPastMonths.length > 0 && (
        <div className="bg-[#FEF7E0] border border-[#E6C57A] rounded-2xl p-4 space-y-3">
          <p className="text-sm font-bold text-[#9A4A00]">
            {lang === 'hi'
              ? 'पिछले महीने जिनका डेटा लॉक होने के लिए तैयार है:'
              : 'Previous months ready to archive & lock:'}
          </p>
          <div className="flex flex-wrap gap-2">
            {unarchivedPastMonths.map((mk) => (
              <button
                key={mk}
                type="button"
                onClick={() => void handleCloseAndLock(mk)}
                className="min-h-[42px] px-4 rounded-xl bg-white border border-[#E6C57A] text-sm font-semibold text-[#1F1A14] inline-flex items-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-[#B45309]" />
                {formatMonthLabel(mk, lang)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Archived Month & Year Cards */}
      {archives.length === 0 ? (
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#F4EFE6] text-[#63594D] mx-auto flex items-center justify-center">
            <Archive className="w-7 h-7" />
          </div>
          <p className="text-sm text-[#63594D] max-w-md mx-auto leading-relaxed">
            {t.noArchivesYet}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {archives.map((arc) => (
            <button
              key={arc.monthKey}
              type="button"
              onClick={() => openMonthFolder(arc.monthKey, false)}
              className="text-left bg-white border border-[#E6DDD0] hover:border-[#C25E00] rounded-2xl p-5 space-y-3 transition-colors cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#1F1A14]">
                    {lang === 'hi' ? arc.labelHi : arc.labelEn}
                  </h3>
                  <p className="text-xs text-[#63594D] mt-0.5">
                    {arc.isLocked ? t.lockedBadge : t.unlockedBadge}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[#63594D]" />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#F0E9DE] text-xs">
                <div>
                  <span className="text-[#63594D]">{t.rentCollected}</span>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#1B6B46]">
                    {formatINR(arc.moneySettled.totalRentCollected)}
                  </p>
                </div>
                <div>
                  <span className="text-[#63594D]">{t.totalSpentMonth}</span>
                  <p className="text-sm font-bold font-mono tabular-nums text-[#1F1A14]">
                    {formatINR(arc.moneySettled.totalExpenses)}
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
