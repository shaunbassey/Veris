import React, { useMemo, useState } from 'react';
import { Download, Plus, Printer, Save, Share2, Trash2 } from 'lucide-react';
import type {
  BusinessSettings,
  CustomFieldValue,
  Customer,
  LineItem,
  PaymentMethod,
  ReceiptRecord,
  StaffMember,
  TemplateId,
} from '../types';
import {
  calculateReceiptTotals,
  formatCurrency,
  formatReceiptNumber,
  generateVerificationCode,
  makeId,
} from '../utils/receiptLogic';
import { downloadReceiptPdf } from '../utils/pdfExport';
import { ReceiptPreview } from './ReceiptPreview';

interface CreateReceiptViewProps {
  business: BusinessSettings;
  activeStaff: StaffMember;
  customers: Customer[];
  onSaveReceipt: (receipt: ReceiptRecord) => Promise<void> | void;
  onShareReceipt: (receipt: ReceiptRecord) => void;
}

const TEMPLATES: Array<{ id: TemplateId; label: string }> = [
  { id: 'modern', label: 'Modern Studio' },
  { id: 'classic', label: 'Classic Ledger' },
  { id: 'thermal', label: 'Thermal Slip' },
];

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'cash', label: 'Cash' },
  { id: 'card', label: 'Card' },
  { id: 'transfer', label: 'Bank Transfer' },
  { id: 'mobile', label: 'Mobile Money' },
];

export const CreateReceiptView: React.FC<CreateReceiptViewProps> = ({
  business,
  activeStaff,
  customers,
  onSaveReceipt,
  onShareReceipt,
}) => {
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [templateId, setTemplateId] = useState<TemplateId>(business.defaultTemplate);
  const [discount, setDiscount] = useState<string>('0');
  const [taxRate, setTaxRate] = useState<string>(String(business.taxRate));
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<LineItem[]>([
    { id: makeId('itm'), description: '', quantity: 1, unitPrice: 0 },
  ]);
  const [customFields, setCustomFields] = useState<CustomFieldValue[]>(
    (business.customFieldLabels || []).map((label) => ({ label, value: '' }))
  );
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState<ReceiptRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const nextReceiptNumber = useMemo(
    () => formatReceiptNumber(business.receiptPrefix, business.nextSequence),
    [business.receiptPrefix, business.nextSequence]
  );

  const draftIssuedAt = useMemo(() => new Date().toISOString(), [business.nextSequence]);

  const parsedDiscount = Math.max(0, Number(discount) || 0);
  const parsedTaxRate = Math.min(100, Math.max(0, Number(taxRate) || 0));

  const totals = useMemo(
    () => calculateReceiptTotals(items, parsedDiscount, parsedTaxRate),
    [items, parsedDiscount, parsedTaxRate]
  );

  const previewVerificationCode = useMemo(
    () => generateVerificationCode(nextReceiptNumber, business.id, totals.total, draftIssuedAt),
    [nextReceiptNumber, business.id, totals.total, draftIssuedAt]
  );

  const draftReceipt: ReceiptRecord = useMemo(
    () => ({
      id: 'draft',
      businessId: business.id,
      receiptNumber: nextReceiptNumber,
      verificationCode: previewVerificationCode,
      customerId: customerId || undefined,
      customerName: customerName.trim() || 'Walk-in Customer',
      customerEmail: customerEmail.trim(),
      customerPhone: customerPhone.trim(),
      items: items.map((it) => ({
        ...it,
        description: it.description.trim() || 'Line item',
      })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxRate: parsedTaxRate,
      taxAmount: totals.taxAmount,
      total: totals.total,
      currency: business.currency,
      paymentMethod,
      status: 'paid',
      templateId,
      customFields,
      notes: notes.trim(),
      issuedByUid: activeStaff.uid,
      issuedByName: activeStaff.displayName,
      issuedByRole: activeStaff.role,
      issuedAt: draftIssuedAt,
      syncState: 'local',
    }),
    [
      business.id,
      business.currency,
      nextReceiptNumber,
      previewVerificationCode,
      customerId,
      customerName,
      customerEmail,
      customerPhone,
      items,
      totals,
      parsedTaxRate,
      paymentMethod,
      templateId,
      customFields,
      notes,
      activeStaff,
      draftIssuedAt,
    ]
  );

  const handleSelectCustomer = (selectedId: string) => {
    setCustomerId(selectedId);
    const match = customers.find((c) => c.id === selectedId);
    if (match) {
      setCustomerName(match.name);
      setCustomerEmail(match.email);
      setCustomerPhone(match.phone);
    }
  };

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    if (error) setError('');
  };

  const addItem = () => {
    setItems((prev) => [...prev, { id: makeId('itm'), description: '', quantity: 1, unitPrice: 0 }]);
  };

  const removeItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const validateDraft = (): string | null => {
    if (!customerName.trim()) {
      return 'Please enter a customer name before issuing this receipt.';
    }
    const validItems = items.filter((it) => it.description.trim().length > 0);
    if (validItems.length === 0) {
      return 'Please add at least one line item description.';
    }
    if (validItems.some((it) => it.quantity <= 0 || it.unitPrice < 0)) {
      return 'Quantities must be greater than zero and unit prices cannot be negative.';
    }
    return null;
  };

  const handleSave = async (openShareAfter = false) => {
    const validationErr = validateDraft();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const issuedAt = new Date().toISOString();
      const validItems = items
        .filter((it) => it.description.trim().length > 0)
        .map((it) => ({
          ...it,
          description: it.description.trim(),
          quantity: Math.max(1, Number(it.quantity) || 1),
          unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        }));
      const finalTotals = calculateReceiptTotals(validItems, parsedDiscount, parsedTaxRate);
      const record: ReceiptRecord = {
        id: makeId('rcp'),
        businessId: business.id,
        receiptNumber: nextReceiptNumber,
        verificationCode: generateVerificationCode(
          nextReceiptNumber,
          business.id,
          finalTotals.total,
          issuedAt
        ),
        customerId: customerId || undefined,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        items: validItems,
        subtotal: finalTotals.subtotal,
        discount: finalTotals.discount,
        taxRate: parsedTaxRate,
        taxAmount: finalTotals.taxAmount,
        total: finalTotals.total,
        currency: business.currency,
        paymentMethod,
        status: 'paid',
        templateId,
        customFields: customFields.filter((f) => f.label.trim() && f.value.trim()),
        notes: notes.trim(),
        issuedByUid: activeStaff.uid,
        issuedByName: activeStaff.displayName,
        issuedByRole: activeStaff.role,
        issuedAt,
        syncState: 'pending',
      };
      await onSaveReceipt(record);
      setSavedNotice(record);
      setCustomerId('');
      setCustomerName('');
      setCustomerEmail('');
      setCustomerPhone('');
      setDiscount('0');
      setNotes('');
      setItems([{ id: makeId('itm'), description: '', quantity: 1, unitPrice: 0 }]);
      setCustomFields((business.customFieldLabels || []).map((label) => ({ label, value: '' })));
      if (openShareAfter) {
        onShareReceipt(record);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Create Receipt
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Next audit number{' '}
            <span className="font-mono font-medium text-slate-800">{nextReceiptNumber}</span>
            <span aria-hidden="true"> · </span>
            Issuing as {activeStaff.displayName} ({activeStaff.role})
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTemplateId(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                templateId === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {savedNotice && (
        <div className="no-print flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 sm:flex-row sm:items-center">
          <p className="text-sm text-emerald-900">
            Saved <span className="font-mono font-semibold">{savedNotice.receiptNumber}</span> for{' '}
            <span className="font-medium">{savedNotice.customerName}</span> — verify code{' '}
            <span className="font-mono font-semibold">{savedNotice.verificationCode}</span>.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadReceiptPdf(business, savedNotice)}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 whitespace-nowrap"
            >
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => onShareReceipt(savedNotice)}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              Send Receipt
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Form Panel */}
        <div className="no-print space-y-5 xl:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900">Customer Details</h2>

            {customers.length > 0 && (
              <div className="mt-3">
                <label htmlFor="saved-customer" className="block text-xs font-medium text-slate-600">
                  Saved customer (optional)
                </label>
                <select
                  id="saved-customer"
                  value={customerId}
                  onChange={(e) => handleSelectCustomer(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Enter new customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-3 space-y-3">
              <div>
                <label htmlFor="customer-name" className="block text-xs font-medium text-slate-600">
                  Customer name *
                </label>
                <input
                  id="customer-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="e.g. Walk-in customer or client name"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="customer-email" className="block text-xs font-medium text-slate-600">
                    Email
                  </label>
                  <input
                    id="customer-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="buyer@example.com"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="customer-phone" className="block text-xs font-medium text-slate-600">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+1 503 555 0100"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">Line Items</h2>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add item
              </button>
            </div>

            <div className="mt-3 space-y-3">
              {items.map((item, idx) => (
                <div key={item.id} className="grid grid-cols-12 items-end gap-2">
                  <div className="col-span-6">
                    <label htmlFor={`item-desc-${item.id}`} className="block text-[11px] font-medium text-slate-500">
                      Item {idx + 1}
                    </label>
                    <input
                      id={`item-desc-${item.id}`}
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      placeholder="Product or service"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label htmlFor={`item-qty-${item.id}`} className="block text-[11px] font-medium text-slate-500">
                      Qty
                    </label>
                    <input
                      id={`item-qty-${item.id}`}
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantity}
                      onChange={(e) => updateItem(item.id, { quantity: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-3">
                    <label htmlFor={`item-price-${item.id}`} className="block text-[11px] font-medium text-slate-500">
                      Price ({business.currency})
                    </label>
                    <input
                      id={`item-price-${item.id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(item.id, { unitPrice: Number(e.target.value) })}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end pb-1">
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={items.length <= 1}
                      aria-label={`Remove item ${idx + 1}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
              <div>
                <label htmlFor="payment-method" className="block text-xs font-medium text-slate-600">
                  Payment
                </label>
                <select
                  id="payment-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {PAYMENT_OPTIONS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="receipt-discount" className="block text-xs font-medium text-slate-600">
                  Discount ({business.currency})
                </label>
                <input
                  id="receipt-discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="receipt-tax" className="block text-xs font-medium text-slate-600">
                  Tax (%)
                </label>
                <input
                  id="receipt-tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">Custom Fields &amp; Notes</h2>
            {customFields.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {customFields.map((field, idx) => (
                  <div key={`${field.label}-${idx}`}>
                    <label htmlFor={`custom-field-${idx}`} className="block text-xs font-medium text-slate-600">
                      {field.label}
                    </label>
                    <input
                      id={`custom-field-${idx}`}
                      type="text"
                      value={field.value}
                      onChange={(e) =>
                        setCustomFields((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, value: e.target.value } : f))
                        )
                      }
                      placeholder={`Enter ${field.label.toLowerCase()}`}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}
            <div>
              <label htmlFor="receipt-notes" className="block text-xs font-medium text-slate-600">
                Receipt note
              </label>
              <textarea
                id="receipt-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Warranty terms, delivery details, or thank you note"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </section>

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleSave(false)}
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Receipt'}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4" />
              Save &amp; Send
            </button>
          </div>
        </div>

        {/* Right Live Preview Panel */}
        <div className="space-y-4 xl:col-span-7">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
            <span className="text-xs font-medium text-slate-600">
              Live Preview · Total{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrency(totals.total, business.currency)}
              </span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadReceiptPdf(business, draftReceipt)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                PDF Preview
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
            </div>
          </div>

          <ReceiptPreview business={business} receipt={draftReceipt} />
        </div>
      </div>
    </div>
  );
};
