// frontend/src/pages/superadmin/SellerVendorReport.tsx
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Building, CircleDollarSign, ChartNoAxesCombined, HandCoins, HeartHandshake, RotateCwFadingClock, Undo2, ChartArea, Calendar, X, Clock, Timer, Hourglass, ShieldAlert, AlertCircle, RefreshCw, ChevronDown, Wallet, Search, Users, CheckCircle2, Download } from 'lucide-react';
import { FaArrowLeft, FaDownload, FaBan } from 'react-icons/fa';
import api from '../../utils/api';
import PageHeader from '../../components/superadmin/common/PageHeader';
import StatsCard, { KPIGrid } from '../../components/superadmin/common/StatsCard';
import DataTable from '../../components/superadmin/common/DataTable';
import SearchToolbar from '../../components/superadmin/common/SearchToolbar';
import StatusBadge from '../../components/superadmin/common/StatusBadge';

type DrillLevel = 'vendors' | 'parkingSpaces' | 'transactions';

interface FilterState {
  search: string;
  dateFrom: string;
  dateTo: string;
  status: string;
  paymentStatus: string;
  bookingType: string;
  page: number;
  limit: number;
  sortField: string;
  sortOrder: 'asc' | 'desc';
}

interface Vendor {
  vendorId: string;
  vendorName: string;
  vendorEmail: string;
  vendorPhone: string;
  parkingSpaceCount: number;
  bookingCount: number;
  paidBookingCount?: number;
  cancelledCount?: number;
  totalCancelledAmount?: number;
  totalCustomerPaid: number;
  totalNetCustomerPaid: number;
  totalCommission: number;
  totalPlatformEarning: number;
  totalVendorNetEarning: number;
  totalRefundAmount: number;
  // Payout Settlement — distinct from totalVendorNetEarning (all-time):
  // this is what's ACTUALLY still owed via a payout run right now.
  totalUnsettledBalance: number;
  payoutScheduleDays: number;
  bankDetails?: {
    accountNumber?: string;
    ifscCode?: string;
    accountHolderName?: string;
    bankName?: string;
    upiId?: string;
  };
  accountNumber?: string;
  ifscCode?: string;
  firstBookingDate?: string;
  lastBookingDate?: string;
}

interface ParkingSpace {
  parkingSpaceId: string;
  parkingTitle: string;
  address: Record<string, any>;
  bookingCount: number;
  paidBookingCount?: number;
  cancelledCount?: number;
  totalCancelledAmount?: number;
  totalCustomerPaid: number;
  totalNetCustomerPaid: number;
  totalCommission: number;
  totalPlatformEarning: number;
  totalVendorNetEarning: number;
  totalRefundAmount: number;
}

interface Transaction {
  _id: string;
  createdAt: string;
  bookingId: string;
  customerName: string;
  customerEmail: string;
  vehicleNumber: string;
  contactNumber: string;
  bookingType: string;
  parkingTitle: string;
  vendorName: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  customerPaid: number;
  netCustomerPaid: number;
  platformCommission: number;
  platformEarning: number;
  parkingRevenue: number;
  convenienceFee: number;
  handlingFee: number;
  gstOnPlatformFees: number;
  gstOnParkingRevenue: number;
  gstOnCommission: number;
  discountAmount: number;
  couponDiscount: number;
  refundAmount: number;
  vendorNetEarning: number;
}

interface GrandTotals {
  totalCustomerPaid: number;
  totalNetCustomerPaid?: number;
  totalCommission: number;
  totalPlatformEarning?: number;
  totalVendorNetEarning: number;
  totalParkingRevenue?: number;
  totalConvenienceFee: number;
  totalHandlingFee: number;
  totalGST: number;
  totalDiscount: number;
  totalRefund?: number;
  totalRefundAmount?: number;
  totalUnsettledBalance?: number;
  vendorCount?: number;
  parkingCount?: number;
  bookingCount?: number;
  paidBookingCount?: number;
  cancelledCount?: number;
  totalCancelledAmount?: number;
  transactionCount?: number;
}

interface PayoutPreviewRow {
  vendorId: string;
  vendorName: string;
  vendorEmail: string;
  bookingCount: number;
  payableAmount: number;
  refundedWithinWindow: number;
}

interface CooldownInfo {
  holdHours: number;
  onHoldCount: number;
  onHoldAmount: number;
  earliestUnlockAt: string | null;
  latestUnlockAt: string | null;
  isCooldownActive: boolean;
  vendorScheduleDays?: number | null;
}

interface PayoutPreview {
  cutoff: string;
  rangeStart?: string | null;
  windowLabel: string;
  rows: PayoutPreviewRow[];
  grandTotal: number;
  vendorCount: number;
  totalBookings: number;
  serverTime?: string;
  holdHours?: number;
  cooldown?: CooldownInfo;
  outsideWindow?: {
    count: number;
    amount: number;
  };
  activePaid?: {
    count: number;
    amount: number;
  };
}

/** Live countdown timer that computes remaining time until internal settlement hold expires */
const CountdownDisplay: React.FC<{
  targetTime: string;
  serverTime?: string;
  onExpire?: () => void;
}> = ({ targetTime, serverTime, onExpire }) => {
  const [timeLeft, setTimeLeft] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    totalMs: number;
  }>({ days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 1 });

  const clientServerOffset = useMemo(() => {
    if (!serverTime) return 0;
    const diff = new Date(serverTime).getTime() - Date.now();
    return Math.abs(diff) > 2000 ? diff : 0;
  }, [serverTime]);

  useEffect(() => {
    const calc = () => {
      const now = Date.now() + clientServerOffset;
      const target = new Date(targetTime).getTime();
      const diff = target - now;
      if (diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 });
        return;
      }
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft({ days, hours, minutes, seconds, totalMs: diff });
    };

    calc();
    const interval = setInterval(calc, 1000);
    return () => clearInterval(interval);
  }, [targetTime, clientServerOffset]);

  if (timeLeft.totalMs <= 0) {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
        <span>Cooldown Complete</span>
        {onExpire && (
          <button
            type="button"
            onClick={onExpire}
            className="text-[10px] underline ml-1 text-emerald-700 hover:text-emerald-900"
          >
            (Refresh)
          </button>
        )}
      </span>
    );
  }

  const parts: string[] = [];
  if (timeLeft.days > 0) parts.push(`${timeLeft.days}d`);
  parts.push(`${String(timeLeft.hours).padStart(2, '0')}h`);
  parts.push(`${String(timeLeft.minutes).padStart(2, '0')}m`);
  parts.push(`${String(timeLeft.seconds).padStart(2, '0')}s`);

  return <span className="font-mono">{parts.join(' ')}</span>;
};

interface SettlementBatch {
  _id: string;
  batchId: string;
  seller: { _id: string; name: string; email?: string } | null;
  amount: number;
  bookingCount: number;
  status: string;
  windowLabel: string;
  createdAt: string;
}

const SellerVendorReport: React.FC = () => {
  const [drillLevel, setDrillLevel] = useState<DrillLevel>('vendors');
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [selectedParking, setSelectedParking] = useState<ParkingSpace | null>(null);
  const [loading, setLoading] = useState(false);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [parkingSpaces, setParkingSpaces] = useState<ParkingSpace[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [grandTotals, setGrandTotals] = useState<GrandTotals>({} as GrandTotals);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportingBank, setExportingBank] = useState(false);
  const [showKpis, setShowKpis] = useState(false);

  // ── Payout Settlement (booking-level, replaces the old period-based
  //    weekly payout flow for day-to-day use) ──
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [payoutModal, setPayoutModal] = useState<{ open: boolean; scope: 'selected' | 'all' }>({
    open: false,
    scope: 'selected',
  });
  // 'Nd' (e.g. '3d', '4d', '7d') | 'all' — widened from a fixed {3d,7d}
  // enum so it can match any per-vendor payoutSettings.scheduleDays
  // (1-30, admin-configurable), not just two hardcoded presets.
  const [payoutWindow, setPayoutWindow] = useState<string>('7d');
  const [payoutPreview, setPayoutPreview] = useState<PayoutPreview | null>(null);
  const [payoutPreviewLoading, setPayoutPreviewLoading] = useState(false);
  const [payoutProcessing, setPayoutProcessing] = useState(false);
  const [processingBatches, setProcessingBatches] = useState<SettlementBatch[]>([]);
  // Past batches (paid/cancelled) — separate from processingBatches so the
  // Excel stays downloadable AFTER confirmation, not just while pending.
  // Before this, confirming a batch made it vanish from the only place
  // that had a Download button.
  const [settlementHistory, setSettlementHistory] = useState<SettlementBatch[]>([]);
  const [settlementHistoryOpen, setSettlementHistoryOpen] = useState(true);
  const [settlementSearch, setSettlementSearch] = useState('');
  const [settlementVendorScope, setSettlementVendorScope] = useState('');
  const [settlementStartDate, setSettlementStartDate] = useState('');
  const [settlementEndDate, setSettlementEndDate] = useState('');

  const formatSettlementDate = (dateStr: string | Date) => {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    const day = String(d.getDate()).padStart(2, '0');
    const month = d.toLocaleDateString('en-US', { month: 'short' });
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const settlementVendorOptions = useMemo(() => {
    const map = new Map<string, string>();
    settlementHistory.forEach((b) => {
      if (b.seller?.name) {
        map.set(b.seller.name, b.seller.name);
      }
    });
    vendors.forEach((v) => {
      if (v.vendorName) {
        map.set(v.vendorName, v.vendorName);
      }
    });
    return Array.from(map.values()).sort();
  }, [settlementHistory, vendors]);

  const filteredSettlementHistory = useMemo(() => {
    return settlementHistory.filter((b) => {
      // 1. Search text (vendor name or batchId)
      if (settlementSearch.trim()) {
        const query = settlementSearch.toLowerCase().trim();
        const vendorName = (b.seller?.name || 'Unknown Vendor').toLowerCase();
        const batchId = (b.batchId || '').toLowerCase();
        if (!vendorName.includes(query) && !batchId.includes(query)) {
          return false;
        }
      }

      // 2. Vendor / Seller Scope
      if (settlementVendorScope) {
        const vendorName = b.seller?.name || 'Unknown Vendor';
        if (vendorName !== settlementVendorScope) {
          return false;
        }
      }

      // 3. Start Date
      if (settlementStartDate) {
        const batchDate = new Date(b.createdAt);
        const start = new Date(settlementStartDate + 'T00:00:00');
        if (batchDate < start) return false;
      }

      // 4. End Date
      if (settlementEndDate) {
        const batchDate = new Date(b.createdAt);
        const end = new Date(settlementEndDate + 'T23:59:59.999');
        if (batchDate > end) return false;
      }

      return true;
    });
  }, [settlementHistory, settlementSearch, settlementVendorScope, settlementStartDate, settlementEndDate]);

  const hasSettlementFilters = Boolean(settlementSearch || settlementVendorScope || settlementStartDate || settlementEndDate);
  const clearSettlementFilters = () => {
    setSettlementSearch('');
    setSettlementVendorScope('');
    setSettlementStartDate('');
    setSettlementEndDate('');
  };

  // Downloads all filtered settlement records at once into a single CSV
  const downloadAllFilteredSettlements = () => {
    if (filteredSettlementHistory.length === 0) {
      alert('No settlement records to download matching the current filter.');
      return;
    }
    const headers = ['Vendor Name', 'Email', 'Amount (INR)', 'Bookings Settled', 'Status', 'Settlement Date', 'Batch ID'];
    const csvRows = filteredSettlementHistory.map((b) => [
      `"${(b.seller?.name || 'Unknown Vendor').replace(/"/g, '""')}"`,
      `"${(b.seller?.email || '').replace(/"/g, '""')}"`,
      Number(b.amount || 0).toFixed(2),
      b.bookingCount || 0,
      `"${(b.status || '').toUpperCase()}"`,
      `"${formatSettlementDate(b.createdAt)}"`,
      `"${b.batchId || ''}"`
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateTag = (settlementStartDate || settlementEndDate) ? `${settlementStartDate || 'start'}_to_${settlementEndDate || 'end'}` : 'all';
    link.setAttribute('download', `settlement-history-${dateTag}-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    dateFrom: '',
    dateTo: '',
    status: '',
    paymentStatus: '',
    bookingType: '',
    page: 1,
    limit: 25,
    sortField: 'createdAt',
    sortOrder: 'desc',
  });

  const formatCurrency = (value: any) => {
    const num = typeof value === 'string' ? parseFloat(value) : (value || 0);
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const setDatePreset = (preset: 'today' | 'yesterday' | '7days' | 'month' | 'all') => {
    const now = new Date();
    const toISO = (d: Date) => d.toISOString().split('T')[0];
    if (preset === 'all') {
      setFilters((prev) => ({ ...prev, dateFrom: '', dateTo: '', page: 1 }));
      return;
    }
    if (preset === 'today') {
      const todayStr = toISO(now);
      setFilters((prev) => ({ ...prev, dateFrom: todayStr, dateTo: todayStr, page: 1 }));
      return;
    }
    if (preset === 'yesterday') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const yestStr = toISO(yest);
      setFilters((prev) => ({ ...prev, dateFrom: yestStr, dateTo: yestStr, page: 1 }));
      return;
    }
    if (preset === '7days') {
      const past = new Date(now);
      past.setDate(past.getDate() - 7);
      setFilters((prev) => ({ ...prev, dateFrom: toISO(past), dateTo: toISO(now), page: 1 }));
      return;
    }
    if (preset === 'month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setFilters((prev) => ({ ...prev, dateFrom: toISO(startOfMonth), dateTo: toISO(now), page: 1 }));
      return;
    }
  };

  const hasActiveFilters = Boolean(
    filters.search ||
    filters.dateFrom ||
    filters.dateTo ||
    filters.status ||
    filters.paymentStatus ||
    filters.bookingType
  );

  const clearAllFilters = () => {
    setFilters((prev) => ({
      ...prev,
      search: '',
      dateFrom: '',
      dateTo: '',
      status: '',
      paymentStatus: '',
      bookingType: '',
      page: 1,
    }));
  };

  const renderFilterToolbar = (searchPlaceholder: string, extraActions?: React.ReactNode) => {
    return (
      <div className="p-4 border-b border-gray-200/80 space-y-3.5">
        {/* Row 1: Search bar + Action Buttons */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[260px] max-w-lg">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value, page: 1 }))}
              placeholder={searchPlaceholder}
              className="w-full text-xs pl-9 pr-8 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 placeholder-gray-400 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, search: '', page: 1 }))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 rounded-full"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Refresh & Extra actions */}
          <div className="flex items-center gap-2 justify-end flex-wrap sm:flex-nowrap shrink-0">
            <button
              type="button"
              onClick={() => {
                if (drillLevel === 'vendors') fetchVendors();
                else if (drillLevel === 'parkingSpaces' && selectedVendor) fetchParkingSpaces(selectedVendor.vendorId);
                else fetchTransactions(selectedVendor?.vendorId, selectedParking?.parkingSpaceId);
              }}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
              title="Refresh Data"
            >
              <RotateCwFadingClock className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-purple-600' : ''}`} />
              <span>Refresh</span>
            </button>
            {extraActions}
          </div>
        </div>

        {/* Row 2: Quick Date Presets & Reset Button */}
        <div className="flex items-center justify-between gap-3 flex-wrap pt-3 border-t border-gray-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-gray-400 mr-1 flex items-center gap-1 uppercase tracking-wider">
              <Calendar className="w-3.5 h-3.5 text-purple-600" /> Quick:
            </span>
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: '7days', label: 'Last 7 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'all', label: 'All Time' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setDatePreset(p.id as any)}
                className="px-2.5 py-1 text-xs font-medium rounded-lg border border-gray-200 hover:border-purple-300 hover:bg-purple-50/60 text-gray-600 hover:text-purple-700 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors"
              title="Reset all active filters"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        {/* Row 3: Comprehensive filters in a structured 5-column grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 pt-3 border-t border-gray-100">
          {/* From Date */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 block">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value, page: 1 }))}
              className="w-full text-xs px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all"
            />
          </div>

          {/* To Date */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 block">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value, page: 1 }))}
              className="w-full text-xs px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all"
            />
          </div>

          {/* Booking Status Filter */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 block">Booking Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))}
              className="w-full text-xs px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all cursor-pointer"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="confirmed">Confirmed</option>
              <option value="cancelled">Cancelled</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          {/* Payment Status Filter */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 block">Payment Status</label>
            <select
              value={filters.paymentStatus}
              onChange={(e) => setFilters((prev) => ({ ...prev, paymentStatus: e.target.value, page: 1 }))}
              className="w-full text-xs px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all cursor-pointer"
            >
              <option value="">All Payments</option>
              <option value="paid">Paid</option>
              <option value="refunded">Refunded</option>
              <option value="pending">Pending (Unpaid)</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          {/* Booking Type Filter */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 block">Booking Type</label>
            <select
              value={filters.bookingType}
              onChange={(e) => setFilters((prev) => ({ ...prev, bookingType: e.target.value, page: 1 }))}
              className="w-full text-xs px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 font-medium focus:bg-white focus:border-purple-500 focus:ring-2 focus:ring-purple-100 transition-all cursor-pointer"
            >
              <option value="">All Types</option>
              <option value="buyer">Online (Buyer App)</option>
              <option value="seller">Offline / Walk-in (Vendor POS)</option>
              <option value="pass">Monthly Pass</option>
            </select>
          </div>
        </div>
      </div>
    );
  };

  // Fetch vendors list
  const fetchVendors = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/payouts/super-admin/reports/vendors', {
        params: {
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          bookingType: filters.bookingType,
          page: filters.page,
          limit: filters.limit,
          sortField: filters.sortField,
          sortOrder: filters.sortOrder,
        },
      });
      setVendors(data.data || []);
      setTotalCount(data.totalCount || 0);
      setTotalPages(data.totalPages || 0);
      setGrandTotals(data.grandTotals || {});
    } catch (error) {
      console.error('Error fetching vendors:', error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Fetch parking spaces for a vendor
  const fetchParkingSpaces = useCallback(async (vendorId: string) => {
    setLoading(true);
    try {
      const { data } = await api.get(`/payouts/super-admin/reports/vendors/${vendorId}/parking-spaces`, {
        params: {
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          bookingType: filters.bookingType,
          page: filters.page,
          limit: filters.limit,
          sortField: filters.sortField,
          sortOrder: filters.sortOrder,
        },
      });
      setParkingSpaces(data.data || []);
      setTotalCount(data.totalCount || 0);
      setTotalPages(data.totalPages || 0);
      setGrandTotals(data.grandTotals || {});
    } catch (error) {
      console.error('Error fetching parking spaces:', error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Fetch transactions
  const fetchTransactions = useCallback(async (vendorId?: string, parkingSpaceId?: string) => {
    setLoading(true);
    try {
      const cleanVendorId = vendorId && vendorId !== 'undefined' && vendorId !== 'null' ? vendorId : undefined;
      const cleanParkingSpaceId = parkingSpaceId && parkingSpaceId !== 'undefined' && parkingSpaceId !== 'null' ? parkingSpaceId : undefined;
      const { data } = await api.get('/payouts/super-admin/reports/transactions', {
        params: {
          vendorId: cleanVendorId,
          parkingSpaceId: cleanParkingSpaceId,
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          bookingType: filters.bookingType,
          page: filters.page,
          limit: filters.limit,
          sortField: filters.sortField,
          sortOrder: filters.sortOrder,
        },
      });
      setTransactions(data.data || []);
      setTotalCount(data.totalCount || 0);
      setTotalPages(data.totalPages || 0);
      setGrandTotals(data.grandTotals || {});
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Load data based on current drill level
  React.useEffect(() => {
    if (drillLevel === 'vendors') {
      fetchVendors();
    } else if (drillLevel === 'parkingSpaces' && selectedVendor) {
      const vId = selectedVendor.vendorId || (selectedVendor as any)._id || (selectedVendor as any).id;
      fetchParkingSpaces(vId);
    } else if (drillLevel === 'transactions') {
      const pId = selectedParking?.parkingSpaceId || (selectedParking as any)?._id || (selectedParking as any)?.id;
      const vId = selectedVendor?.vendorId || (selectedVendor as any)?._id || (selectedVendor as any)?.id;
      fetchTransactions(vId, pId);
    }
  }, [drillLevel, selectedVendor, selectedParking, filters, fetchVendors, fetchParkingSpaces, fetchTransactions]);

  // Handle vendor row click - drill into parking spaces
  const handleVendorClick = (vendor: Vendor) => {
    setSelectedVendor(vendor);
    setFilters((prev) => ({ ...prev, search: '', page: 1 }));
    setDrillLevel('parkingSpaces');
  };

  // Handle parking space row click - drill into transactions
  const handleParkingClick = (parking: ParkingSpace) => {
    setSelectedParking(parking);
    setFilters((prev) => ({ ...prev, search: '', page: 1 }));
    setDrillLevel('transactions');
  };

  // Handle back button
  const handleBack = () => {
    if (drillLevel === 'transactions') {
      setSelectedParking(null);
      setDrillLevel('parkingSpaces');
    } else if (drillLevel === 'parkingSpaces') {
      setSelectedVendor(null);
      setDrillLevel('vendors');
    }
    setFilters((prev) => ({ ...prev, search: '', page: 1 }));
  };

  // Handle export
  const handleExport = async () => {
    setExporting(true);
    try {
      const pId = selectedParking?.parkingSpaceId || (selectedParking as any)?._id || (selectedParking as any)?.id;
      const vId = selectedVendor?.vendorId || (selectedVendor as any)?._id || (selectedVendor as any)?.id;
      const response = await api.get('/payouts/super-admin/reports/transactions/export', {
        params: {
          vendorId: vId && vId !== 'undefined' && vId !== 'null' ? vId : undefined,
          parkingSpaceId: pId && pId !== 'undefined' && pId !== 'null' ? pId : undefined,
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          bookingType: filters.bookingType,
          sortField: filters.sortField,
          sortOrder: filters.sortOrder,
        },
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `seller-vendor-report-${Date.now()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to export report');
    } finally {
      setExporting(false);
    }
  };

  // Handle Export Bank CSV (vendor name, account number, ifsccode, phone number, number of parking, payout amount)
  const handleExportBankCSV = async () => {
    setExportingBank(true);
    try {
      const response = await api.get('/payouts/super-admin/reports/vendors/export-bank-csv', {
        params: {
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          status: filters.status,
          paymentStatus: filters.paymentStatus,
          bookingType: filters.bookingType,
          vendorIds: selectedVendorIds.length > 0 ? selectedVendorIds.join(',') : undefined,
        },
        responseType: 'blob',
      });

      const timePeriodTag = filters.dateFrom && filters.dateTo
        ? `${filters.dateFrom}_to_${filters.dateTo}`
        : 'all-time';

      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `vendor-bank-details-${timePeriodTag}-${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export bank CSV failed via API, attempting client fallback:', error);
      try {
        const targetVendors = selectedVendorIds.length > 0
          ? vendors.filter((v) => selectedVendorIds.includes(v.vendorId))
          : vendors;

        const formatDateStr = (d?: string) => {
          if (!d) return '';
          const dt = new Date(d);
          return isNaN(dt.getTime()) ? String(d) : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        };

        const headers = ['Vendor Name', 'Account Number', 'IFSC Code', 'Phone Number', 'Payout Amount', 'Time Period'];
        const csvRows = targetVendors.map((v) => {
          let timePeriod = 'All Time';
          if (filters.dateFrom && filters.dateTo) {
            timePeriod = `${formatDateStr(filters.dateFrom)} to ${formatDateStr(filters.dateTo)}`;
          } else if (filters.dateFrom) {
            timePeriod = `${formatDateStr(filters.dateFrom)} to Present`;
          } else if (filters.dateTo) {
            timePeriod = `Up to ${formatDateStr(filters.dateTo)}`;
          } else if (v.firstBookingDate && v.lastBookingDate) {
            timePeriod = `${formatDateStr(v.firstBookingDate)} to ${formatDateStr(v.lastBookingDate)}`;
          } else {
            const schedule = v.payoutScheduleDays ? `Last ${v.payoutScheduleDays} Days` : 'All Time';
            timePeriod = `${schedule} (as of ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })})`;
          }

          return [
            `"${(v.vendorName || 'Unknown Vendor').replace(/"/g, '""')}"`,
            `"${String(v.bankDetails?.accountNumber || v.accountNumber || '').replace(/"/g, '""')}"`,
            `"${String(v.bankDetails?.ifscCode || v.ifscCode || '').replace(/"/g, '""')}"`,
            `"${String(v.vendorPhone || '').replace(/"/g, '""')}"`,
            (v.totalUnsettledBalance > 0 ? v.totalUnsettledBalance : (v.totalVendorNetEarning || 0)).toFixed(2),
            `"${timePeriod.replace(/"/g, '""')}"`,
          ];
        });

        const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\r\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const timePeriodTag = filters.dateFrom && filters.dateTo
          ? `${filters.dateFrom}_to_${filters.dateTo}`
          : 'all-time';
        link.setAttribute('download', `vendor-bank-details-${timePeriodTag}-${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        link.parentNode?.removeChild(link);
        window.URL.revokeObjectURL(url);
      } catch (fallbackErr) {
        alert('Failed to export bank CSV');
      }
    } finally {
      setExportingBank(false);
    }
  };

  // Downloads a settlement batch's Excel — same blob pattern as handleExport
  // above. Reused both right after a payout run and from the "Pending
  // Confirmation" panel for a manual re-download.
  const downloadSettlementExcel = async (batchId: string) => {
    const response = await api.get(`/payouts/super-admin/settlements/${batchId}/export`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `payout-settlement-${batchId}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const fetchProcessingBatches = useCallback(async () => {
    try {
      const { data } = await api.get('/payouts/super-admin/settlements', {
        params: { status: 'processing', limit: 100 },
      });
      setProcessingBatches(data.rows || []);
    } catch (error) {
      console.error('Failed to fetch processing batches:', error);
    }
  }, []);

  // No 'processing' status filter here — those already live in
  // processingBatches above; this is everything ELSE (paid + cancelled),
  // newest first, so a confirmed batch's Excel stays reachable forever.
  const fetchSettlementHistory = useCallback(async () => {
    try {
      const { data } = await api.get('/payouts/super-admin/settlements', {
        params: { limit: 100 },
      });
      setSettlementHistory((data.rows || []).filter((b: SettlementBatch) => b.status !== 'processing'));
    } catch (error) {
      console.error('Failed to fetch settlement history:', error);
    }
  }, []);

  const openPayoutModal = (scope: 'selected' | 'all') => {
    // Default the window to the selected vendor's own configured schedule
    // when exactly one is selected — for "Payout All" or a multi-select,
    // there's no single vendor's schedule to default to, so leave whatever
    // was last chosen.
    if (scope === 'selected' && selectedVendorIds.length === 1) {
      const v = vendors.find((x) => x.vendorId === selectedVendorIds[0]);
      if (v) setPayoutWindow(`${v.payoutScheduleDays}d`);
    }
    setPayoutModal({ open: true, scope });
    setPayoutPreview(null);
  };

  const fetchPayoutPreview = useCallback(async () => {
    setPayoutPreviewLoading(true);
    try {
      const params: Record<string, string> =
        payoutModal.scope === 'all'
          ? { all: 'true', window: payoutWindow }
          : { vendorIds: selectedVendorIds.join(','), window: payoutWindow };
      const { data } = await api.get('/payouts/super-admin/settlements/preview', { params });
      setPayoutPreview(data);
    } catch (error: any) {
      console.error('Payout preview failed:', error);
      alert(error?.response?.data?.message || 'Failed to preview payout');
      setPayoutModal({ open: false, scope: 'selected' });
    } finally {
      setPayoutPreviewLoading(false);
    }
  }, [payoutModal.scope, payoutWindow, selectedVendorIds]);

  // Re-fetch the preview whenever the modal opens or the window changes —
  // the cutoff/eligible set can shift (e.g. reopening the modal later).
  React.useEffect(() => {
    if (payoutModal.open) fetchPayoutPreview();
  }, [payoutModal.open, payoutWindow, fetchPayoutPreview]);

  const handleProcessPayout = async () => {
    setPayoutProcessing(true);
    try {
      const body =
        payoutModal.scope === 'all'
          ? { all: true, window: payoutWindow }
          : { vendorIds: selectedVendorIds, window: payoutWindow };
      const { data } = await api.post('/payouts/super-admin/settlements/process', body);
      await downloadSettlementExcel(data.batchId);
      alert(
        `Payout processed: ₹${data.totalAmount.toFixed(2)} across ${data.vendorCount} vendor(s), ${data.totalBookings} booking(s).\n\n` +
        `Status: Processing — confirm once the bank transfer is actually sent, from the "Pending Confirmation" panel below.`
      );
      setPayoutModal({ open: false, scope: 'selected' });
      setSelectedVendorIds([]);
      await Promise.all([fetchVendors(), fetchProcessingBatches()]);
    } catch (error: any) {
      console.error('Payout processing failed:', error);
      alert(error?.response?.data?.message || 'Failed to process payout');
    } finally {
      setPayoutProcessing(false);
    }
  };

  const handleConfirmBatch = async (batchId: string) => {
    if (!window.confirm(`Confirm that this batch's bank transfer has actually been sent?\n\nBatch: ${batchId}\n\nThis marks it as PAID and cannot be undone via cancel afterward.`)) return;
    try {
      await api.post(`/payouts/super-admin/settlements/${batchId}/confirm`);
      await Promise.all([fetchProcessingBatches(), fetchSettlementHistory()]);
      alert('Settlement confirmed as paid.');
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to confirm settlement');
    }
  };

  const handleCancelBatch = async (batchId: string) => {
    const reason = window.prompt(`Cancel this processing batch and release its bookings back to unsettled?\n\nBatch: ${batchId}\n\nOptional reason:`);
    if (reason === null) return;
    try {
      await api.post(`/payouts/super-admin/settlements/${batchId}/cancel`, { reason });
      await Promise.all([fetchVendors(), fetchProcessingBatches(), fetchSettlementHistory()]);
      alert('Settlement cancelled — bookings released back to unsettled.');
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to cancel settlement');
    }
  };

  const handleUpdateSchedule = async (vendorId: string, scheduleDays: number) => {
    // Optimistic — the table's own re-fetch on next page load will
    // reconcile if this somehow fails, but this keeps the dropdown
    // feeling instant.
    setVendors((prev) => prev.map((v) => (v.vendorId === vendorId ? { ...v, payoutScheduleDays: scheduleDays } : v)));
    try {
      await api.put(`/payouts/super-admin/vendors/${vendorId}/payout-schedule`, { scheduleDays });
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to update payout schedule');
      fetchVendors();
    }
  };

  // Load pending-confirmation batches, and the confirmed/cancelled history
  // behind them, once on mount.
  React.useEffect(() => {
    fetchProcessingBatches();
    fetchSettlementHistory();
  }, [fetchProcessingBatches, fetchSettlementHistory]);

  // Render vendor list (Level 1)
  const renderVendors = () => {
    const columns = [
      { header: 'Vendor Name', accessorKey: 'vendorName', sortable: true, align: 'left' as const },
      { header: 'Email', accessorKey: 'vendorEmail', sortable: false, align: 'left' as const },
      { header: '# Spaces', accessorKey: 'parkingSpaceCount', sortable: true, align: 'center' as const, width: 100 },
      {
        header: '# Bookings',
        accessorKey: 'bookingCount',
        sortable: true,
        align: 'center' as const,
        width: 110,
        cell: (item: Vendor) => (
          <div>
            <div className="font-semibold text-gray-800">{item.bookingCount}</div>
            {(item.cancelledCount || 0) > 0 && (
              <div className="text-[10px] text-rose-500 font-medium">({item.cancelledCount} cancelled)</div>
            )}
          </div>
        )
      },
      {
        header: 'Total Collected ₹',
        accessorKey: 'totalCustomerPaid',
        sortable: true,
        align: 'right' as const,
        width: 150,
        cell: (item: Vendor) => `₹${(item.totalCustomerPaid || 0).toFixed(2)}`
      },
      {
        header: 'Net Collected ₹',
        accessorKey: 'totalNetCustomerPaid',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: Vendor) => `₹${(item.totalNetCustomerPaid ?? item.totalCustomerPaid ?? 0).toFixed(2)}`
      },
      {
        header: 'Commission ₹',
        accessorKey: 'totalCommission',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: Vendor) => `₹${(item.totalCommission || 0).toFixed(2)}`
      },
      {
        header: 'Refunded ₹',
        accessorKey: 'totalRefundAmount',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: Vendor) => (item.totalRefundAmount || 0) > 0
          ? <span className="text-rose-600 font-semibold">−₹{item.totalRefundAmount.toFixed(2)}</span>
          : '-'
      },
      {
        header: 'Platform Earning ₹',
        accessorKey: 'totalPlatformEarning',
        sortable: true,
        align: 'right' as const,
        width: 150,
        cell: (item: Vendor) => <span className="text-blue-700 font-semibold">₹{(item.totalPlatformEarning || 0).toFixed(2)}</span>
      },
      {
        header: 'Vendor Earning ₹',
        accessorKey: 'totalVendorNetEarning',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: Vendor) => `₹${(item.totalVendorNetEarning || 0).toFixed(2)}`
      },
      {
        // The actionable number — what Payout Settlement would actually
        // pay this vendor right now, distinct from the all-time "Vendor
        // Earning ₹" column above.
        header: 'Unsettled ₹',
        accessorKey: 'totalUnsettledBalance',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: Vendor) => (item.totalUnsettledBalance || 0) > 0
          ? <span className="text-amber-700 font-bold">₹{item.totalUnsettledBalance.toFixed(2)}</span>
          : <span className="text-gray-400">₹0.00</span>
      },
      {
        header: 'Payout Schedule',
        accessorKey: 'payoutScheduleDays',
        sortable: false,
        align: 'center' as const,
        width: 130,
        cell: (item: Vendor) => (
          <select
            value={item.payoutScheduleDays}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => handleUpdateSchedule(item.vendorId, Number(e.target.value))}
            className="text-xs border rounded-lg px-2 py-1 bg-white"
            title="How many days this vendor's payout modal defaults to — purely a default, shown to them as 'balance clears every N days'"
          >
            <option value={3}>Every 3 days</option>
            <option value={4}>Every 4 days</option>
            <option value={7}>Every 7 days (weekly)</option>
            <option value={14}>Every 14 days</option>
            <option value={30}>Every 30 days (monthly)</option>
          </select>
        )
      },
    ];

    return (
      <div className="space-y-2">
        {/* Collapsible Dropdown for KPI Cards */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setShowKpis((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-50/80 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-purple-50 text-purple-600 group-hover:bg-purple-100 transition-colors">
                <ChartArea className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-gray-900 group-hover:text-purple-700 transition-colors">
                Seller & Vendor Reports
              </span>
              <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                7 Metrics
              </span>
              {!showKpis && (
                <span className="text-[11px] text-gray-400 font-medium hidden md:inline">
                  Gross: {formatCurrency(grandTotals.totalCustomerPaid)} • Revenue: {formatCurrency(grandTotals.totalPlatformEarning)} • Unsettled: {formatCurrency(grandTotals.totalUnsettledBalance)}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center text-purple-700 bg-purple-50 group-hover:bg-purple-100 border border-purple-200/60 p-1.5 rounded-xl transition-all shrink-0">
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showKpis ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {showKpis && (
            <div className="p-4 pt-1 border-t border-gray-100 bg-gray-50/30">
              <KPIGrid cols={7}>
                <StatsCard
                  title="Gross User Paid"
                  value={formatCurrency(grandTotals.totalCustomerPaid)}
                  subValue={`${grandTotals.paidBookingCount ?? grandTotals.bookingCount ?? 0} paid booking(s)`}
                  icon={<CircleDollarSign className="w-4 h-4" />}
                  color="emerald"
                />
                <StatsCard
                  title="Cancelled Bookings"
                  value={grandTotals.cancelledCount || 0}
                  subValue={`${formatCurrency(grandTotals.totalCancelledAmount || 0)} uncollected`}
                  icon={<FaBan className="w-3.5 h-3.5 text-rose-500" />}
                  color="red"
                />
                <StatsCard
                  title="Total Refunded"
                  value={formatCurrency(grandTotals.totalRefundAmount || 0)}
                  subValue="Returned back to buyers"
                  icon={<Undo2 className="w-4 h-4" />}
                  color="red"
                />
                <StatsCard
                  title="Platform Commission"
                  value={formatCurrency(grandTotals.totalCommission)}
                  subValue="Base commission fee"
                  icon={<ChartNoAxesCombined className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Our Revenue"
                  value={formatCurrency(grandTotals.totalPlatformEarning)}
                  subValue="Commission + fees + GST, net refunds"
                  icon={<HandCoins className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Vendor Net Earning"
                  value={formatCurrency(grandTotals.totalVendorNetEarning)}
                  subValue="Total earned (settled + unsettled)"
                  icon={<HeartHandshake className="w-4 h-4" />}
                  color="indigo"
                />
                <StatsCard
                  title="Unsettled Balance"
                  value={formatCurrency(grandTotals.totalUnsettledBalance)}
                  subValue="Payable now via Payout Settlement"
                  icon={<RotateCwFadingClock className="w-4 h-4" />}
                  color="amber"
                />
              </KPIGrid>
            </div>
          )}
        </div>

        {processingBatches.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
            <div className="text-sm font-bold text-amber-800 mb-2 flex items-center gap-1.5">
              <RotateCwFadingClock className="w-4 h-4 shrink-0" />
              <span>
                Pending Confirmation — {processingBatches.length} batch{processingBatches.length === 1 ? '' : 'es'}
                {' '}(money committed, not yet confirmed sent)
              </span>
            </div>
            <div className="space-y-1.5">
              {processingBatches.map((b) => (
                <div key={b._id} className="flex items-center justify-between text-xs bg-white rounded-lg px-3 py-2 border border-amber-100">
                  <div>
                    <span className="font-semibold text-gray-800">{b.seller?.name || 'Unknown Vendor'}</span>
                    {' — '}₹{b.amount.toFixed(2)} · {b.bookingCount} booking(s)
                    <span className="text-gray-400 ml-2">batch: {b.batchId}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => downloadSettlementExcel(b.batchId)}
                      className="px-2.5 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50"
                    >
                      Download
                    </button>
                    <button
                      onClick={() => handleConfirmBatch(b.batchId)}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 font-semibold"
                    >
                      Confirm Sent
                    </button>
                    <button
                      onClick={() => handleCancelBatch(b.batchId)}
                      className="px-2.5 py-1 rounded border border-rose-300 text-rose-600 hover:bg-rose-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {settlementHistory.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs p-5 sm:p-6 space-y-4">
            {/* Top Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[#0B624A] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Wallet className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900 tracking-tight">Settlement History</h3>
                  <p className="text-xs text-gray-500 font-medium mt-0.5">View and download all your settlement batches</p>
                </div>
              </div>

              {/* Collapse/Expand Toggle */}
              <button
                type="button"
                onClick={() => setSettlementHistoryOpen((prev) => !prev)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer"
                title={settlementHistoryOpen ? 'Collapse Settlement History' : 'Expand Settlement History'}
              >
                <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${settlementHistoryOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {settlementHistoryOpen && (
              <>
                {/* Search Bar */}
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={settlementSearch}
                    onChange={(e) => setSettlementSearch(e.target.value)}
                    placeholder="Search by vendor name or batch ID..."
                    className="w-full text-xs pl-10 pr-8 py-2.5 bg-white border border-gray-200 rounded-xl text-gray-800 placeholder-gray-400 font-medium focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all shadow-2xs"
                  />
                  {settlementSearch && (
                    <button
                      type="button"
                      onClick={() => setSettlementSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600 rounded-full cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* 3 Filters Row matching user photo */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* 1. Buyer / Customer Scope (Vendor / Seller Scope for page functionality) */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-red-600" />
                      <span>Vendor / Seller Scope</span>
                    </label>
                    <div className="relative">
                      <select
                        value={settlementVendorScope}
                        onChange={(e) => setSettlementVendorScope(e.target.value)}
                        className="w-full text-xs px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-800 font-medium focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all appearance-none cursor-pointer pr-8 shadow-2xs"
                      >
                        <option value="">All Vendors...</option>
                        {settlementVendorOptions.map((vName) => (
                          <option key={vName} value={vName}>
                            {vName}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  {/* 2. Start Date */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-red-600" />
                      <span>Start Date</span>
                    </label>
                    <input
                      type="date"
                      value={settlementStartDate}
                      onChange={(e) => setSettlementStartDate(e.target.value)}
                      className="w-full text-xs px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-800 font-medium focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all shadow-2xs"
                    />
                  </div>

                  {/* 3. End Date */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-red-600" />
                      <span>End Date</span>
                    </label>
                    <input
                      type="date"
                      value={settlementEndDate}
                      onChange={(e) => setSettlementEndDate(e.target.value)}
                      className="w-full text-xs px-3 py-2 bg-white border border-gray-200 rounded-xl text-gray-800 font-medium focus:outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all shadow-2xs"
                    />
                  </div>
                </div>

                {/* Filter Summary & Bulk Download Action Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <div className="text-xs text-gray-500 font-medium">
                    Showing <strong className="text-gray-800">{filteredSettlementHistory.length}</strong> of{' '}
                    <strong className="text-gray-800">{settlementHistory.length}</strong> settlement batches
                  </div>
                  <div className="flex items-center gap-2">
                    {hasSettlementFilters && (
                      <button
                        type="button"
                        onClick={clearSettlementFilters}
                        className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer"
                        title="Reset settlement filters"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reset Filters</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={downloadAllFilteredSettlements}
                      disabled={filteredSettlementHistory.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Download filtered settlement records"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>Download Filtered Records ({filteredSettlementHistory.length})</span>
                    </button>
                  </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-gray-100/75 text-gray-800 font-bold text-xs">
                        <th className="py-2.5 px-4 rounded-l-xl font-bold">Vendor</th>
                        <th className="py-2.5 px-4 font-bold">Amount</th>
                        <th className="py-2.5 px-4 text-center font-bold">Status</th>
                        <th className="py-2.5 px-4 font-bold">Settlement Date</th>
                        <th className="py-2.5 px-4 rounded-r-xl font-bold">Batch ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
                      {filteredSettlementHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-gray-400 text-xs">
                            No settlement batches match your search or filter.
                          </td>
                        </tr>
                      ) : (
                        filteredSettlementHistory.map((b) => (
                          <tr key={b._id} className="hover:bg-gray-50/70 transition-colors">
                            {/* Vendor */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                    b.status === 'cancelled'
                                      ? 'bg-orange-100 text-orange-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {(b.seller?.name || 'U').charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-bold text-gray-900 truncate">
                                    {b.seller?.name || 'Unknown Vendor'}
                                  </div>
                                  <div className="text-[11px] text-gray-500 font-medium flex items-center gap-1 mt-0.5">
                                    <Users className="w-3 h-3 text-gray-400 shrink-0" />
                                    <span>₹{b.amount.toFixed(2)} • {b.bookingCount} booking(s)</span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Amount */}
                            <td className="py-3 px-4 font-bold text-emerald-700 text-sm sm:text-base whitespace-nowrap">
                              ₹{b.amount.toFixed(2)}
                            </td>

                            {/* Status */}
                            <td className="py-3 px-4 text-center whitespace-nowrap">
                              {b.status === 'paid' ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 fill-emerald-100" />
                                  <span>PAID</span>
                                </span>
                              ) : b.status === 'cancelled' ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-orange-50 text-orange-700 border border-orange-200/60 shadow-2xs">
                                  <Clock className="w-3.5 h-3.5 text-orange-600" />
                                  <span>CANCELLED</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200 shadow-2xs">
                                  <span>{String(b.status).toUpperCase()}</span>
                                </span>
                              )}
                            </td>

                            {/* Settlement Date */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 text-xs text-gray-700 font-medium">
                                <Calendar className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                <span>{formatSettlementDate(b.createdAt)}</span>
                              </div>
                            </td>

                            {/* Batch ID */}
                            <td className="py-3 px-4 font-mono text-xs text-gray-500 whitespace-nowrap select-all">
                              {b.batchId}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* Merged Filter Toolbar & Data Table Box */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden">
          {renderFilterToolbar(
            "Search vendors by name, email, or phone...",
            <div className="flex items-center gap-2">
              <button
                disabled={selectedVendorIds.length === 0}
                onClick={() => openPayoutModal('selected')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                 Payout Selected ({selectedVendorIds.length})
              </button>
              <button
                onClick={() => openPayoutModal('all')}
                className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                 Payout All Vendors
              </button>
              <button
                onClick={handleExport}
                disabled={exporting}
                className="px-3 py-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                <FaDownload className="text-xs" />
                <span>{exporting ? 'Exporting...' : 'Export'}</span>
              </button>
              <button
                onClick={handleExportBankCSV}
                disabled={exportingBank}
                className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                title="Download vendor bank details CSV for payout processing"
              >
                <FaDownload className="text-xs" />
                <span>{exportingBank ? 'Exporting Bank...' : 'Export Bank CSV'}</span>
              </button>
            </div>
          )}

          <DataTable
            borderless
            columns={columns}
            data={vendors}
            isLoading={loading}
            currentPage={filters.page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={filters.limit}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
            onPageSizeChange={(limit) => setFilters((prev) => ({ ...prev, limit, page: 1 }))}
            onRowClick={handleVendorClick}
            selectedIds={selectedVendorIds}
            onSelectionChange={setSelectedVendorIds}
            idAccessor={(item: Vendor) => item.vendorId}
            sortField={filters.sortField}
            sortOrder={filters.sortOrder}
            onSortChange={(field, order) => setFilters((prev) => ({ ...prev, sortField: field || 'totalCustomerPaid', sortOrder: order, page: 1 }))}
            footerLabel={`Grand Total — all ${totalCount} filtered vendor${totalCount === 1 ? '' : 's'}`}
            footerCell={(col) => {
              switch (col.header) {
                case 'Total Collected ₹':
                  return `₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`;
                case 'Net Collected ₹':
                  return `₹${(grandTotals.totalNetCustomerPaid || 0).toFixed(2)}`;
                case 'Commission ₹':
                  return `₹${(grandTotals.totalCommission || 0).toFixed(2)}`;
                case 'Refunded ₹':
                  return (grandTotals.totalRefundAmount || 0) > 0
                    ? <span className="text-rose-600">−₹{grandTotals.totalRefundAmount!.toFixed(2)}</span>
                    : '-';
                case 'Platform Earning ₹':
                  return <span className="text-blue-700">₹{(grandTotals.totalPlatformEarning || 0).toFixed(2)}</span>;
                case 'Vendor Earning ₹':
                  return `₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`;
                case 'Unsettled ₹':
                  return <span className="text-amber-700 font-bold">₹{(grandTotals.totalUnsettledBalance || 0).toFixed(2)}</span>;
                default:
                  return null;
              }
            }}
          />
        </div>

        {payoutModal.open && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  💸 Payout {payoutModal.scope === 'all' ? 'All Vendors' : `${selectedVendorIds.length} Selected Vendor${selectedVendorIds.length === 1 ? '' : 's'}`}
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  Settles every eligible booking's Vendor Earning. Nothing else — no commission, fees, or GST shown to vendors.
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-600 uppercase">Include bookings from</label>
                <select
                  value={payoutWindow}
                  onChange={(e) => setPayoutWindow(e.target.value)}
                  className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="3d">Last 3 days</option>
                  <option value="4d">Last 4 days</option>
                  <option value="7d">Last 7 days (weekly)</option>
                  <option value="14d">Last 14 days</option>
                  <option value="all">Everything outstanding</option>
                  {/* Covers a vendor's own configured schedule (any 1-30
                      days, set per vendor) when it isn't one of the presets
                      above — keeps the dropdown showing the actual value
                      instead of silently falling back to blank. */}
                  {!['3d', '4d', '7d', '14d', 'all'].includes(payoutWindow) && (
                    <option value={payoutWindow}>{payoutWindow.replace(/^(\d+)d$/, 'Last $1 days')}</option>
                  )}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  A booking older than this window isn't included in this run — it's still sitting there
                  unsettled and a wider window (or "Everything outstanding") picks it up later. The Settlement
                  Hold Period (Payment Ops → Withdrawal Rules) controls how soon after checkout a booking
                  becomes eligible at all, regardless of window.
                </p>
              </div>

              {/* Internal Cooldown Timer Card & Policy Status */}
              {payoutPreview && (
                <div className="space-y-2">
                  {payoutPreview.cooldown?.isCooldownActive ? (
                    <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-300 rounded-2xl p-4 shadow-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-amber-500 text-white rounded-xl shadow-xs mt-0.5 animate-pulse shrink-0">
                            <Clock className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black uppercase tracking-wider text-amber-900">
                                Internal Cooldown Timer Active
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 border border-amber-300">
                                {payoutPreview.cooldown.holdHours}h Settlement Hold
                              </span>
                            </div>
                            <p className="text-xs text-amber-800 font-medium mt-1">
                              <strong>{payoutPreview.cooldown.onHoldCount} booking{payoutPreview.cooldown.onHoldCount > 1 ? 's' : ''}</strong> (₹{payoutPreview.cooldown.onHoldAmount.toFixed(2)}) currently cooling down under the platform settlement hold period.
                            </p>
                          </div>
                        </div>

                        {payoutPreview.cooldown.earliestUnlockAt && (
                          <div className="text-right bg-white/90 border border-amber-200 rounded-xl px-3 py-1.5 shadow-2xs shrink-0">
                            <span className="text-[10px] font-bold uppercase text-amber-600 block">
                              Time Remaining
                            </span>
                            <div className="text-sm font-black font-mono text-amber-900 tracking-tight">
                              <CountdownDisplay
                                targetTime={payoutPreview.cooldown.earliestUnlockAt}
                                serverTime={payoutPreview.serverTime}
                                onExpire={fetchPayoutPreview}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {payoutPreview.cooldown.earliestUnlockAt && (
                        <div className="mt-2.5 pt-2 border-t border-amber-200/80 flex items-center justify-between text-[11px] text-amber-700 flex-wrap gap-1">
                          <span>
                            Next unlock: <strong>{new Date(payoutPreview.cooldown.earliestUnlockAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</strong>
                          </span>
                          <span className="text-amber-600 italic text-[10px]">
                            Auto-eligible once timer reaches zero
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs text-slate-600">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 font-bold">⏱️ Cooldown Policy:</span>
                        <span>
                          {(payoutPreview.holdHours || payoutPreview.cooldown?.holdHours || 0) > 0
                            ? `${payoutPreview.holdHours || payoutPreview.cooldown?.holdHours}h Settlement Hold Period (0 bookings currently cooling down)`
                            : '0h (Instant Settlement — No Cooldown)'}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 font-mono">
                        Cutoff: {new Date(payoutPreview.cutoff).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 min-h-[100px]">
                {payoutPreviewLoading ? (
                  <div className="text-sm text-gray-400 text-center py-4">Loading preview…</div>
                ) : payoutPreview ? (
                  payoutPreview.vendorCount === 0 ? (
                    <div className="py-3 text-center space-y-2.5">
                      <div className="text-sm font-semibold text-gray-700">
                        No eligible unsettled bookings in this window.
                      </div>

                      {payoutPreview.cooldown?.isCooldownActive ? (
                        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 max-w-md mx-auto text-left space-y-1">
                          <div className="flex items-center gap-1.5 font-bold text-amber-900">
                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                            <span>Earnings are Cooling Down:</span>
                          </div>
                          <p className="text-amber-700">
                            <strong>{payoutPreview.cooldown.onHoldCount} booking(s)</strong> totaling <strong>₹{payoutPreview.cooldown.onHoldAmount.toFixed(2)}</strong> are waiting for the {payoutPreview.cooldown.holdHours}h settlement hold cooldown to finish.
                          </p>
                          {payoutPreview.cooldown.earliestUnlockAt && (
                            <p className="text-[11px] text-amber-600 font-mono pt-1">
                              Cooldown Timer: <CountdownDisplay targetTime={payoutPreview.cooldown.earliestUnlockAt} serverTime={payoutPreview.serverTime} onExpire={fetchPayoutPreview} />
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500">
                          All completed bookings for this selection have either already been settled or no bookings match the selected date window.
                        </p>
                      )}

                      {/* Shortcut if older bookings exist outside current window */}
                      {(payoutPreview.outsideWindow?.count || 0) > 0 && payoutWindow !== 'all' && (
                        <div className="text-xs text-purple-700 bg-purple-50 border border-purple-200 rounded-xl p-2.5 flex items-center justify-between text-left">
                          <span>
                            <strong>{payoutPreview.outsideWindow?.count}</strong> older booking(s) (₹{payoutPreview.outsideWindow?.amount.toFixed(2)}) exist outside the "{payoutWindow}" window.
                          </span>
                          <button
                            type="button"
                            onClick={() => setPayoutWindow('all')}
                            className="font-bold underline hover:text-purple-900 ml-2 whitespace-nowrap text-xs cursor-pointer"
                          >
                            Include All
                          </button>
                        </div>
                      )}

                      {/* Notice if in-progress / active bookings exist */}
                      {(payoutPreview.activePaid?.count || 0) > 0 && (
                        <div className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200 rounded-xl p-2.5 text-left">
                          ℹ️ <strong>{payoutPreview.activePaid?.count}</strong> active/in-progress paid booking(s) (₹{payoutPreview.activePaid?.amount.toFixed(2)}) will enter the {payoutPreview.cooldown?.holdHours || 0}h cooldown timer upon vehicle checkout.
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Vendors</span>
                        <span className="font-semibold">{payoutPreview.vendorCount}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Bookings</span>
                        <span className="font-semibold">{payoutPreview.totalBookings}</span>
                      </div>
                      <div className="flex justify-between text-base pt-2 border-t border-gray-200">
                        <span className="font-bold text-gray-800">Total Payout</span>
                        <span className="font-bold text-emerald-700">₹{payoutPreview.grandTotal.toFixed(2)}</span>
                      </div>
                      <div className="text-[11px] text-gray-400 pt-1 flex justify-between items-center">
                        <span>Cutoff: {new Date(payoutPreview.cutoff).toLocaleString('en-IN')} (IST)</span>
                        {payoutPreview.cooldown?.isCooldownActive && (
                          <span className="text-amber-600 font-semibold">
                            (+₹{payoutPreview.cooldown.onHoldAmount.toFixed(2)} cooling down)
                          </span>
                        )}
                      </div>
                      {payoutPreview.vendorCount > 1 && (
                        <div className="max-h-32 overflow-y-auto mt-2 border-t border-gray-200 pt-2 space-y-1">
                          {payoutPreview.rows.map((r) => (
                            <div key={r.vendorId} className="flex justify-between text-xs">
                              <span className="text-gray-600 truncate">{r.vendorName}</span>
                              <span className="font-medium">₹{r.payableAmount.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                ) : null}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setPayoutModal({ open: false, scope: 'selected' })}
                  disabled={payoutProcessing}
                  className="px-4 py-2 rounded-xl border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleProcessPayout}
                  disabled={payoutProcessing || payoutPreviewLoading || !payoutPreview || payoutPreview.vendorCount === 0}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-sm font-semibold transition-colors"
                >
                  {payoutProcessing ? 'Processing…' : `Process Payout${payoutPreview ? ` (₹${payoutPreview.grandTotal.toFixed(2)})` : ''}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // Render parking spaces (Level 2)
  const renderParkingSpaces = () => {
    const columns = [
      {
        header: 'Parking Space',
        accessorKey: 'parkingTitle',
        sortable: true,
        align: 'left' as const,
        cell: (item: ParkingSpace) => (
          <span
            onClick={(e) => {
              e.stopPropagation();
              handleParkingClick(item);
            }}
            className="font-semibold text-purple-700 hover:text-purple-900 hover:underline cursor-pointer"
            title="View transactions for this parking space"
          >
            {item.parkingTitle}
          </span>
        )
      },
      {
        header: 'Address',
        accessorKey: 'address',
        sortable: false,
        align: 'left' as const,
        cell: (item: ParkingSpace) => {
          const addr = item.address;
          if (!addr) return '-';
          return `${addr.street || ''} ${addr.city || ''} ${addr.state || ''}`.trim() || '-';
        }
      },
      {
        header: '# Bookings',
        accessorKey: 'bookingCount',
        sortable: true,
        align: 'center' as const,
        width: 110,
        cell: (item: ParkingSpace) => (
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleParkingClick(item);
            }}
            className="cursor-pointer group"
            title="View transactions for this parking space"
          >
            <div className="font-bold text-purple-700 group-hover:underline">{item.bookingCount}</div>
            {(item.cancelledCount || 0) > 0 && (
              <div className="text-[10px] text-rose-500 font-medium">({item.cancelledCount} cancelled)</div>
            )}
          </div>
        )
      },
      {
        header: 'Total Collected ₹',
        accessorKey: 'totalCustomerPaid',
        sortable: true,
        align: 'right' as const,
        width: 150,
        cell: (item: ParkingSpace) => `₹${(item.totalCustomerPaid || 0).toFixed(2)}`
      },
      {
        header: 'Net Collected ₹',
        accessorKey: 'totalNetCustomerPaid',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: ParkingSpace) => `₹${(item.totalNetCustomerPaid ?? item.totalCustomerPaid ?? 0).toFixed(2)}`
      },
      {
        header: 'Commission ₹',
        accessorKey: 'totalCommission',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: ParkingSpace) => `₹${(item.totalCommission || 0).toFixed(2)}`
      },
      {
        header: 'Refunded ₹',
        accessorKey: 'totalRefundAmount',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: ParkingSpace) => (item.totalRefundAmount || 0) > 0
          ? <span className="text-rose-600 font-semibold">−₹{item.totalRefundAmount.toFixed(2)}</span>
          : '-'
      },
      {
        header: 'Platform Earning ₹',
        accessorKey: 'totalPlatformEarning',
        sortable: true,
        align: 'right' as const,
        width: 150,
        cell: (item: ParkingSpace) => <span className="text-blue-700 font-semibold">₹{(item.totalPlatformEarning || 0).toFixed(2)}</span>
      },
      {
        header: 'Vendor Earning ₹',
        accessorKey: 'totalVendorNetEarning',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: ParkingSpace) => `₹${(item.totalVendorNetEarning || 0).toFixed(2)}`
      },
    ];

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 mb-4">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 border rounded hover:bg-gray-50"
          >
            <FaArrowLeft className="text-xs" />
            Back to Vendors
          </button>
          <h3 className="text-lg font-semibold text-gray-900">{selectedVendor?.vendorName}</h3>
        </div>

        {/* Collapsible Dropdown for KPI Cards */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setShowKpis((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-50/80 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-purple-50 text-purple-600 group-hover:bg-purple-100 transition-colors">
                <ChartArea className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-gray-900 group-hover:text-purple-700 transition-colors">
                Seller & Vendor Reports — {selectedVendor?.vendorName}
              </span>
              <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                7 Metrics
              </span>
              {!showKpis && (
                <span className="text-[11px] text-gray-400 font-medium hidden md:inline">
                  Gross: {formatCurrency(grandTotals.totalCustomerPaid)} • Revenue: {formatCurrency(grandTotals.totalPlatformEarning)} • Spaces: {grandTotals.parkingCount ?? parkingSpaces.length}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center text-purple-700 bg-purple-50 group-hover:bg-purple-100 border border-purple-200/60 p-1.5 rounded-xl transition-all shrink-0">
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showKpis ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {showKpis && (
            <div className="p-4 pt-1 border-t border-gray-100 bg-gray-50/30">
              <KPIGrid cols={7}>
                <StatsCard
                  title="Gross User Paid"
                  value={formatCurrency(grandTotals.totalCustomerPaid)}
                  subValue={`${grandTotals.paidBookingCount ?? grandTotals.bookingCount ?? 0} paid booking(s)`}
                  icon={<CircleDollarSign className="w-4 h-4" />}
                  color="emerald"
                />
                <StatsCard
                  title="Cancelled Bookings"
                  value={grandTotals.cancelledCount || 0}
                  subValue={`${formatCurrency(grandTotals.totalCancelledAmount || 0)} uncollected`}
                  icon={<FaBan className="w-3.5 h-3.5 text-rose-500" />}
                  color="red"
                />
                <StatsCard
                  title="Total Refunded"
                  value={formatCurrency(grandTotals.totalRefundAmount || 0)}
                  subValue="Returned back to buyers"
                  icon={<Undo2 className="w-4 h-4" />}
                  color="red"
                />
                <StatsCard
                  title="Platform Commission"
                  value={formatCurrency(grandTotals.totalCommission)}
                  subValue="Base commission fee"
                  icon={<ChartNoAxesCombined className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Our Revenue"
                  value={formatCurrency(grandTotals.totalPlatformEarning)}
                  subValue="Commission + fees + GST, net refunds"
                  icon={<HandCoins className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Vendor Net Earning"
                  value={formatCurrency(grandTotals.totalVendorNetEarning)}
                  subValue="Space net earning"
                  icon={<HeartHandshake className="w-4 h-4" />}
                  color="indigo"
                />
                <StatsCard
                  title="Total Spaces"
                  value={grandTotals.parkingCount ?? parkingSpaces.length}
                  subValue={`for ${selectedVendor?.vendorName || 'selected vendor'}`}
                  icon={<Building className="w-4 h-4" />}
                  color="purple"
                />
              </KPIGrid>
            </div>
          )}
        </div>

        {/* Merged Filter Toolbar & Data Table Box */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden">
          {renderFilterToolbar("Search parking space by title, street...")}

          <DataTable
            borderless
            columns={columns}
            data={parkingSpaces}
            isLoading={loading}
            currentPage={filters.page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={filters.limit}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
            onPageSizeChange={(limit) => setFilters((prev) => ({ ...prev, limit, page: 1 }))}
            onRowClick={handleParkingClick}
            sortField={filters.sortField}
            sortOrder={filters.sortOrder}
            onSortChange={(field, order) => setFilters((prev) => ({ ...prev, sortField: field || 'totalCustomerPaid', sortOrder: order, page: 1 }))}
            footerLabel={`Grand Total — all ${totalCount} filtered space${totalCount === 1 ? '' : 's'}`}
            footerCell={(col) => {
              switch (col.header) {
                case 'Total Collected ₹':
                  return `₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`;
                case 'Net Collected ₹':
                  return `₹${(grandTotals.totalNetCustomerPaid || 0).toFixed(2)}`;
                case 'Commission ₹':
                  return `₹${(grandTotals.totalCommission || 0).toFixed(2)}`;
                case 'Refunded ₹':
                  return (grandTotals.totalRefundAmount || 0) > 0
                    ? <span className="text-rose-600">−₹{grandTotals.totalRefundAmount!.toFixed(2)}</span>
                    : '-';
                case 'Platform Earning ₹':
                  return <span className="text-blue-700">₹{(grandTotals.totalPlatformEarning || 0).toFixed(2)}</span>;
                case 'Vendor Earning ₹':
                  return `₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`;
                default:
                  return null;
              }
            }}
          />
        </div>
      </div>
    );
  };

  // Render transactions (Level 3)
  const renderTransactions = () => {
    const formatCurrency = (value: any) => {
      const num = typeof value === 'string' ? parseFloat(value) : (value || 0);
      return `₹${num.toFixed(2)}`;
    };

    const columns = [
      {
        header: 'Date & Time',
        accessorKey: 'createdAt',
        sortable: true,
        align: 'left' as const,
        width: 200,
        cell: (item: Transaction) => {
          if (!item.createdAt) {
            console.warn('Missing createdAt for item:', item._id);
            return '-';
          }
          try {
            // Handle both string and Date objects
            let date: Date;
            if (typeof item.createdAt === 'string') {
              date = new Date(item.createdAt);
            } else if ((item.createdAt as unknown) instanceof Date) {
              date = item.createdAt as Date;
            } else {
              console.warn('Unknown createdAt type:', typeof item.createdAt, item.createdAt);
              return '-';
            }

            if (isNaN(date.getTime())) {
              console.warn('Invalid date:', item.createdAt);
              return '-';
            }

            return date.toLocaleString('en-IN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true
            });
          } catch (e) {
            console.error('Date formatting error:', e, item.createdAt);
            return '-';
          }
        }
      },
      {
        header: 'Booking ID',
        accessorKey: 'bookingId',
        sortable: false,
        align: 'left' as const,
        width: 120,
        cell: (item: Transaction) => (item.bookingId || '').toString().slice(-8).toUpperCase(),
      },
      {
        header: 'Type',
        accessorKey: 'bookingType',
        sortable: false,
        align: 'center' as const,
        width: 90,
        cell: (item: Transaction) => {
          const isOnline = item.bookingType === 'buyer';
          const isFastag = item.bookingType === 'fastag';
          return (
            <span className={`px-2 py-1 rounded text-xs font-medium ${isOnline
              ? 'bg-blue-100 text-blue-800'
              : isFastag
                ? 'bg-green-100 text-green-800'
                : 'bg-gray-100 text-gray-800'
              }`}>
              {isOnline ? '🌐 Online' : isFastag ? '🚗 FASTag' : '🚶 Walk-in'}
            </span>
          );
        }
      },
      {
        header: 'Customer',
        accessorKey: 'customerName',
        sortable: false,
        align: 'left' as const,
        width: 180,
        cell: (item: Transaction) => (
          <div className="flex flex-col">
            <span className="font-medium">{item.customerName}</span>
            {item.customerEmail && <span className="text-xs text-gray-500">{item.customerEmail}</span>}
            {item.contactNumber && <span className="text-xs text-gray-500">{item.contactNumber}</span>}
          </div>
        )
      },
      { header: 'Vehicle', accessorKey: 'vehicleNumber', sortable: false, align: 'left' as const, width: 130 },
      {
        header: 'Status',
        accessorKey: 'status',
        sortable: true,
        align: 'center' as const,
        width: 100,
        cell: (item: Transaction) => <StatusBadge status={item.status} />,
      },
      {
        header: 'Payment Status',
        accessorKey: 'paymentStatus',
        sortable: true,
        align: 'center' as const,
        width: 120,
        cell: (item: Transaction) => <StatusBadge status={item.paymentStatus} />,
      },
      {
        header: 'Total Paid ₹',
        accessorKey: 'customerPaid',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: Transaction) => formatCurrency(item.customerPaid)
      },
      {
        header: 'Net Collected ₹',
        accessorKey: 'netCustomerPaid',
        sortable: true,
        align: 'right' as const,
        width: 130,
        cell: (item: Transaction) => formatCurrency(item.netCustomerPaid ?? item.customerPaid)
      },
      {
        header: 'Parking Price ₹',
        accessorKey: 'parkingRevenue',
        sortable: true,
        align: 'right' as const,
        width: 130,
        cell: (item: Transaction) => formatCurrency(item.parkingRevenue)
      },
      {
        header: 'Commission ₹',
        accessorKey: 'platformCommission',
        sortable: true,
        align: 'right' as const,
        width: 120,
        cell: (item: Transaction) => (item.platformCommission || 0) > 0
          ? <span className="text-emerald-700 font-medium">{formatCurrency(item.platformCommission)}</span>
          : <span className="text-gray-400">{formatCurrency(0)}</span>
      },
      {
        header: 'Convenience Fee ₹',
        accessorKey: 'convenienceFee',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: Transaction) => formatCurrency(item.convenienceFee)
      },
      {
        header: 'Handling Fee ₹',
        accessorKey: 'handlingFee',
        sortable: true,
        align: 'right' as const,
        width: 130,
        cell: (item: Transaction) => formatCurrency(item.handlingFee)
      },
      {
        header: 'GST (Total) ₹',
        accessorKey: 'gstOnPlatformFees',
        sortable: true,
        align: 'right' as const,
        width: 130,
        cell: (item: Transaction) => {
          const totalGST = (item.gstOnPlatformFees || 0) + (item.gstOnParkingRevenue || 0) + (item.gstOnCommission || 0);
          return formatCurrency(totalGST);
        }
      },
      {
        header: 'GST on Platform ₹',
        accessorKey: 'gstOnPlatformFees',
        sortable: true,
        align: 'right' as const,
        hidden: true,
        width: 140,
        cell: (item: Transaction) => formatCurrency(item.gstOnPlatformFees)
      },
      {
        header: 'GST on Parking ₹',
        accessorKey: 'gstOnParkingRevenue',
        sortable: false,
        align: 'right' as const,
        hidden: true,
        width: 140,
        cell: (item: Transaction) => formatCurrency(item.gstOnParkingRevenue)
      },
      {
        header: 'GST on Commission ₹',
        accessorKey: 'gstOnCommission',
        sortable: false,
        align: 'right' as const,
        hidden: true,
        width: 145,
        cell: (item: Transaction) => formatCurrency(item.gstOnCommission)
      },
      {
        header: 'Discount ₹',
        accessorKey: 'discountAmount',
        sortable: true,
        align: 'right' as const,
        width: 110,
        cell: (item: Transaction) => {
          const totalDiscount = (item.discountAmount || 0) + (item.couponDiscount || 0);
          return totalDiscount > 0 ? formatCurrency(totalDiscount) : '-';
        }
      },
      {
        header: 'Coupon Discount ₹',
        accessorKey: 'couponDiscount',
        sortable: false,
        align: 'right' as const,
        hidden: true,
        width: 140,
        cell: (item: Transaction) => formatCurrency(item.couponDiscount)
      },
      {
        header: 'Refund ₹',
        accessorKey: 'refundAmount',
        sortable: true,
        align: 'right' as const,
        width: 110,
        cell: (item: Transaction) => (item.refundAmount || 0) > 0
          ? <span className="text-rose-600 font-semibold">−{formatCurrency(item.refundAmount)}</span>
          : '-'
      },
      {
        // "Our earning" on this booking: netCustomerPaid − vendorNetEarning.
        // On a normal booking this equals commission + convenience fee +
        // handling fee + GST. On a refunded booking (vendor earning ₹0,
        // 'zero' policy) it equals the full amount retained after the refund.
        header: 'Platform Earning ₹',
        accessorKey: 'platformEarning',
        sortable: true,
        align: 'right' as const,
        width: 150,
        cell: (item: Transaction) => <span className="text-blue-700 font-semibold">{formatCurrency(item.platformEarning)}</span>
      },
      {
        header: 'Vendor Earning ₹',
        accessorKey: 'vendorNetEarning',
        sortable: true,
        align: 'right' as const,
        width: 140,
        cell: (item: Transaction) => (item.vendorNetEarning || 0) > 0
          ? <span className="text-emerald-700 font-medium">{formatCurrency(item.vendorNetEarning)}</span>
          : <span className="text-gray-400">{formatCurrency(0)}</span>
      },
    ];

    // NOTE: intentionally NOT pre-transforming createdAt/bookingId/
    // gstOnPlatformFees/discountAmount here (a prior version of this file
    // did, via a `dataWithFormatting` map applied before handing rows to
    // DataTable). Every one of those fields already has its own `cell`
    // formatter above — pre-mutating them upstream fed the *already
    // reformatted* value back into that same formatter a second time.
    // Concretely: gstOnPlatformFees was pre-summed into a string, then
    // the "GST (Total)" cell added `item.gstOnParkingRevenue` and
    // `item.gstOnCommission` to that STRING with `+`, which JS resolves
    // as concatenation, not addition — silently corrupting the displayed
    // total (same bug for discountAmount). createdAt was pre-formatted to
    // a locale string, which the createdAt cell then tried to re-parse
    // with `new Date(...)`, unreliably producing "Invalid Date". Passing
    // `transactions` straight through avoids all of it.

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 mb-4">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 border rounded hover:bg-gray-50"
          >
            <FaArrowLeft className="text-xs" />
            Back
          </button>
          <div>
            <p className="text-sm text-gray-600">Vendor: <span className="font-semibold">{selectedVendor?.vendorName}</span></p>
            {selectedParking && <p className="text-sm text-gray-600">Parking: <span className="font-semibold">{selectedParking.parkingTitle}</span></p>}
          </div>
        </div>

        {/* Collapsible Dropdown for KPI Cards */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden transition-all">
          <button
            type="button"
            onClick={() => setShowKpis((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-50/80 transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="flex items-center justify-center w-7 h-7 rounded-xl bg-purple-50 text-purple-600 group-hover:bg-purple-100 transition-colors">
                <ChartArea className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold text-gray-900 group-hover:text-purple-700 transition-colors">
                Seller & Vendor Reports — Transactions
              </span>
              <span className="text-[11px] font-semibold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                7 Metrics
              </span>
              {!showKpis && (
                <span className="text-[11px] text-gray-400 font-medium hidden md:inline">
                  Gross: {formatCurrency(grandTotals.totalCustomerPaid)} • Revenue: {formatCurrency(grandTotals.totalPlatformEarning)} • Vendor: {formatCurrency(grandTotals.totalVendorNetEarning)}
                </span>
              )}
            </div>
            <div className="flex items-center justify-center text-purple-700 bg-purple-50 group-hover:bg-purple-100 border border-purple-200/60 p-1.5 rounded-xl transition-all shrink-0">
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${showKpis ? 'rotate-180' : ''}`} />
            </div>
          </button>

          {showKpis && (
            <div className="p-4 pt-1 border-t border-gray-100 bg-gray-50/30">
              <KPIGrid cols={7}>
                <StatsCard
                  title="Gross User Paid"
                  value={formatCurrency(grandTotals.totalCustomerPaid)}
                  subValue="Excludes unpaid / cancelled"
                  icon={<CircleDollarSign className="w-4 h-4" />}
                  color="emerald"
                />
                <StatsCard
                  title="Cancelled Bookings"
                  value={grandTotals.cancelledCount || 0}
                  subValue={`${formatCurrency(grandTotals.totalCancelledAmount || 0)} uncollected`}
                  icon={<FaBan className="w-3.5 h-3.5 text-rose-500" />}
                  color="red"
                />
                <StatsCard
                  title="Total Refunded"
                  value={formatCurrency(grandTotals.totalRefund ?? grandTotals.totalRefundAmount ?? 0)}
                  subValue="Returned back to buyers"
                  icon={<Undo2 className="w-4 h-4" />}
                  color="red"
                />
                <StatsCard
                  title="Platform Commission"
                  value={formatCurrency(grandTotals.totalCommission)}
                  subValue="Commission on completed stays"
                  icon={<ChartNoAxesCombined className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Our Revenue"
                  value={formatCurrency(grandTotals.totalPlatformEarning)}
                  subValue="Commission + fees + GST, net refunds"
                  icon={<HandCoins className="w-4 h-4" />}
                  color="blue"
                />
                <StatsCard
                  title="Vendor Net Earning"
                  value={formatCurrency(grandTotals.totalVendorNetEarning)}
                  subValue="Net payable to vendor"
                  icon={<HeartHandshake className="w-4 h-4" />}
                  color="indigo"
                />
                <StatsCard
                  title="Base Parking Price"
                  value={formatCurrency(grandTotals.totalParkingRevenue || 0)}
                  subValue="Rate × booked hours"
                  icon={<Building className="w-4 h-4" />}
                  color="amber"
                />
              </KPIGrid>
            </div>
          )}
        </div>

        {/* Merged Filter Toolbar & Data Table Box */}
        <div className="bg-white rounded-2xl border border-gray-200/90 shadow-2xs overflow-hidden">
          {renderFilterToolbar(
            "Search by customer, vehicle, or booking ID...",
            <button
              onClick={handleExport}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-purple-600 text-white rounded-xl hover:bg-purple-700 disabled:opacity-50 text-xs font-semibold whitespace-nowrap shadow-2xs"
            >
              <FaDownload className="text-xs" />
              <span>{exporting ? 'Exporting...' : 'Export Excel'}</span>
            </button>
          )}

          <DataTable
            borderless
            columns={columns}
            data={transactions}
            isLoading={loading}
            currentPage={filters.page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={filters.limit}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
            onPageSizeChange={(limit) => setFilters((prev) => ({ ...prev, limit, page: 1 }))}
            sortField={filters.sortField}
            sortOrder={filters.sortOrder}
            onSortChange={(field, order) => setFilters((prev) => ({ ...prev, sortField: field || 'createdAt', sortOrder: order, page: 1 }))}
            footerLabel={`Grand Total — all ${totalCount} filtered record${totalCount === 1 ? '' : 's'} (not just this page)`}
            footerCell={(col) => {
              // Matched by header text, not accessorKey — two hidden GST
              // sub-columns ("GST on Platform ₹" / "GST on Commission ₹")
              // share the accessorKey 'gstOnPlatformFees'/'gstOnCommission'
              // with other columns, so accessorKey alone can't disambiguate.
              switch (col.header) {
                case 'Total Paid ₹':
                  return `₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`;
                case 'Net Collected ₹':
                  return `₹${(grandTotals.totalNetCustomerPaid || 0).toFixed(2)}`;
                case 'Parking Price ₹':
                  return `₹${(grandTotals.totalParkingRevenue || 0).toFixed(2)}`;
                case 'Commission ₹':
                  return `₹${(grandTotals.totalCommission || 0).toFixed(2)}`;
                case 'Convenience Fee ₹':
                  return `₹${(grandTotals.totalConvenienceFee || 0).toFixed(2)}`;
                case 'Handling Fee ₹':
                  return `₹${(grandTotals.totalHandlingFee || 0).toFixed(2)}`;
                case 'GST (Total) ₹':
                  return `₹${(grandTotals.totalGST || 0).toFixed(2)}`;
                case 'Discount ₹':
                  return `₹${(grandTotals.totalDiscount || 0).toFixed(2)}`;
                case 'Refund ₹':
                  return (grandTotals.totalRefund || 0) > 0
                    ? <span className="text-rose-600">−₹{grandTotals.totalRefund!.toFixed(2)}</span>
                    : '-';
                case 'Platform Earning ₹':
                  return <span className="text-blue-700">₹{(grandTotals.totalPlatformEarning || 0).toFixed(2)}</span>;
                case 'Vendor Earning ₹':
                  return `₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`;
                // GST-on-platform/parking/commission split and per-booking
                // text columns (Customer, Vehicle, Status, ...) have no
                // meaningful single total — left blank rather than showing
                // a misleading ₹0.
                default:
                  return null;
              }
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {drillLevel === 'vendors' && renderVendors()}
      {drillLevel === 'parkingSpaces' && renderParkingSpaces()}
      {drillLevel === 'transactions' && renderTransactions()}
    </div>
  );
};

export default SellerVendorReport;
