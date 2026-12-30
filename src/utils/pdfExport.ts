import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { BusinessSettings, ReceiptRecord } from '../types';
import { formatCurrency, getPaymentLabel } from './receiptLogic';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 118, 110];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return [15, 118, 110];
  return [r, g, b];
}

async function loadImageDataUrl(src?: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image/')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

export function buildVerifyUrl(verificationCode: string): string {
  if (typeof window === 'undefined') return verificationCode;
  return `${window.location.origin}/?verify=${encodeURIComponent(verificationCode)}`;
}

export async function downloadReceiptPdf(
  business: BusinessSettings,
  receipt: ReceiptRecord
): Promise<void> {
  const isThermal = receipt.templateId === 'thermal';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isThermal ? [80, 210] : 'a4',
  });

  const [ar, ag, ab] = hexToRgb(business.accentColor || '#1D4ED8');
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = isThermal ? 6 : 18;
  const contentWidth = pageWidth - margin * 2;
  let y = isThermal ? 8 : 18;

  const verifyUrl = buildVerifyUrl(receipt.verificationCode);
  const [logoData, qrData] = await Promise.all([
    loadImageDataUrl(business.logoDataUrl),
    generateQrDataUrl(verifyUrl),
  ]);

  if (isThermal) {
    if (logoData) {
      doc.addImage(logoData, 'JPEG', pageWidth / 2 - 8, y, 16, 16);
      y += 19;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(business.name, pageWidth / 2, y, { align: 'center' });
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    if (business.address) {
      doc.text(doc.splitTextToSize(business.address, contentWidth), pageWidth / 2, y, { align: 'center' });
      y += 6;
    }
    if (business.phone) {
      doc.text(business.phone, pageWidth / 2, y, { align: 'center' });
      y += 4;
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;
    doc.setLineDashPattern([], 0);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(receipt.receiptNumber, margin, y);
    doc.text(receipt.status === 'paid' ? 'PAID' : 'VOIDED', pageWidth - margin, y, { align: 'right' });
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(new Date(receipt.issuedAt).toLocaleString(), margin, y);
    y += 4;
    doc.text(`Customer: ${receipt.customerName}`, margin, y);
    y += 4;
    doc.text(`Issued by: ${receipt.issuedByName}`, margin, y);
    y += 5;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;
    for (const item of receipt.items) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const lineTotal = formatCurrency(item.quantity * item.unitPrice, receipt.currency);
      doc.text(`${item.quantity}x ${item.description}`.slice(0, 28), margin, y);
      doc.text(lineTotal, pageWidth - margin, y, { align: 'right' });
      y += 4.5;
    }
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;
    doc.setFontSize(8);
    doc.text('Subtotal', margin, y);
    doc.text(formatCurrency(receipt.subtotal, receipt.currency), pageWidth - margin, y, { align: 'right' });
    y += 4;
    if (receipt.discount > 0) {
      doc.text('Discount', margin, y);
      doc.text(`-${formatCurrency(receipt.discount, receipt.currency)}`, pageWidth - margin, y, { align: 'right' });
      y += 4;
    }
    if (receipt.taxAmount > 0) {
      doc.text(`Tax (${receipt.taxRate}%)`, margin, y);
      doc.text(formatCurrency(receipt.taxAmount, receipt.currency), pageWidth - margin, y, { align: 'right' });
      y += 4.5;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('TOTAL', margin, y);
    doc.text(formatCurrency(receipt.total, receipt.currency), pageWidth - margin, y, { align: 'right' });
    y += 6;
    doc.addImage(qrData, 'PNG', pageWidth / 2 - 14, y, 28, 28);
    y += 31;
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(receipt.verificationCode, pageWidth / 2, y, { align: 'center' });
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Scan QR to verify authenticity', pageWidth / 2, y, { align: 'center' });
    doc.save(`${receipt.receiptNumber}.pdf`);
    return;
  }

  // Modern / Classic A4 layout
  if (receipt.templateId === 'modern') {
    doc.setFillColor(ar, ag, ab);
    doc.rect(0, 0, pageWidth, 8, 'F');
    y = 20;
  }

  if (logoData) {
    doc.addImage(logoData, 'JPEG', margin, y, 18, 18);
  }
  const textX = logoData ? margin + 22 : margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(business.name, textX, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  let infoY = y + 11.5;
  if (business.address) {
    doc.text(business.address, textX, infoY);
    infoY += 4.5;
  }
  const contactLine = [business.phone, business.email, business.taxId ? `Tax ID: ${business.taxId}` : '']
    .filter(Boolean)
    .join('  ·  ');
  if (contactLine) {
    doc.text(contactLine, textX, infoY);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(ar, ag, ab);
  doc.text('OFFICIAL RECEIPT', pageWidth - margin, y + 5, { align: 'right' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(receipt.receiptNumber, pageWidth - margin, y + 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(new Date(receipt.issuedAt).toLocaleString(), pageWidth - margin, y + 16, { align: 'right' });

  y += 28;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 9;

  // Bill To + Payment Meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('RECEIVED FROM', margin, y);
  doc.text('PAYMENT DETAILS', pageWidth / 2 + 8, y);
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(receipt.customerName, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Method: ${getPaymentLabel(receipt.paymentMethod)}`, pageWidth / 2 + 8, y);
  y += 5;
  if (receipt.customerEmail) {
    doc.text(receipt.customerEmail, margin, y);
  }
  doc.text(`Issued by: ${receipt.issuedByName} (${receipt.issuedByRole})`, pageWidth / 2 + 8, y);
  y += 5;
  if (receipt.customerPhone) {
    doc.text(receipt.customerPhone, margin, y);
  }
  doc.text(`Status: ${receipt.status === 'paid' ? 'PAID' : 'VOIDED'}`, pageWidth / 2 + 8, y);

  if (receipt.customFields && receipt.customFields.length > 0) {
    y += 7;
    const customLine = receipt.customFields
      .filter((f) => f.label && f.value)
      .map((f) => `${f.label}: ${f.value}`)
      .join('   ·   ');
    if (customLine) {
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(customLine, margin, y);
    }
  }

  y += 12;
  // Items Table Header
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 9, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  doc.line(margin, y + 9, pageWidth - margin, y + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('DESCRIPTION', margin + 3, y + 6);
  doc.text('QTY', pageWidth - margin - 64, y + 6, { align: 'right' });
  doc.text('UNIT PRICE', pageWidth - margin - 32, y + 6, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 3, y + 6, { align: 'right' });
  y += 9;

  for (const item of receipt.items) {
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(item.description, margin + 3, y);
    doc.text(String(item.quantity), pageWidth - margin - 64, y, { align: 'right' });
    doc.text(formatCurrency(item.unitPrice, receipt.currency), pageWidth - margin - 32, y, { align: 'right' });
    doc.text(formatCurrency(item.quantity * item.unitPrice, receipt.currency), pageWidth - margin - 3, y, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 3, pageWidth - margin, y + 3);
    y += 3;
  }

  y += 10;
  const totalsX = pageWidth - margin - 72;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal', totalsX, y);
  doc.text(formatCurrency(receipt.subtotal, receipt.currency), pageWidth - margin - 3, y, { align: 'right' });
  y += 6;

  if (receipt.discount > 0) {
    doc.text('Discount', totalsX, y);
    doc.text(`-${formatCurrency(receipt.discount, receipt.currency)}`, pageWidth - margin - 3, y, { align: 'right' });
    y += 6;
  }

  if (receipt.taxAmount > 0) {
    doc.text(`Tax (${receipt.taxRate}%)`, totalsX, y);
    doc.text(formatCurrency(receipt.taxAmount, receipt.currency), pageWidth - margin - 3, y, { align: 'right' });
    y += 6;
  }

  doc.setDrawColor(ar, ag, ab);
  doc.setLineWidth(0.5);
  doc.line(totalsX, y, pageWidth - margin, y);
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Total Paid', totalsX, y);
  doc.text(formatCurrency(receipt.total, receipt.currency), pageWidth - margin - 3, y, { align: 'right' });

  if (receipt.status === 'voided') {
    doc.setTextColor(185, 28, 28);
    doc.setFontSize(34);
    doc.setFont('helvetica', 'bold');
    doc.text('VOIDED', pageWidth / 2, y - 35, { align: 'center', angle: 18 });
  }

  // Notes & Verification Footer
  const footerY = Math.max(y + 22, 225);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.addImage(qrData, 'PNG', margin, footerY + 6, 26, 26);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Verify Authenticity', margin + 31, footerY + 12);
  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(ar, ag, ab);
  doc.text(receipt.verificationCode, margin + 31, footerY + 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Scan the QR code or enter this code in Veris Verify to confirm this receipt.', margin + 31, footerY + 23.5);
  if (business.footerNote) {
    doc.text(doc.splitTextToSize(business.footerNote, contentWidth - 31), margin + 31, footerY + 29);
  }

  doc.save(`${receipt.receiptNumber}.pdf`);
}
