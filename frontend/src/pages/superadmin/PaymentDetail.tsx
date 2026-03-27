import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import {
  PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis,
  CartesianGrid, ResponsiveContainer
} from "recharts";
import Select from "react-select";

interface Payment {
  _id: string;
  totalPrice: number;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  user?: { name: string };
  parkingSpace?: { title: string };
}

interface Stats {
  today: number;
  week: number;
  month: number;
  total: number;
}

interface CaptainSummary {
  totalPaid: number;
  totalPending: number;
}

const COLORS = ["#6366F1", "#10B981"];

const PaymentDetail: React.FC = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [captainSummary, setCaptainSummary] = useState<CaptainSummary | null>(null);
  const [captainGraph, setCaptainGraph] = useState<any[]>([]);
  const [captainId, setCaptainId] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [captains, setCaptains] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch captains
  useEffect(() => {
    api.get("/payment/admin/captains").then(res => {
      setCaptains(res.data.captains);
    });
  }, []);

  // Fetch payments
  useEffect(() => {
    setLoading(true);
    api.get(`/payment/admin/payments?page=${page}&limit=10&type=daily${captainId ? `&captainId=${captainId}` : ""}`)
      .then(res => {
        setPayments(res.data.payments);
        setStats(res.data.stats);
        setCaptainSummary(res.data.captainSummary);
        setCaptainGraph(res.data.captainGraph || []);
        setTotalPages(res.data.pagination.totalPages);
      })
      .finally(() => setLoading(false));
  }, [page, captainId]);

  const pieData = captainSummary ? [
    { name: "Paid", value: captainSummary.totalPaid },
    { name: "Pending", value: captainSummary.totalPending }
  ] : [];
const captainOptions = captains.map((c) => ({
  value: c._id,
  label: `${c.name} • ${c.title || "Captain"} • ${c.totalParkings || 0} parkings`
}));

  return (
    <div className="min-h-screen bg-slate-50 p-6 space-y-6">

      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Payment Dashboard</h1>
          <p className="text-sm text-slate-500">Monitor revenue & performance</p>
        </div>
        <span className="px-3 py-1 rounded-full bg-indigo-100 text-indigo-600 text-xs font-semibold">
          Super Admin
        </span>
      </div>

      {/* Captain Select */}



<Select
  options={captainOptions}
  value={captainOptions.find(opt => opt.value === captainId) || null}
  onChange={(selected) => {
    setCaptainId(selected?.value || "");
    setPage(1);
  }}
  placeholder="Select Captain..."
  isClearable
  className="w-80 text-sm"
/>

      {/* Stats */}
      {stats && (
<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
  {["today","week","month","total"].map((k, i) => (
    <div
      key={i}
      className="
        bg-white p-4 rounded-xl border border-slate-200 shadow-sm
        transition-all duration-300 ease-in-out
        hover:-translate-y-1 hover:shadow-lg hover:border-indigo-300
      "
    >
      <p className="text-xs text-slate-500 uppercase">{k}</p>
      <p className="text-xl font-bold text-slate-800">
        ₹{stats[k as keyof Stats].toLocaleString()}
      </p>
    </div>
  ))}
</div>
      )}

      {/* Charts */}
      <div className="grid md:grid-cols-3 gap-4">

        {/* Pie */}
        {captainSummary && (
          <div className="bg-white p-4 rounded-xl border shadow-sm">
            <h2 className="text-sm font-semibold text-slate-600 mb-2">Payment Split</h2>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={pieData} dataKey="value" outerRadius={80}>
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Bar */}
        {captainGraph.length > 0 && (
          <div className="bg-white p-4 rounded-xl border shadow-sm md:col-span-2">
            <h2 className="text-sm font-semibold text-slate-600 mb-2">Revenue Trend</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={captainGraph}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="_id.day" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="total" fill="#6366F1" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-100 text-slate-600 text-xs">
            <tr>
              <th className="p-3">User</th>
              <th className="p-3">Parking</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Method</th>
              <th className="p-3">Status</th>
              <th className="p-3">Date</th>
            </tr>
          </thead>
<tbody>
  {payments.map(p => (
    <tr
      key={p._id}
      className="
        border-t transition-all duration-200
        hover:bg-indigo-50 hover:shadow-sm
      "
    >
      <td className="p-3 font-medium text-slate-800">
        {p.user?.name}
      </td>

      <td className="p-3 text-slate-600">
        {p.parkingSpace?.title}
      </td>

      <td className="p-3 font-semibold text-slate-900">
        ₹{p.totalPrice}
      </td>

      <td className="p-3 text-indigo-600 font-medium">
        {p.paymentMethod}
      </td>

      <td className="p-3">
        <span
          className={`px-2 py-1 rounded-full text-xs font-semibold transition ${
            p.paymentStatus === "paid"
              ? "bg-green-100 text-green-600"
              : "bg-yellow-100 text-yellow-600"
          }`}
        >
          {p.paymentStatus}
        </span>
      </td>

      <td className="p-3 text-slate-500 text-xs">
        {new Date(p.createdAt).toLocaleDateString()}
      </td>
    </tr>
  ))}
</tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex justify-center gap-4">
        <button disabled={page === 1} onClick={() => setPage(p => p - 1)}>
          Prev
        </button>
        <span>{page} / {totalPages}</span>
        <button disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>
          Next
        </button>
      </div>

      {loading && <p className="text-center text-indigo-500">Loading...</p>}
    </div>
  );
};

export default PaymentDetail;