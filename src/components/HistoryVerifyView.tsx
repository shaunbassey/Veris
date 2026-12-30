import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  BusinessSettings,
  PaymentMethod,
  ReceiptRecord,
  StaffMember,
  VerificationResult,
} from '../types';
import {
  canVoidReceipt,
  formatCurrency,
  getPaymentLabel,
  normalizeVerificationCode,
  receiptsToCsv,
} from '../utils/receiptLogic';
import { downloadReceiptPdf } from '../utils/pdfExport';
import { triggerFileDownload } from '../utils/storage';
import { verifyCodeOnline } from '../lib/cloudSync';
import { ReceiptPreview } from './ReceiptPreview';

interface HistoryVerifyViewProps {
  business: BusinessSettings;
  receipts: ReceiptRecord[];
  activeStaff: StaffMember;
  initialSubTab?: 'history' | 'verify';
  initialVerifyCode?: string;
  onVoidReceipt: (receipt: ReceiptRecord) => void;
  onShareReceipt: (receipt: ReceiptRecord) => void;
  onOpenPreview?: ReceiptRecord | null;
  onClearPreview?: () => void;
}

export const HistoryVerifyView: React.FC<HistoryVerifyViewProps> = ({
  business,
  receipts,
  activeStaff,
  initialSubTab = 'history',
  initialVerifyCode = '',
  onVoidReceipt,
  onShareReceipt,
  onOpenPreview,
  onClearPreview,
}) => {
  const [subTab, setSubTab] = useState<'history' | 'verify'>(initialSubTab);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'voided'>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptRecord | null>(onOpenPreview ?? null);

  const [verifyInput, setVerifyInput] = useState(initialVerifyCode);
  const [verifying, setVerifying] = useState(false);
  const [verifyState, setVerifyState] = useState<
    | { kind: 'idle' }
    | { kind: 'found'; result: VerificationResult }
    | { kind: 'not_found'; code: string }
  >({ kind: 'idle' });

  useEffect(() => {
    if (onOpenPreview) {
      setSelectedReceipt(onOpenPreview);
      setSubTab('history');
    }
  }, [onOpenPreview]);

  useEffect(() => {
    if (initialVerifyCode) {
      setSubTab('verify');
      setVerifyInput(initialVerifyCode);
      void runVerification(initialVerifyCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVerifyCode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...receipts]
      .filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (methodFilter !== 'all' && r.paymentMethod !== methodFilter) return false;
        if (!q) return true;
        return (
          r.receiptNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.verificationCode.toLowerCase().includes(q) ||
          r.issuedByName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }, [receipts, search, statusFilter, methodFilter]);

  const filteredTotal = useMemo(
    () => filtered.filter((r) => r.status === 'paid').reduce((sum, r) => sum + r.total, 0),
    [filtered]
  );

  const allowVoid = canVoidReceipt(activeStaff.role);

  const runVerification = async (rawCode: string) => {
    const code = normalizeVerificationCode(rawCode);
    if (!code) return;
    setVerifying(true);
    try {
      // Check local offline ledger first for instant market-stall verification
      const localMatch = receipts.find(
        (r) => normalizeVerificationCode(r.verificationCode) === code
      );
      if (localMatch) {
        setVerifyState({
          kind: 'found',
          result: {
            verificationCode: localMatch.verificationCode,
            businessName: business.name,
            receiptNumber: localMatch.receiptNumber,
            total: localMatch.total,
            currency: localMatch.currency,
            status: localMatch.status,
            issuedAt: localMatch.issuedAt,
            source: 'local',
          },
        });
        return;
      }
      // Fall back to public non-PII Firestore verification record
      const cloudMatch = await verifyCodeOnline(code);
      if (cloudMatch) {
        setVerifyState({ kind: 'found', result: cloudMatch });
      } else {
        setVerifyState({ kind: 'not_found', code });
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleExportCsv = () => {
    const csv = receiptsToCsv(filtered);
    triggerFileDownload(
      `${business.receiptPrefix.toLowerCase()}-receipts.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const closeDetail = () => {
    setSelectedReceipt(null);
    onClearPreview?.();
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            History &amp; Verify
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Search saved receipts, export spreadsheets, or verify any QR code against fraud
          </p>
        </div>

        <div className="flex w-full items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap sm:flex-initial ${
              subTab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Receipt Archive
          </button>
          <button
            type="button"
            onClick={() => setSubTab('verify')}
            className={`flex-1 rounded-md px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap sm:flex-initial ${
              subTab === 'verify' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Verify Code
          </button>
        </div>
      </div>

      {subTab === 'history' ? (
        <>
          <div className="no-print flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <label htmlFor="receipt-search" className="sr-only">
                  Search receipts
                </label>
                <input
                  id="receipt-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search receipt #, customer, code, or staff..."
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <label htmlFor="status-filter" className="sr-only">
                Filter by status
              </label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'voided')}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">All statuses</option>
                <option value="paid">Paid only</option>
                <option value="voided">Voided only</option>
              </select>

              <label htmlFor="method-filter" className="sr-only">
                Filter by payment method
              </label>
              <select
                id="method-filter"
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="all">All methods</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="transfer">Bank Transfer</option>
                <option value="mobile">Mobile Money</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                {filtered.length} shown ·{' '}
                <span className="font-mono font-semibold text-slate-800">
                  {formatCurrency(filteredTotal, business.currency)}
                </span>
              </span>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="no-print overflow-hidden rounded-xl border border-slate-200 bg-white">
            {filtered.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-900">No matching receipts</p>
                <p className="mt-1 text-xs text-slate-500">
                  Try clearing your search term or switching filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                      <th className="py-2.5 pl-5 pr-3 font-medium">Receipt</th>
                      <th className="px-3 py-2.5 font-medium">Customer</th>
                      <th className="hidden px-3 py-2.5 font-medium md:table-cell">Date</th>
                      <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Issuer</th>
                      <th className="hidden px-3 py-2.5 font-medium xl:table-cell">Verify Code</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 text-right font-medium">Total</th>
                      <th className="py-2.5 pl-2 pr-5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((r) => (
                      <tr key={r.id} className="transition-colors hover:bg-slate-50">
                        <td className="py-3 pl-5 pr-3">
                          <button
                            type="button"
                            onClick={() => setSelectedReceipt(r)}
                            className="font-mono text-xs font-semibold text-blue-800 hover:underline whitespace-nowrap tabular-nums"
                          >
                            {r.receiptNumber}
                          </button>
                        </td>
                        <td className="px-3 py-3 text-slate-900">
                          <div className="font-medium">{r.customerName}</div>
                          <div className="text-xs text-slate-500">{getPaymentLabel(r.paymentMethod)}</div>
                        </td>
                        <td className="hidden px-3 py-3 font-mono text-xs text-slate-600 md:table-cell whitespace-nowrap tabular-nums">
                          {new Date(r.issuedAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="hidden px-3 py-3 text-xs text-slate-600 lg:table-cell">
                          {r.issuedByName} · {r.issuedByRole}
                        </td>
                        <td className="hidden px-3 py-3 font-mono text-xs text-slate-600 xl:table-cell whitespace-nowrap">
                          {r.verificationCode}
                        </td>
                        <td className="px-3 py-3 text-xs whitespace-nowrap">
                          <span
                            className={
                              r.status === 'paid' ? 'font-medium text-emerald-700' : 'font-medium text-red-700'
                            }
                          >
                            {r.status === 'paid' ? 'Paid' : 'Voided'}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                          {formatCurrency(r.total, r.currency)}
                        </td>
                        <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => downloadReceiptPdf(business, r)}
                              aria-label={`Download PDF for ${r.receiptNumber}`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onShareReceipt(r)}
                              aria-label={`Share ${r.receiptNumber}`}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                            {r.status === 'paid' && (
                              <button
                                type="button"
                                onClick={() => onVoidReceipt(r)}
                                disabled={!allowVoid}
                                title={allowVoid ? 'Void receipt' : 'Only Owner or Manager can void receipts'}
                                aria-label={`Void ${r.receiptNumber}`}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedReceipt && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-label={`Preview ${selectedReceipt.receiptNumber}`}
            >
              <div className="my-8 w-full max-w-2xl rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-xl">
                <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-700">
                    {selectedReceipt.receiptNumber} · {selectedReceipt.verificationCode}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadReceiptPdf(business, selectedReceipt)}
                      className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      Download PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareReceipt(selectedReceipt)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      onClick={closeDetail}
                      aria-label="Close receipt preview"
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <ReceiptPreview business={business} receipt={selectedReceipt} />
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-blue-700" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Receipt Authenticity Check
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Enter the verification code printed beneath a receipt&apos;s QR code to confirm it was genuinely issued and has not been voided or forged.
              </p>
            </div>
          </div>

          <form
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              void runVerification(verifyInput);
            }}
          >
            <label htmlFor="verify-code-input" className="sr-only">
              Verification code
            </label>
            <input
              id="verify-code-input"
              type="text"
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder="e.g. VR-ABCD-EFGHJK"
              className="flex-1 rounded-lg border border-slate-200 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={verifying || !verifyInput.trim()}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {verifying ? 'Checking...' : 'Verify Receipt'}
            </button>
          </form>

          {verifyState.kind === 'found' && (
            <div
              className={`mt-5 rounded-xl border p-4 ${
                verifyState.result.status === 'paid'
                  ? 'border-emerald-200 bg-emerald-50/70'
                  : 'border-amber-200 bg-amber-50/70'
              }`}
            >
              <div className="flex items-start gap-3">
                {verifyState.result.status === 'paid' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                )}
                <div className="flex-1 text-sm">
                  <p className="font-semibold text-slate-900">
                    {verifyState.result.status === 'paid'
                      ? 'Authentic Verified Receipt'
                      : 'Receipt Found — Marked Voided'}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-slate-500">Business</dt>
                      <dd className="font-medium text-slate-900">{verifyState.result.businessName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Receipt No.</dt>
                      <dd className="font-mono font-semibold text-slate-900">{verifyState.result.receiptNumber}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Amount</dt>
                      <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(verifyState.result.total, verifyState.result.currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Record Source</dt>
                      <dd className="font-medium text-slate-800">
                        {verifyState.result.source === 'cloud' ? 'Cloud ledger' : 'Local offline ledger'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}

          {verifyState.kind === 'not_found' && (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50/80 p-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
                <div>
                  <p className="text-sm font-semibold text-red-900">
                    Not Found — Possible Duplicate or Invalid Code
                  </p>
                  <p className="mt-1 text-xs text-red-800">
                    No issued receipt matches{' '}
                    <span className="font-mono font-semibold">{verifyState.code}</span> in your offline ledger or online verification index.
                  </p>
                </div>
              </div>
            </div>
          )}

          {receipts.length > 0 && (
            <div className="mt-6 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Quick test with a recent issued code</p>
              <button
                type="button"
                onClick={() => {
                  const code = receipts[0].verificationCode;
                  setVerifyInput(code);
                  void runVerification(code);
                }}
                className="mt-2 font-mono text-xs font-medium text-blue-700 hover:underline"
              >
                {receipts[0].verificationCode} ({receipts[0].receiptNumber})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
