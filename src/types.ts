export type StaffRole = 'owner' | 'manager' | 'cashier';

export type TemplateId = 'classic' | 'modern' | 'thermal';

export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'mobile';

export type ReceiptStatus = 'paid' | 'voided';

export type RecurringInterval = 'weekly' | 'monthly' | 'quarterly';

export type SyncState = 'synced' | 'pending' | 'local';

export type WorkspaceTab =
  | 'dashboard'
  | 'create'
  | 'history'
  | 'templates'
  | 'team';

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface CustomFieldValue {
  label: string;
  value: string;
}

export interface BusinessSettings {
  id: string;
  name: string;
  ownerId: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  currency: string;
  accentColor: string;
  defaultTemplate: TemplateId;
  receiptPrefix: string;
  nextSequence: number;
  footerNote: string;
  taxRate: number;
  customFieldLabels: string[];
  inviteCode: string;
  /** Stored locally only to keep Firestore documents well under free-tier limits */
  logoDataUrl?: string;
}

export interface StaffMember {
  uid: string;
  businessId: string;
  displayName: string;
  email: string;
  role: StaffRole;
  pin?: string;
  active: boolean;
  isCloudMember?: boolean;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  totalSpent: number;
  receiptCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptRecord {
  id: string;
  businessId: string;
  receiptNumber: string;
  verificationCode: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  currency: string;
  paymentMethod: PaymentMethod;
  status: ReceiptStatus;
  templateId: TemplateId;
  customFields: CustomFieldValue[];
  notes: string;
  issuedByUid: string;
  issuedByName: string;
  issuedByRole: StaffRole;
  issuedAt: string;
  syncState: SyncState;
}

export interface RecurringPlan {
  id: string;
  businessId: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  items: LineItem[];
  interval: RecurringInterval;
  nextDueDate: string; // YYYY-MM-DD
  lastGeneratedAt?: string;
  paymentMethod: PaymentMethod;
  active: boolean;
  createdByUid: string;
  createdAt: string;
  syncState: SyncState;
}

export interface AuditLogEntry {
  id: string;
  businessId: string;
  action: 'receipt_created' | 'receipt_voided' | 'template_updated' | 'recurring_created' | 'recurring_generated' | 'staff_added' | 'staff_role_changed' | 'workspace_synced' | 'backup_restored';
  entityType: 'receipt' | 'template' | 'recurring' | 'staff' | 'workspace';
  entityId: string;
  summary: string;
  actorUid: string;
  actorName: string;
  actorRole: StaffRole;
  createdAt: string;
}

export interface VerificationResult {
  verificationCode: string;
  businessName: string;
  receiptNumber: string;
  total: number;
  currency: string;
  status: ReceiptStatus;
  issuedAt: string;
  source: 'local' | 'cloud';
}

export interface OutboxMutation {
  id: string;
  type: 'create_receipt' | 'void_receipt' | 'upsert_customer' | 'update_business' | 'upsert_recurring' | 'append_audit';
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface LocalStoreState {
  business: BusinessSettings;
  staff: StaffMember[];
  activeStaffUid: string;
  customers: Customer[];
  receipts: ReceiptRecord[];
  recurring: RecurringPlan[];
  auditLogs: AuditLogEntry[];
  outbox: OutboxMutation[];
  lastSyncedAt?: string;
}
