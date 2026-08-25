// frontend/src/pages/superadmin/SellerVendorReport.tsx
import React, { useState, useCallback, useMemo } from 'react';
import { FaArrowLeft, FaDownload } from 'react-icons/fa';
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
  totalCustomerPaid: number;
  totalNetCustomerPaid: number;
  totalCommission: number;
  totalPlatformEarning: number;
  totalVendorNetEarning: number;
  totalRefundAmount: number;
}

interface ParkingSpace {
  parkingSpaceId: string;
  parkingTitle: string;
  address: Record<string, any>;
  bookingCount: number;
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
  vendorCount?: number;
  parkingCount?: number;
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

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    dateFrom: '',
    dateTo: '',
    status: '',
    paymentStatus: '',
    page: 1,
    limit: 25,
    sortField: 'createdAt',
    sortOrder: 'desc',
  });

  // Fetch vendors list
  const fetchVendors = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/payouts/super-admin/reports/vendors', {
        params: {
          search: filters.search,
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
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

  // Render vendor list (Level 1)
  const renderVendors = () => {
    const columns = [
      { header: 'Vendor Name', accessorKey: 'vendorName', sortable: true, align: 'left' as const },
      { header: 'Email', accessorKey: 'vendorEmail', sortable: false, align: 'left' as const },
      { header: '# Spaces', accessorKey: 'parkingSpaceCount', sortable: true, align: 'center' as const, width: 100 },
      { header: '# Bookings', accessorKey: 'bookingCount', sortable: true, align: 'center' as const, width: 100 },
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
    ];

    return (
      <div className="space-y-6">
        <KPIGrid>
          <StatsCard
            title="Total Vendors"
            value={grandTotals.vendorCount || 0}
            icon="🏢"
            color="purple"
          />
          <StatsCard
            title="Total Revenue Collected"
            value={`₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`}
            icon="💰"
            color="emerald"
          />
          <StatsCard
            title="Platform Commission"
            value={`₹${(grandTotals.totalCommission || 0).toFixed(2)}`}
            icon="📊"
            color="blue"
          />
          <StatsCard
            title="Platform Earning (Our Revenue)"
            value={`₹${(grandTotals.totalPlatformEarning || 0).toFixed(2)}`}
            subValue="Commission + fees + GST, net of refunds"
            icon="🏦"
            color="blue"
          />
          <StatsCard
            title="Paid to Vendors"
            value={`₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`}
            icon="🤝"
            color="indigo"
          />
          <StatsCard
            title="Total Refunded"
            value={`₹${(grandTotals.totalRefundAmount || 0).toFixed(2)}`}
            icon="↩️"
            color="red"
          />
        </KPIGrid>

        <SearchToolbar
          searchQuery={filters.search}
          onSearchChange={(search) => setFilters((prev) => ({ ...prev, search, page: 1 }))}
          searchPlaceholder="Search vendors by name, email, or phone..."
          onRefresh={() => setFilters((prev) => ({ ...prev, page: 1 }))}
          isLoading={loading}
          onExportExcel={handleExport}
        />

        <div className="flex gap-4 mb-4">
          <div>
            <label className="text-sm font-medium text-gray-700">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
        </div>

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
              default:
                return null;
            }
          }}
        />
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
      { header: '# Bookings', accessorKey: 'bookingCount', sortable: true, align: 'center' as const, width: 100 },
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

        <KPIGrid>
          <StatsCard
            title="Total Spaces"
            value={parkingSpaces.length}
            icon="🏢"
            color="purple"
          />
          <StatsCard
            title="Total Revenue Collected"
            value={`₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`}
            icon="💰"
            color="emerald"
          />
          <StatsCard
            title="Platform Commission"
            value={`₹${(grandTotals.totalCommission || 0).toFixed(2)}`}
            icon="📊"
            color="blue"
          />
          <StatsCard
            title="Platform Earning (Our Revenue)"
            value={`₹${(grandTotals.totalPlatformEarning || 0).toFixed(2)}`}
            icon="🏦"
            color="blue"
          />
          <StatsCard
            title="Vendor Earning"
            value={`₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`}
            icon="🤝"
            color="indigo"
          />
          <StatsCard
            title="Total Refunded"
            value={`₹${(grandTotals.totalRefundAmount || 0).toFixed(2)}`}
            icon="↩️"
            color="red"
          />
        </KPIGrid>

        <div className="flex gap-4 mb-4">
          <div>
            <label className="text-sm font-medium text-gray-700">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
        </div>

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
            } else if (item.createdAt instanceof Date) {
              date = item.createdAt;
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
            <span className={`px-2 py-1 rounded text-xs font-medium ${
              isOnline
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
          <KPIGrid>
            <StatsCard
              title="Total Paid"
              value={`₹${(grandTotals.totalCustomerPaid || 0).toFixed(2)}`}
              icon="💵"
              color="emerald"
            />
            <StatsCard
              title="Parking Price"
              value={`₹${(grandTotals.totalParkingRevenue || 0).toFixed(2)}`}
              icon="🅿️"
              color="amber"
            />
            <StatsCard
              title="Commission"
              value={`₹${(grandTotals.totalCommission || 0).toFixed(2)}`}
              icon="📊"
              color="blue"
            />
            <StatsCard
              title="Platform Earning (Our Revenue)"
              value={`₹${(grandTotals.totalPlatformEarning || 0).toFixed(2)}`}
              icon="🏦"
              color="blue"
            />
            <StatsCard
              title="To Vendor"
              value={`₹${(grandTotals.totalVendorNetEarning || 0).toFixed(2)}`}
              icon="🤝"
              color="indigo"
            />
            <StatsCard
              title="Total Refunded"
              value={`₹${(grandTotals.totalRefund || 0).toFixed(2)}`}
              icon="↩️"
              color="red"
            />
          </KPIGrid>

          <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="text-sm font-semibold text-gray-700 mb-3">📊 Detailed Financial Breakdown (All Rows)</div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-sm">
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total Paid</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalCustomerPaid || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Parking Price</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalParkingRevenue || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Commission</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalCommission || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Convenience Fee</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalConvenienceFee || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Handling Fee</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalHandlingFee || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total GST</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalGST || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total Discount</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalDiscount || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Total Refund</div>
                <div className="font-bold text-rose-600">−₹{(grandTotals.totalRefund || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200">
                <div className="text-gray-600 text-xs font-medium">Net Collected (Paid − Refund)</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalNetCustomerPaid || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">To Platform (Our Earning, net of refunds)</div>
                <div className="font-bold text-blue-700">₹{(grandTotals.totalPlatformEarning || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">To Vendor (Net Earning)</div>
                <div className="font-bold text-gray-900">₹{(grandTotals.totalVendorNetEarning || 0).toFixed(2)}</div>
              </div>
              <div className="bg-white p-3 rounded border border-gray-200 col-span-2 md:col-span-2">
                <div className="text-gray-600 text-xs font-medium">Transactions Count</div>
                <div className="font-bold text-gray-900">{totalCount || 0}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 mb-4">
          <SearchToolbar
            searchQuery={filters.search}
            onSearchChange={(search) => setFilters((prev) => ({ ...prev, search, page: 1 }))}
            searchPlaceholder="Search by customer, vehicle, or booking ID..."
            onRefresh={() => setFilters((prev) => ({ ...prev, page: 1 }))}
            isLoading={loading}
          />
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            <FaDownload className="text-sm" />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
        </div>

        <div className="flex gap-4 mb-4">
          <div>
            <label className="text-sm font-medium text-gray-700">From Date</label>
            <input
              type="date"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">To Date</label>
            <input
              type="date"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Status</label>
            <select
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Payment Status</label>
            <select
              value={filters.paymentStatus}
              onChange={(e) => setFilters((prev) => ({ ...prev, paymentStatus: e.target.value, page: 1 }))}
              className="border rounded px-3 py-2 text-sm"
            >
              <option value="">All Payment Statuses</option>
              <option value="paid">Paid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        </div>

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
        icon="📊"
      />

      {drillLevel === 'vendors' && renderVendors()}
      {drillLevel === 'parkingSpaces' && renderParkingSpaces()}
      {drillLevel === 'transactions' && renderTransactions()}
    </div>
  );
};

export default SellerVendorReport;
