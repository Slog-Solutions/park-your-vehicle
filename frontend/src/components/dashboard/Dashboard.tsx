// import React, { useState, useEffect, useMemo } from 'react';
// import axios from 'axios';
// import {
//   Clock,
//   CheckCircle,
//   XCircle,
//   Loader,
//   TrendingUp,
//   DollarSign,
//   MapPin,
//   Calendar,
//   ArrowUpRight,
//   ArrowDownRight,
//   Activity,
//   ShieldCheck,
//   Percent,
//   Sparkles,
// } from 'lucide-react';
// import { Booking, Provider, ProviderStats, MonthlyEarning } from '../../types';
// import {
//   BarChart,
//   Bar,
//   LineChart,
//   Line,
//   XAxis,
//   YAxis,
//   CartesianGrid,
//   Tooltip,
//   Legend,
//   ResponsiveContainer,
//   PieChart,
//   Pie,
//   Cell,
// } from 'recharts';

// // Format monthly earnings for the bar chart
// const formatMonthlyEarnings = (data: MonthlyEarning[]): { name: string; Earnings: number }[] => {
//   const monthNames = [
//     'Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'
//   ];
//   return data.map((item) => ({
//     name: `${monthNames[item._id.month - 1]} ${item._id.year}`,
//     Earnings: item.total,
//   }));
// };

// // Helper function to format space stats for the pie chart
// const formatSpaceStats = (stats: ProviderStats['spaceStats']) => {
//   return [
//     { name: 'Approved Spaces', value: stats.approved, color: '#10b981' },
//     { name: 'Pending Spaces', value: stats.pending, color: '#f59e0b' },
//     { name: 'Inactive Spaces', value: stats.inactive, color: '#ef4444' },
//   ].filter((item) => item.value > 0);
// };

// const buildBookingTrend = (stats: ProviderStats['bookingsLast7Days']) => {
//   const today = new Date();
//   return Array.from({ length: 7 }).map((_, index) => {
//     const date = new Date(today);
//     date.setDate(today.getDate() - (6 - index));
//     const entry = stats?.find(
//       (item) =>
//         item.year === date.getFullYear() &&
//         item.month === date.getMonth() + 1 &&
//         item.day === date.getDate()
//     );
//     return {
//       name: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
//       count: entry?.count || 0,
//     };
//   });
// };

// // Safe render helpers
// const toStringSafe = (v: any) => {
//   if (v === null || v === undefined) return '';
//   if (typeof v === 'string') return v;
//   if (typeof v === 'number' || typeof v === 'boolean') return String(v);
//   try {
//     return JSON.stringify(v);
//   } catch {
//     return String(v);
//   }
// };

// const toNumberSafe = (v: any, fallback = 0) => {
//   if (v === null || v === undefined) return fallback;
//   if (typeof v === 'number') return v;
//   const n = Number(v);
//   return Number.isFinite(n) ? n : fallback;
// };

// // Card component for key metrics
// const StatCard: React.FC<{ 
//   title: string; 
//   value: any; 
//   icon: React.ReactNode; 
//   color: string;
//   trend?: string;
// }> = ({ title, value, icon, color, trend }) => {
//   const renderValue = (v: any) => {
//     if (React.isValidElement(v)) return v;
//     if (v === null || v === undefined) return '-';
//     if (typeof v === 'object') {
//       try {
//         return JSON.stringify(v);
//       } catch (e) {
//         return String(v);
//       }
//     }
//     return v;
//   };

//   return (
//     <div className="group p-6 bg-white dark:bg-gray-800 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 border border-gray-100 dark:border-gray-700 hover:scale-105">
//       <div className="flex items-center justify-between">
//         <div className="flex items-center space-x-4">
//           <div className={`p-3 rounded-2xl ${color} bg-opacity-10 group-hover:scale-110 transition-transform duration-300`}>
//             {icon}
//           </div>
//           <div>
//             <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">{title}</p>
//             <p className="text-2xl font-bold text-gray-900 dark:text-white">{renderValue(value)}</p>
//             {trend && (
//               <div className="flex items-center mt-1">
//                 <TrendingUp size={14} className="text-green-500 mr-1" />
//                 <span className="text-xs text-green-500 font-medium">{trend}</span>
//               </div>
//             )}
//           </div>
//         </div>
//       </div>

//     </div>
//   );
// };

// // Custom tooltip for bar chart
// const BarChartTooltip = ({ active, payload, label }: any) => {
//   if (active && payload && payload.length) {
//     return (
//       <div className="bg-gray-900 dark:bg-gray-700 p-3 rounded-lg shadow-lg border border-gray-700">
//         <p className="text-white font-semibold">{label}</p>
//         <p className="text-emerald-400">
//           Earnings: <span className="font-bold">${payload[0].value.toFixed(2)}</span>
//         </p>
//       </div>
//     );
//   }
//   return null;
// };

// const LineChartTooltip = ({ active, payload, label }: any) => {
//   if (active && payload && payload.length) {
//     return (
//       <div className="bg-gray-900 dark:bg-gray-700 p-3 rounded-lg shadow-lg border border-gray-700">
//         <p className="text-white font-semibold">{label}</p>
//         <p className="text-sky-400">
//           Bookings: <span className="font-bold">{payload[0].value}</span>
//         </p>
//       </div>
//     );
//   }
//   return null;
// };

// // Custom tooltip for pie charts
// const PieChartTooltip = ({ active, payload }: any) => {
//   if (active && payload && payload.length) {
//     const total = payload.reduce((sum: number, item: any) => sum + item.value, 0);
//     const percentage = ((payload[0].value / total) * 100).toFixed(1);

//     return (
//       <div className="bg-gray-900 dark:bg-gray-700 p-3 rounded-lg shadow-lg border border-gray-700">
//         <p className="text-white font-semibold">{payload[0].name}</p>
//         <p className="text-emerald-400">
//           Count: <span className="font-bold">{payload[0].value}</span>
//         </p>
//         <p className="text-blue-400">
//           Percentage: <span className="font-bold">{percentage}%</span>
//         </p>
//       </div>
//     );
//   }
//   return null;
// };

// // Custom label for pie chart - REMOVED PERCENTAGE LABELS
// const RenderCustomizedLabel = (_props: any) => {
//   // Return null to remove all percentage labels from pie charts
//   return null;
// };

// interface DashboardProps {
//   provider: Provider;
//   bookings?: Booking[];
// }

// export function Dashboard({ provider }: DashboardProps) {
//   const [stats, setStats] = useState<ProviderStats | null>(null);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState<string | null>(null);
//   const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;
//   const [selectedSpaceId, setSelectedSpaceId] = useState<string | 'all'>('all');

//   useEffect(() => {
//     const fetchStats = async () => {
//       try {
//         const token = localStorage.getItem('token');
//         const headers = { Authorization: `Bearer ${token}` };
//         const response = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats`, { headers });
//         setStats(response.data);
//       } catch (err) {
//         console.error('Error fetching dashboard stats:', err);
//         setError('Failed to load dashboard statistics. Please try again.');
//       } finally {
//         setLoading(false);
//       }
//     };
//     fetchStats();
//   }, [API_BASE_URL]);

//   if (loading) {
//     return (
//       <div className="flex flex-col justify-center items-center h-full min-h-[500px] text-gray-500 dark:text-gray-400">
//         <Loader className="animate-spin mb-4" size={32} />
//         <p className="text-lg font-medium">Loading Dashboard Data...</p>
//         <p className="text-sm text-gray-400 mt-2">Please wait while we fetch your statistics</p>
//       </div>
//     );
//   }

//   if (error) {
//     return (
//       <div className="flex flex-col items-center justify-center h-full min-h-[500px] p-6">
//         <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 max-w-md text-center">
//           <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
//           <h3 className="text-lg font-semibold text-red-800 dark:text-red-400 mb-2">Error Loading Dashboard</h3>
//           <p className="text-red-600 dark:text-red-300">{error}</p>
//           <button 
//             onClick={() => window.location.reload()}
//             className="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg "
//           >
//             Try Again
//           </button>
//         </div>
//       </div>
//     );
//   }

//   if (!stats) {
//     return (
//       <div className="flex flex-col items-center justify-center h-full min-h-[500px] p-6">
//         <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-xl p-6 max-w-md text-center">
//           <Calendar className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
//           <h3 className="text-lg font-semibold text-yellow-800 dark:text-yellow-400 mb-2">No Data Available</h3>
//           <p className="text-yellow-600 dark:text-yellow-300">Start by registering your first space to see statistics</p>
//         </div>
//       </div>
//     );
//   }

//   const monthlyChartData = formatMonthlyEarnings(stats.monthlyEarnings || []);
//   const spacePieData = formatSpaceStats(stats.spaceStats);
//   const bookingPieData = [
//     { name: 'Completed', value: stats.bookingStats.completed, color: '#10b981' },
//     { name: 'Pending', value: stats.bookingStats.pending, color: '#f59e0b' },
//     { name: 'Accepted', value: stats.bookingStats.accepted, color: '#3b82f6' },
//     { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#ef4444' },
//   ].filter((item) => item.value > 0);

//   const bookingsTrendData = buildBookingTrend(stats.bookingsLast7Days || []);
//   const revenueMoMNum = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
//   const revenueTrendLabel = revenueMoMNum === null ? 'No Change' : `${revenueMoMNum >= 0 ? '+' : ''}${revenueMoMNum.toFixed(1)}%`;
//   const revenueTrendPositive = revenueMoMNum === null ? true : revenueMoMNum >= 0;
//   const utilizationLabel = `${toNumberSafe(stats.utilization, 0).toFixed(1)}%`;
//   const cancellationLabel = `${toNumberSafe(stats.cancellationRate, 0).toFixed(1)}%`;
//   const avgSessionLabel = `${toNumberSafe(stats.avgSessionMinutes, 0).toFixed(0)} mins`;
//   const topSpaces = stats.topSpaces || [];
//   const perSpaceStats = stats.perSpaceStats || [];
//   let selectedSpace = selectedSpaceId === 'all' ? null : perSpaceStats.find((s) => s.parkingSpaceId === selectedSpaceId) || null;

//   return (
//     <div className="p-6 space-y-8 bg-gray-50 dark:bg-gray-900 min-h-screen">
//       {/* Header */}
//       <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
//         <div>
//           <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Provider Dashboard</h1>
//           <p className="text-gray-600 dark:text-gray-400">Welcome back{provider?.name ? `, ${provider.name}` : ''}! Here's your business overview.</p>
//         </div>
//         <div className="mt-4 sm:mt-0">
//           <div className="bg-white dark:bg-gray-800 rounded-lg px-4 py-2 shadow-sm border border-gray-200 dark:border-gray-700">
//             <p className="text-sm text-gray-500 dark:text-gray-400">Current Balance</p>
//             <p className="text-xl font-bold text-gray-900 dark:text-white">${stats.totalEarnings.toFixed(2)}</p>
//           </div>
//         </div>
//       </div>

//       {/* Space selector chips (Total + per-space) */}
//       <div className="mt-4">
//         <div className="flex items-center space-x-3 overflow-x-auto py-2">
//           <button
//             onClick={() => setSelectedSpaceId('all')}
//             className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium ${selectedSpaceId === 'all' ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'} border ${selectedSpaceId === 'all' ? 'border-indigo-600' : 'border-transparent'}`}
//           >
//             Total
//           </button>
//           {perSpaceStats.map((s) => (
//             <button
//               key={s.parkingSpaceId}
//               onClick={() => setSelectedSpaceId(s.parkingSpaceId)}
//               className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium ${selectedSpaceId === s.parkingSpaceId ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'} border ${selectedSpaceId === s.parkingSpaceId ? 'border-indigo-600' : 'border-transparent'}`}
//             >
//               {s.title}
//             </button>
//           ))}
//         </div>
//       </div>

//       {/* Key Metrics Cards */}
//       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
//         <StatCard
//           title="Total Earnings"
//           value={`$${stats.totalEarnings.toFixed(2)}`}
//           icon={<DollarSign className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />}
//           color="text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20"
//         />
//         <StatCard
//           title="Total Spaces"
//           value={stats.totalSpaces}
//           icon={<MapPin className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />}
//           color="text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20"
//         />
//         <StatCard
//           title="Completed Bookings"
//           value={stats.bookingStats.completed}
//           icon={<CheckCircle className="w-6 h-6 text-green-600 dark:text-green-400" />}
//           color="text-green-600 bg-green-50 dark:bg-green-900/20"
//         />
//         <StatCard
//           title="Pending Requests"
//           value={stats.bookingStats.pending}
//           icon={<Clock className="w-6 h-6 text-amber-600 dark:text-amber-400" />}
//           color="text-amber-600 bg-amber-50 dark:bg-amber-900/20"
//         />
//       </div>

//       {/* Advanced Metrics */}
//       <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
//         <StatCard
//           title="Active Bookings"
//           value={stats.activeBookings}
//           icon={<Activity className="w-6 h-6 text-sky-600 dark:text-sky-400" />}
//           color="text-sky-600 bg-sky-50 dark:bg-sky-900/20"
//         />
//         <StatCard
//           title="Overdue Bookings"
//           value={stats.overdueCount}
//           icon={<XCircle className="w-6 h-6 text-red-600 dark:text-red-400" />}
//           color="text-red-600 bg-red-50 dark:bg-red-900/20"
//         />
//         <StatCard
//           title="Cancellation Rate"
//           value={cancellationLabel}
//           icon={<Percent className="w-6 h-6 text-orange-600 dark:text-orange-400" />}
//           color="text-orange-600 bg-orange-50 dark:bg-orange-900/20"
//         />
//         <StatCard
//           title="Avg Session Time"
//           value={avgSessionLabel}
//           icon={<Clock className="w-6 h-6 text-violet-600 dark:text-violet-400" />}
//           color="text-violet-600 bg-violet-50 dark:bg-violet-900/20"
//         />
//       </div>

//       {/* Responsive performance and trend charts */}
//       <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">
//         {/* Monthly Earnings */}
//         <div className="xl:col-span-5 bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//           <div className="flex items-center justify-between mb-6">
//             <div>
//               <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Monthly Earnings</h2>
//               <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Revenue performance over the last 6 months</p>
//             </div>
//             <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400">
//               <TrendingUp size={18} />
//               <span className="text-sm font-medium">Revenue Trend</span>
//             </div>
//           </div>
//           <ResponsiveContainer width="100%" height={320}>
//             <BarChart 
//               data={monthlyChartData} 
//               margin={{ top: 20, right: 24, left: -12, bottom: 5 }}
//               barSize={30}
//             >
//               <defs>
//                 <linearGradient id="earningsGradient" x1="0" y1="0" x2="0" y2="1">
//                   <stop offset="0%" stopColor="#10b981" stopOpacity={0.95}/>
//                   <stop offset="100%" stopColor="#10b981" stopOpacity={0.55}/>
//                 </linearGradient>
//               </defs>
//               <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
//               <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
//               <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={(value) => `$${value}`} />
//               <Tooltip content={<BarChartTooltip />} cursor={{ fill: '#101827', fillOpacity: 0.05 }} />
//               <Bar dataKey="Earnings" fill="url(#earningsGradient)" radius={[10, 10, 0, 0]} />
//             </BarChart>
//           </ResponsiveContainer>
//         </div>

//         <div className="xl:col-span-3 space-y-6">
//           <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white p-6 rounded-2xl shadow-xl border border-slate-700">
//             <div className="flex items-start justify-between gap-4">
//               <div>
//                 <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Revenue Snapshot</p>
//                 <h3 className="mt-3 text-3xl font-semibold">${stats.revenueThisMonth.toFixed(2)}</h3>
//                 <p className="text-sm text-slate-400 mt-1">This month vs ${stats.revenueLastMonth.toFixed(2)} last month</p>
//               </div>
//               <div className={`inline-flex items-center rounded-full px-3 py-2 text-sm font-medium ${revenueTrendPositive ? 'bg-emerald-500/15 text-emerald-200' : 'bg-red-500/15 text-red-200'}`}>
//                 {revenueTrendPositive ? <ArrowUpRight className="w-4 h-4 mr-2" /> : <ArrowDownRight className="w-4 h-4 mr-2" />}
//                 {revenueTrendLabel}
//               </div>
//             </div>
//             <p className="text-sm text-slate-400 mt-4 leading-6">Revenue momentum provides a quick view of how your business is trending month-over-month, with strong focus on cash flow and bookings.</p>
//           </div>

//           <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//             <div className="flex items-center justify-between mb-5">
//               <div>
//                 <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Top Spaces</h2>
//                 <p className="text-sm text-gray-500 dark:text-gray-400">Top 5 spaces by revenue</p>
//               </div>
//               <Sparkles className="w-5 h-5 text-amber-500" />
//             </div>
//             <div className="space-y-4">
//               <div className="flex items-center justify-between">
//                 <div className="text-sm text-gray-500 dark:text-gray-400">Show details for:</div>
//                 <select
//                   value={selectedSpaceId}
//                   onChange={(e) => setSelectedSpaceId(e.target.value)}
//                   className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm"
//                 >
//                   <option value="all">All Spaces (summary)</option>
//                   {perSpaceStats.map((s) => (
//                     <option key={s.parkingSpaceId} value={s.parkingSpaceId}>{s.title}</option>
//                   ))}
//                 </select>
//               </div>

//               {selectedSpace ? (
//                 <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
//                     <div className="flex items-start justify-between gap-4">
//                       <div>
//                         <p className="text-sm font-semibold text-gray-900 dark:text-white">{toStringSafe(selectedSpace.title)}</p>
//                         <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{toStringSafe(selectedSpace.address) || 'No address provided'}</p>
//                       </div>
//                       <div className="text-right">
//                         <p className="text-sm text-slate-500 dark:text-slate-400">Bookings</p>
//                         <p className="font-semibold text-gray-900 dark:text-white">{toStringSafe(selectedSpace.bookings)}</p>
//                       </div>
//                     </div>
//                   <div className="mt-4 grid grid-cols-2 gap-4 text-sm text-gray-500 dark:text-gray-400">
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Revenue</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">${toNumberSafe(selectedSpace.revenue, 0).toFixed(2)}</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Completed</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{selectedSpace.completedBookings ?? 0}</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Pending</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{selectedSpace.pendingRequests ?? 0}</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Active</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{selectedSpace.active}</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Overdue</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{selectedSpace.overdue}</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Cancellation Rate</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{toNumberSafe(selectedSpace.cancellationRate, 0).toFixed(1)}%</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                       <div className="text-xs">Avg Session</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{toNumberSafe(selectedSpace.avgSessionMinutes, 0)} mins</div>
//                     </div>
//                     <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md col-span-2">
//                       <div className="text-xs">Utilization (30 days)</div>
//                       <div className="font-semibold text-gray-900 dark:text-white">{selectedSpace.utilization}%</div>
//                     </div>
//                   </div>
//                 </div>
//               ) : (
//                 <>
//                   {selectedSpaceId === 'all' ? (
//                     <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
//                       <div className="flex items-start justify-between gap-4">
//                         <div>
//                           <p className="text-sm font-semibold text-gray-900 dark:text-white">All Spaces Summary</p>
//                           <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Aggregated across all registered parking</p>
//                         </div>
//                         <div className="text-right">
//                           <p className="text-sm text-slate-500 dark:text-slate-400">Total Bookings</p>
//                           <p className="font-semibold text-gray-900 dark:text-white">{stats.bookingStats.total}</p>
//                         </div>
//                       </div>
//                       <div className="mt-4 grid grid-cols-2 gap-4 text-sm text-gray-500 dark:text-gray-400">
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Total Earnings</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">${stats.totalEarnings.toFixed(2)}</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Completed</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.bookingStats.completed}</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Pending</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.bookingStats.pending}</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Active</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.activeBookings}</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Overdue</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.overdueCount}</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Cancellation Rate</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.cancellationRate.toFixed(1)}%</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md">
//                           <div className="text-xs">Avg Session</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.avgSessionMinutes.toFixed(0)} mins</div>
//                         </div>
//                         <div className="p-3 bg-gray-100 dark:bg-gray-800 rounded-md col-span-2">
//                           <div className="text-xs">Utilization (30 days)</div>
//                           <div className="font-semibold text-gray-900 dark:text-white">{stats.utilization}%</div>
//                         </div>
//                       </div>
//                     </div>
//                   ) : (
//                     <> 
//                     {topSpaces.length > 0 ? (
//                       topSpaces.slice(0, 5).map((space) => (
//                         <div key={space.parkingSpaceId} className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
//                           <div className="flex items-start justify-between gap-4">
//                             <div>
//                                   <p className="text-sm font-semibold text-gray-900 dark:text-white">{toStringSafe(space.title)}</p>
//                                   <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{toStringSafe(space.address) || 'No address provided'}</p>
//                             </div>
//                             <div className="text-right">
//                               <p className="text-sm text-slate-500 dark:text-slate-400">Bookings</p>
//                               <p className="font-semibold text-gray-900 dark:text-white">{toStringSafe(space.bookings)}</p>
//                             </div>
//                           </div>
//                           <div className="mt-4 flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
//                             <span>Revenue</span>
//                             <span className="font-semibold text-gray-900 dark:text-white">${toNumberSafe(space.revenue, 0).toFixed(2)}</span>
//                           </div>
//                         </div>
//                       ))
//                     ) : (
//                       <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
//                         No top spaces available yet. Add more parking spaces to build a stronger revenue profile.
//                       </div>
//                     )}
//                     </>
//                   )}
//                 </>
//               )}
//             </div>
//           </div>
//         </div>
//       </div>

//       <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">
//         <div className="xl:col-span-5 bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//           <div className="flex items-center justify-between mb-6">
//             <div>
//               <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Bookings Last 7 Days</h2>
//               <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Weekly booking momentum</p>
//             </div>
//             <div className="inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-700 px-3 py-1 text-sm text-slate-700 dark:text-slate-200">
//               <Activity className="w-4 h-4 mr-2" />
//               {toStringSafe(stats.bookingStats.total)} total
//             </div>
//           </div>
//           <ResponsiveContainer width="100%" height={280}>
//             <LineChart data={bookingsTrendData} margin={{ top: 10, right: 18, left: -10, bottom: 0 }}>
//               <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.45} />
//               <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
//               <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} allowDecimals={false} />
//               <Tooltip content={<LineChartTooltip />} />
//               <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4 }} activeDot={{ r: 6 }} />
//             </LineChart>
//           </ResponsiveContainer>
//         </div>

//         <div className="xl:col-span-3 space-y-6">
//           <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//             <div className="flex items-center justify-between mb-5">
//               <div>
//                 <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Utilization</h2>
//                 <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Space occupancy rate over the past 30 days</p>
//               </div>
//               <ShieldCheck className="w-5 h-5 text-emerald-500" />
//             </div>
//             <div className="space-y-4">
//               <div className="rounded-full bg-slate-100 dark:bg-slate-700 h-3 overflow-hidden">
//                 <div className="h-3 rounded-full bg-emerald-500" style={{ width: utilizationLabel }} />
//               </div>
//               <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
//                 <span>Utilization</span>
//                 <span>{utilizationLabel}</span>
//               </div>
//               <div className="rounded-full bg-slate-100 dark:bg-slate-700 h-3 overflow-hidden">
//                 <div className="h-3 rounded-full bg-orange-500" style={{ width: cancellationLabel }} />
//               </div>
//               <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
//                 <span>Cancellation Rate</span>
//                 <span>{cancellationLabel}</span>
//               </div>
//             </div>
//           </div>

//           <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//             <h2 className="text-xl font-semibold mb-6 text-gray-900 dark:text-white">Space Status</h2>
//             <ResponsiveContainer width="100%" height={260}>
//               <PieChart>
//                 <Pie
//                   data={spacePieData}
//                   dataKey="value"
//                   nameKey="name"
//                   cx="50%"
//                   cy="50%"
//                   innerRadius={70}
//                   outerRadius={100}
//                   paddingAngle={2}
//                   label={RenderCustomizedLabel}
//                   labelLine={false}
//                 >
//                   {spacePieData.map((entry, index) => (
//                     <Cell key={`cell-${index}`} fill={entry.color} stroke="transparent" strokeWidth={2} />
//                   ))}
//                 </Pie>
//                 <Tooltip content={<PieChartTooltip />} />
//                 <Legend layout="vertical" verticalAlign="middle" align="right" wrapperStyle={{ paddingLeft: '20px' }} formatter={(value, entry: any) => (
//                   <span className="text-sm text-gray-600 dark:text-gray-300">{value}: {entry.payload.value}</span>
//                 )} />
//               </PieChart>
//             </ResponsiveContainer>
//           </div>

//           <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-200 dark:border-gray-700">
//             <h2 className="text-xl font-semibold mb-6 text-gray-900 dark:text-white">Booking Status</h2>
//             <ResponsiveContainer width="100%" height={260}>
//               <PieChart>
//                 <Pie
//                   data={bookingPieData}
//                   dataKey="value"
//                   nameKey="name"
//                   cx="50%"
//                   cy="50%"
//                   innerRadius={70}
//                   outerRadius={100}
//                   paddingAngle={2}
//                   label={RenderCustomizedLabel}
//                   labelLine={false}
//                 >
//                   {bookingPieData.map((entry, index) => (
//                     <Cell key={`cell-b-${index}`} fill={entry.color} stroke="transparent" strokeWidth={2} />
//                   ))}
//                 </Pie>
//                 <Tooltip content={<PieChartTooltip />} />
//                 <Legend layout="vertical" verticalAlign="middle" align="right" wrapperStyle={{ paddingLeft: '20px' }} formatter={(value, entry: any) => (
//                   <span className="text-sm text-gray-600 dark:text-gray-300">{value}: {entry.payload.value}</span>
//                 )} />
//               </PieChart>
//             </ResponsiveContainer>
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Clock,
  CheckCircle,
  XCircle,
  Loader,
  TrendingUp,
  DollarSign,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ShieldCheck,
  Percent,
  Sparkles,
  AlertCircle,
  IndianRupee,
  Users,
  Car,
  Smartphone,
  Layers,
  Compass,
  Download,
  ChevronDown,
  ChevronRight,
  History,
  Bike,
  Truck,
} from 'lucide-react';
import { toast } from 'react-toastify';
import api from '../../utils/api';
import { Booking, Provider, ProviderStats, MonthlyEarning, PerSpaceStats, SpaceOption } from '../../types';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

// ─── Formatters ──────────────────────────────────────────────────────────────

const formatMonthlyEarnings = (data: MonthlyEarning[]) => {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return data.map((item) => ({
    name: `${monthNames[item._id.month - 1]} ${String(item._id.year).slice(2)}`,
    Earnings: item.total,
  }));
};

const formatSpaceStats = (stats: ProviderStats['spaceStats']) =>
  [
    { name: 'Approved', value: stats.approved, color: '#10b981' },
    { name: 'Pending', value: stats.pending, color: '#f59e0b' },
    { name: 'Inactive', value: stats.inactive, color: '#ef4444' },
  ].filter((i) => i.value > 0);

const buildBookingTrend = (stats: ProviderStats['bookingsLast7Days']) => {
  const today = new Date();
  return Array.from({ length: 7 }).map((_, idx) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - idx));
    const entry = stats?.find(
      (i) =>
        i.year === date.getFullYear() &&
        i.month === date.getMonth() + 1 &&
        i.day === date.getDate()
    );
    return {
      name: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: entry?.count ?? 0,
    };
  });
};

const toStringSafe = (v: any): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object' && 'city' in v) return `${v.street ?? ''}, ${v.city ?? ''}`.trim().replace(/^,\s*/, '');
  try { return JSON.stringify(v); } catch { return String(v); }
};

const toNumberSafe = (v: any, fallback = 0): number => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

// ─── Tooltip components ───────────────────────────────────────────────────────

const BarTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-emerald-400">Earnings: <span className="font-bold">₹{Number(payload[0].value).toFixed(2)}</span></p>
    </div>
  ) : null;

const LineTip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{label}</p>
      <p className="text-sky-400">Bookings: <span className="font-bold">{payload[0].value}</span></p>
    </div>
  ) : null;

const PieTip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
      <p className="font-semibold mb-1">{payload[0].name}</p>
      <p className="text-emerald-400">Count: <span className="font-bold">{payload[0].value}</span></p>
    </div>
  );
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  accent: string;          // tailwind bg colour for icon bubble
  iconColor: string;       // tailwind text colour for icon
  subtext?: string;
  badge?: { label: string; positive: boolean };
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, accent, iconColor, subtext, badge }) => (
  <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
    <div className="flex items-start justify-between">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accent}`}>
        <span className={iconColor}>{icon}</span>
      </div>
      {badge && (
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${badge.positive ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
          {badge.label}
        </span>
      )}
    </div>
    <div className="mt-1.5">
      <p className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-0.5">{title}</p>
      <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-tight truncate">{value}</p>
      {subtext && <p className="text-[10px] text-gray-400 dark:text-gray-500 mt-0.5 truncate">{subtext}</p>}
    </div>
  </div>
);

// ─── MiniKpi (used in per-space grid) ────────────────────────────────────────

const MiniKpi: React.FC<{ label: string; value: React.ReactNode; span?: boolean }> = ({ label, value, span }) => (
  <div className={`bg-gray-50 dark:bg-gray-900/50 rounded-xl p-3 ${span ? 'col-span-2' : ''}`}>
    <p className="text-[10px] uppercase tracking-widest text-gray-400 dark:text-gray-500 mb-1">{label}</p>
    <p className="text-sm font-semibold text-gray-900 dark:text-white">{value}</p>
  </div>
);

// ─── Progress bar ─────────────────────────────────────────────────────────────

const ProgressBar: React.FC<{ label: string; value: number; max?: number; color: string }> = ({
  label, value, max = 100, color,
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1.5">
        <span>{label}</span>
        <span className="font-semibold text-gray-700 dark:text-gray-300">{value.toFixed(1)}%</span>
      </div>
      <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

// ─── Pie Legend ───────────────────────────────────────────────────────────────

const PieLegend: React.FC<{ data: { name: string; value: number; color: string }[] }> = ({ data }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col gap-2 mt-3">
      {data.map((d) => (
        <div key={d.name} className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: d.color }} />
            <span className="text-gray-600 dark:text-gray-400">{d.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-800 dark:text-gray-200">{d.value}</span>
            <span className="text-gray-400 w-9 text-right">{total ? ((d.value / total) * 100).toFixed(0) : 0}%</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Section header ───────────────────────────────────────────────────────────

const SectionHeader: React.FC<{ title: string; sub?: string; right?: React.ReactNode }> = ({ title, sub, right }) => (
  <div className="flex items-start justify-between mb-5">
    <div>
      <h2 className="text-base font-semibold text-gray-900 dark:text-white leading-tight">{title}</h2>
      {sub && <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{sub}</p>}
    </div>
    {right}
  </div>
);

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardProps {
  provider: Provider;
  bookings?: Booking[];
  onNavigate?: (page: string) => void;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export function Dashboard({ provider, bookings = [], onNavigate }: DashboardProps) {
  const navigate = useNavigate();
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions] = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [payoutBalance, setPayoutBalance] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');
  const [timeframe, setTimeframe] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [earningsPeriod, setEarningsPeriod] = useState<'today' | 'weekly' | 'monthly'>('monthly');

  const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;

  const fetchDashboardData = async (tf = timeframe, spId = selectedSpaceId) => {
    try {
      const token = localStorage.getItem('token');
      const params = new URLSearchParams({ timeframe: tf });
      if (spId !== 'all') params.set('spaceId', spId);

      const [res, payoutRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/dashboard/provider-stats?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        api.get('/payouts/seller/balance').catch(() => ({ data: null })),
      ]);
      setStats(res.data);
      setSpaceOptions(res.data.spaces ?? []);
      if (payoutRes?.data) {
        setPayoutBalance(payoutRes.data);
      }

      if (spId !== 'all') {
        const spaceRes = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats/${spId}?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setSelectedSpace(spaceRes.data as PerSpaceStats);
      } else {
        setSelectedSpace(null);
      }
    } catch (err) {
      console.error('Error fetching dashboard stats:', err);
      setError('Failed to load dashboard statistics. Please try again.');
    } finally {
      setLoading(false);
      setSpaceLoading(false);
    }
  };

  const handleOpenPayout = () => {
    if (onNavigate) {
      onNavigate('pay-out');
    }
    navigate('/dashboard?page=pay-out', { state: { page: 'pay-out' }, replace: true });
  };

  useEffect(() => {
    fetchDashboardData('30d', 'all');
  }, [API_BASE_URL]);

  const handleTimeframeChange = (tf: 'today' | '7d' | '30d' | 'all') => {
    setTimeframe(tf);
    if (tf === 'today') {
      setEarningsPeriod('today');
    } else if (tf === '7d') {
      setEarningsPeriod('weekly');
    } else {
      setEarningsPeriod('monthly');
    }
    fetchDashboardData(tf, selectedSpaceId);
  };

  const handleSpaceSelection = async (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setSpaceLoading(true);
    await fetchDashboardData(timeframe, spaceId);
  };

  const monthlyChart = useMemo(() => {
    const raw = selectedSpace?.monthlyEarnings ?? stats?.monthlyEarnings ?? [];
    return formatMonthlyEarnings(raw);
  }, [selectedSpace, stats]);

  const weeklyChart = useMemo(() => {
    const raw = selectedSpace?.weeklyEarnings ?? stats?.weeklyEarnings;
    if (raw && raw.length > 0) {
      return raw.map((item: any) => ({
        name: item.name,
        Earnings: toNumberSafe(item.total, 0),
      }));
    }
    const today = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return Array.from({ length: 7 }).map((_, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - idx));
      const entry = stats?.bookingsLast7Days?.find(
        (i) => i.year === d.getFullYear() && i.month === d.getMonth() + 1 && i.day === d.getDate()
      );
      return {
        name: `${d.getDate()} ${monthNames[d.getMonth()]}`,
        Earnings: toNumberSafe((entry as any)?.revenue, 0),
      };
    });
  }, [selectedSpace, stats]);

  const todayChart = useMemo(() => {
    const raw = selectedSpace?.todayEarnings ?? stats?.todayEarnings;
    if (raw && raw.length > 0) {
      return raw.map((item: any) => ({
        name: item.name,
        Earnings: toNumberSafe(item.total, 0),
      }));
    }
    const traffic = (selectedSpace?.deepAnalytics || stats?.deepAnalytics)?.hourlyTraffic || [];
    return Array.from({ length: 24 }).map((_, h) => {
      const point = traffic.find((t: any) => t.hour === h);
      return {
        name: `${String(h).padStart(2, '0')}:00`,
        Earnings: toNumberSafe(point?.revenue, 0),
      };
    });
  }, [selectedSpace, stats]);

  const activeEarningsData = useMemo(() => {
    if (earningsPeriod === 'today') return todayChart;
    if (earningsPeriod === 'weekly') return weeklyChart;
    return monthlyChart;
  }, [earningsPeriod, todayChart, weeklyChart, monthlyChart]);

  const earningsTitle = earningsPeriod === 'today'
    ? "Today's Earnings"
    : earningsPeriod === 'weekly'
    ? 'Weekly Earnings'
    : 'Monthly Earnings';

  const earningsSub = earningsPeriod === 'today'
    ? 'Hourly revenue performance for today'
    : earningsPeriod === 'weekly'
    ? 'Daily revenue performance (past 7 days)'
    : 'Revenue performance over time';

  const handleExportCSV = async () => {
    const headers = [
      'Date & Time',
      'Booking ID',
      'Customer Name',
      'Vehicle No.',
      'Parking Name',
      'Item / Description',
      'Status',
      'Payment Status',
      'Payment Method',
      'Parking Revenue ₹',
      'Commission ₹',
      'Vendor Earning ₹',
    ];

    const rows: string[][] = [];

    // Helper to format vehicle category / description
    const formatItemDescription = (b: any) => {
      const rawType = String(b?.vehicleType || '').toLowerCase();
      let formattedType = '2-Wheeler';
      if (rawType.includes('four') || rawType.includes('4') || rawType === 'car' || rawType === 'suv' || rawType === 'sedan') {
        formattedType = '4-Wheeler';
      } else if (rawType.includes('heavy') || rawType === 'truck' || rawType === 'bus') {
        formattedType = 'Heavy-Wheeler';
      } else if (rawType.includes('two') || rawType.includes('2') || rawType === 'bike' || rawType === 'scooter' || rawType === 'motorcycle') {
        formattedType = '2-Wheeler';
      } else if (b?.vehicleType) {
        formattedType = String(b.vehicleType);
      } else if (b?.bookingType === 'walkin') {
        formattedType = 'Walk-In Booking';
      } else {
        formattedType = 'Online App Booking';
      }

      if (b?.vehicleModel) {
        return `${formattedType} (${b.vehicleModel})`;
      }
      return formattedType;
    };

    try {
      // 1. Fetch vendor bookings
      let fetchedBookings: any[] = [];
      try {
        if (Array.isArray(bookings) && bookings.length > 0) {
          fetchedBookings = bookings;
        } else {
          const bookingsRes = await api.get('/booking/provider-bookings');
          if (Array.isArray(bookingsRes.data?.bookings)) {
            fetchedBookings = bookingsRes.data.bookings;
          } else if (Array.isArray(bookingsRes.data)) {
            fetchedBookings = bookingsRes.data;
          }
        }
      } catch (fetchErr) {
        console.warn('Failed to fetch provider-bookings for export, will use fallback summary:', fetchErr);
      }

      // Filter by space if specific space selected
      let filteredBookings = fetchedBookings;
      if (selectedSpaceId !== 'all') {
        filteredBookings = filteredBookings.filter((b: any) => {
          const spaceIdVal = b.parkingSpaceId || b.parkingSpace?._id || b.parkingSpace || b.spaceId;
          return String(spaceIdVal) === String(selectedSpaceId);
        });
      }

      // Filter bookings by timeframe if applicable
      if (timeframe !== 'all' && filteredBookings.length > 0) {
        const now = new Date();
        const cutoff = new Date();
        if (timeframe === 'today') {
          cutoff.setHours(0, 0, 0, 0);
        } else if (timeframe === '7d') {
          cutoff.setDate(now.getDate() - 7);
        } else if (timeframe === '30d') {
          cutoff.setDate(now.getDate() - 30);
        }
        const tfFiltered = filteredBookings.filter((b: any) => {
          const bDate = new Date(b.createdAt || b.startTime || b.date || 0);
          return bDate >= cutoff;
        });
        if (tfFiltered.length > 0) {
          filteredBookings = tfFiltered;
        }
      }

      // Sort bookings by date descending (newest first, matching superadmin report)
      filteredBookings.sort((a: any, b: any) => {
        const dateA = new Date(a.createdAt || a.startTime || 0).getTime();
        const dateB = new Date(b.createdAt || b.startTime || 0).getTime();
        return dateB - dateA;
      });

      let totalParkingRevenue = 0;
      let totalCommission = 0;
      let totalVendorEarning = 0;

      if (filteredBookings.length > 0) {
        filteredBookings.forEach((b: any) => {
          const dateTime = b?.createdAt
            ? new Date(b.createdAt).toLocaleString('en-IN')
            : (b?.startTime ? new Date(b.startTime).toLocaleString('en-IN') : '—');
          const bookingId = String(b?._id || b?.bookingId || '—');
          const customerName = b?.user?.name || b?.customerName || (b?.bookingType === 'walkin' ? 'Walk-in Customer' : 'Customer');
          const vehicleNo = b?.vehicleNumber || b?.vehicleNo || '—';
          const parkingName = b?.parkingSpace?.title || b?.parkingSpaceTitle || b?.parkingName || selectedSpace?.title || 'Parking Space';
          const itemDescription = formatItemDescription(b);
          const status = String(b?.status || 'accepted');
          const paymentStatus = String(b?.paymentStatus || 'paid');
          const paymentMethod = String(b?.paymentMethod || (b?.bookingType === 'walkin' ? 'cash' : 'razorpay'));

          const isPaid = paymentStatus.toLowerCase() === 'paid';
          const isRefunded = paymentStatus.toLowerCase() === 'refunded';

          let parkingRevenue = 0;
          let commission = 0;
          let vendorEarning = 0;

          if (isPaid && !isRefunded) {
            parkingRevenue = Number(
              b?.financialBreakdown?.parkingRevenue ??
              b?.priceAfterDiscount ??
              b?.parkingPrice ??
              b?.totalAmount ??
              b?.totalPrice ??
              0
            );
            commission = Number(
              b?.financialBreakdown?.platformCommission ?? (parkingRevenue * 0.1)
            );
            vendorEarning = Number(
              b?.financialBreakdown?.vendorNetEarning ??
              Math.max(0, parkingRevenue - commission)
            );
          }

          totalParkingRevenue += parkingRevenue;
          totalCommission += commission;
          totalVendorEarning += vendorEarning;

          rows.push([
            dateTime,
            bookingId,
            customerName,
            vehicleNo,
            parkingName,
            itemDescription,
            status,
            paymentStatus,
            paymentMethod,
            parkingRevenue.toFixed(2),
            commission.toFixed(2),
            vendorEarning.toFixed(2),
          ]);
        });

        // Totals row at the bottom
        rows.push([
          'TOTALS',
          '—',
          '—',
          '—',
          '—',
          `${filteredBookings.length} Bookings`,
          '—',
          '—',
          '—',
          totalParkingRevenue.toFixed(2),
          totalCommission.toFixed(2),
          totalVendorEarning.toFixed(2),
        ]);
      } else {
        const fallbackRev = selectedSpace ? Number(selectedSpace.revenue || 0) : Number(stats?.totalEarnings || 0);
        rows.push([
          new Date().toLocaleString('en-IN'),
          '—',
          'Summary Record',
          '—',
          selectedSpace ? selectedSpace.title : 'All Spaces',
          'Dashboard Statistics',
          'ACTIVE',
          'PAID',
          'ONLINE',
          fallbackRev.toFixed(2),
          '0.00',
          fallbackRev.toFixed(2),
        ]);
      }

      // Prepend UTF-8 BOM (\uFEFF) so Excel opens UTF-8 symbols like ₹ cleanly
      const csvContent = '\uFEFF' + [
        headers.join(','),
        ...rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')),
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `owner_payout_analytics_${timeframe}_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Payout & revenue report exported to CSV!');
    } catch (err: any) {
      console.error('Failed to export CSV:', err);
      toast.error('Failed to export report');
    }
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-gray-400 gap-3">
        <Loader className="animate-spin" size={28} />
        <p className="text-sm font-medium">Loading dashboard…</p>
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[500px] p-6">
        <div className="max-w-sm w-full bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-6 text-center">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h3 className="font-semibold text-red-700 dark:text-red-300 mb-1">Failed to load</h3>
          <p className="text-sm text-red-500 dark:text-red-400 mb-4">{error}</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">
            Retry
          </button>
        </div>
      </div>
    );
  }

  // ── No data ────────────────────────────────────────────────────────────────
  if (!stats) {
    return (
      <div className="flex items-center justify-center min-h-[500px] p-6">
        <div className="max-w-sm w-full bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-6 text-center">
          <Calendar className="w-10 h-10 text-amber-400 mx-auto mb-3" />
          <h3 className="font-semibold text-amber-700 dark:text-amber-300 mb-1">No data yet</h3>
          <p className="text-sm text-amber-500 dark:text-amber-400">Register your first space to see statistics.</p>
        </div>
      </div>
    );
  }

  // ── Derived data ───────────────────────────────────────────────────────────

  const topSpaces = stats.topSpaces ?? [];
  const spacePie = formatSpaceStats(stats.spaceStats);
  const bookingPie = [
    { name: 'Completed', value: stats.bookingStats.completed, color: '#10b981' },
    { name: 'Pending', value: stats.bookingStats.pending, color: '#f59e0b' },
    { name: 'Accepted', value: stats.bookingStats.accepted, color: '#3b82f6' },
    { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#ef4444' },
  ].filter((i) => i.value > 0);
  const trendData = buildBookingTrend(stats.bookingsLast7Days ?? []);

  const revNum = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel = revNum === null ? 'No change' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive = revNum === null ? true : revNum >= 0;

  // ── Chip-selected space or total ───────────────────────────────────────────

  // Aggregated values for the "Total" view
  const view = selectedSpace
    ? {
      earnings: toNumberSafe(selectedSpace.revenue),
      totalBookings: toNumberSafe(selectedSpace.bookings),
      completed: selectedSpace.completedBookings ?? 0,
      pending: selectedSpace.pendingRequests ?? 0,
      active: selectedSpace.active ?? 0,
      overdue: selectedSpace.overdue ?? 0,
      cancellationRate: toNumberSafe(selectedSpace.cancellationRate),
      avgSession: toNumberSafe(selectedSpace.avgSessionMinutes),
      utilization: toNumberSafe(selectedSpace.utilization),
    }
    : {
      earnings: stats.totalEarnings,
      totalBookings: stats.bookingStats.total,
      completed: stats.bookingStats.completed,
      pending: stats.bookingStats.pending,
      active: stats.activeBookings,
      overdue: stats.overdueCount,
      cancellationRate: toNumberSafe(stats.cancellationRate),
      avgSession: toNumberSafe(stats.avgSessionMinutes),
      utilization: toNumberSafe(stats.utilization),
    };

  // ── Render ─────────────────────────────────────────────────────────────────

  const onlineBookings = stats.deepAnalytics?.channels?.online?.bookings ?? 0;
  const onlineRevenue = stats.deepAnalytics?.channels?.online?.revenue ?? 0;
  const onlineShare = stats.deepAnalytics?.channels?.online?.bookingShare ?? 0;

  const walkInBookings = stats.deepAnalytics?.channels?.walkIn?.bookings ?? 0;
  const walkInRevenue = stats.deepAnalytics?.channels?.walkIn?.revenue ?? 0;
  const walkInShare = stats.deepAnalytics?.channels?.walkIn?.bookingShare ?? 0;

  const twoWheelerBookings = stats.deepAnalytics?.vehicles?.twoWheeler?.bookings ?? 0;
  const twoWheelerRevenue = stats.deepAnalytics?.vehicles?.twoWheeler?.revenue ?? 0;
  const twoWheelerShare = stats.deepAnalytics?.vehicles?.twoWheeler?.share ?? 0;

  const fourWheelerBookings = stats.deepAnalytics?.vehicles?.fourWheeler?.bookings ?? 0;
  const fourWheelerRevenue = stats.deepAnalytics?.vehicles?.fourWheeler?.revenue ?? 0;
  const fourWheelerShare = stats.deepAnalytics?.vehicles?.fourWheeler?.share ?? 0;

  const heavyWheelerBookings = stats.deepAnalytics?.vehicles?.heavyWheeler?.bookings ?? 0;
  const heavyWheelerRevenue = stats.deepAnalytics?.vehicles?.heavyWheeler?.revenue ?? 0;
  const heavyWheelerShare = stats.deepAnalytics?.vehicles?.heavyWheeler?.share ?? 0;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-4 sm:p-6 lg:p-8 space-y-7">

      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500 mb-1">Provider Dashboard</p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {provider?.name ? `Welcome back, ${provider.name}` : 'Overview'}
          </h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Your parking business at a glance</p>
        </div>
      </div>

      {/* ── Filter Bar: Timeframe & Space selector ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 rounded-2xl p-3 shadow-sm">
        
        {/* Timeframe Selector */}
        <div className="flex items-center gap-1.5 bg-gray-50 dark:bg-gray-800/80 p-1 rounded-xl border border-gray-200/50 dark:border-gray-700/50">
          {[
            { id: 'today', label: 'Today' },
            { id: '7d', label: '7 Days' },
            { id: '30d', label: '30 Days' },
            { id: 'all', label: 'All Time' },
          ].map((tf) => {
            const active = timeframe === tf.id;
            return (
              <button
                key={tf.id}
                onClick={() => handleTimeframeChange(tf.id as any)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all duration-150 ${
                  active
                    ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>

        {/* Space dropdown selector & Export CSV */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative min-w-[200px]">
            <select
              value={selectedSpaceId}
              onChange={(e) => handleSpaceSelection(e.target.value)}
              disabled={spaceLoading}
              className="w-full appearance-none text-xs font-bold pl-3.5 pr-8 py-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100 hover:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer shadow-sm transition-all"
            >
              <option value="all">All Spaces ({spaceOptions.length})</option>
              {spaceOptions.map((s) => (
                <option key={s.parkingSpaceId} value={s.parkingSpaceId}>
                  {s.title}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400"
            />
          </div>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-sm shadow-emerald-500/20 transition-all cursor-pointer whitespace-nowrap"
            title="Export CSV Report"
          >
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      {/* ── Operational KPI Row (Line 1: 6 cards) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard
          title="Earnings"
          value={`₹${view.earnings.toFixed(2)}`}
          icon={<IndianRupee size={15} />}
          accent="bg-emerald-50 dark:bg-emerald-900/20"
          iconColor="text-emerald-600 dark:text-emerald-400"
          subtext={selectedSpace ? selectedSpace.title : (timeframe === 'all' ? 'All spaces combined' : `${timeframe === 'today' ? 'Today' : timeframe === '7d' ? 'Last 7 days' : 'Last 30 days'} · All spaces`)}
        />
        <StatCard
          title="Total Bookings"
          value={view.totalBookings}
          icon={<Calendar size={15} />}
          accent="bg-indigo-50 dark:bg-indigo-900/20"
          iconColor="text-indigo-600 dark:text-indigo-400"
          subtext={`${view.completed} completed`}
        />
        <StatCard
          title="Completed"
          value={view.completed}
          icon={<CheckCircle size={15} />}
          accent="bg-green-50 dark:bg-green-900/20"
          iconColor="text-green-600 dark:text-green-400"
        />
        <StatCard
          title="Pending"
          value={view.pending}
          icon={<Clock size={15} />}
          accent="bg-amber-50 dark:bg-amber-900/20"
          iconColor="text-amber-600 dark:text-amber-400"
        />
        <StatCard
          title="Active Now"
          value={view.active}
          icon={<Activity size={15} />}
          accent="bg-sky-50 dark:bg-sky-900/20"
          iconColor="text-sky-600 dark:text-sky-400"
        />
        <StatCard
          title="Overdue"
          value={view.overdue}
          icon={<XCircle size={15} />}
          accent="bg-red-50 dark:bg-red-900/20"
          iconColor="text-red-600 dark:text-red-400"
        />
      </div>

      {/* ── Channel & Vehicle Demand KPI Row (Line 2: 5 cards) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* Online Pre-Booking */}
        <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">Online Pre-Booking</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center text-sky-500">
              <Smartphone size={14} />
            </div>
          </div>
          <div className="my-1.5">
            <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-none">
              {onlineBookings} <span className="text-[10px] font-normal text-gray-400">bookings</span>
            </p>
            <p className="text-xs font-bold text-sky-600 dark:text-sky-400 mt-0.5">
              ₹{onlineRevenue.toFixed(2)}
            </p>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Booking Share</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{onlineShare}%</span>
            </div>
            <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
              <div className="h-full bg-sky-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, onlineShare)}%` }} />
            </div>
          </div>
        </div>

        {/* Walk-In Onsite */}
        <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300">Walk-In Onsite</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center text-purple-500">
              <Car size={14} />
            </div>
          </div>
          <div className="my-1.5">
            <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-none">
              {walkInBookings} <span className="text-[10px] font-normal text-gray-400">bookings</span>
            </p>
            <p className="text-xs font-bold text-purple-600 dark:text-purple-400 mt-0.5">
              ₹{walkInRevenue.toFixed(2)}
            </p>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Booking Share</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{walkInShare}%</span>
            </div>
            <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
              <div className="h-full bg-purple-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, walkInShare)}%` }} />
            </div>
          </div>
        </div>

        {/* 2-Wheeler */}
        <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 uppercase tracking-wider">2-Wheeler</span>
            <div className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center text-sky-500">
              <Bike size={14} />
            </div>
          </div>
          <div className="my-1.5">
            <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-none">
              {twoWheelerBookings} <span className="text-[10px] font-normal text-gray-400">bookings</span>
            </p>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{twoWheelerRevenue.toFixed(0)}
            </p>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Booking Share</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{twoWheelerShare}% share</span>
            </div>
            <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
              <div className="h-full bg-sky-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, twoWheelerShare)}%` }} />
            </div>
          </div>
        </div>

        {/* 4-Wheeler */}
        <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">4-Wheeler</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-500">
              <Car size={14} />
            </div>
          </div>
          <div className="my-1.5">
            <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-none">
              {fourWheelerBookings} <span className="text-[10px] font-normal text-gray-400">bookings</span>
            </p>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{fourWheelerRevenue.toFixed(0)}
            </p>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Booking Share</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{fourWheelerShare}% share</span>
            </div>
            <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
              <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, fourWheelerShare)}%` }} />
            </div>
          </div>
        </div>

        {/* Heavy Vehicle */}
        <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-3.5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">Heavy Vehicle</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center text-amber-500">
              <Truck size={14} />
            </div>
          </div>
          <div className="my-1.5">
            <p className="text-lg xl:text-xl font-bold text-gray-900 dark:text-white leading-none">
              {heavyWheelerBookings} <span className="text-[10px] font-normal text-gray-400">bookings</span>
            </p>
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              ₹{heavyWheelerRevenue.toFixed(0)}
            </p>
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>Booking Share</span>
              <span className="font-bold text-gray-700 dark:text-gray-300">{heavyWheelerShare}% share</span>
            </div>
            <div className="h-1 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
              <div className="h-full bg-amber-500 rounded-full transition-all duration-300" style={{ width: `${Math.min(100, heavyWheelerShare)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Charts row 1: Payout History + Monthly earnings + Optional per-space details ── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">

        {/* Payout History (Settlement Records) - Left side of the Monthly Earnings graph */}
        <div className="xl:col-span-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500 block">
                  Settlement Records
                </span>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  Payout History
                </h3>
              </div>
              <div className="w-8 h-8 rounded-xl bg-gray-50 dark:bg-gray-750 flex items-center justify-center text-gray-400 dark:text-gray-500">
                <History size={16} />
              </div>
            </div>

            {(!payoutBalance?.recentSettlements || payoutBalance.recentSettlements.length === 0) ? (
              <div className="text-center py-12 px-4 text-xs text-gray-400 dark:text-gray-500">
                No completed settlement batches yet. Payouts are generated every {payoutBalance?.scheduleDays || 7} days.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
                {payoutBalance.recentSettlements.slice(0, 3).map((s: any) => (
                  <div key={s.batchId} className="flex items-center justify-between py-3 first:pt-0 last:pb-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {s.status === 'paid' ? (
                          <CheckCircle size={14} className="text-emerald-500 flex-shrink-0" />
                        ) : s.status === 'cancelled' ? (
                          <XCircle size={14} className="text-rose-500 flex-shrink-0" />
                        ) : (
                          <Clock size={14} className="text-amber-500 flex-shrink-0" />
                        )}
                        <span className="text-sm font-bold text-gray-900 dark:text-white">
                          ₹{Number(s.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        {s.status === 'cancelled' && (
                          <span className="text-[10px] font-bold uppercase text-rose-500 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
                            Cancelled
                          </span>
                        )}
                        {s.status === 'processing' && (
                          <span className="text-[10px] font-bold uppercase text-amber-500 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded">
                            Processing
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                        {s.date ? new Date(s.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        {' · '}{s.bookingCount} booking{s.bookingCount === 1 ? '' : 's'}
                      </div>
                    </div>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500 font-mono truncate max-w-[90px]" title={s.batchId}>
                      {s.batchId}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* More option at the end of the feature */}
          <div className="pt-3 border-t border-gray-100 dark:border-gray-700/60 mt-3">
            <button
              onClick={handleOpenPayout}
              className="w-full py-2 px-3 rounded-xl bg-gray-50 hover:bg-emerald-50 dark:bg-gray-750 dark:hover:bg-emerald-950/30 text-gray-700 hover:text-emerald-700 dark:text-gray-300 dark:hover:text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer border border-gray-100 dark:border-gray-700"
            >
              <span>More</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Earnings bar chart */}
        <div className={`${selectedSpace ? 'xl:col-span-5' : 'xl:col-span-8'} bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm`}>
          <SectionHeader
            title={earningsTitle}
            sub={earningsSub}
            right={
              <div className="flex items-center gap-2">
                <div className="relative">
                  <select
                    value={earningsPeriod}
                    onChange={(e) => {
                      const period = e.target.value as 'today' | 'weekly' | 'monthly';
                      setEarningsPeriod(period);
                      const nextTf = period === 'today' ? 'today' : (period === 'weekly' ? '7d' : '30d');
                      if (timeframe !== nextTf) {
                        setTimeframe(nextTf);
                        fetchDashboardData(nextTf, selectedSpaceId);
                      }
                    }}
                    className="text-xs font-bold pl-3 pr-7 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-sm appearance-none transition-all"
                  >
                    <option value="today">Today</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                  <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-1 rounded-full">
                  <TrendingUp size={13} /> Revenue
                </span>
              </div>
            }
          />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={activeEarningsData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }} barSize={earningsPeriod === 'today' ? 14 : 28}>
              <defs>
                <linearGradient id="eg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                interval={earningsPeriod === 'today' ? 2 : 0}
              />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
              <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
              <Bar dataKey="Earnings" fill="url(#eg)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Per-space detail card (when specific space selected) */}
        {selectedSpace && (
          <div className="xl:col-span-3 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
            <SectionHeader
              title={selectedSpace.title}
              sub={toStringSafe(selectedSpace.address) || 'No address'}
            />
            <div className="grid grid-cols-2 gap-3">
              <MiniKpi label="Revenue" value={`₹${toNumberSafe(selectedSpace.revenue).toFixed(2)}`} />
              <MiniKpi label="Bookings" value={selectedSpace.bookings} />
              <MiniKpi label="Completed" value={selectedSpace.completedBookings ?? 0} />
              <MiniKpi label="Pending" value={selectedSpace.pendingRequests ?? 0} />
              <MiniKpi label="Active" value={selectedSpace.active} />
              <MiniKpi label="Overdue" value={selectedSpace.overdue} />
              <MiniKpi label="Cancellation" value={`${toNumberSafe(selectedSpace.cancellationRate).toFixed(1)}%`} />
              <MiniKpi label="Avg Session" value={`${toNumberSafe(selectedSpace.avgSessionMinutes).toFixed(0)} min`} />
              <MiniKpi label="Utilization (30d)" value={`${toNumberSafe(selectedSpace.utilization).toFixed(1)}%`} span />
            </div>
          </div>
        )}
      </div>




    </div>
  );
}