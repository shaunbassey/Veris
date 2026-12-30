import type {
  LineItem,
  PaymentMethod,
  ReceiptRecord,
  RecurringInterval,
  StaffRole,
} from '../types';

export interface ReceiptTotals {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  taxAmount: number;
  total: number;
}

export interface PeriodSummary {
  total: number;
  count: number;
}

export interface DailyPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Dec 30
  total: number;
  count: number;
}

export interface PaymentBreakdownItem {
  method: PaymentMethod;
  label: string;
  total: number;
  count: number;
  share: number;
}

export interface DashboardMetrics {
  today: PeriodSummary;
  thisWeek: PeriodSummary;
  thisMonth: PeriodSummary;
  lastMonth: PeriodSummary;
  monthOverMonthPct: number | null;
  averageReceipt: number;
  totalReceiptsPaid: number;
  voidedCount: number;
  dailySeries: DailyPoint[];
  paymentBreakdown: PaymentBreakdownItem[];
}

export function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function formatCurrency(amount: number, currency: string): string {
  const safeCurrency = (currency || 'USD').trim().toUpperCase();
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(roundMoney(amount));
  } catch {
    return `${safeCurrency} ${roundMoney(amount).toFixed(2)}`;
  }
}

export function formatReceiptNumber(prefix: string, sequence: number, date?: Date): string {
  const cleanPrefix = (prefix || 'RCP').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'RCP';
  const year = (date ?? new Date()).getFullYear();
  const safeSeq = Math.max(1, Math.floor(sequence));
  const padded = String(safeSeq).padStart(4, '0');
  return `${cleanPrefix}-${year}-${padded}`;
}

export function parseNextSequence(receipts: Pick<ReceiptRecord, 'receiptNumber'>[], fallback: number): number {
  let maxSeq = Math.max(0, Math.floor(fallback) - 1);
  for (const r of receipts) {
    const match = r.receiptNumber.match(/(\d+)$/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return maxSeq + 1;
}

const VERIFY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let out = '';
  let n = h >>> 0;
  for (let i = 0; i < 4; i++) {
    out += VERIFY_ALPHABET[n % VERIFY_ALPHABET.length];
    n = Math.floor(n / VERIFY_ALPHABET.length) + i * 7 + 3;
  }
  return out;
}

export function generateVerificationCode(
  receiptNumber: string,
  businessId: string,
  total: number,
  issuedAtIso: string
): string {
  const seed = `${businessId}|${receiptNumber}|${roundMoney(total).toFixed(2)}|${issuedAtIso}`;
  const partA = simpleHash(seed);
  const partB = simpleHash(seed.split('').reverse().join('') + '|VR');
  const check = simpleHash(`CHK|${partA}|${partB}`).slice(0, 2);
  return `VR-${partA}-${partB}${check}`;
}

export function normalizeVerificationCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function isValidVerificationFormat(code: string): boolean {
  const normalized = normalizeVerificationCode(code);
  return /^(VR|SB)-[A-Z0-9]{4}-[A-Z0-9]{6}$/.test(normalized);
}

export function calculateReceiptTotals(
  items: LineItem[],
  discountInput: number,
  taxRatePercent: number
): ReceiptTotals {
  const subtotal = roundMoney(
    items.reduce((sum, item) => {
      const qty = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
      const price = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
      return sum + qty * price;
    }, 0)
  );
  const safeDiscount = Math.min(subtotal, Math.max(0, roundMoney(discountInput)));
  const taxableAmount = roundMoney(Math.max(0, subtotal - safeDiscount));
  const safeTaxRate = Math.min(100, Math.max(0, Number.isFinite(taxRatePercent) ? taxRatePercent : 0));
  const taxAmount = roundMoney(taxableAmount * (safeTaxRate / 100));
  const total = roundMoney(taxableAmount + taxAmount);

  return {
    subtotal,
    discount: safeDiscount,
    taxableAmount,
    taxAmount,
    total,
  };
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  transfer: 'Bank Transfer',
  mobile: 'Mobile Money',
};

export function getPaymentLabel(method: PaymentMethod): string {
  return PAYMENT_LABELS[method] || method;
}

export function computeDashboardMetrics(
  receipts: ReceiptRecord[],
  nowInput: Date = new Date()
): DashboardMetrics {
  const nowDay = startOfDay(nowInput);
  const todayKey = toLocalDateKey(nowDay);

  // Week starts Monday
  const dayOfWeek = nowDay.getDay();
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const weekStart = new Date(nowDay);
  weekStart.setDate(nowDay.getDate() - diffToMonday);

  const monthStart = new Date(nowDay.getFullYear(), nowDay.getMonth(), 1);
  const lastMonthStart = new Date(nowDay.getFullYear(), nowDay.getMonth() - 1, 1);
  const lastMonthEnd = new Date(nowDay.getFullYear(), nowDay.getMonth(), 0, 23, 59, 59, 999);

  const today: PeriodSummary = { total: 0, count: 0 };
  const thisWeek: PeriodSummary = { total: 0, count: 0 };
  const thisMonth: PeriodSummary = { total: 0, count: 0 };
  const lastMonth: PeriodSummary = { total: 0, count: 0 };

  let paidTotal = 0;
  let totalReceiptsPaid = 0;
  let voidedCount = 0;

  const dailyBuckets = new Map<string, DailyPoint>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(nowDay);
    d.setDate(nowDay.getDate() - i);
    const key = toLocalDateKey(d);
    const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    dailyBuckets.set(key, { date: key, label, total: 0, count: 0 });
  }

  const paymentTotals = new Map<PaymentMethod, { total: number; count: number }>([
    ['cash', { total: 0, count: 0 }],
    ['card', { total: 0, count: 0 }],
    ['transfer', { total: 0, count: 0 }],
    ['mobile', { total: 0, count: 0 }],
  ]);

  for (const r of receipts) {
    if (r.status === 'voided') {
      voidedCount += 1;
      continue;
    }
    const d = new Date(r.issuedAt);
    if (Number.isNaN(d.getTime())) continue;
    const dDay = startOfDay(d);
    const key = toLocalDateKey(dDay);
    const amount = roundMoney(r.total);

    paidTotal = roundMoney(paidTotal + amount);
    totalReceiptsPaid += 1;

    if (key === todayKey) {
      today.total = roundMoney(today.total + amount);
      today.count += 1;
    }
    if (dDay >= weekStart && dDay <= nowDay) {
      thisWeek.total = roundMoney(thisWeek.total + amount);
      thisWeek.count += 1;
    }
    if (dDay >= monthStart && dDay <= nowDay) {
      thisMonth.total = roundMoney(thisMonth.total + amount);
      thisMonth.count += 1;
    }
    if (d >= lastMonthStart && d <= lastMonthEnd) {
      lastMonth.total = roundMoney(lastMonth.total + amount);
      lastMonth.count += 1;
    }

    const bucket = dailyBuckets.get(key);
    if (bucket) {
      bucket.total = roundMoney(bucket.total + amount);
      bucket.count += 1;
    }

    const pay = paymentTotals.get(r.paymentMethod);
    if (pay) {
      pay.total = roundMoney(pay.total + amount);
      pay.count += 1;
    }
  }

  const monthOverMonthPct =
    lastMonth.total > 0
      ? Math.round(((thisMonth.total - lastMonth.total) / lastMonth.total) * 100)
      : null;

  const paymentBreakdown: PaymentBreakdownItem[] = Array.from(paymentTotals.entries())
    .map(([method, data]) => ({
      method,
      label: PAYMENT_LABELS[method],
      total: data.total,
      count: data.count,
      share: paidTotal > 0 ? Math.round((data.total / paidTotal) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    today,
    thisWeek,
    thisMonth,
    lastMonth,
    monthOverMonthPct,
    averageReceipt: totalReceiptsPaid > 0 ? roundMoney(paidTotal / totalReceiptsPaid) : 0,
    totalReceiptsPaid,
    voidedCount,
    dailySeries: Array.from(dailyBuckets.values()),
    paymentBreakdown,
  };
}

export function advanceDueDate(dateStr: string, interval: RecurringInterval): string {
  const parts = dateStr.split('-').map((n) => parseInt(n, 10));
  const base =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  if (interval === 'weekly') {
    base.setDate(base.getDate() + 7);
  } else if (interval === 'monthly') {
    base.setMonth(base.getMonth() + 1);
  } else {
    base.setMonth(base.getMonth() + 3);
  }
  return toLocalDateKey(base);
}

export function isPlanDue(nextDueDate: string, todayInput: Date = new Date()): boolean {
  return nextDueDate <= toLocalDateKey(startOfDay(todayInput));
}

export function canVoidReceipt(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager';
}

export function canEditTemplate(role: StaffRole): boolean {
  return role === 'owner' || role === 'manager';
}

export function canManageTeam(role: StaffRole): boolean {
  return role === 'owner';
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function receiptsToCsv(receipts: ReceiptRecord[]): string {
  const headers = [
    'Receipt Number',
    'Verification Code',
    'Issued Date',
    'Customer',
    'Email',
    'Phone',
    'Subtotal',
    'Discount',
    'Tax',
    'Total',
    'Currency',
    'Payment Method',
    'Status',
    'Issued By',
    'Issuer Role',
  ];
  const rows = receipts.map((r) => [
    r.receiptNumber,
    r.verificationCode,
    r.issuedAt,
    r.customerName,
    r.customerEmail,
    r.customerPhone,
    r.subtotal.toFixed(2),
    r.discount.toFixed(2),
    r.taxAmount.toFixed(2),
    r.total.toFixed(2),
    r.currency,
    getPaymentLabel(r.paymentMethod),
    r.status,
    r.issuedByName,
    r.issuedByRole,
  ]);
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function buildReceiptShareText(
  businessName: string,
  receipt: ReceiptRecord,
  verifyUrl?: string
): string {
  const lines = [
    `Receipt from ${businessName}`,
    `No: ${receipt.receiptNumber}`,
    `Customer: ${receipt.customerName}`,
    `Total: ${formatCurrency(receipt.total, receipt.currency)} (${getPaymentLabel(receipt.paymentMethod)})`,
    `Status: ${receipt.status === 'paid' ? 'PAID' : 'VOIDED'}`,
    `Verify Code: ${receipt.verificationCode}`,
  ];
  if (verifyUrl) {
    lines.push(`Verify online: ${verifyUrl}`);
  }
  return lines.join('\n');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsUrl(phone: string, message: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `sms:${cleaned}?body=${encodeURIComponent(message)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
