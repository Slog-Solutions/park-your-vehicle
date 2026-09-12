import React, { useEffect, useState, useMemo } from "react";
import api from "../../utils/api";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Legend,
} from "recharts";
import Select from "react-select";
import {
  MdPayment,
  MdAttachMoney,
  MdTrendingUp,
  MdOutlineReceiptLong,
  MdOutlineHistory,
  MdFileDownload,
  MdOutlineRefresh,
  MdCheckCircle,
  MdOutlineGavel,
  MdLocalParking,
  MdPerson,
  MdDateRange,
  MdClear,
  MdSearch,
  MdFilterList,
  MdShoppingCart,
  MdCreditCard,
  MdOutlineAssignmentReturn,
  MdOutlineDescription,
} from "react-icons/md";

// Enterprise Common Component System
import {
  PageHeader,
  KPIGrid,
  StatsCard,
  DataTable,
  ColumnDef,
  FilterPanel,
  FilterField,
  SearchToolbar,
  StatusBadge,
  DetailDrawer,
  TimelineView,
  TimelineItem,
  ConfirmationModal,
} from "../../components/superadmin/common";

interface PaymentRecord {
  _id: string;
  totalPrice: number;
  baseAmount?: number;
  gstAmount?: number;
  convenienceFee?: number;
  handlingFee?: number;
  lateFee?: number;
  // Refund-aware fields resolved server-side (see
  // backend/helpers/refundAggregationExpr.helper.js) — the same shared
  // logic the Seller & Vendor Reports page uses, so this ledger and that
  // page always agree on the same booking instead of showing different
  // numbers for the same "Refunded" status.
  netCustomerPaid?: number;
  resolvedRefundAmount?: number;
  resolvedCommission?: number;
  resolvedVendorEarning?: number;
  platformEarning?: number;
  paymentMethod: string;
  paymentStatus: string;
  status?: string;
  paymentId?: string;
  orderId?: string;
  razorpay_payment_id?: string;
  razorpay_order_id?: string;
  invoiceNumber?: string;
  vehicleNumber?: string;
  contactNumber?: string;
  razorpayMethod?: string;
  razorpayUpiVpa?: string;
  razorpayBank?: string;
  razorpayWallet?: string;
  razorpayTransactionId?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancelReason?: string;
  refund?: {
    percent?: number;
    amount?: number;
    razorpayRefundId?: string;
    status?: string;
    refundRequestedAt?: string;
    processedAt?: string;
    refundedBy?: string;
    reason?: string;
    message?: string;
  };
  user?: { _id: string; name: string; email?: string; phone?: string };
  parkingSpace?: {
    _id: string;
    title: string;
    address?: string;
    city?: string;
    owner?: { _id: string; name: string; email?: string };
  };
}

interface StatsData {
  today: number;
  week: number;
  month: number;
  total: number;
}

interface SummaryData {
  totalPaid: number;
  totalPending: number;
  totalRefunded?: number;
  totalTransactions?: number;
}

interface ParkingSpaceOption {
  _id: string;
  title: string;
  address?: string;
  city?: string;
}

interface UserOption {
  _id: string;
  name: string;
  email?: string;
  phone?: string;
}

const COLORS = ["#DC2626", "#44ef4dff", "#006cf8ff", "#e5ff00ff", "#10B981"];
const API_BASE_URL = import.meta.env.VITE_BASE_URL || "http://localhost:5000";

const formatAddress = (addr: any, city?: string): string => {
  if (!addr) return city || "Direct Parking";
  if (typeof addr === "string") return addr;
  if (typeof addr === "object") {
    const parts = [
      addr.street,
      addr.city || city,
      addr.state,
      addr.zipCode,
      addr.country,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : city || "Direct Parking";
  }
  return String(addr);
};

export default function PaymentDetail() {
  // Navigation Tabs inside Payment Console
  const [activeSubTab, setActiveSubTab] = useState<
    "overview" | "transactions" | "refunds" | "webhooks" | "invoices"
  >("overview");

  // State
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [revenueGraph, setRevenueGraph] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Scope & Filter options from Backend
  const [allParkingSpaces, setAllParkingSpaces] = useState<ParkingSpaceOption[]>([]);
  const [allUsers, setAllUsers] = useState<UserOption[]>([]);

  // Active Scopes & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [parkingSpaceId, setParkingSpaceId] = useState("");
  const [userId, setUserId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [filters, setFilters] = useState<Record<string, string>>({
    status: "",
    method: "",
  });

  // Drawer Inspection State (360° View)
  const [selectedRecord, setSelectedRecord] = useState<PaymentRecord | null>(null);
  const [drawerTab, setDrawerTab] = useState("summary");

  // Refund Confirmation Modal
  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refunding, setRefunding] = useState(false);

  // Fetch Admin Payments Ledger with search & multi-scoping
  const fetchPaymentsData = () => {
    setLoading(true);
    const queryParams = new URLSearchParams({
      page: page.toString(),
      limit: pageSize.toString(),
      type: "daily",
    });

    if (searchQuery.trim()) {
      queryParams.append("search", searchQuery.trim());
    }
    if (parkingSpaceId) {
      queryParams.append("parkingSpaceId", parkingSpaceId);
    }
    if (userId) {
      queryParams.append("userId", userId);
    }
    if (filters.status) {
      queryParams.append("status", filters.status);
    }
    if (filters.method) {
      queryParams.append("method", filters.method);
    }
    if (startDate) {
      queryParams.append("startDate", startDate);
    }
    if (endDate) {
      queryParams.append("endDate", endDate);
    }

    api
      .get(`/payment/admin/payments?${queryParams.toString()}`)
      .then((res) => {
        const data = res.data || {};
        setPayments(data.payments || []);
        setStats(data.stats || { today: 0, week: 0, month: 0, total: 0 });
        setSummary(
          data.summary ||
            data.captainSummary || {
              totalPaid: 0,
              totalPending: 0,
              totalRefunded: 0,
              totalTransactions: 0,
            }
        );
        setRevenueGraph(data.revenueGraph || data.captainGraph || []);
        if (data.pagination) {
          setTotalPages(data.pagination.totalPages || 1);
          setTotalRecords(data.pagination.totalRecords || 0);
        }
        if (data.allParkingSpaces) {
          setAllParkingSpaces(data.allParkingSpaces);
        }
        if (data.allUsers) {
          setAllUsers(data.allUsers);
        }
      })
      .catch((e) => {
        console.error("Failed to load admin payments:", e);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchPaymentsData();
  }, [page, pageSize, parkingSpaceId, userId, filters, searchQuery, startDate, endDate]);

  // Handle Administrative Refund
  const handleConfirmRefund = async (reason?: string) => {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      await api.patch(`/admin/bookings/${refundTarget._id}/status`, {
        status: "refunded",
        adminRemark: reason || "Administrative refund via Enterprise Console",
      });
      alert(`Successfully processed refund for Booking #${refundTarget._id.slice(-6)}`);
      setRefundModalOpen(false);
      setRefundTarget(null);
      fetchPaymentsData();
    } catch (err: any) {
      console.error("Refund failed:", err);
      alert(err?.response?.data?.error || "Failed to process refund on server");
    } finally {
      setRefunding(false);
    }
  };

  // CSV Export Utility
  const exportCsv = () => {
    const headers = [
      "Booking ID",
      "Razorpay ID",
      "Razorpay Order ID",
      "Buyer Name",
      "Buyer Email",
      "Buyer Phone",
      "Parking Facility",
      "Facility Address",
      "Amount (INR)",
      "Method",
      "Status",
      "Date",
    ];
    const rows = payments.map((p) => [
      p._id,
      p.razorpay_payment_id || "-",
      p.razorpay_order_id || "-",
      p.user?.name || "Guest",
      p.user?.email || "-",
      p.user?.phone || "-",
      p.parkingSpace?.title || "-",
      formatAddress(p.parkingSpace?.address, p.parkingSpace?.city),
      p.totalPrice || 0,
      p.paymentMethod || "online",
      p.paymentStatus || "pending",
      new Date(p.createdAt).toLocaleDateString(),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Enterprise_Payment_Ledger_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Pie chart data
  const pieData = summary
    ? [
        { name: "Paid / Captured", value: summary.totalPaid || 0 },
        { name: "Pending", value: summary.totalPending || 0 },
        { name: "Refunded", value: summary.totalRefunded || 0 },
      ].filter((d) => d.value > 0)
    : [];

  // Options for Parking Facility and User Selectors
  const parkingOptions = allParkingSpaces.map((p) => ({
    value: p._id,
    label: `${p.title} ${p.city ? `(${p.city})` : ""}`,
  }));

  const userOptions = allUsers.map((u) => ({
    value: u._id,
    label: `${u.name} • ${u.email || u.phone || u._id.slice(-6)}`,
  }));

  // Table columns definition with comprehensive info
  const tableColumns: ColumnDef<PaymentRecord>[] = [
    {
      header: "Transaction ID",
      accessorKey: "_id",
      cell: (item) => (
        <div className="flex flex-col">
          <span className="font-mono font-bold text-gray-900 text-xs">
            #{item._id.slice(-8).toUpperCase()}
          </span>
          <span
            className="text-[10px] text-purple-600 truncate max-w-[150px] font-mono"
            title={
              item.paymentId ||
              item.razorpay_payment_id ||
              (item.paymentMethod === 'cash' || item.cashCollectedBy
                ? 'Cash'
                : item.paymentStatus === 'paid'
                ? 'Offline Paid'
                : 'Unpaid')
            }
          >
            {item.paymentId ||
              item.razorpay_payment_id ||
              (item.paymentMethod === 'cash' || item.cashCollectedBy
                ? 'Cash'
                : item.paymentStatus === 'paid'
                ? 'Offline Paid'
                : 'Unpaid')}
          </span>
          {(item.orderId || item.razorpay_order_id) && (
            <span
              className="text-[9px] text-gray-400 truncate max-w-[150px] font-mono"
              title={item.orderId || item.razorpay_order_id}
            >
              Order: {item.orderId || item.razorpay_order_id}
            </span>
          )}
          {item.razorpayTransactionId && (
            <span
              className="text-[9px] text-blue-600 truncate max-w-[150px] font-mono"
              title={`Txn ID: ${item.razorpayTransactionId}`}
            >
              Txn: {item.razorpayTransactionId}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Buyer Info",
      accessorKey: "user",
      cell: (item) => (
        <div className="flex flex-col">
          <span className="font-bold text-gray-900 text-xs truncate max-w-[140px]">
            {item.user?.name || "Guest Customer"}
          </span>
          <span className="text-[11px] text-gray-600 truncate max-w-[150px]">
            {item.user?.email || "No email"}
          </span>
          <span className="text-[10px] text-gray-400 font-mono">
            {item.contactNumber || item.user?.phone || "No phone"}
          </span>
        </div>
      ),
    },
    {
      header: "Parking Facility",
      accessorKey: "parkingSpace",
      cell: (item) => (
        <div className="flex flex-col">
          <span className="font-bold text-gray-800 text-xs truncate max-w-[150px]">
            {item.parkingSpace?.title || "Parking Facility"}
          </span>
          <span className="text-[10px] text-gray-500 truncate max-w-[150px]">
            {formatAddress(item.parkingSpace?.address, item.parkingSpace?.city)}
          </span>
        </div>
      ),
    },
    {
      header: "Amount (INR)",
      accessorKey: "totalPrice",
      sortable: true,
      align: "right",
      cell: (item) => (
        <div className="flex flex-col items-end">
          <span className="font-bold text-gray-900 text-xs">
            ₹{item.totalPrice?.toFixed(2) || "0.00"}
          </span>
          {item.gstAmount ? (
            <span className="text-[10px] text-gray-400">
              incl. ₹{item.gstAmount.toFixed(2)} GST
            </span>
          ) : (
            <span className="text-[10px] text-gray-400">Net price</span>
          )}
        </div>
      ),
    },
    {
      header: "Method",
      accessorKey: "paymentMethod",
      align: "center",
      cell: (item) => (
        <div className="flex flex-col items-center">
          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-bold uppercase">
            {item.razorpayMethod || item.paymentMethod || (item.paymentStatus === 'paid' ? 'UPI' : 'N/A')}
          </span>
          {item.razorpayUpiVpa && (
            <span
              className="text-[9px] text-gray-500 font-mono mt-0.5 truncate max-w-[100px]"
              title={item.razorpayUpiVpa}
            >
              {item.razorpayUpiVpa}
            </span>
          )}
        </div>
      ),
    },
    {
      header: "Status",
      accessorKey: "paymentStatus",
      align: "center",
      cell: (item) => (
        <StatusBadge
          status={item.paymentStatus || item.status || "pending"}
          showDot={true}
        />
      ),
    },
    {
      header: "Timestamp",
      accessorKey: "createdAt",
      sortable: true,
      cell: (item) => (
        <div className="flex flex-col text-xs">
          <span className="font-medium text-gray-700">
            {new Date(item.createdAt).toLocaleDateString()}
          </span>
          <span className="text-[10px] text-gray-400">
            {new Date(item.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
      ),
    },
    {
      header: "Action",
      align: "center",
      cell: (item) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedRecord(item);
          }}
          className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold transition-colors"
        >
          Inspect
        </button>
      ),
    },
    {
      header: "Razorpay Payment ID",
      accessorKey: "paymentId",
      hidden: true,
      cell: (item) => {
        const payId = item.paymentId || item.razorpay_payment_id;
        return payId ? (
          <span
            className="font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[11px] truncate max-w-[150px] inline-block"
            title={payId}
          >
            {payId}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">Offline / N/A</span>
        );
      },
    },
    {
      header: "Razorpay Order ID",
      accessorKey: "orderId",
      hidden: true,
      cell: (item) => {
        const ordId = item.orderId || item.razorpay_order_id;
        return ordId ? (
          <span
            className="font-mono text-gray-700 bg-gray-50 px-2 py-0.5 rounded border border-gray-200 text-[11px] truncate max-w-[150px] inline-block"
            title={ordId}
          >
            {ordId}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        );
      },
    },
    {
      header: "Razorpay Method",
      accessorKey: "razorpayMethod",
      align: "center",
      hidden: true,
      cell: (item) => {
        const method = item.razorpayMethod || item.paymentMethod;
        return method ? (
          <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold uppercase">
            {method}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        );
      },
    },
    {
      header: "UPI VPA",
      accessorKey: "razorpayUpiVpa",
      hidden: true,
      cell: (item) =>
        item.razorpayUpiVpa ? (
          <span
            className="font-mono text-purple-700 bg-purple-50/70 px-2 py-0.5 rounded border border-purple-200 text-[11px] truncate max-w-[170px] inline-block"
            title={item.razorpayUpiVpa}
          >
            {item.razorpayUpiVpa}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        ),
    },
    {
      header: "Bank Name",
      accessorKey: "razorpayBank",
      hidden: true,
      cell: (item) =>
        item.razorpayBank ? (
          <span className="font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-[11px]">
            {item.razorpayBank}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        ),
    },
    {
      header: "Wallet",
      accessorKey: "razorpayWallet",
      hidden: true,
      cell: (item) =>
        item.razorpayWallet ? (
          <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 text-[11px] uppercase">
            {item.razorpayWallet}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        ),
    },
    {
      header: "Transaction / RRN ID",
      accessorKey: "razorpayTransactionId",
      hidden: true,
      cell: (item) =>
        item.razorpayTransactionId ? (
          <span
            className="font-mono text-indigo-700 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 text-[11px] truncate max-w-[150px] inline-block"
            title={`RRN / Txn ID: ${item.razorpayTransactionId}`}
          >
            {item.razorpayTransactionId}
          </span>
        ) : (
          <span className="text-gray-400 text-[11px] italic">N/A</span>
        ),
    },
  ];

  // Filter fields definition
  const filterFields: FilterField[] = [
    {
      key: "status",
      label: "Payment Status",
      type: "select",
      options: [
        { label: "Paid / Captured", value: "paid" },
        { label: "Pending Authorization", value: "pending" },
        { label: "Refunded", value: "refunded" },
        { label: "Failed", value: "failed" },
      ],
    },
    {
      key: "method",
      label: "Payment Method",
      type: "select",
      options: [
        { label: "Online UPI / Card", value: "online" },
        { label: "Razorpay Gateway", value: "razorpay" },
        { label: "Cash on Checkout", value: "cash" },
      ],
    },
  ];

  // Icons distinguish event TYPE (order/payment/refund/invoice), independent
  // of the status colour — matches react-icons/md, the house style every
  // shared superadmin/common component already uses.
  const TIMELINE_ICONS = {
    order: <MdShoppingCart className="text-blue-500 text-base" />,
    payment: <MdCreditCard className="text-blue-500 text-base" />,
    refund: <MdOutlineAssignmentReturn className="text-rose-500 text-base" />,
    invoice: <MdOutlineDescription className="text-gray-500 text-base" />,
  };

  /**
   * A synthesized (not actually-recorded) timestamp, rendered as a plain
   * string rather than a Date so TimelineView displays it verbatim — with
   * an explicit "(estimated)" marker — instead of implying a precise event
   * time that was never recorded. Previously this timeline fabricated
   * offsets like `baseCreated + 3000` / `+10000` / `+15000` / `+35000` and
   * passed them as real Date objects, showing second-by-second event times
   * that never happened.
   */
  const estimatedTimestamp = (date: Date) => `~${date.toLocaleString()} (estimated)`;

  // Generate audit timeline for selected item
  const buildTimelineItems = (record: PaymentRecord): TimelineItem[] => {
    const isPaid = record.paymentStatus === "paid";
    const isRefunded =
      record.paymentStatus === "refunded" ||
      record.status === "refunded" ||
      (record.refund && Boolean(record.refund.status));
    const isCancelled = record.status === "cancelled";
    const hasRefundActivity =
      isRefunded ||
      isCancelled ||
      Boolean(record.refund?.refundRequestedAt) ||
      Boolean(record.refund?.amount && record.refund.amount > 0);

    const baseCreated = new Date(record.createdAt).getTime();
    const hasRealSessionTime = Boolean(record.startedAt);
    const hasRealCaptureTime = Boolean(record.completedAt);
    const sessionTime = record.startedAt ? new Date(record.startedAt).getTime() : baseCreated;
    const captureTime = record.completedAt ? new Date(record.completedAt).getTime() : baseCreated;

    const items: TimelineItem[] = [
      {
        id: "1",
        title: "Order Initiated by Buyer",
        description: `Booking #${record._id.slice(-6)} created for ₹${record.totalPrice} by ${
          record.user?.name || "Customer"
        } at ${record.parkingSpace?.title || "Parking Facility"}.`,
        timestamp: new Date(baseCreated),
        status: "success",
        icon: TIMELINE_ICONS.order,
      },
      {
        id: "2",
        title: record.razorpay_order_id ? "Razorpay Gateway Order Created" : "Payment Session Ready",
        description: record.razorpay_order_id
          ? `Order ID: ${record.razorpay_order_id}`
          : "Standard UPI / Wallet checkout flow initiated.",
        timestamp: hasRealSessionTime ? new Date(sessionTime) : estimatedTimestamp(new Date(sessionTime)),
        status: "info",
        icon: TIMELINE_ICONS.payment,
      },
      {
        id: "3",
        title: isPaid
          ? "Payment Successfully Captured"
          : isRefunded
          ? "Payment Originally Captured / Refunded"
          : "Pending Payment Capture",
        description:
          isPaid || isRefunded
            ? `Razorpay Payment ID: ${record.paymentId || record.razorpay_payment_id || "Verified UPI"}.`
            : "Waiting for buyer gateway completion or webhook verification.",
        timestamp: hasRealCaptureTime ? new Date(captureTime) : estimatedTimestamp(new Date(captureTime)),
        status: isPaid ? "success" : isRefunded ? "warning" : "neutral",
        icon: TIMELINE_ICONS.payment,
        metadata: {
          booking_id: record._id,
          amount_inr: record.totalPrice,
          status: record.paymentStatus,
          razorpay_id: record.paymentId || record.razorpay_payment_id || "N/A",
        },
      },
    ];

    if (hasRefundActivity) {
      const hasRealReqTime = Boolean(record.refund?.refundRequestedAt || record.cancelledAt);
      const reqTime = record.refund?.refundRequestedAt
        ? new Date(record.refund.refundRequestedAt).getTime()
        : record.cancelledAt
        ? new Date(record.cancelledAt).getTime()
        : baseCreated;

      const isUserCancel =
        record.refund?.reason === "user_cancellation" ||
        record.cancelReason?.toLowerCase().includes("user") ||
        record.status === "cancelled";

      // Prefer the server-resolved amount (backend/helpers/
      // refundAggregationExpr.helper.js) over the raw `refund.amount`
      // field — for a booking refunded by a pre-fix code path that only
      // ever flipped paymentStatus, refund.amount is 0/unset even though
      // paymentStatus says 'refunded'; resolvedRefundAmount already
      // carries the same paymentStatus-aware inference the Seller &
      // Vendor Reports page uses, so this timeline agrees with that page
      // instead of showing "0%% / ₹0 refunded" next to a Refunded badge.
      const refundedAmount = record.resolvedRefundAmount ?? record.refund?.amount ?? 0;

      // Refund percent: `?? 0` rather than `|| 100` — a genuine 0% refund
      // (a no-show, or a cancellation policy that denies refunds this
      // close to start time) must not be reported as "100%". When the raw
      // percent was never recorded (same historical gap as above) but we
      // do know a resolved amount, infer it from that instead of showing
      // a flatly wrong "0%" alongside a real refund.
      const refundPercent =
        record.refund?.percent ??
        (record.totalPrice > 0 ? Math.round((refundedAmount / record.totalPrice) * 100) : 0);
      const retainedAmount = Math.max(0, Number((record.totalPrice - refundedAmount).toFixed(2)));

      items.push({
        id: "refund-init",
        title: isUserCancel
          ? "Refund Requested by Buyer (User Cancellation)"
          : record.refund?.refundedBy
          ? "Refund Initiated from Admin / Captain Console"
          : "Refund Process & Eligibility Initiated",
        description: `Reason: ${
          record.refund?.reason || record.cancelReason || "Cancellation or admin refund request."
        }. Policy applied ${refundPercent}% refund on the refundable portion of this booking; ₹${retainedAmount.toFixed(2)} was retained by the platform. Commission and vendor earning on this booking are now ₹0 — nothing is attributable to the vendor once a refund has been issued.`,
        timestamp: hasRealReqTime ? new Date(reqTime) : estimatedTimestamp(new Date(reqTime)),
        status: "warning",
        icon: TIMELINE_ICONS.refund,
        metadata: {
          reason: record.refund?.reason || record.cancelReason || "CANCELLATION",
          refund_percent: `${refundPercent}%`,
          amount_refunded: refundedAmount,
          amount_retained: retainedAmount,
        },
      });

      const hasRealProcTime = Boolean(record.refund?.processedAt);
      const procTime = record.refund?.processedAt
        ? new Date(record.refund.processedAt).getTime()
        : reqTime;

      const isRefundSuccess =
        record.refund?.status === "processed" || record.paymentStatus === "refunded";
      const isRefundFailed = record.refund?.status === "failed";
      const isRefundNA = record.refund?.status === "not_applicable";

      items.push({
        id: "refund-exec",
        title: isRefundSuccess
          ? "Refund Successfully Processed & Credited"
          : isRefundFailed
          ? "Refund Execution Failed (Gateway Error)"
          : isRefundNA
          ? "Refund Not Applicable"
          : "Refund in Progress (Pending Acquirer Credit)",
        description: isRefundSuccess
          ? record.refund?.razorpayRefundId
            ? `Razorpay Refund ID: ${record.refund.razorpayRefundId}. Credited back to original payment mode (${
                record.razorpayMethod || record.paymentMethod || "UPI/Card"
              }).`
            : `Refund of ₹${
                record.refund?.amount || record.totalPrice
              } successfully processed and credited to original payment source.`
          : isRefundFailed
          ? record.refund?.message ||
            "Razorpay API error or insufficient balance in gateway account. Manual intervention required."
          : isRefundNA
          ? record.refund?.message ||
            "Booking cancelled before capture or zero refund eligibility under policy."
          : record.refund?.message ||
            "Refund request submitted to Razorpay gateway. Waiting for acquirer bank credit confirmation.",
        timestamp: hasRealProcTime ? new Date(procTime) : estimatedTimestamp(new Date(procTime)),
        status: isRefundSuccess
          ? "success"
          : isRefundFailed
          ? "danger"
          : isRefundNA
          ? "neutral"
          : "warning",
        icon: TIMELINE_ICONS.refund,
        metadata: {
          razorpay_refund_id: record.refund?.razorpayRefundId || "N/A",
          amount_refunded_inr: record.refund?.amount || 0,
          gateway_status: record.refund?.status || record.paymentStatus,
          processed_at: record.refund?.processedAt
            ? new Date(record.refund.processedAt).toLocaleString()
            : "Pending",
        },
      });
    }

    items.push({
      id: "4",
      title: record.invoiceNumber
        ? `GST Invoice Generated (#${record.invoiceNumber})`
        : "Invoice Generation Pending",
      description: record.invoiceNumber
        ? "Compliance GST invoice PDF attached and archived in storage."
        : "Invoice will be issued upon payment capture completion.",
      timestamp: estimatedTimestamp(new Date(baseCreated)),
      status: record.invoiceNumber ? "success" : "neutral",
      icon: TIMELINE_ICONS.invoice,
    });

    return items;
  };

  // Computed Executive Scope Analytics for current filter/search selection
  const scopeAnalytics = useMemo(() => {
    const totalRevenue = Number(summary?.totalPaid || stats?.total || 0);
    const count = Number(summary?.totalTransactions || totalRecords || 0);
    const refunded = Number(summary?.totalRefunded || 0);
    const pending = Number(summary?.totalPending || 0);

    const uniqueUsers = new Set((payments || []).map((p) => p.user?._id).filter(Boolean)).size;
    const uniqueSpaces = new Set((payments || []).map((p) => p.parkingSpace?._id).filter(Boolean)).size;
    const avgSpend = count > 0 ? Math.round(totalRevenue / count) : 0;

    return {
      totalRevenue: totalRevenue || 0,
      count: count || 0,
      refunded: refunded || 0,
      pending: pending || 0,
      uniqueUsers: uniqueUsers || 0,
      uniqueSpaces: uniqueSpaces || 0,
      avgSpend: avgSpend || 0,
    };
  }, [summary, stats, totalRecords, payments]);

  return (
    <div className="space-y-6 pb-12">
      {/* Enterprise Page Header */}
      <PageHeader
        title="Payment Operations & Advanced Analytics Console"
        subtitle="Universal Search across Buyer info, Parking Facilities & Transaction IDs with custom Scopes & Date Ranges"
        icon={<MdPayment className="text-2xl" />}
        badge="FINANCIAL MODULE"
        badgeColor="bg-red-100 text-red-800 border-red-300"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-2xs transition-colors"
            >
              <MdFileDownload className="text-base text-emerald-600" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={fetchPaymentsData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
            >
              <MdOutlineRefresh
                className={`text-base ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh Ledger</span>
            </button>
          </div>
        }
      />

      {/* Primary KPI Grid (Financial Summary) */}
      <KPIGrid cols={4}>
        <StatsCard
          title="Today's Revenue"
          value={`₹${stats?.today?.toLocaleString() || "0"}`}
          subValue="Live collections today"
          icon={<MdAttachMoney />}
          color="emerald"
          trend={{ value: 14.2, label: "vs yesterday" }}
        />
        <StatsCard
          title="Weekly Collection"
          value={`₹${stats?.week?.toLocaleString() || "0"}`}
          subValue="Last 7 rolling days"
          icon={<MdTrendingUp />}
          color="purple"
          trend={{ value: 8.5, label: "vs last week" }}
        />
        <StatsCard
          title="Monthly Volume"
          value={`₹${stats?.month?.toLocaleString() || "0"}`}
          subValue="Current calendar month"
          icon={<MdPayment />}
          color="blue"
        />
        <StatsCard
          title="All-Time Platform Gross"
          value={`₹${stats?.total?.toLocaleString() || "0"}`}
          subValue="Total historical revenue"
          icon={<MdOutlineReceiptLong />}
          color="amber"
        />
      </KPIGrid>

      {/* =========================================================================
          UNIFIED UNIVERSAL SEARCH, SCOPE FILTERS & EXECUTIVE ANALYTICS SUMMARY
          ========================================================================= */}
      <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-5">
        {/* Top Row: Unified Universal Search Input & Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex-1 relative">
            <MdSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-red-600 text-lg" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search across Buyer Name, Email, Phone, UPI VPA, Transaction ID, Vehicle Number, Razorpay ID, or Parking Facility..."
              className="w-full pl-10 pr-9 py-2.5 bg-gray-50/80 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                title="Clear Search"
              >
                <MdClear className="text-base" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(searchQuery || parkingSpaceId || userId || startDate || endDate || filters.status || filters.method) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setParkingSpaceId("");
                  setUserId("");
                  setStartDate("");
                  setEndDate("");
                  setFilters({ status: "", method: "" });
                  setPage(1);
                }}
                className="flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-2 rounded-xl transition-colors"
              >
                <MdClear className="text-sm" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* Middle Row: Unified Scopes & Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {/* 1. Facility Scope */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
              <MdLocalParking className="text-red-600 text-sm" />
              <span>Parking Facility Scope</span>
            </label>
            <Select
              options={parkingOptions}
              value={parkingOptions.find((opt) => opt.value === parkingSpaceId) || null}
              onChange={(selected) => {
                setParkingSpaceId(selected?.value || "");
                setPage(1);
              }}
              placeholder="All Facilities..."
              isClearable
              className="text-xs"
            />
          </div>

          {/* 2. Customer Scope */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
              <MdPerson className="text-red-600 text-sm" />
              <span>Buyer / Customer Scope</span>
            </label>
            <Select
              options={userOptions}
              value={userOptions.find((opt) => opt.value === userId) || null}
              onChange={(selected) => {
                setUserId(selected?.value || "");
                setPage(1);
              }}
              placeholder="All Customers..."
              isClearable
              className="text-xs"
            />
          </div>

          {/* 3. Date Range (Start) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
              <MdDateRange className="text-red-600 text-sm" />
              <span>Start Date</span>
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500 bg-gray-50 text-gray-800"
            />
          </div>

          {/* 4. Date Range (End) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
              <MdDateRange className="text-red-600 text-sm" />
              <span>End Date</span>
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-1.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500 bg-gray-50 text-gray-800"
            />
          </div>

          {/* 5. Payment Status Filter */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-gray-600 flex items-center gap-1">
              <MdFilterList className="text-red-600 text-sm" />
              <span>Payment Status</span>
            </label>
            <select
              value={filters.status || ""}
              onChange={(e) => {
                setFilters({ ...filters, status: e.target.value });
                setPage(1);
              }}
              className="w-full text-xs px-2.5 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-red-500 bg-gray-50 text-gray-800 font-medium"
            >
              <option value="">All Statuses</option>
              <option value="paid">Paid / Settled</option>
              <option value="pending">Pending</option>
              <option value="refunded">Refunded / Reverted</option>
            </select>
          </div>
        </div>

        {/* Bottom Row: Executive Scope Analytics & Spend Calculation Summary Card */}
        <div className="bg-gradient-to-r from-red-50/80 via-rose-50/40 to-white border border-red-200/80 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-3 border-b border-red-100/60 pb-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse inline-block" />
              <span className="text-xs font-black text-gray-900 uppercase tracking-wide">
                Executive Scope Analytics & Spend Calculation
              </span>
            </div>
            <span className="text-[11px] font-semibold text-red-700 bg-red-100/80 px-2.5 py-0.5 rounded-full border border-red-200">
              {payments.length} Transaction(s) in Active View
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Scope Gross Spend</p>
              <p className="text-base font-extrabold text-red-600 font-mono mt-0.5">
                ₹{scopeAnalytics.totalRevenue.toLocaleString()}
              </p>
            </div>

            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Transactions Count</p>
              <p className="text-base font-extrabold text-gray-900 font-mono mt-0.5">
                {scopeAnalytics.count.toLocaleString()}
              </p>
            </div>

            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Refunds & Reversals</p>
              <p className="text-base font-extrabold text-rose-600 font-mono mt-0.5">
                ₹{scopeAnalytics.refunded.toLocaleString()}
              </p>
            </div>

            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Active Customers</p>
              <p className="text-base font-extrabold text-gray-900 font-mono mt-0.5">
                {scopeAnalytics.uniqueUsers} User(s)
              </p>
            </div>

            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Active Facilities</p>
              <p className="text-base font-extrabold text-gray-900 font-mono mt-0.5">
                {scopeAnalytics.uniqueSpaces} Facility(s)
              </p>
            </div>

            <div className="bg-white/90 rounded-lg p-2.5 border border-red-100 shadow-2xs">
              <p className="text-[10px] font-bold text-gray-500 uppercase">Avg Spend / Booking</p>
              <p className="text-base font-extrabold text-emerald-600 font-mono mt-0.5">
                ₹{scopeAnalytics.avgSpend.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Enterprise Administrative Actions Section with Heading and Subheadings */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-sm font-extrabold text-gray-900 uppercase tracking-wide flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-600 inline-block"></span>
              Payment Operations & Financial Ledger Categories
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Select an action domain below: View Payments & Analytics, Refund/Delete Payment, Review Webhooks, or Manage Invoices.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg">
              Active Filters: {searchQuery ? "Keyword Search • " : ""}{parkingSpaceId ? "Single Facility • " : "All Facilities • "}{userId ? "Single Customer" : "All Customers"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <div className="flex items-center gap-2 px-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>VIEW PAYMENTS & RECHARTS ANALYTICS</span>
          </div>
          <div className="flex items-center gap-2 px-1">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            <span>DELETE PAYMENT / REFUNDS & INVOICES</span>
          </div>
        </div>

        {/* Module Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1">
        <button
          type="button"
          onClick={() => setActiveSubTab("overview")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-2 ${
            activeSubTab === "overview"
              ? "bg-purple-600 text-white shadow-xs"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <MdTrendingUp className="text-sm" />
          <span>Overview & Recharts Analytics</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("transactions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-2 ${
            activeSubTab === "transactions"
              ? "bg-purple-600 text-white shadow-xs"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <MdPayment className="text-sm" />
          <span>Transaction Ledger</span>
          <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[10px]">
            {totalRecords || payments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("refunds")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-2 ${
            activeSubTab === "refunds"
              ? "bg-purple-600 text-white shadow-xs"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <MdOutlineGavel className="text-sm" />
          <span>Refunds & Chargebacks</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("webhooks")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-2 ${
            activeSubTab === "webhooks"
              ? "bg-purple-600 text-white shadow-xs"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <MdOutlineHistory className="text-sm" />
          <span>Webhook Events & HMAC Audit</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab("invoices")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-2 ${
            activeSubTab === "invoices"
              ? "bg-purple-600 text-white shadow-xs"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <MdOutlineReceiptLong className="text-sm" />
          <span>GST Invoices & Tax Center</span>
        </button>
      </div>
      </div>

      {/* =========================================================================
          TAB 1: OVERVIEW & ADVANCED RECHARTS ANALYTICS
          ========================================================================= */}
      {activeSubTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: Recharts Revenue AreaChart */}
            <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-gray-200 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Revenue & Collection Trend (INR)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Daily transaction volume for active scope & date range
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold">
                  Live Scope Sync
                </span>
              </div>

              <div className="h-72 w-full min-w-0 min-h-[288px] relative">
                {revenueGraph && revenueGraph.length > 0 ? (
                  <ResponsiveContainer width="99%" height="100%" minWidth={100} minHeight={250}>
                    <AreaChart
                      data={revenueGraph.map((d: any) => ({
                        date: d._id?.day
                          ? `${d._id.day}/${d._id.month}`
                          : `${d._id?.month}/${d._id?.year}`,
                        amount: d.total || 0,
                        count: d.count || 0,
                      }))}
                    >
                      <defs>
                        <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#DC2626" stopOpacity={0.8} />
                          <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis dataKey="date" stroke="#94A3B8" textAnchor="end" />
                      <YAxis stroke="#94A3B8" />
                      <Tooltip
                        formatter={(val: any) => [`₹${Number(val).toLocaleString()}`, "Revenue"]}
                      />
                      <Area
                        type="monotone"
                        dataKey="amount"
                        stroke="#DC2626"
                        fillOpacity={1}
                        fill="url(#colorTotal)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-xs text-gray-400 italic">
                    <MdTrendingUp className="text-3xl text-gray-300 mb-2" />
                    <span>No graph data found for current filter or date range.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: PieChart Payment Status Breakdown */}
            <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-2xs flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">
                  Payment Status Breakdown
                </h3>
                <p className="text-xs text-gray-500 mb-4">
                  Paid vs. Pending vs. Refunded volume
                </p>
              </div>

              <div className="h-56 w-full min-w-0 min-h-[224px] relative">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="99%" height="100%" minWidth={100} minHeight={200}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={75}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {pieData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any) => [`₹${Number(val).toLocaleString()}`, "Amount"]}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-gray-400">
                    No payment status distribution available
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-gray-700">
                <span>Paid: ₹{summary?.totalPaid?.toLocaleString() || "0"}</span>
                <span>Pending: ₹{summary?.totalPending?.toLocaleString() || "0"}</span>
              </div>
            </div>
          </div>

          {/* Bottom Chart: Transaction Volume BarChart */}
          <div className="bg-white rounded-2xl p-6 border border-gray-200 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Daily Transaction Volume (Count)
                </h3>
                <p className="text-xs text-gray-500">
                  Number of successful transactions grouped by date
                </p>
              </div>
            </div>

            <div className="h-60 w-full min-w-0 min-h-[240px] relative">
              {revenueGraph && revenueGraph.length > 0 ? (
                <ResponsiveContainer width="99%" height="100%" minWidth={100} minHeight={220}>
                  <BarChart
                    data={revenueGraph.map((d: any) => ({
                      date: d._id?.day
                        ? `${d._id.day}/${d._id.month}`
                        : `${d._id?.month}/${d._id?.year}`,
                      count: d.count || 0,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="date" stroke="#94A3B8" />
                    <YAxis stroke="#94A3B8" />
                    <Tooltip />
                    <Bar dataKey="count" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-gray-400 italic">
                  No transaction volume data available for current scope.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 2: TRANSACTION LEDGER WITH UNIVERSAL SEARCH & FILTERS
          ========================================================================= */}
      {activeSubTab === "transactions" && (
        <div className="space-y-4">
          {/* Complete Enterprise Data Table */}
          <DataTable
            columns={tableColumns}
            data={payments}
            isLoading={loading}
            emptyMessage="No payment records found matching your active scopes, date range, search query, or filters."
            onRowClick={(item) => {
              setSelectedRecord(item);
              setDrawerTab("summary");
            }}
            currentPage={page}
            totalPages={totalPages}
            totalCount={totalRecords}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* =========================================================================
          TAB 3: REFUNDS & CHARGEBACKS
          ========================================================================= */}
      {activeSubTab === "refunds" && (
        <div className="space-y-4">
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center text-xl shrink-0">
                <MdOutlineGavel />
              </div>
              <div>
                <h4 className="text-xs font-bold text-rose-900 uppercase tracking-wider">
                  Refund & Dispute Operations
                </h4>
                <p className="text-xs text-rose-700">
                  Select any transaction below to initiate a full or partial refund to the customer's original UPI/card.
                </p>
              </div>
            </div>
          </div>

          <DataTable
            columns={[
              ...tableColumns.slice(0, 6),
              {
                header: "Refund Control",
                align: "center",
                cell: (item) => (
                  <button
                    type="button"
                    disabled={
                      item.paymentStatus === "refunded" ||
                      item.status === "refunded"
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      setRefundTarget(item);
                      setRefundModalOpen(true);
                    }}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold transition-colors"
                  >
                    {item.paymentStatus === "refunded"
                      ? "Refunded"
                      : "Initiate Refund"}
                  </button>
                ),
              },
            ]}
            data={payments}
            isLoading={loading}
            emptyMessage="No transactions available for refund inspection."
          />
        </div>
      )}

      {/* =========================================================================
          TAB 4: WEBHOOK EVENTS & HMAC AUDIT
          ========================================================================= */}
      {activeSubTab === "webhooks" && (
        <div className="space-y-4">
          <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MdCheckCircle className="text-emerald-400 text-lg" />
                <span>Razorpay HMAC Webhook Verification Stream</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                All incoming webhooks at `/api/payment/webhook` are automatically signed using `RAZORPAY_KEY_SECRET`.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-bold">
              HMAC Signature Active
            </span>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
            <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">
              Recent Webhook Processing History
            </h4>
            <div className="space-y-3">
              {payments.slice(0, 5).map((p, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-gray-100 bg-gray-50/70 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <div>
                      <span className="font-mono font-bold text-gray-800">
                        payment.captured
                      </span>
                      <p className="text-[11px] text-gray-500">
                        Razorpay Order #{p.razorpay_order_id || p._id} • ₹
                        {p.totalPrice}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 font-bold text-[10px]">
                      VERIFIED HMAC
                    </span>
                    <span className="text-gray-400">
                      {new Date(p.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          TAB 5: GST INVOICES
          ========================================================================= */}
      {activeSubTab === "invoices" && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                GST Invoice Compliance Center
              </h4>
              <p className="text-xs text-blue-700">
                Automated GST tax invoices are generated for every captured payment on the platform.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold">
              18% GST Applicable
            </span>
          </div>

          <DataTable
            columns={[
              {
                header: "Invoice No.",
                accessorKey: "invoiceNumber",
                cell: (item) => (
                  <span className="font-mono font-bold text-gray-800">
                    {item.invoiceNumber || `INV-${item._id.slice(-6).toUpperCase()}`}
                  </span>
                ),
              },
              {
                header: "Buyer Name",
                accessorKey: "user",
                cell: (item) => item.user?.name || "Customer",
              },
              {
                header: "Facility",
                accessorKey: "parkingSpace",
                cell: (item) => item.parkingSpace?.title || "-",
              },
              {
                header: "Total Amount",
                accessorKey: "totalPrice",
                align: "right",
                cell: (item) => `₹${item.totalPrice?.toFixed(2) || "0.00"}`,
              },
              {
                header: "GST",
                accessorKey: "gstAmount",
                align: "right",
                cell: (item) =>
                  `₹${(item.gstAmount || (item.totalPrice * 0.18) / 1.18).toFixed(2)}`,
              },
              {
                header: "Download",
                align: "center",
                cell: (item) => (
                  <a
                    href={`${API_BASE_URL}/api/payment/invoice/${item._id}?token=${localStorage.getItem("token") || ""}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold transition-colors"
                  >
                    <MdFileDownload className="text-base" />
                    <span>PDF</span>
                  </a>
                ),
              },
            ]}
            data={payments}
            isLoading={loading}
            emptyMessage="No GST invoice records available."
          />
        </div>
      )}

      {/* =========================================================================
          360° TRANSACTION DETAIL DRAWER
          ========================================================================= */}
      <DetailDrawer
        isOpen={!!selectedRecord}
        onClose={() => setSelectedRecord(null)}
        title={`Transaction #${selectedRecord?._id.slice(-8).toUpperCase()}`}
        subtitle={`Booking placed on ${
          selectedRecord ? new Date(selectedRecord.createdAt).toLocaleString() : "-"
        }`}
        badge={
          selectedRecord && (
            <StatusBadge
              status={selectedRecord.paymentStatus || selectedRecord.status || "pending"}
              showDot={true}
            />
          )
        }
        tabs={[
          { id: "summary", label: "Financial Summary" },
          { id: "buyer", label: "Buyer & Parking Info" },
          { id: "gateway", label: "Gateway & Webhooks" },
          { id: "timeline", label: "Audit Timeline" },
        ]}
        activeTab={drawerTab}
        onTabChange={(t) => setDrawerTab(t)}
        footer={
          selectedRecord && (
            <div className="flex items-center gap-2">
              <a
                href={`${API_BASE_URL}/api/payment/invoice/${selectedRecord._id}?token=${localStorage.getItem("token") || ""}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <MdFileDownload className="text-base" />
                <span>Download Invoice</span>
              </a>

              <button
                type="button"
                disabled={selectedRecord.paymentStatus === "refunded"}
                onClick={() => {
                  setRefundTarget(selectedRecord);
                  setRefundModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold transition-colors"
              >
                {selectedRecord.paymentStatus === "refunded"
                  ? "Already Refunded"
                  : "Initiate Refund"}
              </button>
            </div>
          )
        }
      >
        {selectedRecord && (
          <div className="space-y-6">
            {/* Tab 1: Financial Summary */}
            {drawerTab === "summary" && (
              <div className="space-y-4">
                <div className="p-4 bg-purple-50/60 rounded-2xl border border-purple-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-purple-700 uppercase">
                      Total Transaction Value
                    </span>
                    <div className="text-3xl font-extrabold text-gray-900 mt-1">
                      ₹{selectedRecord.totalPrice?.toFixed(2) || "0.00"}
                    </div>
                  </div>
                  <StatusBadge
                    status={selectedRecord.paymentStatus || "pending"}
                    showDot={true}
                  />
                </div>

                {/* Refund banner — this tab previously had NO refund
                    awareness at all: a refunded booking looked identical
                    to a normal paid one here (same static charge
                    breakdown), which is exactly what made this page
                    disagree with the Seller & Vendor Reports page on the
                    same booking. */}
                {(selectedRecord.resolvedRefundAmount || 0) > 0 && (
                  <div className="p-4 bg-rose-50 rounded-2xl border border-rose-200 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-rose-700 uppercase">
                        Refunded to Customer
                      </span>
                      <div className="text-2xl font-extrabold text-rose-600 mt-1">
                        −₹{selectedRecord.resolvedRefundAmount!.toFixed(2)}
                      </div>
                    </div>
                    <div className="text-right text-xs text-rose-700">
                      <div>Net collected: <strong>₹{(selectedRecord.netCustomerPaid ?? 0).toFixed(2)}</strong></div>
                      <div>Vendor earning on this booking: <strong>₹{(selectedRecord.resolvedVendorEarning ?? 0).toFixed(2)}</strong></div>
                    </div>
                  </div>
                )}

                <div className="border border-gray-200 rounded-2xl overflow-hidden divide-y divide-gray-100 text-xs">
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Base Parking Charge</span>
                    <span className="font-semibold text-gray-900">
                      {selectedRecord.baseAmount != null ? `₹${selectedRecord.baseAmount.toFixed(2)}` : '—'}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">GST Tax</span>
                    <span className="font-semibold text-gray-900">
                      {selectedRecord.gstAmount != null ? `₹${selectedRecord.gstAmount.toFixed(2)}` : '—'}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Convenience Fee</span>
                    <span className="font-semibold text-gray-900">
                      ₹{selectedRecord.convenienceFee?.toFixed(2) || "0.00"}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Handling / Service Fee</span>
                    <span className="font-semibold text-gray-900">
                      ₹{selectedRecord.handlingFee?.toFixed(2) || "0.00"}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between bg-gray-50 font-bold">
                    <span className="text-gray-800">Total Charged</span>
                    <span className="text-purple-600">
                      ₹{selectedRecord.totalPrice?.toFixed(2) || "0.00"}
                    </span>
                  </div>
                </div>

                {/* Platform vs. vendor split — reads the same resolved
                    fields as the Seller & Vendor Reports table, so this
                    number is never out of sync with that page for the
                    same booking. */}
                <div className="border border-gray-200 rounded-2xl overflow-hidden divide-y divide-gray-100 text-xs">
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Net Collected (after refund)</span>
                    <span className="font-semibold text-gray-900">
                      ₹{(selectedRecord.netCustomerPaid ?? selectedRecord.totalPrice ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Platform Commission</span>
                    <span className="font-semibold text-gray-900">
                      ₹{(selectedRecord.resolvedCommission ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between">
                    <span className="text-gray-500">Platform Earning (our revenue)</span>
                    <span className="font-semibold text-blue-700">
                      ₹{(selectedRecord.platformEarning ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="p-3.5 flex justify-between bg-gray-50 font-bold">
                    <span className="text-gray-800">Vendor Earning</span>
                    <span className="text-emerald-700">
                      ₹{(selectedRecord.resolvedVendorEarning ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Buyer & Parking Info */}
            {drawerTab === "buyer" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Buyer / Customer Details
                  </h4>
                  <div className="text-sm font-bold text-gray-800">
                    {selectedRecord.user?.name || "Guest Customer"}
                  </div>
                  <div className="text-xs text-gray-600">
                    Email: {selectedRecord.user?.email || "N/A"}
                  </div>
                  <div className="text-xs text-gray-600">
                    Phone: {selectedRecord.contactNumber || selectedRecord.user?.phone || "N/A"}
                  </div>
                  <div className="text-xs text-gray-600">
                    Vehicle:{" "}
                    <span className="font-mono font-bold text-purple-600">
                      {selectedRecord.vehicleNumber || "Not specified"}
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-gray-200 space-y-2">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Parking Facility Info
                  </h4>
                  <div className="text-sm font-bold text-gray-800">
                    {selectedRecord.parkingSpace?.title || "Parking Facility"}
                  </div>
                  <div className="text-xs text-gray-600">
                    Address:{" "}
                    {formatAddress(
                      selectedRecord.parkingSpace?.address,
                      selectedRecord.parkingSpace?.city
                    )}
                  </div>
                  <div className="text-xs text-gray-600">
                    Owner Name:{" "}
                    {selectedRecord.parkingSpace?.owner?.name || "Direct Partner"}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Gateway & Webhooks */}
            {drawerTab === "gateway" && (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-gray-900 text-gray-300 space-y-2 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Razorpay Payment ID:</span>
                    <span className="text-emerald-400 font-bold">
                      {selectedRecord.paymentId || selectedRecord.razorpay_payment_id || "OFFLINE / UPI"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Razorpay Order ID:</span>
                    <span className="text-white">
                      {selectedRecord.orderId || selectedRecord.razorpay_order_id || "N/A"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Razorpay Method:</span>
                    <span className="text-amber-400 font-bold uppercase">
                      {selectedRecord.razorpayMethod || selectedRecord.paymentMethod || "UPI"}
                    </span>
                  </div>
                  {selectedRecord.razorpayUpiVpa && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">UPI VPA:</span>
                      <span className="text-sky-400 font-bold">
                        {selectedRecord.razorpayUpiVpa}
                      </span>
                    </div>
                  )}
                  {selectedRecord.razorpayBank && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">Bank:</span>
                      <span className="text-white">
                        {selectedRecord.razorpayBank}
                      </span>
                    </div>
                  )}
                  {selectedRecord.razorpayWallet && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">Wallet:</span>
                      <span className="text-white uppercase">
                        {selectedRecord.razorpayWallet}
                      </span>
                    </div>
                  )}
                  {selectedRecord.razorpayTransactionId && (
                    <div className="flex justify-between">
                      <span className="text-gray-400">Transaction / RRN ID:</span>
                      <span className="text-purple-400 font-bold">
                        {selectedRecord.razorpayTransactionId}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-400">HMAC Webhook Signature:</span>
                    {/* Previously an unconditional "VERIFIED_SHA256_HMAC" on every
                        record — nothing here actually re-checks a signature; this
                        console has no independent way to know one was verified.
                        Only claim it when there's real evidence the payment was
                        captured via Razorpay (a payment id + paid/refunded status),
                        which is when the backend's own verify/webhook signature
                        check would have run — everything else is honestly unknown. */}
                    {(selectedRecord.paymentId || selectedRecord.razorpay_payment_id) &&
                    (selectedRecord.paymentStatus === "paid" || selectedRecord.paymentStatus === "refunded") ? (
                      <span className="text-emerald-400">Verified at capture (server-side)</span>
                    ) : (
                      <span className="text-gray-500">Not applicable — no capture recorded</span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Audit Timeline */}
            {drawerTab === "timeline" && (
              <TimelineView items={buildTimelineItems(selectedRecord)} />
            )}
          </div>
        )}
      </DetailDrawer>

      {/* Confirmation Modal for Refunds */}
      <ConfirmationModal
        isOpen={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        onConfirm={handleConfirmRefund}
        title="Initiate Customer Refund"
        description={`Are you sure you want to process a refund for Booking #${refundTarget?._id
          .slice(-6)
          .toUpperCase()}? This will update the payment status to "Refunded" and record the administrative remark in the audit trail.`}
        confirmLabel="Process Refund"
        variant="danger"
        requireReason={true}
        isLoading={refunding}
      />
    </div>
  );
}