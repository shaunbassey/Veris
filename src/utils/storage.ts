import type { BusinessSettings, LocalStoreState, StaffMember } from '../types';
import { makeId } from './receiptLogic';

const STORAGE_KEY = 'veris_state_v2';
const LEGACY_KEYS = ['veris_state_v1', 'stampbook_state_v1'];
const OFFLINE_MODE_KEY = 'veris_offline_mode_v1';

function generateInviteCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `VR-${digits}`;
}

export function createEmptyState(owner?: {
  uid?: string;
  displayName?: string;
  email?: string;
}): LocalStoreState {
  const businessId = makeId('biz');
  const ownerUid = owner?.uid || 'staff_owner';
  const business: BusinessSettings = {
    id: businessId,
    name: 'My Business',
    ownerId: ownerUid,
    address: '',
    phone: '',
    email: owner?.email || '',
    taxId: '',
    currency: 'USD',
    accentColor: '#1D4ED8',
    defaultTemplate: 'modern',
    receiptPrefix: 'RCP',
    nextSequence: 1,
    footerNote: 'Thank you for your business.',
    taxRate: 0,
    customFieldLabels: [],
    inviteCode: generateInviteCode(),
  };

  const staff: StaffMember[] = [
    {
      uid: ownerUid,
      businessId,
      displayName: owner?.displayName || 'Owner',
      email: owner?.email || '',
      role: 'owner',
      active: true,
    },
  ];

  return {
    business,
    staff,
    activeStaffUid: ownerUid,
    customers: [],
    receipts: [],
    recurring: [],
    auditLogs: [],
    outbox: [],
  };
}

export function loadLocalState(): LocalStoreState {
  try {
    // Clean up any legacy demo data keys from earlier versions
    for (const legacyKey of LEGACY_KEYS) {
      if (window.localStorage.getItem(legacyKey)) {
        window.localStorage.removeItem(legacyKey);
      }
    }

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createEmptyState();
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreState>;
    if (
      !parsed.business ||
      !Array.isArray(parsed.receipts) ||
      parsed.business.id === 'biz_kora_demo'
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return createEmptyState();
    }
    const fallbackStaff = createEmptyState().staff;
    return {
      business: parsed.business,
      staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : fallbackStaff,
      activeStaffUid: parsed.activeStaffUid || parsed.staff?.[0]?.uid || fallbackStaff[0].uid,
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      receipts: parsed.receipts,
      recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      outbox: Array.isArray(parsed.outbox) ? parsed.outbox : [],
      lastSyncedAt: parsed.lastSyncedAt,
    };
  } catch {
    return createEmptyState();
  }
}

export function saveLocalState(state: LocalStoreState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle storage quota gracefully without losing in-memory work
  }
}

export function clearLocalState(): LocalStoreState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    for (const legacyKey of LEGACY_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // ignore storage errors
  }
  return createEmptyState();
}

export function getOfflineModeFlag(): boolean {
  try {
    return window.localStorage.getItem(OFFLINE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOfflineModeFlag(enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(OFFLINE_MODE_KEY, '1');
    } else {
      window.localStorage.removeItem(OFFLINE_MODE_KEY);
    }
  } catch {
    // ignore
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
