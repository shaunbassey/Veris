import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AuditLogEntry,
  BusinessSettings,
  Customer,
  ReceiptRecord,
  RecurringPlan,
  StaffMember,
  VerificationResult,
} from '../types';
import { makeId, normalizeVerificationCode } from '../utils/receiptLogic';

export interface CloudWorkspaceSnapshot {
  business: BusinessSettings;
  members: StaffMember[];
  receipts: ReceiptRecord[];
  customers: Customer[];
  recurring: RecurringPlan[];
  auditLogs: AuditLogEntry[];
}

function sanitizeBusinessDoc(business: BusinessSettings, ownerId: string) {
  return {
    name: business.name.slice(0, 120) || 'My Business',
    ownerId,
    address: (business.address || '').slice(0, 240),
    phone: (business.phone || '').slice(0, 40),
    email: (business.email || '').slice(0, 160),
    taxId: (business.taxId || '').slice(0, 60),
    currency: (business.currency || 'USD').slice(0, 8),
    accentColor: (business.accentColor || '#1D4ED8').slice(0, 16),
    defaultTemplate: business.defaultTemplate || 'modern',
    receiptPrefix: (business.receiptPrefix || 'RCP').slice(0, 16),
    nextSequence: Math.max(1, Math.floor(business.nextSequence || 1)),
    footerNote: (business.footerNote || '').slice(0, 280),
    taxRate: Math.min(100, Math.max(0, Number(business.taxRate) || 0)),
    customFieldLabels: (business.customFieldLabels || []).slice(0, 6).map((l) => String(l).slice(0, 40)),
    inviteCode: (business.inviteCode || 'TEAM-1001').slice(0, 24),
  };
}

export async function ensureUserWorkspace(
  user: User,
  localBusiness: BusinessSettings
): Promise<string> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const existingBizId = String(userSnap.data().activeBusinessId || '');
      if (existingBizId) {
        const bizSnap = await getDoc(doc(db, 'businesses', existingBizId));
        if (bizSnap.exists()) {
          return existingBizId;
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  // Provision an isolated multi-tenant business workspace owned by this user
  const newBusinessId = makeId('biz');
  const displayName = (user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'Business Owner').slice(0, 100);
  const email = (user.email || user.phoneNumber || 'phone-user').slice(0, 200);

  try {
    const batch = writeBatch(db);
    const bizRef = doc(db, 'businesses', newBusinessId);
    const memberRef = doc(db, 'businesses', newBusinessId, 'members', user.uid);

    batch.set(bizRef, {
      ...sanitizeBusinessDoc(localBusiness, user.uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(memberRef, {
      uid: user.uid,
      businessId: newBusinessId,
      displayName,
      email,
      role: 'owner',
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      userRef,
      {
        uid: user.uid,
        displayName,
        email,
        activeBusinessId: newBusinessId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
    return newBusinessId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `businesses/${newBusinessId}`);
  }
}

export async function fetchCloudWorkspace(
  businessId: string,
  localLogo?: string
): Promise<CloudWorkspaceSnapshot | null> {
  try {
    const bizSnap = await getDoc(doc(db, 'businesses', businessId));
    if (!bizSnap.exists()) return null;
    const b = bizSnap.data();
    const business: BusinessSettings = {
      id: businessId,
      name: String(b.name || 'My Business'),
      ownerId: String(b.ownerId || ''),
      address: String(b.address || ''),
      phone: String(b.phone || ''),
      email: String(b.email || ''),
      taxId: String(b.taxId || ''),
      currency: String(b.currency || 'USD'),
      accentColor: String(b.accentColor || '#1D4ED8'),
      defaultTemplate: (b.defaultTemplate as BusinessSettings['defaultTemplate']) || 'modern',
      receiptPrefix: String(b.receiptPrefix || 'RCP'),
      nextSequence: Number(b.nextSequence || 1),
      footerNote: String(b.footerNote || ''),
      taxRate: Number(b.taxRate || 0),
      customFieldLabels: Array.isArray(b.customFieldLabels) ? b.customFieldLabels.map(String) : [],
      inviteCode: String(b.inviteCode || 'TEAM-1001'),
      logoDataUrl: localLogo,
    };

    const [membersSnap, receiptsSnap, customersSnap, recurringSnap, logsSnap] = await Promise.all([
      getDocs(query(collection(db, 'businesses', businessId, 'members'), limit(50))),
      getDocs(query(collection(db, 'businesses', businessId, 'receipts'), orderBy('issuedAt', 'desc'), limit(200))),
      getDocs(query(collection(db, 'businesses', businessId, 'customers'), limit(200))),
      getDocs(query(collection(db, 'businesses', businessId, 'recurring'), limit(50))),
      getDocs(query(collection(db, 'businesses', businessId, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))),
    ]);

    const members: StaffMember[] = membersSnap.docs.map((d) => {
      const m = d.data();
      return {
        uid: String(m.uid || d.id),
        businessId,
        displayName: String(m.displayName || 'Staff'),
        email: String(m.email || ''),
        role: (m.role as StaffMember['role']) || 'cashier',
        active: m.active !== false,
        isCloudMember: true,
      };
    });

    const receipts: ReceiptRecord[] = receiptsSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        businessId,
        receiptNumber: String(r.receiptNumber || ''),
        verificationCode: String(r.verificationCode || ''),
        customerId: r.customerId ? String(r.customerId) : undefined,
        customerName: String(r.customerName || 'Walk-in'),
        customerEmail: String(r.customerEmail || ''),
        customerPhone: String(r.customerPhone || ''),
        items: Array.isArray(r.items) ? r.items : [],
        subtotal: Number(r.subtotal || 0),
        discount: Number(r.discount || 0),
        taxRate: Number(business.taxRate || 0),
        taxAmount: Number(r.taxAmount || 0),
        total: Number(r.total || 0),
        currency: String(r.currency || business.currency),
        paymentMethod: (r.paymentMethod as ReceiptRecord['paymentMethod']) || 'cash',
        status: (r.status as ReceiptRecord['status']) || 'paid',
        templateId: (r.templateId as ReceiptRecord['templateId']) || 'modern',
        customFields: Array.isArray(r.customFields) ? r.customFields : [],
        notes: String(r.notes || ''),
        issuedByUid: String(r.issuedByUid || ''),
        issuedByName: String(r.issuedByName || 'Staff'),
        issuedByRole: (r.issuedByRole as ReceiptRecord['issuedByRole']) || 'cashier',
        issuedAt: String(r.issuedAt || new Date().toISOString()),
        syncState: 'synced',
      };
    });

    const customers: Customer[] = customersSnap.docs.map((d) => {
      const c = d.data();
      return {
        id: d.id,
        businessId,
        name: String(c.name || ''),
        email: String(c.email || ''),
        phone: String(c.phone || ''),
        address: String(c.address || ''),
        totalSpent: Number(c.totalSpent || 0),
        receiptCount: Number(c.receiptCount || 0),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    });

    const recurring: RecurringPlan[] = recurringSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: d.id,
        businessId,
        customerId: p.customerId ? String(p.customerId) : undefined,
        customerName: String(p.customerName || ''),
        customerEmail: String(p.customerEmail || ''),
        customerPhone: String(p.customerPhone || ''),
        items: Array.isArray(p.items) ? p.items : [],
        interval: (p.interval as RecurringPlan['interval']) || 'monthly',
        nextDueDate: String(p.nextDueDate || ''),
        lastGeneratedAt: p.lastGeneratedAt ? String(p.lastGeneratedAt) : undefined,
        paymentMethod: (p.paymentMethod as RecurringPlan['paymentMethod']) || 'cash',
        active: p.active !== false,
        createdByUid: String(p.createdByUid || ''),
        createdAt: new Date().toISOString(),
        syncState: 'synced',
      };
    });

    const auditLogs: AuditLogEntry[] = logsSnap.docs.map((d) => {
      const l = d.data();
      const createdAtVal = l.createdAt?.toDate ? l.createdAt.toDate().toISOString() : new Date().toISOString();
      return {
        id: d.id,
        businessId,
        action: (l.action as AuditLogEntry['action']) || 'receipt_created',
        entityType: (l.entityType as AuditLogEntry['entityType']) || 'receipt',
        entityId: String(l.entityId || ''),
        summary: String(l.summary || ''),
        actorUid: String(l.actorUid || ''),
        actorName: String(l.actorName || ''),
        actorRole: (l.actorRole as AuditLogEntry['actorRole']) || 'owner',
        createdAt: createdAtVal,
      };
    });

    return { business, members, receipts, customers, recurring, auditLogs };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `businesses/${businessId}`);
  }
}

export async function pushReceiptToCloud(
  user: User,
  business: BusinessSettings,
  receipt: ReceiptRecord,
  auditLog: AuditLogEntry,
  nextSequence: number
): Promise<void> {
  const path = `businesses/${business.id}/receipts/${receipt.id}`;
  try {
    const batch = writeBatch(db);
    const receiptRef = doc(db, 'businesses', business.id, 'receipts', receipt.id);
    const verifyRef = doc(db, 'verifications', receipt.verificationCode);
    const logRef = doc(db, 'businesses', business.id, 'auditLogs', auditLog.id);
    const bizRef = doc(db, 'businesses', business.id);

    batch.set(receiptRef, {
      businessId: business.id,
      ownerId: business.ownerId,
      receiptNumber: receipt.receiptNumber.slice(0, 40),
      verificationCode: receipt.verificationCode.slice(0, 32),
      customerId: (receipt.customerId || '').slice(0, 128),
      customerName: receipt.customerName.slice(0, 120),
      customerEmail: (receipt.customerEmail || '').slice(0, 160),
      customerPhone: (receipt.customerPhone || '').slice(0, 40),
      items: receipt.items.slice(0, 50),
      subtotal: receipt.subtotal,
      discount: receipt.discount,
      taxAmount: receipt.taxAmount,
      total: receipt.total,
      currency: receipt.currency.slice(0, 8),
      paymentMethod: receipt.paymentMethod,
      status: 'paid',
      templateId: receipt.templateId,
      customFields: (receipt.customFields || []).slice(0, 10),
      notes: (receipt.notes || '').slice(0, 400),
      issuedByUid: user.uid,
      issuedByName: receipt.issuedByName.slice(0, 100),
      issuedByRole: receipt.issuedByRole,
      issuedAt: receipt.issuedAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(verifyRef, {
      verificationCode: receipt.verificationCode.slice(0, 32),
      businessId: business.id,
      ownerId: business.ownerId,
      businessName: business.name.slice(0, 120),
      receiptNumber: receipt.receiptNumber.slice(0, 40),
      total: receipt.total,
      currency: receipt.currency.slice(0, 8),
      status: 'paid',
      issuedAt: receipt.issuedAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(logRef, {
      businessId: business.id,
      action: auditLog.action.slice(0, 48),
      entityType: auditLog.entityType.slice(0, 32),
      entityId: auditLog.entityId.slice(0, 128),
      summary: auditLog.summary.slice(0, 280),
      actorUid: user.uid,
      actorName: auditLog.actorName.slice(0, 100),
      actorRole: auditLog.actorRole,
      createdAt: serverTimestamp(),
    });

    batch.update(bizRef, {
      nextSequence: Math.max(nextSequence, business.nextSequence),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushVoidReceiptToCloud(
  user: User,
  businessId: string,
  receipt: ReceiptRecord,
  auditLog: AuditLogEntry
): Promise<void> {
  const path = `businesses/${businessId}/receipts/${receipt.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'businesses', businessId, 'receipts', receipt.id), {
      status: 'voided',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'verifications', receipt.verificationCode), {
      status: 'voided',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'businesses', businessId, 'auditLogs', auditLog.id), {
      businessId,
      action: auditLog.action.slice(0, 48),
      entityType: auditLog.entityType.slice(0, 32),
      entityId: auditLog.entityId.slice(0, 128),
      summary: auditLog.summary.slice(0, 280),
      actorUid: user.uid,
      actorName: auditLog.actorName.slice(0, 100),
      actorRole: auditLog.actorRole,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushBusinessSettingsToCloud(
  business: BusinessSettings
): Promise<void> {
  const path = `businesses/${business.id}`;
  try {
    const payload = sanitizeBusinessDoc(business, business.ownerId);
    await setDoc(
      doc(db, 'businesses', business.id),
      {
        ...payload,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushRecurringPlanToCloud(
  user: User,
  business: BusinessSettings,
  plan: RecurringPlan
): Promise<void> {
  const path = `businesses/${business.id}/recurring/${plan.id}`;
  try {
    await setDoc(
      doc(db, 'businesses', business.id, 'recurring', plan.id),
      {
        businessId: business.id,
        ownerId: business.ownerId,
        customerId: (plan.customerId || '').slice(0, 128),
        customerName: plan.customerName.slice(0, 120),
        customerEmail: (plan.customerEmail || '').slice(0, 160),
        customerPhone: (plan.customerPhone || '').slice(0, 40),
        items: plan.items.slice(0, 50),
        interval: plan.interval,
        nextDueDate: plan.nextDueDate.slice(0, 20),
        lastGeneratedAt: (plan.lastGeneratedAt || '').slice(0, 40),
        paymentMethod: plan.paymentMethod,
        active: plan.active,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyCodeOnline(rawCode: string): Promise<VerificationResult | null> {
  const code = normalizeVerificationCode(rawCode);
  if (!code || code.length < 6) return null;
  const path = `verifications/${code}`;
  try {
    const snap = await getDoc(doc(db, 'verifications', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      verificationCode: String(d.verificationCode || code),
      businessName: String(d.businessName || ''),
      receiptNumber: String(d.receiptNumber || ''),
      total: Number(d.total || 0),
      currency: String(d.currency || 'USD'),
      status: (d.status as VerificationResult['status']) || 'paid',
      issuedAt: String(d.issuedAt || ''),
      source: 'cloud',
    };
  } catch {
    return null;
  }
}
