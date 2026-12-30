import React, { useState } from 'react';
import {
  Cloud,
  Copy,
  Check,
  Download,
  LogIn,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Upload,
  UserCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AuditLogEntry,
  BusinessSettings,
  StaffMember,
  StaffRole,
} from '../types';
import { canManageTeam, makeId } from '../utils/receiptLogic';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface TeamSettingsViewProps {
  business: BusinessSettings;
  staff: StaffMember[];
  activeStaff: StaffMember;
  auditLogs: AuditLogEntry[];
  cloudUser: User | null;
  isOnline: boolean;
  syncing: boolean;
  pendingCount: number;
  lastSyncedAt?: string;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSwitchStaff: (uid: string) => void;
  onAddStaff: (member: StaffMember) => void;
  onChangeRole: (uid: string, role: StaffRole) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearLocalData: () => void;
}

export const TeamSettingsView: React.FC<TeamSettingsViewProps> = ({
  business,
  staff,
  activeStaff,
  auditLogs,
  cloudUser,
  isOnline,
  syncing,
  pendingCount,
  lastSyncedAt,
  onSignIn,
  onSignOut,
  onSyncNow,
  onSwitchStaff,
  onAddStaff,
  onChangeRole,
  onExportBackup,
  onImportBackup,
  onClearLocalData,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('cashier');
  const [newPin, setNewPin] = useState('');
  const [pinPromptUid, setPinPromptUid] = useState<string | null>(null);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const isOwner = canManageTeam(activeStaff.role);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(business.inviteCode);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleRequestSwitch = (member: StaffMember) => {
    if (member.uid === activeStaff.uid) return;
    if (member.pin) {
      setPinPromptUid(member.uid);
      setPinEntry('');
      setPinError('');
    } else {
      onSwitchStaff(member.uid);
    }
  };

  const handleConfirmPin = (e: React.FormEvent) => {
    e.preventDefault();
    const target = staff.find((s) => s.uid === pinPromptUid);
    if (!target) return;
    if (target.pin && pinEntry !== target.pin) {
      setPinError('Incorrect PIN for this staff profile.');
      return;
    }
    onSwitchStaff(target.uid);
    setPinPromptUid(null);
    setPinEntry('');
    setPinError('');
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !isOwner) return;
    onAddStaff({
      uid: makeId('staff'),
      businessId: business.id,
      displayName: newName.trim(),
      email: newEmail.trim() || `${newName.trim().toLowerCase().replace(/\s+/g, '.')}@example.com`,
      role: newRole,
      pin: newPin.trim() || undefined,
      active: true,
    });
    setNewName('');
    setNewEmail('');
    setNewPin('');
    setNewRole('cashier');
    setShowAddStaff(false);
  };

  const targetStaff = staff.find((s) => s.uid === pinPromptUid);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Team, Sync &amp; Audit
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Isolated multi-tenant cloud sync, staff role access, backups, and full receipt issuance logs
        </p>
      </div>

      {/* Cloud Sync & Multi-Tenant Account */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Multi-Tenant Cloud Sync
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {cloudUser
                  ? `Signed in as ${cloudUser.email || cloudUser.displayName || 'Account'} · Private workspace ${business.id.slice(0, 14)}`
                  : 'Working in offline local mode. Sign in with Google or email & password to get your own isolated cloud workspace and online QR verification.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isOnline ? 'Connection available' : 'Offline — changes queued locally'}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{pendingCount} pending</span>
                {lastSyncedAt && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>Last synced {new Date(lastSyncedAt).toLocaleTimeString()}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {cloudUser ? (
              <>
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  disabled={syncing || !isOnline}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={!isOnline}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In (Google / Email)
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span>Workspace invite code:</span>
            <span className="font-mono font-semibold text-slate-900">{business.inviteCode}</span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedInvite ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
              {copiedInvite ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            )}
            {!isInstalled && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Install on iOS
              </button>
            )}
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export Backup
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportBackup(file);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Staff Profiles & Role Switching */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Staff &amp; Role-Based Access
            </h2>
            <p className="text-xs text-slate-500">
              Add staff profiles with optional counter PINs to track who issued each receipt.
            </p>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowAddStaff((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Staff
            </button>
          )}
        </div>

        {showAddStaff && (
          <form onSubmit={handleAddMember} className="grid grid-cols-1 gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-5">
            <input
              type="text"
              placeholder="Full name"
              aria-label="New staff name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2"
            />
            <input
              type="email"
              placeholder="Email"
              aria-label="New staff email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <select
                aria-label="New staff role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRole)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs"
              >
                <option value="cashier">Cashier</option>
                <option value="manager">Manager</option>
                <option value="owner">Owner</option>
              </select>
              <input
                type="password"
                maxLength={6}
                placeholder="PIN"
                aria-label="Optional PIN"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Save Member
            </button>
          </form>
        )}

        <div className="divide-y divide-slate-100">
          {staff.map((member) => {
            const isCurrent = member.uid === activeStaff.uid;
            return (
              <div
                key={member.uid}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {member.displayName}
                    {isCurrent && (
                      <span className="ml-2 text-xs font-semibold text-blue-700">· Active</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {member.email} ·{' '}
                    <span className="capitalize">
                      {member.role === 'owner'
                        ? 'Owner (Full access)'
                        : member.role === 'manager'
                        ? 'Manager (Can void & edit branding)'
                        : 'Cashier (Issue receipts only)'}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {isOwner && !isCurrent && (
                    <select
                      aria-label={`Role for ${member.displayName}`}
                      value={member.role}
                      onChange={(e) => onChangeRole(member.uid, e.target.value as StaffRole)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    >
                      <option value="cashier">Cashier</option>
                      <option value="manager">Manager</option>
                      <option value="owner">Owner</option>
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => handleRequestSwitch(member)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                      isCurrent
                        ? 'border border-blue-200 bg-blue-50 text-blue-800'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {isCurrent ? 'Signed in' : 'Switch to user'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Immutable Audit Log */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Issuance &amp; Activity Audit Log
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">{auditLogs.length} entries</span>
        </div>
        <div className="max-h-[320px] divide-y divide-slate-100 overflow-y-auto">
          {auditLogs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              No activity logged yet. Receipt issuances, voids, and team updates will appear here.
            </div>
          ) : (
            auditLogs.slice(0, 40).map((log) => (
              <div key={log.id} className="flex flex-col justify-between gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{log.summary}</p>
                  <p className="mt-0.5 text-slate-500">
                    {log.actorName} ({log.actorRole}) · {log.action.replace(/_/g, ' ')}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                  {new Date(log.createdAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Clear Local Browser Data */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs sm:flex-row sm:items-center">
        <span className="text-slate-600">Need a clean slate? Clear locally stored data on this device.</span>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear Local Data
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg px-2.5 py-2 text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClearLocalData();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-red-700 px-3 py-2 font-medium text-white hover:bg-red-800 whitespace-nowrap"
            >
              Confirm Clear
            </button>
          </div>
        )}
      </div>

      {/* Staff Switch PIN Modal */}
      {targetStaff && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Enter PIN for ${targetStaff.displayName}`}
        >
          <form
            onSubmit={handleConfirmPin}
            className="w-full max-w-xs rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              Switch to {targetStaff.displayName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Enter staff PIN to attribute new receipts to this {targetStaff.role} profile.
            </p>
            <label htmlFor="staff-pin-input" className="sr-only">
              Staff PIN
            </label>
            <input
              id="staff-pin-input"
              type="password"
              autoFocus
              value={pinEntry}
              onChange={(e) => {
                setPinEntry(e.target.value);
                setPinError('');
              }}
              placeholder="Enter PIN"
              className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2 text-center font-mono text-base tracking-widest"
            />
            {pinError && <p className="mt-2 text-xs text-red-700">{pinError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPinPromptUid(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                Switch
              </button>
            </div>
          </form>
        </div>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="font-display text-base font-bold text-slate-900">Install on iPhone / iPad</h3>
            <p className="mt-2 text-sm text-slate-600">
              1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-lg bg-slate-100 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
