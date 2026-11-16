// frontend/src/pages/superadmin/SellerVendorReport.tsx
import React, { useState, useCallback, useMemo } from 'react';
import { Building, CircleDollarSign, ChartNoAxesCombined, HandCoins, HeartHandshake, RotateCwFadingClock, Undo2, ChartArea, Calendar, X } from 'lucide-react';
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

interface PayoutPreview {
  cutoff: string;
  windowLabel: string;
  rows: PayoutPreviewRow[];
  grandTotal: number;
  vendorCount: number;
  totalBookings: number;
}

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
  const [settlementHistoryOpen, setSettlementHistoryOpen] = useState(false);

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
      <div className="bg-white rounded-2xl border border-gray-200/90 p-4 shadow-2xs space-y-3.5">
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
      const { data } = await api.get('/payouts/super-admin/reports/transactions', {
        params: {
          vendorId,
          parkingSpaceId,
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
      fetchParkingSpaces(selectedVendor.vendorId);
    } else if (drillLevel === 'transactions') {
      fetchTransactions(selectedVendor?.vendorId, selectedParking?.parkingSpaceId);
    }
  }, [drillLevel, selectedVendor, selectedParking, filters, fetchVendors, fetchParkingSpaces, fetchTransactions]);

  // Handle vendor row click - drill into parking spaces
  const handleVendorClick = (vendor: Vendor) => {
    setSelectedVendor(vendor);
    setFilters((prev) => ({ ...prev, page: 1 }));
    setDrillLevel('parkingSpaces');
  };

  // Handle parking space row click - drill into transactions
  const handleParkingClick = (parking: ParkingSpace) => {
    setSelectedParking(parking);
    setFilters((prev) => ({ ...prev, page: 1 }));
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
    setFilters((prev) => ({ ...prev, page: 1 }));
  };

  // Handle export
  const handleExport = async () => {
    setExporting(true);
    try {
      const response = await api.get('/payouts/super-admin/reports/transactions/export', {
        params: {
          vendorId: selectedVendor?.vendorId,
          parkingSpaceId: selectedParking?.parkingSpaceId,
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
        <KPIGrid cols={8}>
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
            title="Net Retained Revenue"
            value={formatCurrency(grandTotals.totalNetCustomerPaid ?? ((grandTotals.totalCustomerPaid || 0) - (grandTotals.totalRefundAmount || 0)))}
            subValue="Gross Paid − Refunded"
            icon={<CircleDollarSign className="w-4 h-4 text-emerald-600" />}
            color="emerald"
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
          <div className="bg-white border border-gray-200 rounded-xl p-4">
            <button
              onClick={() => setSettlementHistoryOpen((o) => !o)}
              className="flex items-center justify-between w-full text-sm font-bold text-gray-700"
            >
              <span>📜 Settlement History — {settlementHistory.length} batch{settlementHistory.length === 1 ? '' : 'es'}</span>
              <span className="text-xs text-gray-400 font-normal">{settlementHistoryOpen ? 'Hide' : 'Show'}</span>
            </button>
            {settlementHistoryOpen && (
              <div className="space-y-1.5 mt-3">
                {settlementHistory.map((b) => (
                  <div key={b._id} className="flex items-center justify-between text-xs bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
                    <div>
                      <span className="font-semibold text-gray-800">{b.seller?.name || 'Unknown Vendor'}</span>
                      {' — '}₹{b.amount.toFixed(2)} · {b.bookingCount} booking(s)
                      <span
                        className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          b.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-500'
                        }`}
                      >
                        {b.status}
                      </span>
                      <span className="text-gray-400 ml-2">
                        {new Date(b.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        {' · '}batch: {b.batchId}
                      </span>
                    </div>
                    {/* Permanent — unlike the Pending Confirmation panel above,
                        this Download button never disappears once confirmed.
                        exportSettlementBatchExcel doesn't care about status,
                        so this always works for any batch in this list. */}
                    <button
                      onClick={() => downloadSettlementExcel(b.batchId)}
                      className="px-2.5 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-100 bg-white"
                    >
                      Download
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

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
          </div>
        )}

        <DataTable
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

              <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 min-h-[100px]">
                {payoutPreviewLoading ? (
                  <div className="text-sm text-gray-400 text-center py-4">Loading preview…</div>
                ) : payoutPreview ? (
                  payoutPreview.vendorCount === 0 ? (
                    <div className="text-sm text-gray-500 text-center py-4">No eligible unsettled bookings in this window.</div>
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
                      <div className="text-[11px] text-gray-400 pt-1">
                        Cutoff: {new Date(payoutPreview.cutoff).toLocaleString('en-IN')} (IST)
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
      { header: 'Parking Space', accessorKey: 'parkingTitle', sortable: true, align: 'left' as const },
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

        <KPIGrid cols={8}>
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
            title="Net Retained Revenue"
            value={formatCurrency(grandTotals.totalNetCustomerPaid ?? ((grandTotals.totalCustomerPaid || 0) - (grandTotals.totalRefundAmount || 0)))}
            subValue="Gross Paid − Refunded"
            icon={<CircleDollarSign className="w-4 h-4 text-emerald-600" />}
            color="emerald"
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

        {renderFilterToolbar("Search parking space by title, street...")}

        <DataTable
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

        <div>
          <KPIGrid cols={8}>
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
              title="Net Retained Revenue"
              value={formatCurrency(grandTotals.totalNetCustomerPaid ?? ((grandTotals.totalCustomerPaid || 0) - (grandTotals.totalRefund ?? grandTotals.totalRefundAmount ?? 0)))}
              subValue="Gross Paid − Refunded"
              icon={<CircleDollarSign className="w-4 h-4 text-emerald-600" />}
              color="emerald"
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

          <div className="mt-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
            <div className="text-sm font-semibold text-gray-700 mb-3">📊 Detailed Financial Breakdown (All Rows)</div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-sm">
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Gross Paid (Collected)</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalCustomerPaid || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Cancelled Bookings</div>
                <div className="font-bold text-rose-600">
                  {grandTotals.cancelledCount || 0} ({formatCurrency(grandTotals.totalCancelledAmount || 0)})
                </div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Parking Price</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalParkingRevenue || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Commission</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalCommission || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Convenience Fee</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalConvenienceFee || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Handling Fee</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalHandlingFee || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total GST</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalGST || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total Discount</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalDiscount || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total Refund</div>
                <div className="font-bold text-rose-600">−{formatCurrency(grandTotals.totalRefund ?? grandTotals.totalRefundAmount ?? 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Net Retained (Paid − Refund)</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalNetCustomerPaid || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">To Platform (Our Revenue, net refunds)</div>
                <div className="font-bold text-blue-700">{formatCurrency(grandTotals.totalPlatformEarning || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">To Vendor (Net Earning)</div>
                <div className="font-bold text-gray-900">{formatCurrency(grandTotals.totalVendorNetEarning || 0)}</div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">Transactions Count</div>
                <div className="font-bold text-gray-900">{totalCount || 0}</div>
              </div>
            </div>
          </div>
        </div>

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
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Seller & Vendor Reports"
        subtitle="View detailed transaction breakdowns and financial summaries for each vendor"
        icon={<ChartArea className="w-6 h-6" />}
      />

      {drillLevel === 'vendors' && renderVendors()}
      {drillLevel === 'parkingSpaces' && renderParkingSpaces()}
      {drillLevel === 'transactions' && renderTransactions()}
    </div>
  );
};

export default SellerVendorReport;
