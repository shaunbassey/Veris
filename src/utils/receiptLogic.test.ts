import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDueDate,
  calculateReceiptTotals,
  canEditTemplate,
  canManageTeam,
  canVoidReceipt,
  computeDashboardMetrics,
  formatReceiptNumber,
  generateVerificationCode,
  isPlanDue,
  isValidVerificationFormat,
  parseNextSequence,
  receiptsToCsv,
} from './receiptLogic';
import type { ReceiptRecord } from '../types';

test('formatReceiptNumber pads sequentially with year and clean prefix', () => {
  assert.equal(formatReceiptNumber('kora', 7, new Date(2026, 5, 1)), 'KORA-2026-0007');
  assert.equal(formatReceiptNumber('rcp!', 12345, new Date(2026, 5, 1)), 'RCP-2026-12345');
});

test('parseNextSequence detects highest existing receipt suffix', () => {
  const next = parseNextSequence(
    [
      { receiptNumber: 'KORA-2026-0010' },
      { receiptNumber: 'KORA-2026-0024' },
      { receiptNumber: 'KORA-2026-0018' },
    ],
    5
  );
  assert.equal(next, 25);
  assert.equal(parseNextSequence([], 12), 12);
});

test('generateVerificationCode produces deterministic valid VR format codes and accepts legacy SB codes', () => {
  const c1 = generateVerificationCode('KORA-2026-0001', 'biz_demo', 145.5, '2026-12-30T10:00:00.000Z');
  const c2 = generateVerificationCode('KORA-2026-0001', 'biz_demo', 145.5, '2026-12-30T10:00:00.000Z');
  const c3 = generateVerificationCode('KORA-2026-0001', 'biz_demo', 146.5, '2026-12-30T10:00:00.000Z');
  assert.equal(c1, c2);
  assert.notEqual(c1, c3);
  assert.ok(c1.startsWith('VR-'));
  assert.equal(isValidVerificationFormat(c1), true);
  assert.equal(isValidVerificationFormat('SB-ABCD-EFGHJK'), true);
  assert.equal(isValidVerificationFormat('INVALID'), false);
});

test('calculateReceiptTotals applies discount before tax and clamps properly', () => {
  const res = calculateReceiptTotals(
    [
      { id: '1', description: 'Tote', quantity: 2, unitPrice: 50 },
      { id: '2', description: 'Soap', quantity: 1, unitPrice: 20 },
    ],
    20,
    10
  );
  assert.equal(res.subtotal, 120);
  assert.equal(res.discount, 20);
  assert.equal(res.taxableAmount, 100);
  assert.equal(res.taxAmount, 10);
  assert.equal(res.total, 110);

  const clamped = calculateReceiptTotals(
    [{ id: '1', description: 'Item', quantity: 1, unitPrice: 15 }],
    50,
    5
  );
  assert.equal(clamped.discount, 15);
  assert.equal(clamped.total, 0);
});

test('computeDashboardMetrics aggregates today, week, month, last month and excludes voided', () => {
  const now = new Date(2026, 11, 30, 12, 0, 0); // Wed Dec 30, 2026
  const base: Omit<ReceiptRecord, 'id' | 'issuedAt' | 'total' | 'paymentMethod' | 'status'> = {
    businessId: 'biz_1',
    receiptNumber: 'KORA-2026-0001',
    verificationCode: 'SB-ABCD-EFGHJK',
    customerName: 'Test Buyer',
    customerEmail: '',
    customerPhone: '',
    items: [{ id: '1', description: 'Item', quantity: 1, unitPrice: 100 }],
    subtotal: 100,
    discount: 0,
    taxRate: 0,
    taxAmount: 0,
    currency: 'USD',
    templateId: 'classic',
    customFields: [],
    notes: '',
    issuedByUid: 'u1',
    issuedByName: 'Ada',
    issuedByRole: 'owner',
    syncState: 'local',
  };
  const sample: ReceiptRecord[] = [
    { ...base, id: 'r1', issuedAt: new Date(2026, 11, 30, 9, 0).toISOString(), total: 100, paymentMethod: 'cash', status: 'paid' },
    { ...base, id: 'r2', issuedAt: new Date(2026, 11, 28, 10, 0).toISOString(), total: 50, paymentMethod: 'card', status: 'paid' },
    { ...base, id: 'r3', issuedAt: new Date(2026, 11, 10, 10, 0).toISOString(), total: 200, paymentMethod: 'transfer', status: 'paid' },
    { ...base, id: 'r4', issuedAt: new Date(2026, 10, 15, 10, 0).toISOString(), total: 250, paymentMethod: 'cash', status: 'paid' },
    { ...base, id: 'r5', issuedAt: new Date(2026, 11, 30, 11, 0).toISOString(), total: 999, paymentMethod: 'cash', status: 'voided' },
  ];
  const m = computeDashboardMetrics(sample, now);
  assert.equal(m.today.total, 100);
  assert.equal(m.today.count, 1);
  assert.equal(m.thisWeek.total, 150);
  assert.equal(m.thisMonth.total, 350);
  assert.equal(m.lastMonth.total, 250);
  assert.equal(m.monthOverMonthPct, 40);
  assert.equal(m.voidedCount, 1);
  assert.equal(m.totalReceiptsPaid, 4);
  assert.equal(m.dailySeries.length, 14);
});

test('advanceDueDate and isPlanDue handle intervals correctly', () => {
  assert.equal(advanceDueDate('2026-12-23', 'weekly'), '2026-12-30');
  assert.equal(advanceDueDate('2026-11-15', 'monthly'), '2026-12-15');
  assert.equal(advanceDueDate('2026-09-01', 'quarterly'), '2026-12-01');
  assert.equal(isPlanDue('2026-12-29', new Date(2026, 11, 30)), true);
  assert.equal(isPlanDue('2026-12-31', new Date(2026, 11, 30)), false);
});

test('role permission guards enforce owner/manager/cashier boundaries', () => {
  assert.equal(canVoidReceipt('owner'), true);
  assert.equal(canVoidReceipt('manager'), true);
  assert.equal(canVoidReceipt('cashier'), false);
  assert.equal(canEditTemplate('cashier'), false);
  assert.equal(canEditTemplate('manager'), true);
  assert.equal(canManageTeam('owner'), true);
  assert.equal(canManageTeam('manager'), false);
});

test('receiptsToCsv escapes commas and quotes properly', () => {
  const csv = receiptsToCsv([
    {
      id: '1',
      businessId: 'b1',
      receiptNumber: 'KORA-2026-0001',
      verificationCode: 'SB-AAAA-BBBBCC',
      customerName: 'Ade, "Jr."',
      customerEmail: 'ade@example.com',
      customerPhone: '+15550100',
      items: [],
      subtotal: 40,
      discount: 0,
      taxRate: 0,
      taxAmount: 0,
      total: 40,
      currency: 'USD',
      paymentMethod: 'cash',
      status: 'paid',
      templateId: 'classic',
      customFields: [],
      notes: '',
      issuedByUid: 'u1',
      issuedByName: 'Ada',
      issuedByRole: 'owner',
      issuedAt: '2026-12-30T10:00:00.000Z',
      syncState: 'synced',
    },
  ]);
  assert.ok(csv.includes('"Ade, ""Jr."""'));
  assert.ok(csv.includes('SB-AAAA-BBBBCC'));
});
