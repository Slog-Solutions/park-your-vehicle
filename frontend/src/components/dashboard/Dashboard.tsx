<<<<<<< HEAD
=======
// import React, { useState, useEffect } from 'react';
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

>>>>>>> origin/devops
import React, { useState, useEffect } from 'react';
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
<<<<<<< HEAD
  Building2,
=======
  IndianRupee,
>>>>>>> origin/devops
} from 'lucide-react';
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
  AreaChart,
  Area,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

// ─── Formatters ──────────────────────────────────────────────────────────────

const formatMonthlyEarnings = (data: MonthlyEarning[]) => {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return data.map((item) => ({
    name: `${monthNames[item._id.month - 1]} '${String(item._id.year).slice(2)}`,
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

// ─── Custom Glass Tooltip Components ──────────────────────────────────────────

const CustomBarTooltip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="glass-modal px-4 py-3 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white mb-1">{label}</p>
      <p className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
        <span>Revenue:</span>
        <span className="text-sm font-extrabold">${Number(payload[0].value).toFixed(2)}</span>
      </p>
    </div>
  ) : null;

const CustomLineTooltip = ({ active, payload, label }: any) =>
  active && payload?.length ? (
    <div className="glass-modal px-4 py-3 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white mb-1">{label}</p>
      <p className="text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1">
        <span>Bookings:</span>
        <span className="text-sm font-extrabold">{payload[0].value} spots</span>
      </p>
    </div>
  ) : null;

const CustomPieTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-modal px-4 py-2.5 rounded-2xl shadow-2xl border border-white/50 dark:border-white/10 text-xs">
      <p className="font-bold text-slate-900 dark:text-white">{payload[0].name}</p>
      <p className="text-emerald-600 dark:text-emerald-400 font-semibold">{payload[0].value} items</p>
    </div>
  );
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  gradient: string;
  subtext?: string;
  badge?: { label: string; positive: boolean };
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon, gradient, subtext, badge }) => (
  <Card variant="glass" className="relative overflow-hidden group hover:scale-[1.02]">
    <div className="flex items-start justify-between">
      <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${gradient} flex items-center justify-center text-white shadow-lg group-hover:rotate-6 transition-transform duration-300`}>
        {icon}
      </div>
      {badge && (
        <Badge variant={badge.positive ? 'success' : 'danger'}>
          {badge.label}
        </Badge>
      )}
    </div>
    <div className="mt-4">
      <p className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">{title}</p>
      <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 tracking-tight">{value}</p>
      {subtext && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">{subtext}</p>}
    </div>
  </Card>
);

// ─── MiniKpi ─────────────────────────────────────────────────────────────────

const MiniKpi: React.FC<{ label: string; value: React.ReactNode; span?: boolean }> = ({ label, value, span }) => (
  <div className={`p-3.5 rounded-2xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/50 ${span ? 'col-span-2' : ''}`}>
    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 dark:text-slate-400">{label}</p>
    <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{value}</p>
  </div>
);

// ─── Progress bar ─────────────────────────────────────────────────────────────

const ProgressBar: React.FC<{ label: string; value: number; max?: number; gradient: string }> = ({
  label, value, max = 100, gradient,
}) => {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
        <span>{label}</span>
        <span className="font-bold text-slate-900 dark:text-white">{value.toFixed(1)}%</span>
      </div>
      <div className="h-2.5 rounded-full bg-slate-200/60 dark:bg-slate-800/60 p-0.5 overflow-hidden">
        <div className={`h-full rounded-full bg-gradient-to-r ${gradient} transition-all duration-700 shadow-sm`} style={{ width: `${pct}%` }} />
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
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 shadow-sm" style={{ background: d.color }} />
            <span className="font-medium text-slate-600 dark:text-slate-300">{d.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 dark:text-white">{d.value}</span>
            <span className="text-slate-400 font-semibold w-10 text-right">{total ? ((d.value / total) * 100).toFixed(0) : 0}%</span>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Types ────────────────────────────────────────────────────────────────────

interface DashboardProps {
  provider: Provider;
  bookings?: Booking[];
}

export function Dashboard({ provider }: DashboardProps) {
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions] = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');

  const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setStats(res.data);
        setSpaceOptions(res.data.spaces ?? []);
      } catch (err) {
        console.error('Error fetching dashboard stats:', err);
        setError('Failed to load dashboard statistics.');
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [API_BASE_URL]);

  const fetchSpaceStats = async (spaceId: string) => {
    setSpaceLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats/${spaceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setSelectedSpace(res.data as PerSpaceStats);
    } catch (err) {
      console.error('Error fetching space stats:', err);
      setError('Failed to load space statistics.');
    } finally {
      setSpaceLoading(false);
    }
  };

  const handleSpaceSelection = async (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    if (spaceId === 'all') {
      setSelectedSpace(null);
      return;
    }
    await fetchSpaceStats(spaceId);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] text-slate-400 gap-3">
        <Loader className="animate-spin text-rose-500" size={32} />
        <p className="text-sm font-semibold">Loading business dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[450px] p-6">
        <div className="glass-modal max-w-sm w-full p-6 text-center rounded-3xl">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h3 className="font-bold text-slate-900 dark:text-white mb-1">Notice</h3>
          <p className="text-xs text-slate-500 mb-4">{error}</p>
          <Button variant="primary" onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    );
  }

  if (!stats) return null;

  const topSpaces = stats.topSpaces ?? [];
  const monthlyChart = formatMonthlyEarnings(stats.monthlyEarnings ?? []);
  const spacePie = formatSpaceStats(stats.spaceStats);
  const bookingPie = [
    { name: 'Completed', value: stats.bookingStats.completed, color: '#10b981' },
<<<<<<< HEAD
    { name: 'Pending',   value: stats.bookingStats.pending,   color: '#f59e0b' },
    { name: 'Accepted',  value: stats.bookingStats.accepted,  color: '#6366f1' },
    { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#f43f5e' },
=======
    { name: 'Pending', value: stats.bookingStats.pending, color: '#f59e0b' },
    { name: 'Accepted', value: stats.bookingStats.accepted, color: '#3b82f6' },
    { name: 'Cancelled', value: stats.bookingStats.cancelled, color: '#ef4444' },
>>>>>>> origin/devops
  ].filter((i) => i.value > 0);
  const trendData = buildBookingTrend(stats.bookingsLast7Days ?? []);

<<<<<<< HEAD
  const revNum          = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel        = revNum === null ? '0%' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive     = revNum === null ? true : revNum >= 0;
=======
  const revNum = stats.revenueMoM === null ? null : toNumberSafe(stats.revenueMoM, 0);
  const revLabel = revNum === null ? 'No change' : `${revNum >= 0 ? '+' : ''}${revNum.toFixed(1)}%`;
  const revPositive = revNum === null ? true : revNum >= 0;
>>>>>>> origin/devops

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

  return (
    <div className="space-y-6 pb-12">

<<<<<<< HEAD
      {/* ── Welcome Greeting Banner ── */}
      <div className="relative glass-panel rounded-3xl p-6 sm:p-8 overflow-hidden shadow-xl border border-white/60 dark:border-white/10">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-rose-500/20 via-pink-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Badge variant="purple" className="px-3 py-1">Provider Console</Badge>
              <span className="text-xs text-slate-400 font-medium">Real-time Analytics</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Welcome back, {provider?.name || 'Partner'} 👋
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Here's how your parking locations are performing today.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="glass-card px-5 py-3 rounded-2xl border border-white/60 dark:border-white/10">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Earnings</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">${stats.totalEarnings.toFixed(2)}</p>
            </div>
=======
      {/* ── Page header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500 mb-1">Provider Dashboard</p>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {provider?.name ? `Welcome back, ${provider.name}` : 'Overview'}
          </h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Your parking business at a glance</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-5 py-3 text-right shadow-sm">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 mb-0.5">Total Balance</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">₹{stats.totalEarnings.toFixed(2)}</p>
>>>>>>> origin/devops
          </div>
        </div>
      </div>

      {/* ── Space Selector Filter Pills ── */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">Locations:</span>
        {[{ id: 'all', label: 'All Spaces' }, ...spaceOptions.map((s) => ({ id: s.parkingSpaceId, label: s.title }))].map(
          (chip) => {
            const active = selectedSpaceId === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => handleSpaceSelection(chip.id)}
                disabled={spaceLoading && !active}
<<<<<<< HEAD
                className={`px-4 py-2 rounded-2xl text-xs font-bold transition-all whitespace-nowrap border ${
                  active
                    ? 'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-500 shadow-md shadow-rose-500/20 scale-105'
                    : 'glass-card text-slate-600 dark:text-slate-300 border-white/50 dark:border-white/10 hover:border-rose-400'
                }`}
=======
                className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all duration-150 ${active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400 hover:text-indigo-600'
                  } ${spaceLoading && !active ? 'opacity-60 cursor-not-allowed' : ''}`}
>>>>>>> origin/devops
              >
                {chip.label}
              </button>
            );
          }
        )}
      </div>

      {/* ── Primary Key Metrics Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
<<<<<<< HEAD
          title="Revenue"
          value={`$${view.earnings.toFixed(2)}`}
          icon={<DollarSign className="w-6 h-6" />}
          gradient="from-emerald-600 to-teal-500"
=======
          title="Earnings"
          value={`₹${view.earnings.toFixed(2)}`}
          icon={<IndianRupee size={18} />}
          accent="bg-emerald-50 dark:bg-emerald-900/20"
          iconColor="text-emerald-600 dark:text-emerald-400"
>>>>>>> origin/devops
          subtext={selectedSpace ? selectedSpace.title : 'All spaces combined'}
        />
        <StatCard
          title="Total Bookings"
          value={view.totalBookings}
          icon={<Calendar className="w-6 h-6" />}
          gradient="from-indigo-600 to-purple-500"
          subtext={`${view.completed} completed reservations`}
        />
        <StatCard
          title="Completed"
          value={view.completed}
          icon={<CheckCircle className="w-6 h-6" />}
          gradient="from-sky-600 to-blue-500"
        />
        <StatCard
          title="Pending Requests"
          value={view.pending}
          icon={<Clock className="w-6 h-6" />}
          gradient="from-amber-500 to-orange-500"
        />
      </div>

      {/* ── Secondary Metrics Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Vehicles"
          value={view.active}
          icon={<Activity className="w-5 h-5" />}
          gradient="from-rose-600 to-pink-500"
        />
        <StatCard
          title="Overdue Slots"
          value={view.overdue}
          icon={<XCircle className="w-5 h-5" />}
          gradient="from-red-600 to-rose-600"
        />
        <StatCard
          title="Cancellation Rate"
          value={`${view.cancellationRate.toFixed(1)}%`}
          icon={<Percent className="w-5 h-5" />}
          gradient="from-amber-600 to-yellow-500"
        />
        <StatCard
          title="Avg Session"
          value={`${view.avgSession.toFixed(0)} min`}
          icon={<Clock className="w-5 h-5" />}
          gradient="from-violet-600 to-indigo-500"
        />
      </div>

      {/* ── Charts Grid Row 1: Monthly Bar Chart & Revenue Breakdown ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">

<<<<<<< HEAD
        {/* Monthly Earnings Recharts Bar Chart */}
        <Card variant="glass" className="xl:col-span-5 flex flex-col justify-between">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xl">Monthly Earnings</CardTitle>
              <CardDescription>Revenue trajectory across previous months</CardDescription>
            </div>
            <Badge variant="success" className="px-3 py-1 gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> Revenue
            </Badge>
          </CardHeader>
          <CardContent className="pt-2">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyChart} margin={{ top: 15, right: 15, left: -15, bottom: 0 }} barSize={32}>
                <defs>
                  <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e11d48" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#be123c" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip content={<CustomBarTooltip />} cursor={{ fill: 'rgba(225, 29, 72, 0.05)' }} />
                <Bar dataKey="Earnings" fill="url(#barGradient)" radius={[10, 10, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
=======
        {/* Monthly bar chart */}
        <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
          <SectionHeader
            title="Monthly Earnings"
            sub="Revenue performance over time"
            right={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-2.5 py-1 rounded-full">
                <TrendingUp size={13} /> Revenue
              </span>
            }
          />
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={monthlyChart} margin={{ top: 10, right: 16, left: -10, bottom: 0 }} barSize={28}>
              <defs>
                <linearGradient id="eg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.5} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
              <Tooltip content={<BarTip />} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
              <Bar dataKey="Earnings" fill="url(#eg)" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
>>>>>>> origin/devops

        {/* Revenue Snapshot & Top Spaces */}
        <div className="xl:col-span-3 space-y-6 flex flex-col justify-between">
          {selectedSpaceId === 'all' && (
<<<<<<< HEAD
            <Card variant="glass" className="bg-gradient-to-br from-slate-900 to-slate-950 text-white border-white/10 shadow-2xl">
              <CardHeader className="pb-2">
                <CardDescription className="text-slate-400 uppercase tracking-widest text-[10px] font-bold">
                  Revenue Snapshot
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-3xl font-extrabold tracking-tight">${stats.revenueThisMonth.toFixed(2)}</p>
                    <p className="text-xs text-slate-400 mt-1 font-medium">vs ${stats.revenueLastMonth.toFixed(2)} last month</p>
                  </div>
                  <Badge variant={revPositive ? 'success' : 'danger'} className="text-sm px-3 py-1">
                    {revPositive ? <ArrowUpRight className="w-4 h-4 mr-0.5" /> : <ArrowDownRight className="w-4 h-4 mr-0.5" />}
                    {revLabel}
                  </Badge>
=======
            <div className="bg-gray-950 dark:bg-gray-900 text-white rounded-2xl p-5 border border-gray-800 shadow-sm">
              <p className="text-[10px] uppercase tracking-widest text-gray-500 mb-3">Revenue Snapshot</p>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-2xl font-bold">₹{stats.revenueThisMonth.toFixed(2)}</p>
                  <p className="text-xs text-gray-500 mt-1">vs ₹{stats.revenueLastMonth.toFixed(2)} last month</p>
>>>>>>> origin/devops
                </div>
              </CardContent>
            </Card>
          )}

          {selectedSpace && (
<<<<<<< HEAD
            <Card variant="glass">
              <CardHeader>
                <CardTitle>{selectedSpace.title}</CardTitle>
                <CardDescription>{toStringSafe(selectedSpace.address) || 'Space details overview'}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3">
=======
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
              <SectionHeader
                title={selectedSpace.title}
                sub={toStringSafe(selectedSpace.address) || 'No address'}
              />
              <div className="grid grid-cols-2 gap-3">
>>>>>>> origin/devops
                <MiniKpi label="Revenue" value={`$${toNumberSafe(selectedSpace.revenue).toFixed(2)}`} />
                <MiniKpi label="Bookings" value={selectedSpace.bookings} />
                <MiniKpi label="Completed" value={selectedSpace.completedBookings ?? 0} />
                <MiniKpi label="Pending" value={selectedSpace.pendingRequests ?? 0} />
                <MiniKpi label="Active" value={selectedSpace.active} />
<<<<<<< HEAD
                <MiniKpi label="Utilization" value={`${toNumberSafe(selectedSpace.utilization).toFixed(1)}%`} />
              </CardContent>
            </Card>
=======
                <MiniKpi label="Overdue" value={selectedSpace.overdue} />
                <MiniKpi label="Cancellation" value={`${toNumberSafe(selectedSpace.cancellationRate).toFixed(1)}%`} />
                <MiniKpi label="Avg Session" value={`${toNumberSafe(selectedSpace.avgSessionMinutes).toFixed(0)} min`} />
                <MiniKpi label="Utilization (30d)" value={`${toNumberSafe(selectedSpace.utilization).toFixed(1)}%`} span />
              </div>
            </div>
>>>>>>> origin/devops
          )}

          {selectedSpaceId === 'all' && (
            <Card variant="glass" className="flex-1">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">Top Performing Spaces</CardTitle>
                <Sparkles className="w-4 h-4 text-rose-500" />
              </CardHeader>
              <CardContent className="space-y-3">
                {topSpaces.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">No top spaces yet.</p>
                ) : (
                  topSpaces.slice(0, 4).map((space, idx) => (
                    <div key={space.parkingSpaceId} className="flex items-center justify-between p-2.5 rounded-xl bg-white/40 dark:bg-slate-900/40 border border-slate-200/40 dark:border-slate-800/40">
                      <div className="flex items-center space-x-3 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center flex-shrink-0">
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{toStringSafe(space.title)}</p>
                          <p className="text-[10px] text-slate-400 truncate">{toStringSafe(space.address)}</p>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
<<<<<<< HEAD
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">${toNumberSafe(space.revenue).toFixed(2)}</p>
                        <p className="text-[10px] text-slate-400 font-semibold">{space.bookings} bookings</p>
=======
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">₹{toNumberSafe(space.revenue).toFixed(2)}</p>
                        <p className="text-[10px] text-gray-400">{space.bookings} bookings</p>
>>>>>>> origin/devops
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* ── Charts Grid Row 2: Booking Trend Area Chart & Space Status Pie Charts ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-6">

<<<<<<< HEAD
        {/* Booking Trend Line / Area Chart */}
        <Card variant="glass" className="xl:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-xl">Bookings Trend (7 Days)</CardTitle>
              <CardDescription>Daily reservation activity momentum</CardDescription>
=======
        {/* Bookings trend */}
        <div className="xl:col-span-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
          <SectionHeader
            title="Bookings — Last 7 Days"
            sub="Daily booking momentum"
            right={
              <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 bg-gray-50 dark:bg-gray-700 px-2.5 py-1 rounded-full">
                <Activity size={12} /> {view.totalBookings} total
              </span>
            }
          />
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trendData} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.45} />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 11 }} allowDecimals={false} />
              <Tooltip content={<LineTip />} />
              <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#3b82f6', strokeWidth: 0 }}
                activeDot={{ r: 5.5, fill: '#3b82f6', strokeWidth: 0 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Right column: Utilization + Pie charts */}
        <div className="xl:col-span-3 flex flex-col gap-5">

          {/* Utilization progress bars */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
            <SectionHeader
              title="Utilization & Cancellation"
              sub="Past 30 days"
              right={<ShieldCheck size={16} className="text-emerald-500" />}
            />
            <div className="flex flex-col gap-4">
              <ProgressBar label="Utilization" value={view.utilization} color="bg-emerald-500" />
              <ProgressBar label="Cancellation Rate" value={view.cancellationRate} color="bg-orange-400" />
>>>>>>> origin/devops
            </div>
            <Badge variant="glass" className="px-3 py-1 gap-1">
              <Activity className="w-3.5 h-3.5 text-indigo-500" /> {view.totalBookings} Total
            </Badge>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trendData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                <defs>
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" vertical={false} strokeOpacity={0.15} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 600 }} allowDecimals={false} />
                <Tooltip content={<CustomLineTooltip />} />
                <Area type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} fillOpacity={1} fill="url(#areaGradient)"
                  dot={{ r: 4, fill: '#6366f1', strokeWidth: 0 }}
                  activeDot={{ r: 6, fill: '#6366f1', strokeWidth: 0 }} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Utilization & Pie Distributions */}
        <div className="xl:col-span-3 space-y-6">

          {/* Utilization Bars */}
          <Card variant="glass">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Space Utilization</CardTitle>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </CardHeader>
            <CardContent className="space-y-4">
              <ProgressBar label="Space Utilization (30 Days)" value={view.utilization} gradient="from-emerald-500 to-teal-400" />
              <ProgressBar label="Cancellation Rate" value={view.cancellationRate} gradient="from-amber-500 to-rose-500" />
            </CardContent>
          </Card>

          {/* Status Donut Charts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card variant="glass">
              <CardHeader className="pb-1">
                <CardTitle className="text-sm">Spaces Status</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={130}>
                  <PieChart>
                    <Pie data={spacePie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={4}>
                      {spacePie.map((entry, i) => (
                        <Cell key={`sp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={spacePie} />
              </CardContent>
            </Card>

            <Card variant="glass">
              <CardHeader className="pb-1">
                <CardTitle className="text-sm">Booking Status</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={130}>
                  <PieChart>
                    <Pie data={bookingPie} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={4}>
                      {bookingPie.map((entry, i) => (
                        <Cell key={`bp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomPieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={bookingPie} />
              </CardContent>
            </Card>
          </div>

        </div>
      </div>

    </div>
  );
}