import React, { useState } from 'react';
import { CalendarClock, Check, Pause, Play, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import type {
  BusinessSettings,
  PaymentMethod,
  RecurringInterval,
  RecurringPlan,
  StaffMember,
  TemplateId,
} from '../types';
import {
  calculateReceiptTotals,
  canEditTemplate,
  formatCurrency,
  isPlanDue,
  makeId,
} from '../utils/receiptLogic';
import { compressImageToDataUrl } from '../utils/storage';

interface TemplatesRecurringViewProps {
  business: BusinessSettings;
  activeStaff: StaffMember;
  recurring: RecurringPlan[];
  onSaveBusiness: (updated: BusinessSettings) => void;
  onAddRecurring: (plan: RecurringPlan) => void;
  onToggleRecurring: (planId: string) => void;
  onDeleteRecurring: (planId: string) => void;
  onGenerateRecurring: (plan: RecurringPlan) => void;
}

const SWATCHES = ['#1D4ED8', '#0B1F3A', '#334155', '#0F766E', '#9F1239', '#15803D'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'NGN', 'KES', 'GHS', 'ZAR', 'CAD', 'AUD', 'INR'];

export const TemplatesRecurringView: React.FC<TemplatesRecurringViewProps> = ({
  business,
  activeStaff,
  recurring,
  onSaveBusiness,
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onGenerateRecurring,
}) => {
  const [subTab, setSubTab] = useState<'branding' | 'recurring'>('branding');
  const [draft, setDraft] = useState<BusinessSettings>(business);
  const [customLabelInput, setCustomLabelInput] = useState((business.customFieldLabels || []).join(', '));
  const [savedFlag, setSavedFlag] = useState(false);
  const [logoError, setLogoError] = useState('');

  // Recurring plan form
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [planName, setPlanName] = useState('');
  const [planEmail, setPlanEmail] = useState('');
  const [planPhone, setPlanPhone] = useState('');
  const [planItemDesc, setPlanItemDesc] = useState('');
  const [planItemPrice, setPlanItemPrice] = useState('');
  const [planInterval, setPlanInterval] = useState<RecurringInterval>('monthly');
  const [planMethod, setPlanMethod] = useState<PaymentMethod>('transfer');
  const [planDueDate, setPlanDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [planError, setPlanError] = useState('');

  const editable = canEditTemplate(activeStaff.role);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 160);
      setDraft((prev) => ({ ...prev, logoDataUrl: dataUrl }));
    } catch {
      setLogoError('Could not load that image. Please choose a PNG or JPG file.');
    }
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) return;
    const labels = customLabelInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    onSaveBusiness({
      ...draft,
      name: draft.name.trim() || 'My Business',
      receiptPrefix: draft.receiptPrefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'RCP',
      nextSequence: Math.max(1, Math.floor(Number(draft.nextSequence) || 1)),
      taxRate: Math.min(100, Math.max(0, Number(draft.taxRate) || 0)),
      customFieldLabels: labels,
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2500);
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim() || !planItemDesc.trim() || Number(planItemPrice) <= 0) {
      setPlanError('Please enter client name, description, and a price above zero.');
      return;
    }
    const newPlan: RecurringPlan = {
      id: makeId('rec'),
      businessId: business.id,
      customerName: planName.trim(),
      customerEmail: planEmail.trim(),
      customerPhone: planPhone.trim(),
      items: [
        {
          id: makeId('ri'),
          description: planItemDesc.trim(),
          quantity: 1,
          unitPrice: Number(planItemPrice),
        },
      ],
      interval: planInterval,
      nextDueDate: planDueDate,
      paymentMethod: planMethod,
      active: true,
      createdByUid: activeStaff.uid,
      createdAt: new Date().toISOString(),
      syncState: 'pending',
    };
    onAddRecurring(newPlan);
    setPlanName('');
    setPlanEmail('');
    setPlanPhone('');
    setPlanItemDesc('');
    setPlanItemPrice('');
    setPlanError('');
    setShowNewPlan(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Templates &amp; Recurring
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Customize your receipt branding, audit sequence numbering, and repeat client schedules
          </p>
        </div>

        <div className="flex w-full items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('branding')}
            className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap sm:flex-initial ${
              subTab === 'branding' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Branding &amp; Layout
          </button>
          <button
            type="button"
            onClick={() => setSubTab('recurring')}
            className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap sm:flex-initial ${
              subTab === 'recurring' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Recurring Plans ({recurring.length})
          </button>
        </div>
      </div>

      {subTab === 'branding' ? (
        <form onSubmit={handleSaveTemplate} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {!editable && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                Viewing as <span className="font-semibold capitalize">{activeStaff.role}</span>. Only an Owner or Manager can update business branding or sequence numbering.
              </div>
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900">Business Details</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="biz-name" className="block text-xs font-medium text-slate-600">
                    Business name
                  </label>
                  <input
                    id="biz-name"
                    type="text"
                    disabled={!editable}
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="biz-address" className="block text-xs font-medium text-slate-600">
                    Address
                  </label>
                  <input
                    id="biz-address"
                    type="text"
                    disabled={!editable}
                    value={draft.address}
                    onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-phone" className="block text-xs font-medium text-slate-600">
                    Phone
                  </label>
                  <input
                    id="biz-phone"
                    type="text"
                    disabled={!editable}
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-email" className="block text-xs font-medium text-slate-600">
                    Email
                  </label>
                  <input
                    id="biz-email"
                    type="email"
                    disabled={!editable}
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-tax-id" className="block text-xs font-medium text-slate-600">
                    Tax / Registration ID
                  </label>
                  <input
                    id="biz-tax-id"
                    type="text"
                    disabled={!editable}
                    value={draft.taxId}
                    onChange={(e) => setDraft({ ...draft, taxId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-currency" className="block text-xs font-medium text-slate-600">
                    Currency
                  </label>
                  <select
                    id="biz-currency"
                    disabled={!editable}
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Numbering, Tax &amp; Custom Fields
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="biz-prefix" className="block text-xs font-medium text-slate-600">
                    Receipt prefix
                  </label>
                  <input
                    id="biz-prefix"
                    type="text"
                    disabled={!editable}
                    value={draft.receiptPrefix}
                    onChange={(e) => setDraft({ ...draft, receiptPrefix: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm uppercase disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-seq" className="block text-xs font-medium text-slate-600">
                    Next sequence #
                  </label>
                  <input
                    id="biz-seq"
                    type="number"
                    min="1"
                    disabled={!editable}
                    value={draft.nextSequence}
                    onChange={(e) => setDraft({ ...draft, nextSequence: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label htmlFor="biz-tax-rate" className="block text-xs font-medium text-slate-600">
                    Default tax (%)
                  </label>
                  <input
                    id="biz-tax-rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    disabled={!editable}
                    value={draft.taxRate}
                    onChange={(e) => setDraft({ ...draft, taxRate: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums disabled:bg-slate-50"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="biz-custom-fields" className="block text-xs font-medium text-slate-600">
                  Custom receipt fields (comma-separated, up to 4)
                </label>
                <input
                  id="biz-custom-fields"
                  type="text"
                  disabled={!editable}
                  value={customLabelInput}
                  onChange={(e) => setCustomLabelInput(e.target.value)}
                  placeholder="Stall / Register, Order Ref"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
              <div>
                <label htmlFor="biz-footer" className="block text-xs font-medium text-slate-600">
                  Footer message
                </label>
                <textarea
                  id="biz-footer"
                  rows={2}
                  disabled={!editable}
                  value={draft.footerNote}
                  onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                />
              </div>
            </section>
          </div>

          <div className="space-y-5 lg:col-span-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900">Logo &amp; Brand Color</h2>
              <div className="flex items-center gap-4">
                {draft.logoDataUrl ? (
                  <img
                    src={draft.logoDataUrl}
                    alt="Uploaded business logo"
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-xl border border-slate-200 object-cover bg-white"
                  />
                ) : (
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-xl font-display text-lg font-bold text-white"
                    style={{ backgroundColor: draft.accentColor }}
                  >
                    {draft.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50">
                    <Upload className="h-3.5 w-3.5" />
                    Upload Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={!editable}
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Stored locally and compressed for fast offline PDF exports.
                  </p>
                  {logoError && <p className="text-[11px] text-red-700">{logoError}</p>}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-600">Brand accent color</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={!editable}
                      aria-label={`Select color ${hex}`}
                      onClick={() => setDraft({ ...draft, accentColor: hex })}
                      className={`h-8 w-8 rounded-lg border-2 transition-transform ${
                        draft.accentColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-105 border-slate-900'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    disabled={!editable}
                    aria-label="Custom brand color"
                    value={draft.accentColor}
                    onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                    className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-600">Default receipt layout</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'modern', name: 'Modern Studio', desc: 'Accent top bar' },
                      { id: 'classic', name: 'Classic Ledger', desc: 'Clean formal A4' },
                      { id: 'thermal', name: 'Thermal Slip', desc: '80mm stall roll' },
                    ] as Array<{ id: TemplateId; name: string; desc: string }>
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={!editable}
                      onClick={() => setDraft({ ...draft, defaultTemplate: tpl.id })}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        draft.defaultTemplate === tpl.id
                          ? 'border-blue-700 bg-blue-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">{tpl.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">{tpl.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!editable}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {savedFlag ? <Check className="h-4 w-4" /> : null}
                {savedFlag ? 'Branding Saved' : 'Save Template Settings'}
              </button>
            </section>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">
              Auto-generate sequential receipts for repeat clients without rebuilding line items.
            </p>
            <button
              type="button"
              onClick={() => setShowNewPlan((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              New Schedule
            </button>
          </div>

          {showNewPlan && (
            <form
              onSubmit={handleCreatePlan}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
            >
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Add Recurring Receipt Schedule
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="plan-client" className="block text-xs font-medium text-slate-600">
                    Client name *
                  </label>
                  <input
                    id="plan-client"
                    type="text"
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="e.g. Client or business name"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="plan-email" className="block text-xs font-medium text-slate-600">
                    Email
                  </label>
                  <input
                    id="plan-email"
                    type="email"
                    value={planEmail}
                    onChange={(e) => setPlanEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="plan-phone" className="block text-xs font-medium text-slate-600">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="plan-phone"
                    type="tel"
                    value={planPhone}
                    onChange={(e) => setPlanPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="plan-item" className="block text-xs font-medium text-slate-600">
                    Service / item description *
                  </label>
                  <input
                    id="plan-item"
                    type="text"
                    value={planItemDesc}
                    onChange={(e) => setPlanItemDesc(e.target.value)}
                    placeholder="Monthly coffee supply package"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="plan-price" className="block text-xs font-medium text-slate-600">
                    Amount ({business.currency}) *
                  </label>
                  <input
                    id="plan-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={planItemPrice}
                    onChange={(e) => setPlanItemPrice(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="plan-interval" className="block text-xs font-medium text-slate-600">
                    Interval
                  </label>
                  <select
                    id="plan-interval"
                    value={planInterval}
                    onChange={(e) => setPlanInterval(e.target.value as RecurringInterval)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="plan-method" className="block text-xs font-medium text-slate-600">
                    Payment method
                  </label>
                  <select
                    id="plan-method"
                    value={planMethod}
                    onChange={(e) => setPlanMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="transfer">Bank Transfer</option>
                    <option value="card">Card</option>
                    <option value="cash">Cash</option>
                    <option value="mobile">Mobile Money</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="plan-due" className="block text-xs font-medium text-slate-600">
                    Next due date
                  </label>
                  <input
                    id="plan-due"
                    type="date"
                    value={planDueDate}
                    onChange={(e) => setPlanDueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              {planError && <p className="text-xs font-medium text-red-700">{planError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewPlan(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {recurring.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <CalendarClock className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-900">No recurring schedules yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Add repeat clients to generate receipts in one click.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recurring.map((plan) => {
                  const est = calculateReceiptTotals(plan.items, 0, business.taxRate);
                  const due = plan.active && isPlanDue(plan.nextDueDate);
                  return (
                    <div
                      key={plan.id}
                      className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{plan.customerName}</span>
                          <span className="text-xs text-slate-500 capitalize">
                            · {plan.interval}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              !plan.active
                                ? 'text-slate-400'
                                : due
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            · {!plan.active ? 'Paused' : due ? 'Due now' : `Next ${plan.nextDueDate}`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {plan.items.map((it) => `${it.quantity}× ${it.description}`).join(', ')} ·{' '}
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(est.total, business.currency)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onGenerateRecurring(plan)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Generate Now
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleRecurring(plan.id)}
                          aria-label={plan.active ? `Pause ${plan.customerName}` : `Resume ${plan.customerName}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          {plan.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => onDeleteRecurring(plan.id)}
                            aria-label={`Delete ${plan.customerName}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
