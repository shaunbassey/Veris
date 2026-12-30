import React, { useState } from 'react';
import { Check, Copy, Download, Mail, MessageSquare, Printer, X } from 'lucide-react';
import type { BusinessSettings, ReceiptRecord } from '../types';
import {
  buildMailtoUrl,
  buildReceiptShareText,
  buildSmsUrl,
  buildWhatsAppUrl,
  formatCurrency,
} from '../utils/receiptLogic';
import { buildVerifyUrl, downloadReceiptPdf } from '../utils/pdfExport';

interface ShareModalProps {
  business: BusinessSettings;
  receipt: ReceiptRecord;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ business, receipt, onClose }) => {
  const [copied, setCopied] = useState<'code' | 'msg' | null>(null);
  const [downloading, setDownloading] = useState(false);

  const verifyUrl = buildVerifyUrl(receipt.verificationCode);
  const message = buildReceiptShareText(business.name, receipt, verifyUrl);
  const whatsappHref = buildWhatsAppUrl(receipt.customerPhone, message);
  const smsHref = buildSmsUrl(receipt.customerPhone, message);
  const mailHref = buildMailtoUrl(
    receipt.customerEmail,
    `Receipt ${receipt.receiptNumber} from ${business.name}`,
    message
  );

  const handleCopy = async (kind: 'code' | 'msg') => {
    const text = kind === 'code' ? receipt.verificationCode : message;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadReceiptPdf(business, receipt);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-receipt-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="share-receipt-title" className="font-display text-lg font-bold text-slate-900">
              Send &amp; Export Receipt
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              <span className="font-mono font-medium text-slate-700">{receipt.receiptNumber}</span>
              <span aria-hidden="true"> · </span>
              <span>{receipt.customerName}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{formatCurrency(receipt.total, receipt.currency)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
          <p className="text-xs font-medium text-slate-500">Verification Code</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono text-sm font-semibold text-blue-800">{receipt.verificationCode}</span>
            <button
              type="button"
              onClick={() => handleCopy('code')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              {copied === 'code' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'code' ? 'Copied' : 'Copy Code'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {downloading ? 'Building...' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Printer className="h-4 w-4" />
            Print Slip
          </button>
        </div>

        <div className="mt-4 border-t border-slate-200 pt-4">
          <p className="mb-2.5 text-xs font-medium text-slate-500">Share directly with customer</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
              WhatsApp
            </a>
            <a
              href={smsHref}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5 text-slate-600" />
              SMS
            </a>
            <a
              href={mailHref}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Mail className="h-3.5 w-3.5 text-slate-600" />
              Email
            </a>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('msg')}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied === 'msg' ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied === 'msg' ? 'Receipt summary copied' : 'Copy full receipt summary & verify link'}
          </button>
        </div>
      </div>
    </div>
  );
};
