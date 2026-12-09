import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Gift,
  Lock,
  Printer,
  Search,
  Ticket,
  Unlock,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ActivationLifecycleStatus,
  AdminUserRecord,
  OrderStatus,
  PaymentOrder,
  PlanTier,
} from '../../types/admin';
import { isValidAdminUserEmail } from '../../lib/adminStore';

const PLAN_TIERS: PlanTier[] = ['Free', 'Pro Monthly', 'Pro Yearly', 'Lifetime'];

interface AdminUsersTabProps {
  users: AdminUserRecord[];
  onChangePlan: (userId: string, tier: PlanTier) => void;
  onRevokeUserEntitlement: (userId: string) => void;
  onGrantLabubu: (userId: string) => void;
  onGrantBlindBox: (userId: string) => void;
  onToggleLock: (userId: string) => void;
  onQuickGrantEmail: (email: string, tier: PlanTier, googleSub?: string) => void;
  onToast: (msg: string) => void;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  users,
  onChangePlan,
  onRevokeUserEntitlement,
  onGrantLabubu,
  onGrantBlindBox,
  onToggleLock,
  onQuickGrantEmail,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | PlanTier>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Active' | 'Locked'>('ALL');
  const [entitlementFilter, setEntitlementFilter] = useState<'ALL' | ActivationLifecycleStatus>('ALL');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantSub, setGrantSub] = useState('');
  const [grantTier, setGrantTier] = useState<PlanTier>('Pro Yearly');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (tierFilter !== 'ALL' && u.planTier !== tierFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (entitlementFilter !== 'ALL' && (u.entitlementStatus ?? 'active') !== entitlementFilter) {
        return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.googleSub ?? '').toLowerCase().includes(q) ||
        u.planTier.toLowerCase().includes(q)
      );
    });
  }, [users, query, tierFilter, statusFilter, entitlementFilter]);

  const handleQuickGrantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAdminUserEmail(grantEmail)) {
      onToast('Enter a valid email address for license grant.');
      return;
    }
    onQuickGrantEmail(
      grantEmail.trim().toLowerCase(),
      grantTier,
      grantSub.trim() || undefined
    );
    setGrantEmail('');
    setGrantSub('');
  };

  return (
    <div className="space-y-3">
      {/* Quick-Grant License by Email or Google ID (sub) */}
      <form
        onSubmit={handleQuickGrantSubmit}
        className="bg-white border border-[#DADCE0] border-l-[3px] border-l-[#4285F4] p-3 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <UserPlus className="w-3.5 h-3.5 text-[#4285F4]" />
            <span>Quick-Grant License by Email / Google ID (sub)</span>
          </div>
          <span className="font-mono-num text-[10px] text-[#5F6368]">INSTANT SYNC</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="email"
            value={grantEmail}
            onChange={(e) => setGrantEmail(e.target.value)}
            placeholder="user@company.com"
            aria-label="User email for quick license grant"
            className="sm:col-span-4 min-h-[38px] px-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] focus:border-[#4285F4]"
          />
          <input
            type="text"
            value={grantSub}
            onChange={(e) => setGrantSub(e.target.value)}
            placeholder="Google sub ID (optional)"
            aria-label="Google sub ID for quick license grant"
            className="sm:col-span-3 min-h-[38px] px-2.5 text-xs font-mono-num bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] focus:border-[#4285F4]"
          />
          <select
            value={grantTier}
            onChange={(e) => setGrantTier(e.target.value as PlanTier)}
            aria-label="Plan tier to grant"
            className="sm:col-span-3 min-h-[38px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] cursor-pointer"
          >
            {PLAN_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="sm:col-span-2 min-h-[38px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Grant
          </button>
        </div>
      </form>

      {/* Search & Filter Strip (supports Email, Name, and Google sub ID) */}
      <div className="bg-white border border-[#DADCE0] p-2.5 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search email, Google sub ID, name, tier…"
            aria-label="Search users by email or Google ID"
            className="w-full min-h-[36px] pl-8 pr-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as 'ALL' | PlanTier)}
            aria-label="Filter by plan tier"
            className="min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] cursor-pointer"
          >
            <option value="ALL">All Tiers</option>
            {PLAN_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier}
              </option>
            ))}
          </select>
          <select
            value={entitlementFilter}
            onChange={(e) =>
              setEntitlementFilter(e.target.value as 'ALL' | ActivationLifecycleStatus)
            }
            aria-label="Filter by activation status"
            className="min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] cursor-pointer"
          >
            <option value="ALL">All Activations</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
            <option value="revoked">Revoked</option>
            <option value="expired">Expired</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Active' | 'Locked')}
            aria-label="Filter by account status"
            className="min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] cursor-pointer"
          >
            <option value="ALL">All Status</option>
            <option value="Active">Active</option>
            <option value="Locked">Locked</option>
          </select>
        </div>
      </div>

      {/* Directory List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono-num text-[#5F6368] px-0.5">
          <span>SHOWING {filtered.length} OF {users.length} GOOGLE ACCOUNTS</span>
          <span>RBAC &amp; SYNC DIRECTORY</span>
        </div>

        {filtered.map((user) => {
          const tierColor =
            user.planTier === 'Lifetime'
              ? { bg: '#FBBC05', text: '#202124' }
              : user.planTier === 'Free'
                ? { bg: '#F8F9FA', text: '#5F6368' }
                : { bg: '#34A853', text: '#FFFFFF' };

          const entStatus = user.entitlementStatus ?? 'active';
          const entBadge =
            entStatus === 'pending'
              ? { label: 'PENDING', bg: '#FBBC05', color: '#202124' }
              : entStatus === 'revoked'
                ? { label: 'REVOKED', bg: '#EA4335', color: '#FFFFFF' }
                : entStatus === 'rejected'
                  ? { label: 'REJECTED', bg: '#EA4335', color: '#FFFFFF' }
                  : entStatus === 'expired'
                    ? { label: 'EXPIRED', bg: '#5F6368', color: '#FFFFFF' }
                    : null;

          return (
            <div
              key={user.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2.5"
              style={{
                borderLeftWidth: '3px',
                borderLeftColor:
                  user.status === 'Locked' || entStatus === 'revoked'
                    ? '#EA4335'
                    : user.role === 'admin'
                      ? '#202124'
                      : '#4285F4',
              }}
            >
              {/* Row 1: Identity, Google sub ID & Badges */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[#202124]">{user.name}</span>
                    {user.role === 'admin' && (
                      <span className="px-1.5 py-0.5 bg-[#EA4335] text-white font-mono-num text-[10px] font-bold">
                        ADMIN
                      </span>
                    )}
                    <span
                      className="px-1.5 py-0.5 border border-[#DADCE0] font-mono-num text-[10px] font-bold"
                      style={{ backgroundColor: tierColor.bg, color: tierColor.text }}
                    >
                      {user.planTier.toUpperCase()}
                    </span>
                    {entBadge && (
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                        style={{ backgroundColor: entBadge.bg, color: entBadge.color }}
                      >
                        {entBadge.label}
                      </span>
                    )}
                    <span
                      className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                      style={{
                        backgroundColor:
                          user.status === 'Active'
                            ? 'rgba(52, 168, 83, 0.12)'
                            : 'rgba(234, 67, 53, 0.12)',
                        color: user.status === 'Active' ? '#34A853' : '#EA4335',
                      }}
                    >
                      {user.status.toUpperCase()}
                    </span>
                  </div>
                  <p className="m-0 font-mono-num text-[11px] text-[#5F6368] break-all mt-0.5">
                    {user.email}
                  </p>
                  <div className="font-mono-num text-[10px] text-[#5F6368] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                    <span>SUB: {user.googleSub}</span>
                    {user.syncedSurfaces && user.syncedSurfaces.length > 0 && (
                      <span>SURFACES: {user.syncedSurfaces.join(' + ')}</span>
                    )}
                    {user.lastActiveAt && <span>ACTIVE: {user.lastActiveAt}</span>}
                  </div>
                  {user.lastAdminNote && (
                    <p className="m-0 mt-1 text-[11px] text-[#5F6368]">
                      Note: <span className="text-[#202124]">{user.lastAdminNote}</span>
                    </p>
                  )}
                </div>

                <span className="font-mono-num text-[10px] text-[#5F6368] shrink-0">
                  Joined {user.joinedAt}
                </span>
              </div>

              {/* Row 2: Retention & Collection Telemetry */}
              <div className="grid grid-cols-3 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-[#F8F9FA] text-center">
                <div className="py-1.5 px-1">
                  <div className="font-mono-num text-xs font-bold text-[#202124]">
                    {user.retentionHours.toFixed(1)}h
                  </div>
                  <div className="text-[10px] text-[#5F6368]">Retention</div>
                </div>
                <div className="py-1.5 px-1">
                  <div className="font-mono-num text-xs font-bold text-[#4285F4]">
                    {user.labubuCount}
                  </div>
                  <div className="text-[10px] text-[#5F6368]">Labubu</div>
                </div>
                <div className="py-1.5 px-1">
                  <div className="font-mono-num text-xs font-bold text-[#202124]">
                    {user.blindBoxTickets}
                  </div>
                  <div className="text-[10px] text-[#5F6368]">Blind Box</div>
                </div>
              </div>

              {/* Row 3: 1-Click Admin Actions */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <select
                  value={user.planTier}
                  onChange={(e) => onChangePlan(user.id, e.target.value as PlanTier)}
                  aria-label={`Change plan tier for ${user.name}`}
                  className="h-[32px] px-2 text-[11px] font-semibold bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] cursor-pointer"
                >
                  {PLAN_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      Tier: {tier}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => onGrantLabubu(user.id)}
                  className="h-[32px] px-2 bg-white hover:border-[#34A853] hover:text-[#34A853] text-[#202124] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Gift className="w-3 h-3 text-[#34A853]" />
                  <span>+1 Labubu</span>
                </button>

                <button
                  type="button"
                  onClick={() => onGrantBlindBox(user.id)}
                  className="h-[32px] px-2 bg-[#FBBC05]/20 hover:bg-[#FBBC05] text-[#202124] border border-[#FBBC05] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Ticket className="w-3 h-3" />
                  <span>+1 Ticket</span>
                </button>

                {user.role !== 'admin' && user.planTier !== 'Free' && (
                  <button
                    type="button"
                    onClick={() => onRevokeUserEntitlement(user.id)}
                    className="h-[32px] px-2 bg-white hover:bg-[#EA4335] hover:text-white text-[#EA4335] border border-[#EA4335] text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Ban className="w-3 h-3" />
                    <span>Revoke Plan</span>
                  </button>
                )}

                {user.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => onToggleLock(user.id)}
                    className="h-[32px] px-2 border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ml-auto"
                    style={{
                      backgroundColor:
                        user.status === 'Active' ? 'rgba(234, 67, 53, 0.06)' : '#34A853',
                      color: user.status === 'Active' ? '#EA4335' : '#FFFFFF',
                      borderColor: user.status === 'Active' ? '#EA4335' : '#34A853',
                    }}
                  >
                    {user.status === 'Active' ? (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Lock</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" />
                        <span>Unlock</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface AdminPaymentsTabProps {
  orders: PaymentOrder[];
  onApproveOrder: (orderId: string, adminNote?: string) => void;
  onRejectOrder: (orderId: string, adminNote?: string) => void;
  onRevokeOrder: (orderId: string, adminNote?: string) => void;
  onViewReceipt: (order: PaymentOrder) => void;
}

export const AdminPaymentsTab: React.FC<AdminPaymentsTabProps> = ({
  orders,
  onApproveOrder,
  onRejectOrder,
  onRevokeOrder,
  onViewReceipt,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteByOrderId, setNoteByOrderId] = useState<Record<string, string>>({});

  const pendingCount = orders.filter((o) => o.status === 'Pending').length;
  const approvedCount = orders.filter((o) => o.status === 'Approved').length;
  const rejectedCount = orders.filter((o) => o.status === 'Rejected').length;
  const revokedCount = orders.filter((o) => o.status === 'Revoked').length;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.userEmail.toLowerCase().includes(q) ||
        o.userName.toLowerCase().includes(q) ||
        (o.googleSub ?? '').toLowerCase().includes(q) ||
        o.proofNote.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  return (
    <div className="space-y-3">
      {/* Search Activations by Email, Google sub ID, or Order Code */}
      <div className="bg-white border border-[#DADCE0] p-2.5">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter activation requests by email, Google sub ID, order code…"
            aria-label="Search activation requests"
            className="w-full min-h-[36px] pl-8 pr-2.5 text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
          />
        </div>
      </div>

      {/* Status Filter Segmented Bar */}
      <div className="grid grid-cols-5 border border-[#DADCE0] divide-x divide-[#DADCE0] bg-white">
        {(
          [
            { id: 'ALL', label: `All (${orders.length})` },
            { id: 'Pending', label: `Pending (${pendingCount})` },
            { id: 'Approved', label: `Paid (${approvedCount})` },
            { id: 'Rejected', label: `Rejected (${rejectedCount})` },
            { id: 'Revoked', label: `Revoked (${revokedCount})` },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className="min-h-[38px] px-1 text-[10px] sm:text-[11px] font-bold font-mono-num transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active
                  ? tab.id === 'Pending'
                    ? '#FBBC05'
                    : tab.id === 'Approved'
                      ? '#34A853'
                      : tab.id === 'Rejected' || tab.id === 'Revoked'
                        ? '#EA4335'
                        : '#202124'
                  : '#FFFFFF',
                color: active
                  ? tab.id === 'Pending'
                    ? '#202124'
                    : '#FFFFFF'
                  : '#5F6368',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Orders & Activation Queue */}
      <div className="space-y-2.5">
        {filtered.map((order) => {
          const statusStyle =
            order.status === 'Pending'
              ? { bg: '#FBBC05', text: '#202124', border: '#FBBC05' }
              : order.status === 'Approved'
                ? { bg: '#34A853', text: '#FFFFFF', border: '#34A853' }
                : { bg: '#EA4335', text: '#FFFFFF', border: '#EA4335' };

          const ts = new Date(order.createdAt).toLocaleString('en-US', {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          const draftNote = noteByOrderId[order.id] ?? '';

          return (
            <div
              key={order.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2.5"
              style={{ borderLeftWidth: '3px', borderLeftColor: statusStyle.border }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono-num text-xs font-bold text-[#202124]">
                      {order.orderCode}
                    </span>
                    <span
                      className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                      style={{ backgroundColor: statusStyle.bg, color: statusStyle.text }}
                    >
                      {order.status.toUpperCase()}
                    </span>
                    <span className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-bold text-[#202124]">
                      {order.planTier}
                    </span>
                    {order.originSurface && (
                      <span className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[9px] font-bold text-[#5F6368]">
                        {order.originSurface}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[#202124]">
                    {order.userName}{' '}
                    <span className="font-mono-num text-[11px] font-normal text-[#5F6368]">
                      ({order.userEmail})
                    </span>
                  </div>
                  {order.googleSub && (
                    <div className="font-mono-num text-[10px] text-[#5F6368]">
                      GOOGLE SUB: {order.googleSub}
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono-num text-base font-bold text-[#202124]">
                    ${order.amountUsd.toFixed(2)}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#5F6368]">{ts}</div>
                </div>
              </div>

              <div className="bg-[#F8F9FA] border border-[#DADCE0] px-2.5 py-1.5 text-[11px] text-[#5F6368]">
                <span className="font-semibold text-[#202124]">Proof / Note:</span>{' '}
                {order.proofNote}
              </div>

              {order.adminNote && (
                <div className="px-2.5 py-1.5 bg-[#4285F4]/[0.06] border border-[#4285F4] text-[11px] text-[#202124]">
                  <span className="font-bold text-[#4285F4]">Audit Note:</span> {order.adminNote}
                  {order.reviewedBy ? ` — ${order.reviewedBy}` : ''}
                </div>
              )}

              {order.perkGranted && order.status === 'Approved' && (
                <div className="px-2.5 py-1.5 bg-[#34A853]/[0.08] border border-[#34A853] text-[11px] font-semibold text-[#34A853]">
                  Perk Triggered: {order.perkGranted}
                </div>
              )}

              {/* Optional Audit Note Input for Pending or Approved Orders */}
              {(order.status === 'Pending' || order.status === 'Approved') && (
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) =>
                    setNoteByOrderId((prev) => ({ ...prev, [order.id]: e.target.value }))
                  }
                  placeholder={
                    order.status === 'Pending'
                      ? 'Optional audit note for approval / rejection…'
                      : 'Optional audit reason if revoking this activation…'
                  }
                  aria-label={`Audit note for order ${order.orderCode}`}
                  className="w-full min-h-[32px] px-2.5 text-[11px] bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                {order.status === 'Pending' ? (
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        onApproveOrder(order.id, draftNote.trim() || undefined);
                        setNoteByOrderId((prev) => ({ ...prev, [order.id]: '' }));
                      }}
                      className="flex-1 sm:flex-none min-h-[36px] px-3 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve &amp; Sync</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRejectOrder(order.id, draftNote.trim() || undefined);
                        setNoteByOrderId((prev) => ({ ...prev, [order.id]: '' }));
                      }}
                      className="flex-1 sm:flex-none min-h-[36px] px-3 bg-[#EA4335] hover:bg-[#C5221F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : order.status === 'Approved' ? (
                  <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                    <button
                      type="button"
                      onClick={() => onViewReceipt(order)}
                      className="min-h-[34px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print A4 Receipt ({order.receiptNumber})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRevokeOrder(order.id, draftNote.trim() || undefined);
                        setNoteByOrderId((prev) => ({ ...prev, [order.id]: '' }));
                      }}
                      className="min-h-[34px] px-3 bg-white hover:bg-[#EA4335] hover:text-white text-[#EA4335] border border-[#EA4335] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Revoke Activation</span>
                    </button>
                  </div>
                ) : (
                  <span className="font-mono-num text-[11px] text-[#EA4335]">
                    {order.status === 'Revoked'
                      ? `Activation revoked${order.processedAt ? ` · ${new Date(order.processedAt).toLocaleString()}` : ''}`
                      : 'Order rejected · No license granted'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
