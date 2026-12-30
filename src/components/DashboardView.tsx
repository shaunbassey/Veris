import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CalendarClock, Plus } from 'lucide-react';
import type {
  BusinessSettings,
  ReceiptRecord,
  RecurringPlan,
  WorkspaceTab,
} from '../types';
import {
  computeDashboardMetrics,
  formatCurrency,
  getPaymentLabel,
  isPlanDue,
} from '../utils/receiptLogic';

interface DashboardViewProps {
  business: BusinessSettings;
  receipts: ReceiptRecord[];
  recurring: RecurringPlan[];
  onNavigate: (tab: WorkspaceTab) => void;
  onSelectReceipt: (receipt: ReceiptRecord) => void;
  onGenerateRecurring: (plan: RecurringPlan) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  business,
  receipts,
  recurring,
  onNavigate,
  onSelectReceipt,
  onGenerateRecurring,
}) => {
  const metrics = useMemo(() => computeDashboardMetrics(receipts), [receipts]);
  const duePlans = useMemo(
    () => recurring.filter((p) => p.active && isPlanDue(p.nextDueDate)),
    [recurring]
  );
  const recentReceipts = useMemo(
    () => [...receipts].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).slice(0, 6),
    [receipts]
  );

  const cur = business.currency;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Sales Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {business.name}
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{metrics.totalReceiptsPaid} paid receipts</span>
            {metrics.voidedCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{metrics.voidedCount} voided</span>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Receipt
        </button>
      </div>

      {/* Primary KPI row — flat hairline containers, tabular numerals */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Today</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.today.total, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.today.count} {metrics.today.count === 1 ? 'receipt' : 'receipts'} issued
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">This Week</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.thisWeek.total, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.thisWeek.count} {metrics.thisWeek.count === 1 ? 'receipt' : 'receipts'} since Monday
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">This Month</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.thisMonth.total, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.thisMonth.count} {metrics.thisMonth.count === 1 ? 'receipt' : 'receipts'}
            {metrics.monthOverMonthPct !== null && (
              <>
                <span aria-hidden="true"> · </span>
                <span
                  className={
                    metrics.monthOverMonthPct >= 0
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-amber-700'
                  }
                >
                  {metrics.monthOverMonthPct >= 0 ? '+' : ''}
                  {metrics.monthOverMonthPct}% vs last month
                </span>
              </>
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Last Month</p>
          <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(metrics.lastMonth.total, cur)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Avg ticket {formatCurrency(metrics.averageReceipt, cur)}
          </p>
        </div>
      </div>

      {/* Due Recurring Receipts Callout */}
      {duePlans.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {duePlans.length} recurring {duePlans.length === 1 ? 'receipt is' : 'receipts are'} due
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {duePlans.map((p) => p.customerName).join(', ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onGenerateRecurring(duePlans[0])}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                Generate for {duePlans[0].customerName.split(' ')[0]}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('templates')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                View all
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Analytics Row: 14-day revenue chart + payment breakdown */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Revenue — Last 14 Days
              </h2>
              <p className="text-xs text-slate-500">Paid receipts recorded locally and in cloud sync</p>
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  interval={1}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v)}`}
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}
                  formatter={(value) => [formatCurrency(Number(value), cur), 'Sales']}
                />
                <Bar
                  dataKey="total"
                  fill={business.accentColor || '#1D4ED8'}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">Payment Methods</h2>
          <p className="text-xs text-slate-500">Share of paid revenue across all time</p>
          <div className="mt-5 space-y-4">
            {metrics.paymentBreakdown.map((item) => (
              <div key={item.method}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {formatCurrency(item.total, cur)} · {item.share}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.share}%`,
                      backgroundColor: business.accentColor || '#1D4ED8',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Receipts Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Recent Receipts</h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
          >
            Full history
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentReceipts.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No receipts yet</p>
            <p className="mt-1 text-xs text-slate-500">Issue your first branded receipt to start tracking sales.</p>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Create First Receipt
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Receipt</th>
                  <th className="px-3 py-2.5 font-medium">Customer</th>
                  <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Issued By</th>
                  <th className="hidden px-3 py-2.5 font-medium md:table-cell">Method</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentReceipts.map((r) => (
                  <tr
                    key={r.id}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                    onClick={() => onSelectReceipt(r)}
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {r.receiptNumber}
                    </td>
                    <td className="px-3 py-3 text-slate-800">
                      <span className="font-medium">{r.customerName}</span>
                    </td>
                    <td className="hidden px-3 py-3 text-xs text-slate-600 sm:table-cell">
                      {r.issuedByName}
                    </td>
                    <td className="hidden px-3 py-3 text-xs text-slate-600 md:table-cell">
                      {getPaymentLabel(r.paymentMethod)}
                    </td>
                    <td className="px-3 py-3 text-xs whitespace-nowrap">
                      <span className={r.status === 'paid' ? 'font-medium text-emerald-700' : 'font-medium text-red-700'}>
                        {r.status === 'paid' ? 'Paid' : 'Voided'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300"> · </span>
                      <span className="text-slate-500">
                        {r.syncState === 'synced' ? 'Synced' : r.syncState === 'pending' ? 'Pending sync' : 'Saved offline'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-xs font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {formatCurrency(r.total, r.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
