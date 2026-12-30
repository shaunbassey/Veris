import type {
  AuditLogEntry,
  BusinessSettings,
  Customer,
  LocalStoreState,
  PaymentMethod,
  ReceiptRecord,
  RecurringPlan,
  StaffMember,
} from '../types';
import {
  calculateReceiptTotals,
  formatReceiptNumber,
  generateVerificationCode,
} from './receiptLogic';

const STORAGE_KEY = 'veris_state_v1';
const LEGACY_STORAGE_KEY = 'stampbook_state_v1';

export const DEFAULT_DEMO_LOGO = '/src/assets/images/demo_store_logo_1798653062886.jpg';

function isoDaysAgo(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateDaysFromNow(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createSeedState(): LocalStoreState {
  const businessId = 'biz_kora_demo';
  const business: BusinessSettings = {
    id: businessId,
    name: 'Kora Goods & Co.',
    ownerId: 'staff_owner',
    address: '42 Market Street, Suite 4B, Portland, OR',
    phone: '+1 (503) 555-0194',
    email: 'hello@koragoods.example',
    taxId: 'TIN-8841-2093',
    currency: 'USD',
    accentColor: '#1D4ED8',
    defaultTemplate: 'modern',
    receiptPrefix: 'KORA',
    nextSequence: 17,
    footerNote: 'Thank you for supporting independent craft. Keep this receipt and QR code for warranty or exchanges within 30 days.',
    taxRate: 7.5,
    customFieldLabels: ['Stall / Register', 'Order Ref'],
    inviteCode: 'KORA-4821',
    logoDataUrl: DEFAULT_DEMO_LOGO,
  };

  const staff: StaffMember[] = [
    {
      uid: 'staff_owner',
      businessId,
      displayName: 'Maya Patel',
      email: 'maya@koragoods.example',
      role: 'owner',
      pin: '1111',
      active: true,
    },
    {
      uid: 'staff_manager',
      businessId,
      displayName: 'Daniel Osei',
      email: 'daniel@koragoods.example',
      role: 'manager',
      pin: '2222',
      active: true,
    },
    {
      uid: 'staff_cashier',
      businessId,
      displayName: 'Claire Brooks',
      email: 'claire@koragoods.example',
      role: 'cashier',
      pin: '3333',
      active: true,
    },
  ];

  const customers: Customer[] = [
    {
      id: 'cust_amara',
      businessId,
      name: 'Amara Okafor',
      email: 'amara.o@example.com',
      phone: '+15035550112',
      address: '118 Alder Ave, Portland',
      totalSpent: 0,
      receiptCount: 0,
      createdAt: isoDaysAgo(48, 9, 30),
      updatedAt: isoDaysAgo(0, 10, 15),
    },
    {
      id: 'cust_harbor',
      businessId,
      name: 'Harbor Roast Cafe',
      email: 'accounts@harborroast.example',
      phone: '+15035550147',
      address: '900 Waterfront Way',
      totalSpent: 0,
      receiptCount: 0,
      createdAt: isoDaysAgo(62, 11, 0),
      updatedAt: isoDaysAgo(2, 14, 0),
    },
    {
      id: 'cust_tomas',
      businessId,
      name: 'Tomasz Nowak',
      email: 'tomasz.n@example.com',
      phone: '+15035550163',
      address: '74 Cedar Court',
      totalSpent: 0,
      receiptCount: 0,
      createdAt: isoDaysAgo(35, 13, 20),
      updatedAt: isoDaysAgo(5, 16, 40),
    },
    {
      id: 'cust_lin',
      businessId,
      name: 'Lin Studio Collective',
      email: 'billing@linstudio.example',
      phone: '+15035550188',
      address: '215 Hawthorne Blvd',
      totalSpent: 0,
      receiptCount: 0,
      createdAt: isoDaysAgo(55, 10, 5),
      updatedAt: isoDaysAgo(1, 15, 25),
    },
    {
      id: 'cust_sofia',
      businessId,
      name: 'Sofia Morales',
      email: 'sofia.m@example.com',
      phone: '+15035550129',
      address: '301 Division St',
      totalSpent: 0,
      receiptCount: 0,
      createdAt: isoDaysAgo(24, 15, 0),
      updatedAt: isoDaysAgo(3, 12, 10),
    },
  ];

  const seedSpecs: Array<{
    seq: number;
    daysAgo: number;
    hour: number;
    minute: number;
    customerIdx: number;
    method: PaymentMethod;
    staffIdx: number;
    status?: 'paid' | 'voided';
    discount?: number;
    items: Array<{ desc: string; qty: number; price: number }>;
    notes?: string;
    stall: string;
  }> = [
    { seq: 16, daysAgo: 0, hour: 11, minute: 42, customerIdx: 0, method: 'card', staffIdx: 0, items: [{ desc: 'Canvas Market Tote', qty: 2, price: 38 }, { desc: 'Cedarwood Soap Bar', qty: 3, price: 9 }], stall: 'Main Stall' },
    { seq: 15, daysAgo: 0, hour: 9, minute: 18, customerIdx: 4, method: 'cash', staffIdx: 2, items: [{ desc: 'Hand-Poured Soy Candle', qty: 2, price: 24 }], stall: 'Register 2' },
    { seq: 14, daysAgo: 1, hour: 15, minute: 20, customerIdx: 3, method: 'transfer', staffIdx: 0, items: [{ desc: 'Ceramic Pour-Over Set', qty: 3, price: 62 }, { desc: 'Linen Table Napkins (4pk)', qty: 2, price: 28 }], discount: 15, stall: 'Wholesale' },
    { seq: 13, daysAgo: 2, hour: 13, minute: 5, customerIdx: 1, method: 'transfer', staffIdx: 1, items: [{ desc: 'Bulk Espresso Cups (12pk)', qty: 2, price: 118 }], stall: 'Wholesale' },
    { seq: 12, daysAgo: 3, hour: 12, minute: 10, customerIdx: 4, method: 'mobile', staffIdx: 2, items: [{ desc: 'Beeswax Food Wraps', qty: 4, price: 16 }, { desc: 'Brass Coffee Scoop', qty: 1, price: 22 }], stall: 'Main Stall' },
    { seq: 11, daysAgo: 5, hour: 16, minute: 40, customerIdx: 2, method: 'card', staffIdx: 1, items: [{ desc: 'Woven Wool Throw', qty: 1, price: 125 }], stall: 'Register 1' },
    { seq: 10, daysAgo: 6, hour: 14, minute: 55, customerIdx: 0, method: 'cash', staffIdx: 2, status: 'voided', items: [{ desc: 'Duplicate Ring Test Item', qty: 1, price: 45 }], notes: 'Voided immediately — customer switched payment.', stall: 'Register 2' },
    { seq: 9, daysAgo: 8, hour: 10, minute: 30, customerIdx: 1, method: 'transfer', staffIdx: 0, items: [{ desc: 'Seasonal Blend Supply Kit', qty: 4, price: 54 }], stall: 'Wholesale' },
    { seq: 8, daysAgo: 10, hour: 11, minute: 48, customerIdx: 3, method: 'card', staffIdx: 1, items: [{ desc: 'Gift Box Assortment', qty: 3, price: 48 }], stall: 'Main Stall' },
    { seq: 7, daysAgo: 12, hour: 17, minute: 5, customerIdx: 2, method: 'mobile', staffIdx: 2, items: [{ desc: 'Stoneware Mug', qty: 4, price: 21 }], stall: 'Pop-up West' },
    { seq: 6, daysAgo: 15, hour: 10, minute: 12, customerIdx: 4, method: 'cash', staffIdx: 0, items: [{ desc: 'Linen Apron — Moss', qty: 2, price: 42 }], stall: 'Main Stall' },
    { seq: 5, daysAgo: 20, hour: 15, minute: 33, customerIdx: 1, method: 'transfer', staffIdx: 0, items: [{ desc: 'Bulk Espresso Cups (12pk)', qty: 3, price: 118 }], discount: 24, stall: 'Wholesale' },
    { seq: 4, daysAgo: 28, hour: 13, minute: 10, customerIdx: 3, method: 'card', staffIdx: 1, items: [{ desc: 'Ceramic Planter Trio', qty: 2, price: 76 }], stall: 'Main Stall' },
    { seq: 3, daysAgo: 34, hour: 14, minute: 20, customerIdx: 1, method: 'transfer', staffIdx: 0, items: [{ desc: 'Wholesale Candle Case', qty: 2, price: 195 }], stall: 'Wholesale' },
    { seq: 2, daysAgo: 39, hour: 11, minute: 0, customerIdx: 0, method: 'card', staffIdx: 1, items: [{ desc: 'Woven Wool Throw', qty: 2, price: 125 }], stall: 'Main Stall' },
    { seq: 1, daysAgo: 44, hour: 16, minute: 15, customerIdx: 2, method: 'cash', staffIdx: 2, items: [{ desc: 'Market Starter Bundle', qty: 1, price: 140 }], stall: 'Pop-up East' },
  ];

  const receipts: ReceiptRecord[] = seedSpecs.map((spec) => {
    const issuedAt = isoDaysAgo(spec.daysAgo, spec.hour, spec.minute);
    const issuedDate = new Date(issuedAt);
    const receiptNumber = formatReceiptNumber(business.receiptPrefix, spec.seq, issuedDate);
    const customer = customers[spec.customerIdx];
    const issuer = staff[spec.staffIdx];
    const items = spec.items.map((it, idx) => ({
      id: `item_${spec.seq}_${idx}`,
      description: it.desc,
      quantity: it.qty,
      unitPrice: it.price,
    }));
    const totals = calculateReceiptTotals(items, spec.discount ?? 0, business.taxRate);
    const verificationCode = generateVerificationCode(receiptNumber, businessId, totals.total, issuedAt);
    const status = spec.status ?? 'paid';

    if (status === 'paid') {
      customer.totalSpent = Math.round((customer.totalSpent + totals.total) * 100) / 100;
      customer.receiptCount += 1;
    }

    return {
      id: `rcp_seed_${spec.seq}`,
      businessId,
      receiptNumber,
      verificationCode,
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxRate: business.taxRate,
      taxAmount: totals.taxAmount,
      total: totals.total,
      currency: business.currency,
      paymentMethod: spec.method,
      status,
      templateId: business.defaultTemplate,
      customFields: [
        { label: 'Stall / Register', value: spec.stall },
        { label: 'Order Ref', value: `ORD-${4100 + spec.seq}` },
      ],
      notes: spec.notes ?? '',
      issuedByUid: issuer.uid,
      issuedByName: issuer.displayName,
      issuedByRole: issuer.role,
      issuedAt,
      syncState: 'local',
    };
  });

  const recurring: RecurringPlan[] = [
    {
      id: 'rec_harbor',
      businessId,
      customerId: 'cust_harbor',
      customerName: 'Harbor Roast Cafe',
      customerEmail: 'accounts@harborroast.example',
      customerPhone: '+15035550147',
      items: [{ id: 'ri_1', description: 'Monthly Espresso Cup & Napkin Refill', quantity: 2, unitPrice: 118 }],
      interval: 'monthly',
      nextDueDate: dateDaysFromNow(0), // Due today
      lastGeneratedAt: isoDaysAgo(30, 9, 0),
      paymentMethod: 'transfer',
      active: true,
      createdByUid: 'staff_owner',
      createdAt: isoDaysAgo(90, 10, 0),
      syncState: 'local',
    },
    {
      id: 'rec_lin',
      businessId,
      customerId: 'cust_lin',
      customerName: 'Lin Studio Collective',
      customerEmail: 'billing@linstudio.example',
      customerPhone: '+15035550188',
      items: [{ id: 'ri_2', description: 'Weekly Studio Candle Supply', quantity: 4, unitPrice: 22 }],
      interval: 'weekly',
      nextDueDate: dateDaysFromNow(2),
      lastGeneratedAt: isoDaysAgo(5, 10, 0),
      paymentMethod: 'card',
      active: true,
      createdByUid: 'staff_manager',
      createdAt: isoDaysAgo(40, 11, 0),
      syncState: 'local',
    },
    {
      id: 'rec_amara',
      businessId,
      customerId: 'cust_amara',
      customerName: 'Amara Okafor',
      customerEmail: 'amara.o@example.com',
      customerPhone: '+15035550112',
      items: [{ id: 'ri_3', description: 'Quarterly Artisan Home Box', quantity: 1, unitPrice: 95 }],
      interval: 'quarterly',
      nextDueDate: dateDaysFromNow(18),
      lastGeneratedAt: isoDaysAgo(72, 12, 0),
      paymentMethod: 'mobile',
      active: true,
      createdByUid: 'staff_owner',
      createdAt: isoDaysAgo(100, 14, 0),
      syncState: 'local',
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'log_1',
      businessId,
      action: 'receipt_created',
      entityType: 'receipt',
      entityId: 'rcp_seed_16',
      summary: 'Issued KORA-2026-0016 to Amara Okafor ($110.73)',
      actorUid: 'staff_owner',
      actorName: 'Maya Patel',
      actorRole: 'owner',
      createdAt: isoDaysAgo(0, 9, 42),
    },
    {
      id: 'log_2',
      businessId,
      action: 'receipt_created',
      entityType: 'receipt',
      entityId: 'rcp_seed_15',
      summary: 'Issued KORA-2026-0015 to Sofia Morales ($51.60)',
      actorUid: 'staff_cashier',
      actorName: 'Claire Brooks',
      actorRole: 'cashier',
      createdAt: isoDaysAgo(0, 11, 18),
    },
    {
      id: 'log_3',
      businessId,
      action: 'receipt_voided',
      entityType: 'receipt',
      entityId: 'rcp_seed_10',
      summary: 'Voided KORA-2026-0010 — customer switched payment method',
      actorUid: 'staff_manager',
      actorName: 'Daniel Osei',
      actorRole: 'manager',
      createdAt: isoDaysAgo(6, 15, 2),
    },
    {
      id: 'log_4',
      businessId,
      action: 'recurring_created',
      entityType: 'recurring',
      entityId: 'rec_harbor',
      summary: 'Scheduled monthly plan for Harbor Roast Cafe',
      actorUid: 'staff_owner',
      actorName: 'Maya Patel',
      actorRole: 'owner',
      createdAt: isoDaysAgo(30, 9, 0),
    },
  ];

  return {
    business,
    staff,
    activeStaffUid: 'staff_owner',
    customers,
    receipts,
    recurring,
    auditLogs,
    outbox: [],
  };
}

export function loadLocalState(): LocalStoreState {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedState();
      saveLocalState(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    if (!parsed.business || !Array.isArray(parsed.receipts)) {
      const seeded = createSeedState();
      saveLocalState(seeded);
      return seeded;
    }
    const business =
      parsed.business.id === 'biz_kora_demo' && parsed.business.accentColor === '#0F766E'
        ? { ...parsed.business, accentColor: '#1D4ED8' }
        : parsed.business;
    return {
      business,
      staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : createSeedState().staff,
      activeStaffUid: parsed.activeStaffUid || parsed.staff?.[0]?.uid || 'staff_owner',
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      receipts: parsed.receipts,
      recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
      lastSyncedAt: parsed.lastSyncedAt,
    };
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: LocalStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle storage quota gracefully without losing in-memory work
  }
}

export function compressImageToDataUrl(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image canvas'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
