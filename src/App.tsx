import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  ChevronDown,
  FilePlus2,
  History,
  Palette,
  RefreshCw,
  Users,
  WifiOff,
} from 'lucide-react';
import { auth, testFirestoreConnection } from './lib/firebase';
import {
  ensureUserWorkspace,
  fetchCloudWorkspace,
  pushBusinessSettingsToCloud,
  pushReceiptToCloud,
  pushRecurringPlanToCloud,
  pushVoidReceiptToCloud,
} from './lib/cloudSync';
import type {
  AuditLogEntry,
  BusinessSettings,
  LocalStoreState,
  ReceiptRecord,
  RecurringPlan,
  StaffMember,
  StaffRole,
  WorkspaceTab,
} from './types';
import {
  advanceDueDate,
  calculateReceiptTotals,
  canEditTemplate,
  canVoidReceipt,
  formatCurrency,
  formatReceiptNumber,
  generateVerificationCode,
  makeId,
  parseNextSequence,
} from './utils/receiptLogic';
import {
  clearLocalState,
  getOfflineModeFlag,
  loadLocalState,
  saveLocalState,
  setOfflineModeFlag,
  triggerFileDownload,
} from './utils/storage';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardView } from './components/DashboardView';
import { CreateReceiptView } from './components/CreateReceiptView';
import { HistoryVerifyView } from './components/HistoryVerifyView';
import { TemplatesRecurringView } from './components/TemplatesRecurringView';
import { TeamSettingsView } from './components/TeamSettingsView';
import { ShareModal } from './components/ShareModal';
import { AuthModal } from './components/AuthModal';
import { LoginPage } from './components/LoginPage';
import { VerisLogo } from './components/VerisLogo';

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: BarChart3 },
  { id: 'create', label: 'New Receipt', shortLabel: 'Create', icon: FilePlus2 },
  { id: 'history', label: 'History & Verify', shortLabel: 'History', icon: History },
  { id: 'templates', label: 'Templates & Recurring', shortLabel: 'Templates', icon: Palette },
  { id: 'team', label: 'Team & Sync', shortLabel: 'Team', icon: Users },
];

function VerisWorkspace() {
  const [store, setStore] = useState<LocalStoreState>(() => loadLocalState());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [initialVerifyCode, setInitialVerifyCode] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<ReceiptRecord | null>(null);
  const [shareReceipt, setShareReceipt] = useState<ReceiptRecord | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [offlineBypass, setOfflineBypass] = useState<boolean>(() => getOfflineModeFlag());
  const [publicVerifyMode, setPublicVerifyMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('verify'));
  });
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  // Persist every local store mutation immediately for offline resilience
  useEffect(() => {
    saveLocalState(store);
  }, [store]);

  // Handle QR deep link ?verify=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyParam = params.get('verify');
    if (verifyParam) {
      setInitialVerifyCode(verifyParam);
      setActiveTab('history');
      setPublicVerifyMode(true);
    }
  }, []);

  // Helper to hydrate cloud workspace once user is verified
  const hydrateCloudWorkspace = useCallback(
    async (user: User) => {
      try {
        setSyncing(true);
        const bizId = await ensureUserWorkspace(user, store.business);
        const snapshot = await fetchCloudWorkspace(bizId, store.business.logoDataUrl);
        if (snapshot) {
          setStore((prev) => {
            const pendingLocal = prev.receipts.filter((r) => r.syncState === 'pending');
            const mergedReceipts = mergeById(snapshot.receipts, pendingLocal);
            const nextSeq = parseNextSequence(
              mergedReceipts,
              Math.max(snapshot.business.nextSequence, prev.business.nextSequence)
            );
            const fallbackOwner: StaffMember = {
              uid: user.uid,
              businessId: bizId,
              displayName: user.displayName || user.email?.split('@')[0] || 'Owner',
              email: user.email || '',
              role: 'owner',
              active: true,
            };
            const staffList = snapshot.members.length > 0 ? snapshot.members : [fallbackOwner];
            return {
              ...prev,
              business: { ...snapshot.business, nextSequence: nextSeq },
              staff: staffList,
              activeStaffUid: staffList.some((m) => m.uid === user.uid)
                ? user.uid
                : staffList[0].uid,
              receipts: mergedReceipts,
              customers: snapshot.customers,
              recurring: snapshot.recurring,
              auditLogs: snapshot.auditLogs,
              lastSyncedAt: new Date().toISOString(),
            };
          });
        }
      } catch {
        showNotice('Offline mode active — cloud sync will retry when connected.');
      } finally {
        setSyncing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.business.logoDataUrl, showNotice]
  );

  // Test Firestore connectivity and track auth state
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        setOfflineBypass(false);
        setOfflineModeFlag(false);
        setPublicVerifyMode(false);
        await hydrateCloudWorkspace(user);
      } else if (user && !user.emailVerified) {
        setOfflineBypass(false);
        setOfflineModeFlag(false);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeStaff: StaffMember = useMemo(
    () => store.staff.find((s) => s.uid === store.activeStaffUid) || store.staff[0],
    [store.staff, store.activeStaffUid]
  );

  const pendingCount = useMemo(
    () => store.receipts.filter((r) => r.syncState === 'pending').length + store.outbox.length,
    [store.receipts, store.outbox]
  );

  const makeAuditEntry = useCallback(
    (
      action: AuditLogEntry['action'],
      entityType: AuditLogEntry['entityType'],
      entityId: string,
      summary: string
    ): AuditLogEntry => ({
      id: makeId('log'),
      businessId: store.business.id,
      action,
      entityType,
      entityId,
      summary,
      actorUid: activeStaff.uid,
      actorName: activeStaff.displayName,
      actorRole: activeStaff.role,
      createdAt: new Date().toISOString(),
    }),
    [store.business.id, activeStaff]
  );

  const handleSaveReceipt = async (receipt: ReceiptRecord) => {
    const auditLog = makeAuditEntry(
      'receipt_created',
      'receipt',
      receipt.id,
      `Issued ${receipt.receiptNumber} to ${receipt.customerName} (${formatCurrency(receipt.total, receipt.currency)})`
    );
    const nextSeq = store.business.nextSequence + 1;

    // Save locally first so offline market-stall checkout never stalls
    setStore((prev) => {
      const existingCust = prev.customers.find(
        (c) => c.id === receipt.customerId || c.name.toLowerCase() === receipt.customerName.toLowerCase()
      );
      const updatedCustomers = existingCust
        ? prev.customers.map((c) =>
            c.id === existingCust.id
              ? {
                  ...c,
                  email: receipt.customerEmail || c.email,
                  phone: receipt.customerPhone || c.phone,
                  totalSpent: Math.round((c.totalSpent + receipt.total) * 100) / 100,
                  receiptCount: c.receiptCount + 1,
                  updatedAt: receipt.issuedAt,
                }
              : c
          )
        : [
            {
              id: makeId('cust'),
              businessId: prev.business.id,
              name: receipt.customerName,
              email: receipt.customerEmail,
              phone: receipt.customerPhone,
              address: '',
              totalSpent: receipt.total,
              receiptCount: 1,
              createdAt: receipt.issuedAt,
              updatedAt: receipt.issuedAt,
            },
            ...prev.customers,
          ];

      return {
        ...prev,
        business: { ...prev.business, nextSequence: nextSeq },
        receipts: [receipt, ...prev.receipts],
        customers: updatedCustomers,
        auditLogs: [auditLog, ...prev.auditLogs],
      };
    });

    // Attempt background cloud sync when authenticated & online
    if (cloudUser && isOnline) {
      try {
        await pushReceiptToCloud(cloudUser, store.business, receipt, auditLog, nextSeq);
        setStore((prev) => ({
          ...prev,
          receipts: prev.receipts.map((r) =>
            r.id === receipt.id ? { ...r, syncState: 'synced' } : r
          ),
          lastSyncedAt: new Date().toISOString(),
        }));
      } catch {
        // Stays marked pending in local storage for next Sync Now
      }
    }
  };

  const handleVoidReceipt = async (receipt: ReceiptRecord) => {
    if (!canVoidReceipt(activeStaff.role) || receipt.status === 'voided') return;
    const auditLog = makeAuditEntry(
      'receipt_voided',
      'receipt',
      receipt.id,
      `Voided ${receipt.receiptNumber} (${receipt.customerName})`
    );
    setStore((prev) => ({
      ...prev,
      receipts: prev.receipts.map((r) =>
        r.id === receipt.id ? { ...r, status: 'voided', syncState: cloudUser ? 'pending' : 'local' } : r
      ),
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    showNotice(`Voided ${receipt.receiptNumber}.`);

    if (cloudUser && isOnline && receipt.syncState === 'synced') {
      try {
        await pushVoidReceiptToCloud(cloudUser, store.business.id, receipt, auditLog);
        setStore((prev) => ({
          ...prev,
          receipts: prev.receipts.map((r) =>
            r.id === receipt.id ? { ...r, syncState: 'synced' } : r
          ),
          lastSyncedAt: new Date().toISOString(),
        }));
      } catch {
        // Will retry during sync
      }
    }
  };

  const handleSaveBusiness = async (updated: BusinessSettings) => {
    if (!canEditTemplate(activeStaff.role)) return;
    const auditLog = makeAuditEntry(
      'template_updated',
      'template',
      updated.id,
      `Updated branding and numbering settings (${updated.name})`
    );
    setStore((prev) => ({
      ...prev,
      business: updated,
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    showNotice('Template and branding saved.');
    if (cloudUser && isOnline) {
      try {
        await pushBusinessSettingsToCloud(updated);
      } catch {
        // Local copy preserved
      }
    }
  };

  const handleAddRecurring = async (plan: RecurringPlan) => {
    const auditLog = makeAuditEntry(
      'recurring_created',
      'recurring',
      plan.id,
      `Created ${plan.interval} recurring plan for ${plan.customerName}`
    );
    setStore((prev) => ({
      ...prev,
      recurring: [plan, ...prev.recurring],
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    showNotice(`Added ${plan.interval} schedule for ${plan.customerName}.`);
    if (cloudUser && isOnline) {
      try {
        await pushRecurringPlanToCloud(cloudUser, store.business, plan);
      } catch {
        // Local copy preserved
      }
    }
  };

  const handleGenerateRecurring = async (plan: RecurringPlan) => {
    const issuedAt = new Date().toISOString();
    const receiptNumber = formatReceiptNumber(store.business.receiptPrefix, store.business.nextSequence);
    const totals = calculateReceiptTotals(plan.items, 0, store.business.taxRate);
    const record: ReceiptRecord = {
      id: makeId('rcp'),
      businessId: store.business.id,
      receiptNumber,
      verificationCode: generateVerificationCode(receiptNumber, store.business.id, totals.total, issuedAt),
      customerId: plan.customerId,
      customerName: plan.customerName,
      customerEmail: plan.customerEmail,
      customerPhone: plan.customerPhone,
      items: plan.items.map((it) => ({ ...it, id: makeId('itm') })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      taxRate: store.business.taxRate,
      taxAmount: totals.taxAmount,
      total: totals.total,
      currency: store.business.currency,
      paymentMethod: plan.paymentMethod,
      status: 'paid',
      templateId: store.business.defaultTemplate,
      customFields: [{ label: 'Recurring', value: plan.interval }],
      notes: `Generated from ${plan.interval} recurring schedule.`,
      issuedByUid: activeStaff.uid,
      issuedByName: activeStaff.displayName,
      issuedByRole: activeStaff.role,
      issuedAt,
      syncState: 'pending',
    };

    const nextDue = advanceDueDate(plan.nextDueDate, plan.interval);
    setStore((prev) => ({
      ...prev,
      recurring: prev.recurring.map((p) =>
        p.id === plan.id ? { ...p, nextDueDate: nextDue, lastGeneratedAt: issuedAt } : p
      ),
    }));
    await handleSaveReceipt(record);
    showNotice(`Generated ${receiptNumber} for ${plan.customerName}. Next due ${nextDue}.`);
  };

  const handleToggleRecurring = (planId: string) => {
    setStore((prev) => ({
      ...prev,
      recurring: prev.recurring.map((p) => (p.id === planId ? { ...p, active: !p.active } : p)),
    }));
  };

  const handleDeleteRecurring = (planId: string) => {
    setStore((prev) => ({
      ...prev,
      recurring: prev.recurring.filter((p) => p.id !== planId),
    }));
  };

  const handleSignIn = async () => {
    setShowAuthModal(true);
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setOfflineBypass(false);
      setOfflineModeFlag(false);
      setPublicVerifyMode(false);
      setActiveTab('dashboard');
      showNotice('Signed out.');
    } catch {
      // ignore
    }
  };

  const handleSyncNow = async () => {
    if (!cloudUser || !isOnline) return;
    setSyncing(true);
    try {
      const pendingReceipts = store.receipts.filter((r) => r.syncState === 'pending');
      for (const r of pendingReceipts) {
        const log = makeAuditEntry(
          'workspace_synced',
          'receipt',
          r.id,
          `Synced offline receipt ${r.receiptNumber}`
        );
        await pushReceiptToCloud(cloudUser, store.business, r, log, store.business.nextSequence);
      }
      await pushBusinessSettingsToCloud(store.business);
      const snapshot = await fetchCloudWorkspace(store.business.id, store.business.logoDataUrl);
      setStore((prev) => ({
        ...prev,
        receipts: snapshot
          ? mergeById(snapshot.receipts, [])
          : prev.receipts.map((r) => ({ ...r, syncState: 'synced' })),
        lastSyncedAt: new Date().toISOString(),
        outbox: [],
      }));
      showNotice('Workspace synced with cloud.');
    } catch {
      showNotice('Could not complete cloud sync right now. Offline queue retained.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSwitchStaff = (uid: string) => {
    const member = store.staff.find((s) => s.uid === uid);
    if (!member) return;
    setStore((prev) => ({ ...prev, activeStaffUid: uid }));
    showNotice(`Switched active counter profile to ${member.displayName} (${member.role}).`);
  };

  const handleAddStaff = (member: StaffMember) => {
    const auditLog = makeAuditEntry(
      'staff_added',
      'staff',
      member.uid,
      `Added ${member.displayName} as ${member.role}`
    );
    setStore((prev) => ({
      ...prev,
      staff: [...prev.staff, member],
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
    showNotice(`Added ${member.displayName} to team.`);
  };

  const handleChangeRole = (uid: string, role: StaffRole) => {
    const member = store.staff.find((s) => s.uid === uid);
    if (!member) return;
    const auditLog = makeAuditEntry(
      'staff_role_changed',
      'staff',
      uid,
      `Changed ${member.displayName}'s role to ${role}`
    );
    setStore((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.uid === uid ? { ...s, role } : s)),
      auditLogs: [auditLog, ...prev.auditLogs],
    }));
  };

  const handleExportBackup = () => {
    triggerFileDownload(
      `veris-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(store, null, 2),
      'application/json'
    );
    showNotice('Backup downloaded.');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LocalStoreState;
        if (!parsed.business || !Array.isArray(parsed.receipts)) {
          showNotice('Invalid backup file format.');
          return;
        }
        const auditLog = makeAuditEntry(
          'backup_restored',
          'workspace',
          parsed.business.id,
          `Restored backup with ${parsed.receipts.length} receipts`
        );
        setStore({
          ...parsed,
          auditLogs: [auditLog, ...(parsed.auditLogs || [])],
        });
        showNotice(`Restored ${parsed.receipts.length} receipts from backup.`);
      } catch {
        showNotice('Could not parse backup JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleClearLocalData = () => {
    const fresh = clearLocalState();
    setStore(fresh);
    showNotice('Local data cleared.');
  };

  if (!authReady && !offlineBypass) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6">
        <VerisLogo variant="lockup" className="h-32 w-48" />
        <p className="mt-3 text-xs text-slate-500">Loading workspace...</p>
      </div>
    );
  }

  if (!cloudUser && !offlineBypass && publicVerifyMode) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <VerisLogo variant="horizontal" />
          <button
            type="button"
            onClick={() => setPublicVerifyMode(false)}
            className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
          >
            Sign in
          </button>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
          <HistoryVerifyView
            business={store.business}
            receipts={store.receipts}
            activeStaff={activeStaff}
            initialSubTab="verify"
            initialVerifyCode={initialVerifyCode}
            onVoidReceipt={() => undefined}
            onShareReceipt={() => undefined}
            onOpenPreview={null}
            onClearPreview={() => undefined}
          />
        </main>
      </div>
    );
  }

  const isVerifiedCloudUser = Boolean(cloudUser && cloudUser.emailVerified);
  const pendingVerificationUser = cloudUser && !cloudUser.emailVerified ? cloudUser : null;

  if (!isVerifiedCloudUser && !offlineBypass) {
    return (
      <LoginPage
        isOnline={isOnline}
        pendingVerificationUser={pendingVerificationUser}
        onAuthSuccess={(label) => {
          setOfflineBypass(false);
          setOfflineModeFlag(false);
          setActiveTab('dashboard');
          showNotice(`Signed in as ${label}.`);
        }}
        onEmailVerified={async () => {
          if (auth.currentUser) {
            setCloudUser(auth.currentUser);
            await hydrateCloudWorkspace(auth.currentUser);
          }
        }}
        onContinueOffline={() => {
          setOfflineBypass(true);
          setOfflineModeFlag(true);
          setActiveTab('dashboard');
          showNotice('Offline workspace ready on this device.');
        }}
        onOpenVerify={() => setPublicVerifyMode(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden w-[240px] shrink-0 flex-col border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen">
          <div className="flex h-16 items-center border-b border-slate-200 px-5">
            <VerisLogo variant="horizontal" />
          </div>

          <nav aria-label="Primary workspace navigation" className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-4 text-xs">
            <p className="font-medium text-slate-900 truncate">{activeStaff.displayName}</p>
            <p className="mt-0.5 text-slate-500 capitalize">
              {activeStaff.role} · {store.business.receiptPrefix}
            </p>
            <div className="mt-2.5 flex items-center gap-3">
              {!cloudUser && (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                >
                  Sign in
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('team')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
              >
                {cloudUser ? 'Switch staff or sync' : 'Team & sync'}
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden shrink-0">
                <VerisLogo variant="horizontal" className="gap-1.5" />
              </div>
              <span className="hidden text-xs text-slate-500 lg:inline whitespace-nowrap truncate">
                {store.business.name} /{' '}
                <span className="font-medium text-slate-900">
                  {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {!isOnline && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
                  <WifiOff className="h-3.5 w-3.5" />
                  Offline
                </span>
              )}
              {cloudUser && pendingCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void handleSyncNow()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Sync ({pendingCount})
                </button>
              )}
              {activeTab !== 'dashboard' && activeTab !== 'create' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('create')}
                  className="hidden rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 lg:inline-flex"
                >
                  New Receipt
                </button>
              )}

              {/* Mobile Navigation Dropdown Menu (phone/tablet only) */}
              <div ref={mobileMenuRef} className="relative lg:hidden">
                {(() => {
                  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
                  const CurrentIcon = currentNav.icon;
                  return (
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen((open) => !open)}
                      aria-expanded={mobileMenuOpen}
                      aria-haspopup="menu"
                      aria-label="Open navigation menu"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50 active:bg-slate-100 whitespace-nowrap"
                    >
                      <CurrentIcon className="h-4 w-4 shrink-0 text-blue-700" />
                      <span>{currentNav.shortLabel}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150 ${
                          mobileMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  );
                })()}

                {mobileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Mobile navigation"
                    className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-50"
                  >
                    <div className="space-y-0.5">
                      {NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setActiveTab(item.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                              active
                                ? 'bg-blue-50 text-blue-900'
                                : 'text-slate-700 hover:bg-slate-50 active:bg-slate-100'
                            }`}
                          >
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active ? 'text-blue-700' : 'text-slate-400'
                              }`}
                            />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-1.5 border-t border-slate-100 px-3 py-2 text-xs">
                      <p className="font-medium text-slate-900 truncate">{activeStaff.displayName}</p>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-slate-500">
                        <span className="capitalize">
                          {activeStaff.role} · {store.business.receiptPrefix}
                        </span>
                        {!cloudUser && (
                          <button
                            type="button"
                            onClick={() => {
                              setMobileMenuOpen(false);
                              setShowAuthModal(true);
                            }}
                            className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            Sign in
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Content Container */}
          <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 pb-10 sm:px-6 lg:pb-8">
            {activeTab === 'dashboard' && (
              <DashboardView
                business={store.business}
                receipts={store.receipts}
                recurring={store.recurring}
                onNavigate={setActiveTab}
                onSelectReceipt={(r) => {
                  setPreviewReceipt(r);
                  setActiveTab('history');
                }}
                onGenerateRecurring={(plan) => void handleGenerateRecurring(plan)}
              />
            )}

            {activeTab === 'create' && (
              <CreateReceiptView
                business={store.business}
                activeStaff={activeStaff}
                customers={store.customers}
                onSaveReceipt={handleSaveReceipt}
                onShareReceipt={(r) => setShareReceipt(r)}
              />
            )}

            {activeTab === 'history' && (
              <HistoryVerifyView
                business={store.business}
                receipts={store.receipts}
                activeStaff={activeStaff}
                initialSubTab={initialVerifyCode ? 'verify' : 'history'}
                initialVerifyCode={initialVerifyCode}
                onVoidReceipt={(r) => void handleVoidReceipt(r)}
                onShareReceipt={(r) => setShareReceipt(r)}
                onOpenPreview={previewReceipt}
                onClearPreview={() => setPreviewReceipt(null)}
              />
            )}

            {activeTab === 'templates' && (
              <TemplatesRecurringView
                business={store.business}
                activeStaff={activeStaff}
                recurring={store.recurring}
                onSaveBusiness={(b) => void handleSaveBusiness(b)}
                onAddRecurring={(p) => void handleAddRecurring(p)}
                onToggleRecurring={handleToggleRecurring}
                onDeleteRecurring={handleDeleteRecurring}
                onGenerateRecurring={(p) => void handleGenerateRecurring(p)}
              />
            )}

            {activeTab === 'team' && (
              <TeamSettingsView
                business={store.business}
                staff={store.staff}
                activeStaff={activeStaff}
                auditLogs={store.auditLogs}
                cloudUser={cloudUser}
                isOnline={isOnline}
                syncing={syncing}
                pendingCount={pendingCount}
                lastSyncedAt={store.lastSyncedAt}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onSyncNow={handleSyncNow}
                onSwitchStaff={handleSwitchStaff}
                onAddStaff={handleAddStaff}
                onChangeRole={handleChangeRole}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onClearLocalData={handleClearLocalData}
              />
            )}
          </main>
        </div>
      </div>

      {/* Share / Export Modal */}
      {shareReceipt && (
        <ShareModal
          business={store.business}
          receipt={shareReceipt}
          onClose={() => setShareReceipt(null)}
        />
      )}

      {/* Google & Phone Sign-In Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={(label) => showNotice(`Signed in as ${label} — private cloud workspace connected.`)}
        />
      )}

      {/* Transient Confirmation Toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg whitespace-nowrap max-w-[92vw] truncate"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of primary) map.set(item.id, item);
  for (const item of secondary) {
    if (!map.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export default function App() {
  return (
    <ErrorBoundary>
      <VerisWorkspace />
    </ErrorBoundary>
  );
}
