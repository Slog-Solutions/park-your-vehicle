import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  MdDeleteOutline,
  MdEmail,
  MdLocationOn,
  MdMailOutline,
  MdOpenInNew,
  MdPendingActions,
  MdPerson,
  MdPhone,
  MdSave,
  MdStorefront,
  MdCheckCircleOutline,
  MdDirectionsCar,
  MdHistory,
} from 'react-icons/md';
import {
  ColumnDef,
  ConfirmationModal,
  DataTable,
  DetailDrawer,
  FilterField,
  FilterPanel,
  KPIGrid,
  PageHeader,
  SearchToolbar,
  StatsCard,
  StatusBadge,
  BadgeVariant,
} from '../../components/superadmin/common';
import {
  BUYER_CATEGORIES,
  CATEGORY_LABELS,
  EnquiryItem,
  EnquiryPriority,
  EnquiryStatus,
  EnquirySummary,
  EnquiryType,
  SELLER_CATEGORIES,
  enquiryService,
} from '../../services/enquiry.service';
import { useSocket } from '../../context/SocketContext';

const STATUS_BADGE_VARIANT: Record<EnquiryStatus, BadgeVariant> = {
  new: 'danger',
  in_review: 'warning',
  resolved: 'success',
  closed: 'neutral',
};

const PRIORITY_STYLE: Record<EnquiryPriority, string> = {
  low: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  medium: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  high: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  urgent: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
};

const SOURCE_LABELS: Record<string, string> = {
  main_page: 'Main Website',
  navbar: 'Navbar',
  seller_home: 'Seller Home',
  help_page: 'Help & Contact',
  enquiry_page: 'Enquiry Page',
};

const formatDateTime = (dt?: string | null) => {
  if (!dt) return '—';
  try {
    return new Date(dt).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const EMPTY_SUMMARY: EnquirySummary = {
  total: 0,
  sellerCount: 0,
  buyerCount: 0,
  newCount: 0,
  inReviewCount: 0,
  resolvedCount: 0,
  closedCount: 0,
  sellerNewCount: 0,
  buyerNewCount: 0,
};

export default function Enquiries() {
  const socket = useSocket();

  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [summary, setSummary] = useState<EnquirySummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(false);

  // Pagination & Type Tab
  const [activeTypeTab, setActiveTypeTab] = useState<'all' | EnquiryType>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({
    status: '',
    priority: '',
    category: '',
    startDate: '',
    endDate: '',
  });

  // Detail Drawer state
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editStatus, setEditStatus] = useState<EnquiryStatus>('new');
  const [editPriority, setEditPriority] = useState<EnquiryPriority>('medium');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editResolutionSummary, setEditResolutionSummary] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<EnquiryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await enquiryService.listAdminEnquiries({
        page,
        limit,
        enquiryType: activeTypeTab,
        status: (filters.status || 'all') as 'all' | EnquiryStatus,
        priority: (filters.priority || 'all') as 'all' | EnquiryPriority,
        category: filters.category || 'all',
        search: debouncedSearch.trim(),
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
        sortOrder: 'desc',
      });
      setEnquiries(res.enquiries || []);
      setSummary(res.summary || EMPTY_SUMMARY);
      setTotalPages(res.pagination?.pages || 1);
      setTotalCount(res.pagination?.total || 0);
    } catch (err: any) {
      console.error('Failed to load enquiries:', err);
      toast.error(err?.response?.data?.message || 'Failed to load enquiries');
    } finally {
      setLoading(false);
    }
  }, [page, limit, activeTypeTab, filters, debouncedSearch]);

  useEffect(() => {
    fetchEnquiries();
  }, [fetchEnquiries]);

  // Real-time Socket.IO updates for SuperAdmin
  useEffect(() => {
    if (!socket) return;
    socket.emit('join-support-admin');

    const handleNewEnquiry = (payload: any) => {
      const who = payload?.enquiryType === 'seller' ? 'Seller' : 'Buyer';
      toast.info(`New ${who} enquiry (${payload?.enquiryNumber || ''}) from ${payload?.name || 'User'}`);
      fetchEnquiries();
    };

    socket.on('new_enquiry', handleNewEnquiry);
    return () => {
      socket.off('new_enquiry', handleNewEnquiry);
    };
  }, [socket, fetchEnquiries]);

  const openDrawer = (item: EnquiryItem) => {
    setSelectedEnquiry(item);
    setEditStatus(item.status);
    setEditPriority(item.priority || 'medium');
    setEditAdminNotes(item.adminNotes || '');
    setEditResolutionSummary(item.resolutionSummary || '');
    setDrawerOpen(true);
  };

  const handleSaveUpdate = async () => {
    if (!selectedEnquiry) return;
    setSavingUpdate(true);
    try {
      const res = await enquiryService.updateAdminEnquiry(selectedEnquiry._id, {
        status: editStatus,
        priority: editPriority,
        adminNotes: editAdminNotes,
        resolutionSummary: editResolutionSummary,
      });
      toast.success(`Updated ${selectedEnquiry.enquiryNumber}`);
      setSelectedEnquiry(res.enquiry);
      fetchEnquiries();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update enquiry');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await enquiryService.deleteAdminEnquiry(deleteTarget._id);
      toast.success(`Deleted ${deleteTarget.enquiryNumber}`);
      if (selectedEnquiry?._id === deleteTarget._id) {
        setDrawerOpen(false);
        setSelectedEnquiry(null);
      }
      setDeleteTarget(null);
      fetchEnquiries();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete enquiry');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (enquiries.length === 0) {
      toast.info('No enquiries to export');
      return;
    }
    const headers = [
      'Enquiry Number',
      'Type',
      'Category',
      'Name',
      'Email',
      'Phone',
      'City',
      'Reference',
      'Subject',
      'Message',
      'Status',
      'Priority',
      'Source',
      'Created At',
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = enquiries.map((item) =>
      [
        item.enquiryNumber,
        item.enquiryType,
        CATEGORY_LABELS[item.category] || item.category,
        item.name,
        item.email,
        item.phone || '',
        item.city || '',
        item.referenceId || '',
        item.subject,
        item.message,
        item.status,
        item.priority,
        item.source || '',
        item.createdAt,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `enquiries-${activeTypeTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryOptions = Array.from(
    new Map([...SELLER_CATEGORIES, ...BUYER_CATEGORIES].map((c) => [c.value, c])).values()
  ).map((c) => ({ label: c.label, value: c.value }));

  const filterFields: FilterField[] = [
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { label: 'New', value: 'new' },
        { label: 'In Review', value: 'in_review' },
        { label: 'Resolved', value: 'resolved' },
        { label: 'Closed', value: 'closed' },
      ],
    },
    {
      key: 'priority',
      label: 'Priority',
      type: 'select',
      options: [
        { label: 'Urgent', value: 'urgent' },
        { label: 'High', value: 'high' },
        { label: 'Medium', value: 'medium' },
        { label: 'Low', value: 'low' },
      ],
    },
    {
      key: 'category',
      label: 'Category',
      type: 'select',
      options: categoryOptions,
    },
    {
      key: 'startDate',
      label: 'From Date',
      type: 'date',
    },
    {
      key: 'endDate',
      label: 'To Date',
      type: 'date',
    },
  ];

  const columns: ColumnDef<EnquiryItem>[] = [
    {
      header: 'Enquiry ID',
      accessorKey: 'enquiryNumber',
      cell: (item) => (
        <div className="space-y-0.5">
          <div className="font-mono text-xs font-extrabold text-gray-900 dark:text-white">
            {item.enquiryNumber}
          </div>
          <div className="text-[10px] font-medium text-gray-400 dark:text-slate-500">
            {SOURCE_LABELS[item.source || 'main_page'] || item.source}
          </div>
        </div>
      ),
    },
    {
      header: 'Type',
      accessorKey: 'enquiryType',
      cell: (item) =>
        item.enquiryType === 'seller' ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30">
            <MdStorefront className="text-sm" />
            Seller
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
            <MdDirectionsCar className="text-sm" />
            Buyer
          </span>
        ),
    },
    {
      header: 'Contact',
      accessorKey: 'name',
      cell: (item) => (
        <div className="min-w-[160px] space-y-0.5">
          <div className="text-xs font-bold text-gray-900 dark:text-white truncate max-w-[200px]">
            {item.name}
          </div>
          <div className="text-[11px] text-gray-500 dark:text-slate-400 truncate max-w-[200px]">
            {item.email}
          </div>
          {(item.phone || item.city) && (
            <div className="text-[10px] text-gray-400 dark:text-slate-500 truncate max-w-[200px]">
              {[item.phone, item.city].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Subject & Topic',
      accessorKey: 'subject',
      cell: (item) => (
        <div className="min-w-[220px] max-w-[320px] space-y-1">
          <div className="text-xs font-bold text-gray-900 dark:text-white truncate">
            {item.subject}
          </div>
          <div className="text-[11px] text-gray-500 dark:text-slate-400 line-clamp-1">
            {item.message}
          </div>
          <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300">
            {CATEGORY_LABELS[item.category] || item.category}
          </span>
        </div>
      ),
    },
    {
      header: 'Priority',
      accessorKey: 'priority',
      cell: (item) => (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
            PRIORITY_STYLE[item.priority] || PRIORITY_STYLE.medium
          }`}
        >
          {item.priority}
        </span>
      ),
    },
    {
      header: 'Status',
      accessorKey: 'status',
      cell: (item) => (
        <StatusBadge
          status={item.status}
          variant={STATUS_BADGE_VARIANT[item.status] || 'neutral'}
          pulse={item.status === 'new'}
        />
      ),
    },
    {
      header: 'Submitted',
      accessorKey: 'createdAt',
      cell: (item) => (
        <span className="text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">
          {formatDateTime(item.createdAt)}
        </span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      cell: (item) => (
        <div
          className="inline-flex items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => openDrawer(item)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-500/15 hover:bg-purple-100 dark:hover:bg-purple-500/25 text-purple-700 dark:text-purple-300 text-xs font-bold transition-colors cursor-pointer"
            title="Inspect & Manage Enquiry"
          >
            <MdOpenInNew className="text-sm" />
            <span>Review</span>
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(item)}
            className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
            title="Delete Enquiry"
            aria-label={`Delete ${item.enquiryNumber}`}
          >
            <MdDeleteOutline className="text-base" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Seller & Buyer Enquiries"
        subtitle="View and manage seller first enquiries, host issues, and buyer booking or payment issues from the website"
        icon={<MdMailOutline className="text-2xl" />}
        badge={summary.newCount > 0 ? `${summary.newCount} NEW` : 'UP TO DATE'}
        badgeColor={
          summary.newCount > 0
            ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
        }
      />

      {/* KPI Summary */}
      <KPIGrid cols={5}>
        <StatsCard
          title="Total Enquiries"
          value={summary.total}
          subValue="All website submissions"
          icon={<MdMailOutline />}
          color="purple"
          isActive={activeTypeTab === 'all' && !filters.status}
          onClick={() => {
            setActiveTypeTab('all');
            setFilters((p) => ({ ...p, status: '' }));
            setPage(1);
          }}
        />
        <StatsCard
          title="Seller Enquiries"
          value={summary.sellerCount}
          subValue={`${summary.sellerNewCount} open / in review`}
          icon={<MdStorefront />}
          color="indigo"
          isActive={activeTypeTab === 'seller'}
          onClick={() => {
            setActiveTypeTab('seller');
            setPage(1);
          }}
        />
        <StatsCard
          title="Buyer Enquiries"
          value={summary.buyerCount}
          subValue={`${summary.buyerNewCount} open / in review`}
          icon={<MdDirectionsCar />}
          color="red"
          isActive={activeTypeTab === 'buyer'}
          onClick={() => {
            setActiveTypeTab('buyer');
            setPage(1);
          }}
        />
        <StatsCard
          title="Needs Attention"
          value={summary.newCount + summary.inReviewCount}
          subValue={`${summary.newCount} new · ${summary.inReviewCount} reviewing`}
          icon={<MdPendingActions />}
          color="amber"
          isActive={filters.status === 'new'}
          onClick={() => {
            setFilters((p) => ({ ...p, status: p.status === 'new' ? '' : 'new' }));
            setPage(1);
          }}
        />
        <StatsCard
          title="Resolved & Closed"
          value={summary.resolvedCount + summary.closedCount}
          subValue={`${summary.resolvedCount} resolved`}
          icon={<MdCheckCircleOutline />}
          color="emerald"
          isActive={filters.status === 'resolved'}
          onClick={() => {
            setFilters((p) => ({ ...p, status: p.status === 'resolved' ? '' : 'resolved' }));
            setPage(1);
          }}
        />
      </KPIGrid>

      {/* Type Tabs (All / Seller / Buyer) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all' as const, label: 'All Enquiries', count: summary.total },
          { id: 'seller' as const, label: 'Seller Enquiries', count: summary.sellerCount },
          { id: 'buyer' as const, label: 'Buyer Enquiries', count: summary.buyerCount },
        ].map((tab) => {
          const isActive = activeTypeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTypeTab(tab.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#E01E42] text-white border-[#E01E42] shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filters */}
      <SearchToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by ENQ ID, name, email, phone, city, subject..."
        onRefresh={fetchEnquiries}
        isLoading={loading}
        onExportCsv={handleExportCsv}
      />

      <FilterPanel
        fields={filterFields}
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={() => {
          setFilters({ status: '', priority: '', category: '', startDate: '', endDate: '' });
          setPage(1);
        }}
        isOpenDefault={false}
      />

      {/* Table */}
      <DataTable
        columns={columns}
        data={enquiries}
        isLoading={loading}
        emptyMessage="No enquiries match your current filters."
        onRowClick={openDrawer}
        currentPage={page}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={limit}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setLimit(size);
          setPage(1);
        }}
      />

      {/* Review / Manage Drawer */}
      <DetailDrawer
        isOpen={drawerOpen && !!selectedEnquiry}
        onClose={() => setDrawerOpen(false)}
        title={selectedEnquiry?.enquiryNumber || 'Enquiry Details'}
        subtitle={
          selectedEnquiry
            ? `${selectedEnquiry.enquiryType === 'seller' ? 'Seller Enquiry' : 'Buyer Enquiry'} · Submitted ${formatDateTime(selectedEnquiry.createdAt)}`
            : ''
        }
        badge={
          selectedEnquiry && (
            <StatusBadge
              status={selectedEnquiry.status}
              variant={STATUS_BADGE_VARIANT[selectedEnquiry.status] || 'neutral'}
            />
          )
        }
        footer={
          <div className="flex items-center justify-between w-full gap-3">
            <button
              type="button"
              onClick={() => selectedEnquiry && setDeleteTarget(selectedEnquiry)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 transition-colors cursor-pointer"
            >
              Delete
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-200/70 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveUpdate}
                disabled={savingUpdate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#E01E42] hover:bg-[#c91839] text-white shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <MdSave className="text-base" />
                <span>{savingUpdate ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        }
      >
        {selectedEnquiry && (
          <div className="space-y-6">
            {/* Contact Info Card */}
            <div className="rounded-2xl border border-gray-200 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-800/50 p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                    selectedEnquiry.enquiryType === 'seller'
                      ? 'bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300'
                      : 'bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300'
                  }`}
                >
                  {selectedEnquiry.enquiryType === 'seller' ? <MdStorefront /> : <MdDirectionsCar />}
                  {selectedEnquiry.enquiryType === 'seller' ? 'Seller Enquiry' : 'Buyer Enquiry'}
                </span>
                <span className="text-xs font-semibold text-gray-500 dark:text-slate-400">
                  Topic: {CATEGORY_LABELS[selectedEnquiry.category] || selectedEnquiry.category}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2 text-gray-800 dark:text-slate-200">
                  <MdPerson className="text-base text-gray-400 shrink-0" />
                  <span className="font-bold">{selectedEnquiry.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-200/80 dark:bg-slate-700 text-[10px] uppercase font-bold">
                    {selectedEnquiry.userRole || 'guest'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-gray-700 dark:text-slate-300">
                  <MdEmail className="text-base text-gray-400 shrink-0" />
                  <a
                    href={`mailto:${selectedEnquiry.email}?subject=${encodeURIComponent(`Re: [${selectedEnquiry.enquiryNumber}] ${selectedEnquiry.subject}`)}`}
                    className="font-semibold text-purple-600 dark:text-purple-400 hover:underline truncate"
                  >
                    {selectedEnquiry.email}
                  </a>
                </div>
                {selectedEnquiry.phone && (
                  <div className="flex items-center gap-2 text-gray-700 dark:text-slate-300">
                    <MdPhone className="text-base text-gray-400 shrink-0" />
                    <a
                      href={`tel:${selectedEnquiry.phone}`}
                      className="font-semibold hover:underline"
                    >
                      {selectedEnquiry.phone}
                    </a>
                  </div>
                )}
                {selectedEnquiry.city && (
                  <div className="flex items-center gap-2 text-gray-700 dark:text-slate-300">
                    <MdLocationOn className="text-base text-gray-400 shrink-0" />
                    <span>{selectedEnquiry.city}</span>
                  </div>
                )}
              </div>

              {selectedEnquiry.referenceId && (
                <div className="pt-2 border-t border-gray-200 dark:border-slate-700 text-xs">
                  <span className="text-gray-500 dark:text-slate-400 font-semibold">
                    {selectedEnquiry.enquiryType === 'seller' ? 'Space / Property: ' : 'Booking / Location: '}
                  </span>
                  <span className="font-bold text-gray-900 dark:text-white">{selectedEnquiry.referenceId}</span>
                </div>
              )}
            </div>

            {/* Subject & Message */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                Enquiry Message
              </h4>
              <div className="rounded-2xl border border-gray-200 dark:border-slate-800 p-4 space-y-2 bg-white dark:bg-slate-900">
                <p className="text-sm font-black text-gray-900 dark:text-white">{selectedEnquiry.subject}</p>
                <p className="text-xs sm:text-sm text-gray-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {selectedEnquiry.message}
                </p>
              </div>
            </div>

            {/* SuperAdmin Controls */}
            <div className="space-y-4 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 bg-gray-50/50 dark:bg-slate-800/30">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                SuperAdmin Triage & Resolution
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="enquiry-status-select" className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    id="enquiry-status-select"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}
                    className="w-full text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 font-semibold"
                  >
                    <option value="new">New</option>
                    <option value="in_review">In Review</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="enquiry-priority-select" className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                    Priority
                  </label>
                  <select
                    id="enquiry-priority-select"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as EnquiryPriority)}
                    className="w-full text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 font-semibold"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="enquiry-resolution-input" className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Resolution Summary
                </label>
                <textarea
                  id="enquiry-resolution-input"
                  rows={2}
                  value={editResolutionSummary}
                  onChange={(e) => setEditResolutionSummary(e.target.value)}
                  placeholder="How was this enquiry/issue resolved?"
                  className="w-full text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 font-medium"
                />
              </div>

              <div>
                <label htmlFor="enquiry-notes-input" className="block text-xs font-bold text-gray-700 dark:text-slate-300 mb-1">
                  Internal SuperAdmin Notes
                </label>
                <textarea
                  id="enquiry-notes-input"
                  rows={3}
                  value={editAdminNotes}
                  onChange={(e) => setEditAdminNotes(e.target.value)}
                  placeholder="Add internal follow-up notes..."
                  className="w-full text-xs rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 font-medium"
                />
              </div>
            </div>

            {/* Activity History */}
            {selectedEnquiry.history && selectedEnquiry.history.length > 0 && (
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-gray-400 dark:text-slate-500">
                  <MdHistory className="text-sm" />
                  <span>Activity Log</span>
                </h4>
                <div className="space-y-2">
                  {[...selectedEnquiry.history].reverse().map((entry, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-gray-100 dark:border-slate-800 px-3.5 py-2.5 text-xs bg-gray-50/50 dark:bg-slate-800/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-gray-800 dark:text-slate-200">
                          {entry.performedBy?.userName || 'System'}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-slate-500">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                      {entry.details && (
                        <p className="text-[11px] text-gray-600 dark:text-slate-400 mt-0.5">{entry.details}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Delete Confirmation */}
      <ConfirmationModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Enquiry"
        description={`Are you sure you want to delete enquiry ${deleteTarget?.enquiryNumber || ''}? This action cannot be undone.`}
        confirmLabel="Delete Enquiry"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
}
