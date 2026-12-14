import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  HandCoins,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useHousehold } from '../../context/HouseholdContext';
import { getT } from '../../i18n/translations';
import { BillDoc, BillType, DebtDoc, TenantDoc } from '../../types/household';
import {
  calculateDebtBalance,
  formatDisplayDate,
  formatINR,
  formatLoggedStamp,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayISO,
  isPastDate,
} from '../../utils/format';
import { PastDayConfirmRequest } from '../PastDayConfirmModal';

interface BillsRentDebtTabProps {
  initialSubTab?: 'bills' | 'rent' | 'debt';
  onRequestPastDayConfirm: (req: PastDayConfirmRequest) => void;
}

export function BillsRentDebtTab({
  initialSubTab = 'bills',
  onRequestPastDayConfirm,
}: BillsRentDebtTabProps) {
  const {
    lang,
    bills,
    tenants,
    debts,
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
    showToast,
  } = useHousehold();
  const t = getT(lang);

  const currentMonthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const [subTab, setSubTab] = useState<'bills' | 'rent' | 'debt'>(initialSubTab);
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // --- A) MONTHLY BILLS STATE ---
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billType, setBillType] = useState<BillType>('electricity');
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState(todayISO);
  const [billNotes, setBillNotes] = useState('');

  const monthBills = useMemo(
    () => bills.filter((b) => b.monthKey === currentMonthKey),
    [bills, currentMonthKey]
  );

  const openBillModalWithType = (type: BillType) => {
    setBillType(type);
    const defaultLabel: Record<BillType, string> = {
      electricity: t.billElectricity,
      water: t.billWater,
      wifi: t.billWifi,
      gas: t.billGas,
      custom: '',
    };
    setBillName(defaultLabel[type]);
    setBillAmount('');
    setBillDueDate(todayISO);
    setBillNotes('');
    setBillModalOpen(true);
  };

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billName.trim()) return;
    await saveBill({
      monthKey: currentMonthKey,
      billType,
      name: billName.trim(),
      amount: Number(billAmount) || 0,
      dueDate: billDueDate,
      status: 'pending',
      notes: billNotes.trim(),
    });
    setBillModalOpen(false);
    showToast(lang === 'hi' ? 'बिल सेव हो गया' : 'Bill saved');
  };

  const handleToggleBillWithGuard = (bill: BillDoc) => {
    if (bill.status === 'paid' && bill.paidDate && isPastDate(bill.paidDate)) {
      onRequestPastDayConfirm({
        dateStr: bill.paidDate,
        originalSummary: `${bill.name}: ${t.paid} (${formatINR(bill.amount)})`,
        newSummary: `${bill.name}: ${t.pending}`,
        onConfirm: () => toggleBillPaid(bill),
      });
      return;
    }
    void toggleBillPaid(bill);
  };

  const handleDeleteBillWithGuard = (bill: BillDoc) => {
    const checkDate = bill.paidDate || bill.dueDate;
    if (checkDate && isPastDate(checkDate)) {
      onRequestPastDayConfirm({
        dateStr: checkDate,
        originalSummary: `${bill.name} (${formatINR(bill.amount)})`,
        newSummary: lang === 'hi' ? 'रिकॉर्ड हटाना' : 'Delete record',
        onConfirm: () => deleteBill(bill.id),
      });
      return;
    }
    void deleteBill(bill.id);
  };

  // --- B) RENTAL INCOME STATE ---
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [tName, setTName] = useState('');
  const [tRoom, setTRoom] = useState('');
  const [tRent, setTRent] = useState('');
  const [tDueDay, setTDueDay] = useState('5');
  const [tNotes, setTNotes] = useState('');

  const [rentPayTenant, setRentPayTenant] = useState<TenantDoc | null>(null);
  const [rentPayAmt, setRentPayAmt] = useState('');
  const [rentPayDate, setRentPayDate] = useState(todayISO);
  const [historyTenant, setHistoryTenant] = useState<TenantDoc | null>(null);

  const handleAddTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || !tRoom.trim()) return;
    await addTenant({
      name: tName.trim(),
      roomNumber: tRoom.trim(),
      monthlyRent: Number(tRent) || 0,
      dueDay: Number(tDueDay) || 5,
      notes: tNotes.trim(),
    });
    setTenantModalOpen(false);
    setTName('');
    setTRoom('');
    setTRent('');
    setTNotes('');
    showToast(lang === 'hi' ? 'किरायेदार जुड़ गए' : 'Tenant added');
  };

  const handleConfirmRentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rentPayTenant) return;
    await recordTenantPayment(
      rentPayTenant,
      currentMonthKey,
      Number(rentPayAmt) || rentPayTenant.monthlyRent,
      rentPayDate || todayISO,
      'paid'
    );
    setRentPayTenant(null);
    showToast(lang === 'hi' ? 'किराया प्राप्त दर्ज हो गया!' : 'Rent payment logged!');
  };

  const handleUndoRentPayment = (tenant: TenantDoc, paidDate: string, amount: number) => {
    if (paidDate && isPastDate(paidDate)) {
      onRequestPastDayConfirm({
        dateStr: paidDate,
        originalSummary: `${tenant.name}: ${formatINR(amount)} (${t.paid})`,
        newSummary: `${tenant.name}: ${t.pending}`,
        onConfirm: () => recordTenantPayment(tenant, currentMonthKey, 0, '', 'pending'),
      });
      return;
    }
    void recordTenantPayment(tenant, currentMonthKey, 0, '', 'pending');
  };

  // --- C) DEBT & INTEREST STATE ---
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [dLender, setDLender] = useState('');
  const [dPrincipal, setDPrincipal] = useState('');
  const [dDate, setDDate] = useState(todayISO);
  const [dNotes, setDNotes] = useState('');
  const [dHasInterest, setDHasInterest] = useState(false);
  const [dIntType, setDIntType] = useState<'monthly' | 'yearly'>('monthly');
  const [dIntRate, setDIntRate] = useState('2');

  const [partialDebt, setPartialDebt] = useState<DebtDoc | null>(null);
  const [partialAmt, setPartialAmt] = useState('');
  const [partialDate, setPartialDate] = useState(todayISO);
  const [partialNote, setPartialNote] = useState('');

  const handleAddDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dLender.trim() || !(Number(dPrincipal) > 0)) return;
    await addDebt({
      lenderName: dLender.trim(),
      principalAmount: Number(dPrincipal),
      dateTaken: dDate || todayISO,
      notes: dNotes.trim(),
      hasInterest: dHasInterest,
      interestType: dIntType,
      interestRate: dHasInterest ? Number(dIntRate) || 0 : 0,
    });
    setDebtModalOpen(false);
    setDLender('');
    setDPrincipal('');
    setDNotes('');
    setDHasInterest(false);
    showToast(lang === 'hi' ? 'कर्ज़ रिकॉर्ड सेव हो गया' : 'Debt record saved');
  };

  const handleAddPartial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partialDebt || !(Number(partialAmt) > 0)) return;
    await addDebtPartialPayment(
      partialDebt,
      Number(partialAmt),
      partialDate || todayISO,
      partialNote
    );
    setPartialDebt(null);
    setPartialAmt('');
    setPartialNote('');
    showToast(lang === 'hi' ? 'भुगतान दर्ज हो गया' : 'Partial payment recorded');
  };

  return (
    <div className="space-y-5">
      {/* 3 Sub-Tabs */}
      <div className="inline-flex flex-wrap p-1 bg-[#F4EFE6] rounded-2xl border border-[#E6DDD0]">
        <button
          type="button"
          onClick={() => setSubTab('bills')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'bills' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
          }`}
        >
          <Receipt className="w-4 h-4 text-[#C25E00]" />
          {t.subTabBills}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rent')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'rent' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
          }`}
        >
          <Building2 className="w-4 h-4 text-[#1B6B46]" />
          {t.subTabRent}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('debt')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
            subTab === 'debt' ? 'bg-white text-[#1F1A14] shadow-xs' : 'text-[#63594D]'
          }`}
        >
          <HandCoins className="w-4 h-4 text-[#B45309]" />
          {t.subTabDebt}
        </button>
      </div>

      {/* A) MONTHLY BILLS */}
      {subTab === 'bills' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['electricity', 'water', 'wifi', 'gas', 'custom'] as BillType[]).map((bt) => {
                const labelMap: Record<BillType, string> = {
                  electricity: `⚡ ${t.billElectricity}`,
                  water: `💧 ${t.billWater}`,
                  wifi: `📶 ${t.billWifi}`,
                  gas: `🔥 ${t.billGas}`,
                  custom: `+ ${t.billCustom}`,
                };
                return (
                  <button
                    key={bt}
                    type="button"
                    onClick={() => openBillModalWithType(bt)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#E6DDD0] bg-white hover:bg-[#FEF3E2] text-sm font-semibold text-[#1F1A14] cursor-pointer"
                  >
                    {labelMap[bt]}
                  </button>
                );
              })}
            </div>
          </div>

          {monthBills.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#63594D]">{t.noBillsYet}</p>
              <button
                type="button"
                onClick={() => openBillModalWithType('electricity')}
                className="min-h-[46px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.addBill}
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl divide-y divide-[#F0E9DE] overflow-hidden">
              {monthBills.map((bill) => (
                <div
                  key={bill.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-base font-bold text-[#1F1A14]">{bill.name}</p>
                    <p className="text-xs text-[#63594D]">
                      {bill.dueDate && `${t.dueOn}: ${formatDisplayDate(bill.dueDate, lang)}`}
                      {bill.paidDate && ` · ${t.paid}: ${formatDisplayDate(bill.paidDate, lang)}`}
                      {' · '}
                      {formatLoggedStamp(bill.loggedByName, bill.updatedAt, lang)}
                    </p>
                    {bill.notes && <p className="text-xs text-[#63594D]">{bill.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-lg font-bold font-mono tabular-nums text-[#1F1A14]">
                      {formatINR(bill.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleBillWithGuard(bill)}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                        bill.status === 'paid'
                          ? 'bg-[#1B6B46] text-white'
                          : 'bg-[#FEF7E0] border border-[#E6C57A] text-[#B45309]'
                      }`}
                    >
                      {bill.status === 'paid' ? t.paid : t.pending}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBillWithGuard(bill)}
                      className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E6DDD0] text-[#B91C1C] hover:bg-[#FDECEC] flex items-center justify-center cursor-pointer"
                      aria-label={t.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* B) RENTAL INCOME TRACKER (LANDLORD VIEW) */}
      {subTab === 'rent' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#63594D]">
              {formatMonthLabel(currentMonthKey, lang)}
            </p>
            <button
              type="button"
              onClick={() => setTenantModalOpen(true)}
              className="min-h-[46px] px-4 rounded-xl bg-[#1B6B46] hover:bg-[#145537] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.addTenant}
            </button>
          </div>

          {tenants.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#63594D]">{t.noTenantsYet}</p>
              <button
                type="button"
                onClick={() => setTenantModalOpen(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {t.addTenant}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tenants.map((tenant) => {
                const currentPayment = (tenant.payments || []).find(
                  (p) => p.monthKey === currentMonthKey && p.status === 'paid'
                );
                const latestPaid = (tenant.payments || []).find((p) => p.status === 'paid');

                return (
                  <div
                    key={tenant.id}
                    className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#1F1A14]">{tenant.name}</h3>
                        <p className="text-sm text-[#63594D]">
                          {tenant.roomNumber} · {t.dueDayMonth}: {tenant.dueDay}
                        </p>
                      </div>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#1F1A14]">
                        {formatINR(tenant.monthlyRent)}
                      </span>
                    </div>

                    {tenant.notes && (
                      <p className="text-xs text-[#63594D] bg-[#FBF8F3] rounded-xl px-3 py-2">
                        {tenant.notes}
                      </p>
                    )}

                    <div className="text-xs text-[#63594D] space-y-0.5">
                      <p>
                        {t.lastPaidOn}:{' '}
                        <span className="font-semibold text-[#1F1A14]">
                          {latestPaid ? formatDisplayDate(latestPaid.paidDate, lang) : '—'}
                        </span>
                      </p>
                      <p>{formatLoggedStamp(tenant.loggedByName, tenant.updatedAt, lang)}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F0E9DE]">
                      {currentPayment ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleUndoRentPayment(
                              tenant,
                              currentPayment.paidDate,
                              currentPayment.amount
                            )
                          }
                          className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1B6B46] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {t.paid} ({formatDisplayDate(currentPayment.paidDate, lang)})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRentPayTenant(tenant);
                            setRentPayAmt(String(tenant.monthlyRent));
                            setRentPayDate(todayISO);
                          }}
                          className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] text-white text-sm font-semibold cursor-pointer"
                        >
                          {t.markRentReceived}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setHistoryTenant(tenant)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xs font-semibold text-[#1F1A14] cursor-pointer"
                      >
                        {t.paymentHistory}
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteTenant(tenant.id)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E6DDD0] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                        aria-label={t.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* C) DEBT & INTEREST TRACKER */}
      {subTab === 'debt' && (
        <div className="space-y-4">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setDebtModalOpen(true)}
              className="min-h-[46px] px-4 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.addDebt}
            </button>
          </div>

          {debts.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#63594D]">{t.noDebtsYet}</p>
              <button
                type="button"
                onClick={() => setDebtModalOpen(true)}
                className="min-h-[46px] px-5 rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.addDebt}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {debts.map((debt) => {
                const calc = calculateDebtBalance(debt);
                return (
                  <div
                    key={debt.id}
                    className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-[#1F1A14]">{debt.lenderName}</h3>
                        <p className="text-xs text-[#63594D] mt-0.5">
                          {t.dateTaken}: {formatDisplayDate(debt.dateTaken, lang)}
                          {' · '}
                          {debt.hasInterest
                            ? `${debt.interestRate}% (${
                                debt.interestType === 'monthly'
                                  ? t.monthlyPercent
                                  : t.yearlyPercent
                              })`
                            : t.noInterest}
                          {' · '}
                          {debt.status === 'settled' ? t.settled : t.activeDebt}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-xs font-semibold text-[#63594D]">{t.totalOwedNow}</p>
                        <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C]">
                          {debt.status === 'settled' ? formatINR(0) : formatINR(calc.totalOwed)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FBF8F3] border border-[#E6DDD0] p-3 text-center">
                      <div>
                        <p className="text-[11px] text-[#63594D]">{t.principalAmount}</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#1F1A14]">
                          {formatINR(debt.principalAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#63594D]">{t.remainingPrincipal}</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#1F1A14]">
                          {formatINR(calc.remainingPrincipal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#63594D]">{t.accruedInterest}</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#B45309]">
                          {formatINR(calc.accruedInterest)}
                        </p>
                      </div>
                    </div>

                    {debt.notes && <p className="text-xs text-[#63594D]">{debt.notes}</p>}

                    {debt.partialPayments && debt.partialPayments.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#F0E9DE]">
                        <p className="text-xs font-semibold text-[#63594D]">{t.paymentHistory}</p>
                        {debt.partialPayments.map((p) => (
                          <div key={p.id} className="flex items-center justify-between text-xs py-1">
                            <span className="text-[#63594D]">
                              {formatDisplayDate(p.date, lang)}
                              {p.note ? ` · ${p.note}` : ''} · {p.loggedByName}
                            </span>
                            <span className="font-bold font-mono tabular-nums text-[#1B6B46]">
                              -{formatINR(p.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0E9DE]">
                      <span className="text-xs text-[#63594D]">
                        {formatLoggedStamp(debt.loggedByName, debt.updatedAt, lang)}
                      </span>
                      <div className="flex items-center gap-2">
                        {debt.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => {
                              setPartialDebt(debt);
                              setPartialAmt('');
                              setPartialDate(todayISO);
                              setPartialNote('');
                            }}
                            className="min-h-[42px] px-3.5 rounded-xl bg-[#1B6B46] text-white text-xs font-semibold cursor-pointer"
                          >
                            {t.addPartialPayment}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void toggleDebtSettled(debt)}
                          className="min-h-[42px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-xs font-semibold text-[#1F1A14] cursor-pointer"
                        >
                          {debt.status === 'settled' ? t.activeDebt : t.settled}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteDebt(debt.id)}
                          className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E6DDD0] text-[#B91C1C] flex items-center justify-center cursor-pointer"
                          aria-label={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Bill Modal */}
      {billModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSaveBill(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.addBill}</h3>
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.billName}</label>
              <input
                type="text"
                required
                value={billName}
                onChange={(e) => setBillName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.amountLabel}</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.dueDateLabel}</label>
                <input
                  type="date"
                  value={billDueDate}
                  onChange={(e) => setBillDueDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.notesOptional}</label>
              <input
                type="text"
                value={billNotes}
                onChange={(e) => setBillNotes(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setBillModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Tenant Modal */}
      {tenantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleAddTenant(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.addTenant}</h3>
              <button
                type="button"
                onClick={() => setTenantModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.tenantName}</label>
              <input
                type="text"
                required
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.roomFloor}</label>
                <input
                  type="text"
                  required
                  value={tRoom}
                  onChange={(e) => setTRoom(e.target.value)}
                  placeholder="Room 1 / 1st Floor"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.monthlyRent}</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={tRent}
                  onChange={(e) => setTRent(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.dueDayMonth}</label>
              <input
                type="number"
                min="1"
                max="31"
                value={tDueDay}
                onChange={(e) => setTDueDay(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.notesOptional}</label>
              <input
                type="text"
                value={tNotes}
                onChange={(e) => setTNotes(e.target.value)}
                placeholder={lang === 'hi' ? 'जैसे: सब-मीटर रीडिंग' : 'e.g., sub-meter reading'}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setTenantModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mark Rent Received Modal */}
      {rentPayTenant && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleConfirmRentPayment(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">
                {rentPayTenant.name} ({rentPayTenant.roomNumber})
              </h3>
              <button
                type="button"
                onClick={() => setRentPayTenant(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.amountLabel}</label>
                <input
                  type="number"
                  required
                  value={rentPayAmt}
                  onChange={(e) => setRentPayAmt(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.recordDate}</label>
                <input
                  type="date"
                  required
                  value={rentPayDate}
                  onChange={(e) => setRentPayDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setRentPayTenant(null)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {t.markRentReceived}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tenant Full Payment History Drawer */}
      {historyTenant && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#1F1A14]">{historyTenant.name}</h3>
                <p className="text-xs text-[#63594D]">
                  {historyTenant.roomNumber} · {t.paymentHistory}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTenant(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {historyTenant.payments && historyTenant.payments.length > 0 ? (
              <div className="divide-y divide-[#F0E9DE] border border-[#E6DDD0] rounded-2xl overflow-hidden">
                {historyTenant.payments.map((p, i) => (
                  <div key={`${p.monthKey}_${i}`} className="p-3.5 bg-white flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#1F1A14]">
                        {formatMonthLabel(p.monthKey, lang)}
                      </p>
                      <p className="text-xs text-[#63594D]">
                        {formatDisplayDate(p.paidDate, lang)} · {p.loggedByName}
                      </p>
                    </div>
                    <span className="text-sm font-bold font-mono tabular-nums text-[#1B6B46]">
                      {formatINR(p.amount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#63594D]">—</p>
            )}
          </div>
        </div>
      )}

      {/* Add Debt Modal */}
      {debtModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleAddDebt(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.addDebt}</h3>
              <button
                type="button"
                onClick={() => setDebtModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.lenderName}</label>
              <input
                type="text"
                required
                value={dLender}
                onChange={(e) => setDLender(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">
                  {t.principalAmount}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={dPrincipal}
                  onChange={(e) => setDPrincipal(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.dateTaken}</label>
                <input
                  type="date"
                  required
                  value={dDate}
                  onChange={(e) => setDDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
            </div>

            {/* Interest Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#FBF8F3] border border-[#E6DDD0] rounded-xl">
              <button
                type="button"
                onClick={() => setDHasInterest(false)}
                className={`min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer ${
                  !dHasInterest ? 'bg-[#1F1A14] text-white' : 'text-[#63594D]'
                }`}
              >
                {t.noInterest}
              </button>
              <button
                type="button"
                onClick={() => setDHasInterest(true)}
                className={`min-h-[42px] rounded-lg text-sm font-semibold cursor-pointer ${
                  dHasInterest ? 'bg-[#C25E00] text-white' : 'text-[#63594D]'
                }`}
              >
                {t.withInterest}
              </button>
            </div>

            {dHasInterest && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#1F1A14]">Type</label>
                  <select
                    value={dIntType}
                    onChange={(e) => setDIntType(e.target.value as 'monthly' | 'yearly')}
                    className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-sm"
                  >
                    <option value="monthly">{t.monthlyPercent}</option>
                    <option value="yearly">{t.yearlyPercent}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#1F1A14]">
                    {t.interestRateLabel}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="100"
                    value={dIntRate}
                    onChange={(e) => setDIntRate(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.notesOptional}</label>
              <input
                type="text"
                value={dNotes}
                onChange={(e) => setDNotes(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setDebtModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {t.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Partial Payment Modal */}
      {partialDebt && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleAddPartial(e)}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">
                {t.addPartialPayment} — {partialDebt.lenderName}
              </h3>
              <button
                type="button"
                onClick={() => setPartialDebt(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#63594D] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.amountLabel}</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={partialAmt}
                  onChange={(e) => setPartialAmt(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-[#1F1A14]">{t.recordDate}</label>
                <input
                  type="date"
                  required
                  value={partialDate}
                  onChange={(e) => setPartialDate(e.target.value)}
                  className="w-full min-h-[46px] px-3 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-[#1F1A14]">{t.notesOptional}</label>
              <input
                type="text"
                value={partialNote}
                onChange={(e) => setPartialNote(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3]"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setPartialDebt(null)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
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
