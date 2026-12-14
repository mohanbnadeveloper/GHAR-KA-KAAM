import { DebtDoc, HouseholdItem, Language, MonthlyArchiveDoc } from '../types/household';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function isPastDate(dateStr: string): boolean {
  if (!dateStr) return false;
  return dateStr < getTodayISO();
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function daysBetween(startDateStr: string, endDateStr: string = getTodayISO()): number {
  if (!startDateStr) return 0;
  const start = new Date(`${startDateStr}T00:00:00`);
  const end = new Date(`${endDateStr}T00:00:00`);
  const diff = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTHS_HI = [
  'जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
  'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
];

export function formatMonthLabel(monthKey: string, lang: Language): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return lang === 'hi' ? `${MONTHS_HI[m - 1]} ${y}` : `${MONTHS_EN[m - 1]} ${y}`;
}

export function formatDisplayDate(dateStr: string, lang: Language): string {
  if (!dateStr) return lang === 'hi' ? 'तारीख नहीं' : 'Not set';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const monthName = lang === 'hi' ? MONTHS_HI[m - 1] : MONTHS_EN[m - 1].slice(0, 3);
  return `${d} ${monthName} ${y}`;
}

export function formatShortTime(ts: unknown, lang: Language): string {
  let date: Date | null = null;
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string' && ts) {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (ts instanceof Date) {
    date = ts;
  }
  if (!date) return '';
  return date.toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatLoggedStamp(name: string, ts: unknown, lang: Language): string {
  const timeStr = formatShortTime(ts, lang);
  const safeName = name || (lang === 'hi' ? 'परिवार सदस्य' : 'Family Member');
  if (lang === 'hi') {
    return timeStr ? `${safeName} द्वारा जोड़ा गया · ${timeStr}` : `${safeName} द्वारा जोड़ा गया`;
  }
  return timeStr ? `Added by ${safeName} · ${timeStr}` : `Added by ${safeName}`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function getFirstWeekdayOfMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 0;
  return new Date(y, m - 1, 1).getDay();
}

export interface DebtCalculationResult {
  remainingPrincipal: number;
  totalRepaid: number;
  accruedInterest: number;
  totalOwed: number;
  elapsedDays: number;
}

export function calculateDebtBalance(debt: DebtDoc, asOfDate: string = getTodayISO()): DebtCalculationResult {
  const sortedPayments = [...(debt.partialPayments || [])].sort((a, b) => a.date.localeCompare(b.date));
  const totalRepaid = sortedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  if (!debt.hasInterest || debt.interestRate <= 0) {
    const remainingPrincipal = Math.max(0, debt.principalAmount - totalRepaid);
    return {
      remainingPrincipal,
      totalRepaid,
      accruedInterest: 0,
      totalOwed: remainingPrincipal,
      elapsedDays: daysBetween(debt.dateTaken, asOfDate),
    };
  }

  let currentPrincipal = debt.principalAmount;
  let accruedInterest = 0;
  let cursorDate = debt.dateTaken;

  const dailyRate =
    debt.interestType === 'monthly'
      ? debt.interestRate / 100 / 30
      : debt.interestRate / 100 / 365;

  for (const payment of sortedPayments) {
    const payDate = payment.date >= cursorDate ? payment.date : cursorDate;
    const segmentDays = daysBetween(cursorDate, payDate);
    if (segmentDays > 0 && currentPrincipal > 0) {
      accruedInterest += currentPrincipal * dailyRate * segmentDays;
    }
    currentPrincipal = Math.max(0, currentPrincipal - (Number(payment.amount) || 0));
    cursorDate = payDate;
  }

  const finalDays = daysBetween(cursorDate, asOfDate);
  if (finalDays > 0 && currentPrincipal > 0) {
    accruedInterest += currentPrincipal * dailyRate * finalDays;
  }

  const roundedInterest = Math.round(accruedInterest * 100) / 100;
  const totalOwed = Math.max(0, Math.round((currentPrincipal + roundedInterest) * 100) / 100);

  return {
    remainingPrincipal: Math.round(currentPrincipal * 100) / 100,
    totalRepaid: Math.round(totalRepaid * 100) / 100,
    accruedInterest: roundedInterest,
    totalOwed,
    elapsedDays: daysBetween(debt.dateTaken, asOfDate),
  };
}

export function buildShoppingListWhatsAppText(items: HouseholdItem[], houseName: string): string {
  const outItems = items.filter((i) => i.status === 'out_of_stock');
  const lowItems = items.filter((i) => i.status === 'low');

  const lines: string[] = [
    `🏠 *${houseName} — सामान की लिस्ट / Shopping List*`,
    `📅 ${formatDisplayDate(getTodayISO(), 'en')}`,
    '',
  ];

  if (outItems.length > 0) {
    lines.push('🔴 *खत्म हो गया / Out of Stock:*');
    outItems.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.emoji} ${item.nameHi} (${item.nameEn})`);
    });
    lines.push('');
  }

  if (lowItems.length > 0) {
    lines.push('🟡 *कम बचा है / Running Low:*');
    lowItems.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.emoji} ${item.nameHi} (${item.nameEn})`);
    });
    lines.push('');
  }

  lines.push('— Apna Ghar (अपना घर)');
  return lines.join('\n');
}

export function buildMonthlySummaryWhatsAppText(
  archive: MonthlyArchiveDoc,
  houseName: string
): string {
  const lines = [
    `🏠 *${houseName} — मासिक हिसाब / Monthly Summary*`,
    `🗓️ *${archive.labelHi} / ${archive.labelEn}*`,
    '',
    `💰 *कुल किराया प्राप्त / Rent Collected:* ${formatINR(archive.moneySettled.totalRentCollected)}`,
    `⏳ *बकाया किराया / Rent Pending:* ${formatINR(archive.moneySettled.totalRentPending)}`,
    `🥛 *दूध का बिल / Milk Bill:* ${formatINR(archive.milkSummary.totalBill)} (${archive.milkSummary.totalQty} ${archive.milkSummary.unit})`,
    `🛒 *राशन और सब्ज़ी / Groceries:* ${formatINR(archive.groceriesSummary.totalSpent)} (${archive.groceriesSummary.itemsCount} items)`,
    `⚡ *बिजली बिल / Electricity:* ${formatINR(archive.electricityBill.amount)} (${archive.electricityBill.status})`,
    `💧 *पानी बिल / Water:* ${formatINR(archive.waterBill.amount)} (${archive.waterBill.status})`,
    `📉 *कुल खर्च / Total Expenses:* ${formatINR(archive.moneySettled.totalExpenses)}`,
    `✅ *शुद्ध शेष / Net Settled:* ${formatINR(archive.moneySettled.netBalance)}`,
    '',
    '— Apna Ghar (अपना घर)',
  ];
  return lines.join('\n');
}

export function createClientId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}
