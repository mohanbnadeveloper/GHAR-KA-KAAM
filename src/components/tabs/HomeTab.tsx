import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Flame,
  IndianRupee,
  ShoppingCart,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { useHousehold } from '../../context/HouseholdContext';
import { getT } from '../../i18n/translations';
import { NavTab } from '../../types/household';
import {
  daysBetween,
  formatDisplayDate,
  formatINR,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayISO,
} from '../../utils/format';

interface HomeTabProps {
  onNavigate: (tab: NavTab, subTarget?: string) => void;
  onOpenSettings: () => void;
}

export function HomeTab({ onNavigate, onOpenSettings }: HomeTabProps) {
  const {
    lang,
    user,
    household,
    inventory,
    bills,
    tenants,
    buildLiveMonthArchive,
    dismissQuickStart,
    logNewLpgCylinder,
    updateServiceDate,
    showToast,
  } = useHousehold();
  const t = getT(lang);
  const currentMonthKey = getCurrentMonthKey();
  const todayISO = getTodayISO();

  const [lpgModalOpen, setLpgModalOpen] = useState(false);
  const [lpgDateInput, setLpgDateInput] = useState(todayISO);
  const [serviceModal, setServiceModal] = useState<'ro' | 'ac' | null>(null);
  const [serviceDateInput, setServiceDateInput] = useState(todayISO);
  const [savingService, setSavingService] = useState(false);

  const liveSummary = useMemo(
    () => buildLiveMonthArchive(currentMonthKey),
    [buildLiveMonthArchive, currentMonthKey]
  );

  const lowCount = useMemo(
    () => inventory.filter((i) => i.status === 'low').length,
    [inventory]
  );
  const outCount = useMemo(
    () => inventory.filter((i) => i.status === 'out_of_stock').length,
    [inventory]
  );
  const totalShoppingCount = lowCount + outCount;

  // Compute Due-Date Reminders (Bills + Tenant Rent due dates)
  const reminders = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      amount: number;
      dueDate: string;
      isOverdue: boolean;
      kind: 'bill' | 'rent';
    }> = [];

    const todayDate = new Date(`${todayISO}T00:00:00`);

    bills
      .filter((b) => b.monthKey === currentMonthKey && b.status === 'pending')
      .forEach((b) => {
        if (!b.dueDate) {
          items.push({
            id: b.id,
            title: b.name,
            amount: b.amount,
            dueDate: '',
            isOverdue: false,
            kind: 'bill',
          });
          return;
        }
        const due = new Date(`${b.dueDate}T00:00:00`);
        const diffDays = Math.ceil((due.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 10) {
          items.push({
            id: b.id,
            title: b.name,
            amount: b.amount,
            dueDate: b.dueDate,
            isOverdue: diffDays < 0,
            kind: 'bill',
          });
        }
      });

    const [yr, mo] = currentMonthKey.split('-').map(Number);
    tenants.forEach((tenant) => {
      const paidThisMonth = (tenant.payments || []).some(
        (p) => p.monthKey === currentMonthKey && p.status === 'paid'
      );
      if (paidThisMonth) return;
      const clampedDay = Math.min(tenant.dueDay || 5, 28);
      const dueDateStr = `${yr}-${String(mo).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
      const due = new Date(`${dueDateStr}T00:00:00`);
      const diffDays = Math.ceil((due.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 10) {
        items.push({
          id: `rent_${tenant.id}`,
          title:
            lang === 'hi'
              ? `किराया — ${tenant.name} (${tenant.roomNumber})`
              : `Rent — ${tenant.name} (${tenant.roomNumber})`,
          amount: tenant.monthlyRent,
          dueDate: dueDateStr,
          isOverdue: diffDays < 0,
          kind: 'rent',
        });
      }
    });

    items.sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      return (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
    });

    return items;
  }, [bills, tenants, currentMonthKey, todayISO, lang]);

  const lpgRunningDays = household?.lpgCurrentInstalledDate
    ? daysBetween(household.lpgCurrentInstalledDate, todayISO)
    : null;

  const firstName = (user?.displayName || '').split(' ')[0] || '';

  const handleSaveCylinder = async () => {
    setSavingService(true);
    try {
      await logNewLpgCylinder(lpgDateInput);
      setLpgModalOpen(false);
      showToast(lang === 'hi' ? 'नए सिलेंडर की तारीख सेव हो गई' : 'New LPG cylinder logged');
    } finally {
      setSavingService(false);
    }
  };

  const handleSaveService = async () => {
    if (!serviceModal) return;
    setSavingService(true);
    try {
      await updateServiceDate(serviceModal, serviceDateInput);
      setServiceModal(null);
      showToast(lang === 'hi' ? 'सर्विस की तारीख अपडेट हो गई' : 'Service date updated');
    } finally {
      setSavingService(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Month Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-[#63594D]">
            {t.homeGreeting}
            {firstName ? `, ${firstName}` : ''} · {formatMonthLabel(currentMonthKey, lang)}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1F1A14] mt-0.5 [text-wrap:balance]">
            {household?.houseName || t.appName}
          </h1>
        </div>
      </div>

      {/* Bill & Rent Due-Date Reminders */}
      {reminders.length > 0 && (
        <section className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-[#B45309]" />
              <h2 className="text-base font-bold text-[#1F1A14]">{t.dueReminders}</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="text-sm font-semibold text-[#C25E00] hover:underline whitespace-nowrap cursor-pointer"
            >
              {t.navBills} →
            </button>
          </div>

          <div className="divide-y divide-[#F0E9DE]">
            {reminders.map((rem) => (
              <button
                key={rem.id}
                type="button"
                onClick={() => onNavigate('bills', rem.kind === 'rent' ? 'rent' : 'bills')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FBF8F3] rounded-xl px-2 -mx-2 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-base font-semibold text-[#1F1A14] truncate">{rem.title}</p>
                  <p className="text-xs text-[#63594D] mt-0.5 flex items-center gap-1.5">
                    {rem.isOverdue ? (
                      <span className="font-semibold text-[#B91C1C] inline-flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {t.overdue}
                      </span>
                    ) : (
                      <span className="font-semibold text-[#B45309]">{t.dueSoon}</span>
                    )}
                    {rem.dueDate && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.dueOn} {formatDisplayDate(rem.dueDate, lang)}
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <span className="text-base font-bold font-mono tabular-nums text-[#1F1A14] shrink-0">
                  {formatINR(rem.amount)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Dismissible Quick-Start Guide for newly created households */}
      {household && !household.quickStartDismissed && (
        <section className="bg-[#FEF3E2] border border-[#F3D5A5] rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-[#C25E00] shrink-0" />
              <h2 className="text-base font-bold text-[#1F1A14]">{t.quickStartTitle}</h2>
            </div>
            <button
              type="button"
              onClick={() => void dismissQuickStart()}
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#9A4A00] hover:bg-[#FCE4BF] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {t.quickStartDismiss}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="text-left bg-white/90 hover:bg-white rounded-xl p-3.5 text-sm font-medium text-[#1F1A14] flex items-center justify-between gap-2 cursor-pointer min-h-[48px]"
            >
              <span>1. {t.qsStep1}</span>
              <ArrowRight className="w-4 h-4 text-[#C25E00] shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('calculators', 'milk')}
              className="text-left bg-white/90 hover:bg-white rounded-xl p-3.5 text-sm font-medium text-[#1F1A14] flex items-center justify-between gap-2 cursor-pointer min-h-[48px]"
            >
              <span>2. {t.qsStep2}</span>
              <ArrowRight className="w-4 h-4 text-[#C25E00] shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-left bg-white/90 hover:bg-white rounded-xl p-3.5 text-sm font-medium text-[#1F1A14] flex items-center justify-between gap-2 cursor-pointer min-h-[48px]"
            >
              <span>3. {t.qsStep3}</span>
              <ArrowRight className="w-4 h-4 text-[#C25E00] shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bills')}
              className="text-left bg-white/90 hover:bg-white rounded-xl p-3.5 text-sm font-medium text-[#1F1A14] flex items-center justify-between gap-2 cursor-pointer min-h-[48px]"
            >
              <span>4. {t.qsStep4}</span>
              <ArrowRight className="w-4 h-4 text-[#C25E00] shrink-0" />
            </button>
          </div>
        </section>
      )}

      {/* 3 Primary Current-Month Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Rent Collected vs Pending */}
        <button
          type="button"
          onClick={() => onNavigate('bills', 'rent')}
          className="text-left bg-white border border-[#E6DDD0] hover:border-[#C25E00] rounded-2xl p-5 space-y-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#63594D]">{t.rentCollected}</span>
            <CheckCircle2 className="w-5 h-5 text-[#1B6B46]" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#1B6B46]">
            {formatINR(liveSummary.moneySettled.totalRentCollected)}
          </p>
          <p className="text-sm text-[#63594D] tabular-nums">
            {t.rentPending}:{' '}
            <span className="font-semibold text-[#B45309]">
              {formatINR(liveSummary.moneySettled.totalRentPending)}
            </span>
          </p>
        </button>

        {/* Card 2: Total Spent This Month */}
        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="text-left bg-white border border-[#E6DDD0] hover:border-[#C25E00] rounded-2xl p-5 space-y-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#63594D]">{t.totalSpentMonth}</span>
            <IndianRupee className="w-5 h-5 text-[#C25E00]" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#1F1A14]">
            {formatINR(liveSummary.moneySettled.totalExpenses)}
          </p>
          <p className="text-xs text-[#63594D] tabular-nums">
            {lang === 'hi' ? 'राशन' : 'Groceries'} {formatINR(liveSummary.moneySettled.totalGroceries)} ·{' '}
            {lang === 'hi' ? 'दूध' : 'Milk'} {formatINR(liveSummary.moneySettled.totalMilk)} ·{' '}
            {lang === 'hi' ? 'बिल' : 'Bills'} {formatINR(liveSummary.moneySettled.totalBills)}
          </p>
        </button>

        {/* Card 3: Items Out of Stock / Low -> Opens Shopping List */}
        <button
          type="button"
          onClick={() => onNavigate('inventory', 'shopping')}
          className="text-left bg-white border border-[#E6DDD0] hover:border-[#C25E00] rounded-2xl p-5 space-y-3 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#63594D]">{t.itemsLowOut}</span>
            <ShoppingCart className="w-5 h-5 text-[#B91C1C]" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#1F1A14]">
            {totalShoppingCount}
          </p>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#63594D]">
              <span className="font-semibold text-[#B91C1C]">{outCount} {t.statusOut}</span>
              {' · '}
              <span className="font-semibold text-[#B45309]">{lowCount} {t.statusLow}</span>
            </span>
            <span className="font-semibold text-[#C25E00]">{t.tapOpenShopping} →</span>
          </div>
        </button>
      </div>

      {/* LPG Cylinder & Home Service Tracker */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Dedicated LPG Cylinder Card */}
        <div className="lg:col-span-2 bg-white border border-[#E6DDD0] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FEF3E2] text-[#C25E00] flex items-center justify-center shrink-0">
                <Flame className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#1F1A14]">{t.lpgTitle}</h2>
                <p className="text-sm text-[#63594D]">
                  {household?.lpgCurrentInstalledDate
                    ? `${t.lpgInstalledOn}: ${formatDisplayDate(household.lpgCurrentInstalledDate, lang)}`
                    : t.lpgNotSet}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setLpgDateInput(todayISO);
                setLpgModalOpen(true);
              }}
              className="min-h-[46px] px-4 rounded-xl bg-[#C25E00] hover:bg-[#A44E00] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              {t.newCylinderBtn}
            </button>
          </div>

          <div className="flex items-baseline gap-3 pt-1">
            <span className="text-4xl font-bold font-mono tabular-nums text-[#C25E00]">
              {lpgRunningDays !== null ? lpgRunningDays : '—'}
            </span>
            <span className="text-base font-semibold text-[#1F1A14]">
              {lpgRunningDays !== null
                ? lang === 'hi'
                  ? 'दिनों से चल रहा है'
                  : 'days running'
                : lang === 'hi'
                  ? 'पहला सिलेंडर दर्ज करें'
                  : 'Log your current cylinder date'}
            </span>
          </div>

          {household?.lpgHistory && household.lpgHistory.length > 0 && (
            <div className="pt-4 border-t border-[#F0E9DE] space-y-2">
              <p className="text-xs font-semibold text-[#63594D]">{t.lpgHistoryTitle}</p>
              <div className="divide-y divide-[#F0E9DE]">
                {household.lpgHistory.slice(0, 4).map((entry, idx) => (
                  <div
                    key={`${entry.installedDate}_${idx}`}
                    className="py-2 flex items-center justify-between text-sm gap-2"
                  >
                    <span className="text-[#63594D]">
                      {formatDisplayDate(entry.installedDate, lang)} →{' '}
                      {formatDisplayDate(entry.replacedDate, lang)}
                    </span>
                    <span className="font-bold font-mono tabular-nums text-[#1B6B46] shrink-0">
                      {entry.daysLasted} {t.daysLasted}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RO Filter & AC Service Quick Trackers */}
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8F5EE] text-[#1B6B46] flex items-center justify-center shrink-0">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1F1A14]">{t.roService}</h3>
                  <p className="text-sm text-[#63594D]">
                    {household?.roLastServiceDate
                      ? `${t.lastServiced}: ${formatDisplayDate(household.roLastServiceDate, lang)}`
                      : t.lpgNotSet}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setServiceDateInput(household?.roLastServiceDate || todayISO);
                setServiceModal('ro');
              }}
              className="w-full min-h-[44px] rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] cursor-pointer"
            >
              {t.updateDate}
            </button>
          </div>

          <div className="h-px bg-[#F0E9DE]" />

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF7E0] text-[#B45309] flex items-center justify-center shrink-0">
                  <Wind className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1F1A14]">{t.acService}</h3>
                  <p className="text-sm text-[#63594D]">
                    {household?.acLastServiceDate
                      ? `${t.lastServiced}: ${formatDisplayDate(household.acLastServiceDate, lang)}`
                      : t.lpgNotSet}
                  </p>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setServiceDateInput(household?.acLastServiceDate || todayISO);
                setServiceModal('ac');
              }}
              className="w-full min-h-[44px] rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] hover:bg-[#F4EFE6] text-sm font-semibold text-[#1F1A14] cursor-pointer"
            >
              {t.updateDate}
            </button>
          </div>
        </div>
      </section>

      {/* New LPG Cylinder Modal */}
      {lpgModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">{t.newCylinderBtn}</h3>
              <button
                type="button"
                onClick={() => setLpgModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#1F1A14]">
                {t.lpgInstalledOn}
              </label>
              <input
                type="date"
                value={lpgDateInput}
                onChange={(e) => setLpgDateInput(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setLpgModalOpen(false)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={savingService || !lpgDateInput}
                onClick={() => void handleSaveCylinder()}
                className="flex-1 min-h-[48px] rounded-xl bg-[#C25E00] text-white text-sm font-semibold cursor-pointer"
              >
                {savingService ? '...' : t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RO / AC Service Date Modal */}
      {serviceModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[#E6DDD0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#1F1A14]">
                {serviceModal === 'ro' ? t.roService : t.acService}
              </h3>
              <button
                type="button"
                onClick={() => setServiceModal(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#63594D] hover:bg-[#F4EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#1F1A14]">
                {t.lastServiced}
              </label>
              <input
                type="date"
                value={serviceDateInput}
                onChange={(e) => setServiceDateInput(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-xl border border-[#E6DDD0] bg-[#FBF8F3] text-base"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setServiceModal(null)}
                className="min-h-[48px] px-5 rounded-xl border border-[#E6DDD0] text-sm font-semibold text-[#63594D] cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={savingService || !serviceDateInput}
                onClick={() => void handleSaveService()}
                className="flex-1 min-h-[48px] rounded-xl bg-[#1B6B46] text-white text-sm font-semibold cursor-pointer"
              >
                {savingService ? '...' : t.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
