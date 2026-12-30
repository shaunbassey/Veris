import React, { useEffect, useState } from 'react';
import type { BusinessSettings, ReceiptRecord } from '../types';
import { formatCurrency, getPaymentLabel } from '../utils/receiptLogic';
import { buildVerifyUrl, generateQrDataUrl } from '../utils/pdfExport';

interface ReceiptPreviewProps {
  business: BusinessSettings;
  receipt: ReceiptRecord;
}

export const ReceiptPreview: React.FC<ReceiptPreviewProps> = ({ business, receipt }) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [logoFailed, setLogoFailed] = useState(false);

  const verifyUrl = buildVerifyUrl(receipt.verificationCode);

  useEffect(() => {
    setLogoFailed(false);
  }, [business.logoDataUrl]);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(verifyUrl)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [verifyUrl]);

  const accent = business.accentColor || '#1D4ED8';
  const initials = (business.name || 'VR')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join('');

  const logoEl =
    business.logoDataUrl && !logoFailed ? (
      <img
        src={business.logoDataUrl}
        alt={`${business.name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setLogoFailed(true)}
        className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover bg-white"
      />
    ) : (
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg font-display text-base font-bold text-white"
        style={{ backgroundColor: accent }}
      >
        {initials || 'SB'}
      </div>
    );

  const issuedDateStr = (() => {
    const d = new Date(receipt.issuedAt);
    return Number.isNaN(d.getTime()) ? receipt.issuedAt : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  })();

  if (receipt.templateId === 'thermal') {
    return (
      <div className="print-only-sheet relative mx-auto w-full max-w-[340px] rounded-xl border border-slate-200 bg-white px-6 py-6 text-slate-900 shadow-sm">
        {receipt.status === 'voided' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded border-2 border-red-700 px-4 py-1 font-mono text-2xl font-bold tracking-widest text-red-700/80">
              VOIDED
            </span>
          </div>
        )}
        <div className="flex flex-col items-center text-center">
          {logoEl}
          <h3 className="mt-3 font-display text-base font-bold text-slate-900">{business.name}</h3>
          {business.address && <p className="mt-0.5 text-xs text-slate-600">{business.address}</p>}
          <p className="mt-0.5 text-xs text-slate-500">
            {[business.phone, business.taxId ? `TIN ${business.taxId}` : ''].filter(Boolean).join(' · ')}
          </p>
        </div>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <div className="space-y-1 font-mono text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Receipt</span>
            <span className="font-semibold text-slate-900">{receipt.receiptNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Date</span>
            <span>{issuedDateStr}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Customer</span>
            <span className="truncate max-w-[170px] font-sans font-medium">{receipt.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Cashier</span>
            <span className="font-sans">{receipt.issuedByName}</span>
          </div>
        </div>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <div className="space-y-2 text-xs">
          {receipt.items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{item.description || 'Item'}</p>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {item.quantity} × {formatCurrency(item.unitPrice, receipt.currency)}
                </p>
              </div>
              <span className="shrink-0 font-mono font-medium tabular-nums">
                {formatCurrency(item.quantity * item.unitPrice, receipt.currency)}
              </span>
            </div>
          ))}
        </div>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <div className="space-y-1.5 font-mono text-xs tabular-nums">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span>{formatCurrency(receipt.subtotal, receipt.currency)}</span>
          </div>
          {receipt.discount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Discount</span>
              <span>-{formatCurrency(receipt.discount, receipt.currency)}</span>
            </div>
          )}
          {receipt.taxAmount > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>Tax ({receipt.taxRate}%)</span>
              <span>{formatCurrency(receipt.taxAmount, receipt.currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
            <span>TOTAL</span>
            <span>{formatCurrency(receipt.total, receipt.currency)}</span>
          </div>
          <div className="flex justify-between pt-1 text-[11px] text-slate-500">
            <span>{getPaymentLabel(receipt.paymentMethod)}</span>
            <span>{receipt.status === 'paid' ? 'PAID' : 'VOIDED'}</span>
          </div>
        </div>

        <div className="my-4 border-t border-dashed border-slate-300" />

        <div className="flex flex-col items-center text-center">
          {qrUrl ? (
            <img src={qrUrl} alt={`QR verification code ${receipt.verificationCode}`} className="h-24 w-24 rounded border border-slate-200 p-1 bg-white" />
          ) : (
            <div className="h-24 w-24 rounded border border-slate-200 bg-slate-50" />
          )}
          <p className="mt-2 font-mono text-xs font-semibold text-slate-900">{receipt.verificationCode}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Scan to verify authenticity</p>
        </div>
      </div>
    );
  }

  // Modern & Classic templates
  const isModern = receipt.templateId === 'modern';

  return (
    <div className="print-only-sheet relative overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm">
      {isModern && <div className="h-2 w-full" style={{ backgroundColor: accent }} />}

      {receipt.status === 'voided' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="-rotate-12 rounded-md border-4 border-red-700/70 bg-white/80 px-6 py-2 font-mono text-3xl font-bold tracking-widest text-red-700/80">
            VOIDED
          </span>
        </div>
      )}

      <div className="p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5 min-w-0">
            {logoEl}
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-slate-900 truncate">{business.name}</h3>
              {business.address && <p className="mt-0.5 text-xs text-slate-600">{business.address}</p>}
              <p className="mt-0.5 text-xs text-slate-500">
                {[business.phone, business.email].filter(Boolean).join(' · ')}
              </p>
              {business.taxId && (
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">Tax ID: {business.taxId}</p>
              )}
            </div>
          </div>
          <div className="shrink-0 sm:text-right">
            <p className="text-xs font-semibold tracking-wide" style={{ color: accent }}>
              {isModern ? 'Official Receipt' : 'Sales Receipt'}
            </p>
            <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
              {receipt.receiptNumber}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">{issuedDateStr}</p>
          </div>
        </div>

        <div className="my-6 border-t border-slate-200" />

        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <p className="font-medium text-slate-500">Received from</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{receipt.customerName || 'Walk-in Customer'}</p>
            {receipt.customerEmail && <p className="mt-0.5 text-slate-600">{receipt.customerEmail}</p>}
            {receipt.customerPhone && <p className="mt-0.5 text-slate-600">{receipt.customerPhone}</p>}
          </div>
          <div className="sm:text-right">
            <p className="font-medium text-slate-500">Payment details</p>
            <p className="mt-1 text-slate-800">
              {getPaymentLabel(receipt.paymentMethod)}
              <span aria-hidden="true"> · </span>
              <span className={receipt.status === 'paid' ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                {receipt.status === 'paid' ? 'Paid' : 'Voided'}
              </span>
            </p>
            <p className="mt-0.5 text-slate-600">
              Issued by {receipt.issuedByName} ({receipt.issuedByRole})
            </p>
            {receipt.customFields.filter((f) => f.label && f.value).length > 0 && (
              <p className="mt-0.5 text-slate-500">
                {receipt.customFields
                  .filter((f) => f.label && f.value)
                  .map((f) => `${f.label}: ${f.value}`)
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50/80 text-slate-600">
                <th className="py-2.5 pl-3 pr-2 font-semibold">Item / Description</th>
                <th className="px-2 py-2.5 text-right font-semibold">Qty</th>
                <th className="px-2 py-2.5 text-right font-semibold">Unit Price</th>
                <th className="py-2.5 pl-2 pr-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipt.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 pl-3 pr-2 text-sm text-slate-900">{item.description || 'Line item'}</td>
                  <td className="px-2 py-3 text-right font-mono text-slate-700 tabular-nums">{item.quantity}</td>
                  <td className="px-2 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {formatCurrency(item.unitPrice, receipt.currency)}
                  </td>
                  <td className="py-3 pl-2 pr-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(item.quantity * item.unitPrice, receipt.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <div className="w-full max-w-[240px] space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(receipt.subtotal, receipt.currency)}</span>
            </div>
            {receipt.discount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatCurrency(receipt.discount, receipt.currency)}</span>
              </div>
            )}
            {receipt.taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Tax ({receipt.taxRate}%)</span>
                <span className="font-mono tabular-nums">{formatCurrency(receipt.taxAmount, receipt.currency)}</span>
              </div>
            )}
            <div
              className="flex justify-between border-t-2 pt-2.5 text-base font-bold text-slate-900"
              style={{ borderColor: accent }}
            >
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatCurrency(receipt.total, receipt.currency)}</span>
            </div>
          </div>
        </div>

        {receipt.notes && (
          <div className="mt-5 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-700">Note: </span>
            {receipt.notes}
          </div>
        )}

        <div className="mt-7 flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
          <div className="shrink-0">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`Verification QR code for ${receipt.receiptNumber}`}
                className="h-20 w-20 rounded-lg border border-slate-200 bg-white p-1"
              />
            ) : (
              <div className="h-20 w-20 rounded-lg border border-slate-200 bg-slate-50" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">Authenticity verification</p>
            <p className="mt-0.5 font-mono text-sm font-semibold" style={{ color: accent }}>
              {receipt.verificationCode}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Scan this QR code or enter the code in Veris Verify to confirm this receipt has not been altered or duplicated.
            </p>
            {business.footerNote && (
              <p className="mt-2 text-xs text-slate-500">{business.footerNote}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
