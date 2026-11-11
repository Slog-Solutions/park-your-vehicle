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
  IndianRupee,
  Users,
  Car,
  Smartphone,
  Layers,
  Compass,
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
      <p className="text-emerald-400">Earnings: <span className="font-bold">${Number(payload[0].value).toFixed(2)}</span></p>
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
  <div className="relative bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 flex flex-col gap-3 hover:shadow-md transition-shadow duration-200">
    <div className="flex items-start justify-between">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${accent}`}>
        <span className={iconColor}>{icon}</span>
      </div>
      {badge && (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badge.positive ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' : 'bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400'}`}>
          {badge.label}
        </span>
      )}
    </div>
    <div>
      <p className="text-xs font-medium text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-1">{title}</p>
      <p className="text-2xl font-bold text-gray-900 dark:text-white leading-none">{value}</p>
      {subtext && <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">{subtext}</p>}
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
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export function Dashboard({ provider }: DashboardProps) {
  const [stats, setStats] = useState<ProviderStats | null>(null);
  const [spaceOptions, setSpaceOptions] = useState<SpaceOption[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<PerSpaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('all');
  const [timeframe, setTimeframe] = useState<'today' | '7d' | '30d' | 'all'>('30d');

  const API_BASE_URL = import.meta.env.VITE_BASE_URL as string;

  const fetchDashboardData = async (tf = timeframe, spId = selectedSpaceId) => {
    try {
      const token = localStorage.getItem('token');
      const params = new URLSearchParams({ timeframe: tf });
      if (spId !== 'all') params.set('spaceId', spId);

      const res = await axios.get(`${API_BASE_URL}/api/dashboard/provider-stats?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setStats(res.data);
      setSpaceOptions(res.data.spaces ?? []);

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

  useEffect(() => {
    fetchDashboardData('30d', 'all');
  }, [API_BASE_URL]);

  const handleTimeframeChange = (tf: 'today' | '7d' | '30d' | 'all') => {
    setTimeframe(tf);
    fetchDashboardData(tf, selectedSpaceId);
  };

  const handleSpaceSelection = async (spaceId: string) => {
    setSelectedSpaceId(spaceId);
    setSpaceLoading(true);
    await fetchDashboardData(timeframe, spaceId);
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
  const monthlyChart = formatMonthlyEarnings(stats.monthlyEarnings ?? []);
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
        <div className="flex items-center gap-3">
          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl px-5 py-3 text-right shadow-sm">
            <p className="text-[10px] uppercase tracking-widest text-gray-400 mb-0.5">Total Balance</p>
            <p className="text-xl font-bold text-gray-900 dark:text-white">₹{stats.totalEarnings.toFixed(2)}</p>
          </div>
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

        {/* Space selector chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {[{ id: 'all', label: 'All Spaces' }, ...spaceOptions.map((s) => ({ id: s.parkingSpaceId, label: s.title }))].map(
            (chip) => {
              const active = selectedSpaceId === chip.id;
              return (
                <button
                  key={chip.id}
                  onClick={() => handleSpaceSelection(chip.id)}
                  disabled={spaceLoading && !active}
                  className={`px-3.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all duration-150 ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:border-indigo-400'
                  } ${spaceLoading && !active ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  {chip.label}
                </button>
              );
            }
          )}
        </div>
      </div>

      {/* ── Primary KPI row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Earnings"
          value={`₹${view.earnings.toFixed(2)}`}
          icon={<IndianRupee size={18} />}
          accent="bg-emerald-50 dark:bg-emerald-900/20"
          iconColor="text-emerald-600 dark:text-emerald-400"
          subtext={selectedSpace ? selectedSpace.title : 'All spaces combined'}
        />
        <StatCard
          title="Total Bookings"
          value={view.totalBookings}
          icon={<Calendar size={18} />}
          accent="bg-indigo-50 dark:bg-indigo-900/20"
          iconColor="text-indigo-600 dark:text-indigo-400"
          subtext={`${view.completed} completed`}
        />
        <StatCard
          title="Completed"
          value={view.completed}
          icon={<CheckCircle size={18} />}
          accent="bg-green-50 dark:bg-green-900/20"
          iconColor="text-green-600 dark:text-green-400"
        />
        <StatCard
          title="Pending"
          value={view.pending}
          icon={<Clock size={18} />}
          accent="bg-amber-50 dark:bg-amber-900/20"
          iconColor="text-amber-600 dark:text-amber-400"
        />
      </div>

      {/* ── Secondary KPI row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Now"
          value={view.active}
          icon={<Activity size={18} />}
          accent="bg-sky-50 dark:bg-sky-900/20"
          iconColor="text-sky-600 dark:text-sky-400"
        />
        <StatCard
          title="Overdue"
          value={view.overdue}
          icon={<XCircle size={18} />}
          accent="bg-red-50 dark:bg-red-900/20"
          iconColor="text-red-600 dark:text-red-400"
        />
        <StatCard
          title="Cancellation Rate"
          value={`${view.cancellationRate.toFixed(1)}%`}
          icon={<Percent size={18} />}
          accent="bg-orange-50 dark:bg-orange-900/20"
          iconColor="text-orange-600 dark:text-orange-400"
        />
        <StatCard
          title="Avg Session"
          value={`${view.avgSession.toFixed(0)} min`}
          icon={<Clock size={18} />}
          accent="bg-violet-50 dark:bg-violet-900/20"
          iconColor="text-violet-600 dark:text-violet-400"
        />
      </div>

      {/* ── Charts row 1: Monthly earnings + Revenue card + Top spaces ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">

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

        {/* Right column: Revenue snapshot + Top spaces */}
        <div className="xl:col-span-3 flex flex-col gap-5">

          {/* Revenue snapshot — only show for "Total" (all-spaces) view */}
          {selectedSpaceId === 'all' && (
            <div className="bg-gray-950 dark:bg-gray-900 text-white rounded-2xl p-5 border border-gray-800 shadow-sm">
              <p className="text-[10px] uppercase tracking-widest text-gray-500 mb-3">Revenue Snapshot</p>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-2xl font-bold">₹{stats.revenueThisMonth.toFixed(2)}</p>
                  <p className="text-xs text-gray-500 mt-1">vs ₹{stats.revenueLastMonth.toFixed(2)} last month</p>
                </div>
                <span className={`flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full ${revPositive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                  {revPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                  {revLabel}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-4 leading-5">Month-over-month revenue momentum across all your spaces.</p>
            </div>
          )}

          {/* Per-space detail card */}
          {selectedSpace && (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
              <SectionHeader
                title={selectedSpace.title}
                sub={toStringSafe(selectedSpace.address) || 'No address'}
              />
              <div className="grid grid-cols-2 gap-3">
                <MiniKpi label="Revenue" value={`$${toNumberSafe(selectedSpace.revenue).toFixed(2)}`} />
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

          {/* Top spaces list (only when "all" selected) */}
          {selectedSpaceId === 'all' && (
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex-1">
              <SectionHeader
                title="Top Spaces"
                sub="By revenue"
                right={<Sparkles size={16} className="text-amber-400" />}
              />
              <div className="space-y-3">
                {topSpaces.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No spaces available yet.</p>
                ) : (
                  topSpaces.slice(0, 5).map((space, idx) => (
                    <div key={space.parkingSpaceId} className="flex items-center gap-3 py-2 border-b border-gray-50 dark:border-gray-700 last:border-0">
                      <span className="w-5 h-5 flex-shrink-0 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">{toStringSafe(space.title)}</p>
                        <p className="text-xs text-gray-400 truncate">{toStringSafe(space.address)}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">₹{toNumberSafe(space.revenue).toFixed(2)}</p>
                        <p className="text-[10px] text-gray-400">{space.bookings} bookings</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Charts row 2: Trend line + Utilization + Pie charts ── */}
      <div className="grid grid-cols-1 xl:grid-cols-8 gap-5">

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
            </div>
          </div>

          {/* Space status pie */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
            <SectionHeader title="Space Status" />
            {spacePie.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No space data available.</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie data={spacePie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                      innerRadius={50} outerRadius={75} paddingAngle={3} label={false} labelLine={false}>
                      {spacePie.map((entry, i) => (
                        <Cell key={`sp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={spacePie} />
              </>
            )}
          </div>

          {/* Booking status pie */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
            <SectionHeader title="Booking Status" />
            {bookingPie.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">No booking data available.</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie data={bookingPie} dataKey="value" nameKey="name" cx="50%" cy="50%"
                      innerRadius={50} outerRadius={75} paddingAngle={3} label={false} labelLine={false}>
                      {bookingPie.map((entry, i) => (
                        <Cell key={`bp-${i}`} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTip />} />
                  </PieChart>
                </ResponsiveContainer>
                <PieLegend data={bookingPie} />
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Deep Analytics & Channel Intelligence Suite ── */}
      {stats.deepAnalytics && (
        <div className="space-y-6 pt-2">
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-800 pb-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-500 mb-0.5">Deep Analytics & Intelligence</p>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Channel & Traffic Deep-Dive</h2>
            </div>
            <span className="text-xs text-gray-400 font-medium bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full">
              Period: {timeframe === 'today' ? 'Today' : timeframe === '7d' ? 'Last 7 Days' : timeframe === '30d' ? 'Last 30 Days' : 'All Time'}
            </span>
          </div>

          {/* 1. Live Slots & Quota Allocation Card */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
            <SectionHeader
              title="Real-Time Capacity & Quota Allocation"
              sub="Live inventory balance across your hosted spaces"
              right={<ShieldCheck size={18} className="text-emerald-500" />}
            />
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-100 dark:border-gray-800">
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Total Capacity</p>
                <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                  {stats.deepAnalytics.liveCapacitySummary.totalCapacity}
                </p>
                <span className="text-[10px] text-slate-400">hosted spots</span>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
                <p className="text-[10px] uppercase font-bold tracking-wider text-emerald-600 dark:text-emerald-400">Online Available</p>
                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                  {stats.deepAnalytics.liveCapacitySummary.onlineAvailable}
                </p>
                <span className="text-[10px] text-emerald-500/80">for pre-booking</span>
              </div>
              <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40">
                <p className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 dark:text-indigo-400">Walk-In Quota</p>
                <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                  {stats.deepAnalytics.liveCapacitySummary.walkInReserved}
                </p>
                <span className="text-[10px] text-indigo-500/80">reserved for drive-in</span>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
                <p className="text-[10px] uppercase font-bold tracking-wider text-amber-600 dark:text-amber-400">Currently Parked</p>
                <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
                  {stats.deepAnalytics.liveCapacitySummary.currentlyOccupied}
                </p>
                <span className="text-[10px] text-amber-500/80">active vehicles</span>
              </div>
              <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/20 border border-sky-100 dark:border-sky-900/40">
                <p className="text-[10px] uppercase font-bold tracking-wider text-sky-600 dark:text-sky-400">Live Occupancy</p>
                <p className="text-xl font-black text-sky-600 dark:text-sky-400 mt-1">
                  {stats.deepAnalytics.liveCapacitySummary.occupancyRate.toFixed(1)}%
                </p>
                <span className="text-[10px] text-sky-500/80">utilization</span>
              </div>
            </div>
          </div>

          {/* 2. Channel Breakdown + Vehicle Breakdown */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            
            {/* Channel Performance (Online Pre-booking vs Walk-in) */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm space-y-4">
              <SectionHeader
                title="Channel Performance"
                sub="Online Pre-bookings vs. Walk-In Drive-ins"
                right={<Compass size={18} className="text-indigo-500" />}
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-sky-700 dark:text-sky-300">Online Pre-Booking</span>
                    <Smartphone size={15} className="text-sky-500" />
                  </div>
                  <p className="text-2xl font-black text-slate-900 dark:text-white">
                    {stats.deepAnalytics.channels.online.bookings}
                    <span className="text-xs text-gray-400 font-normal ml-1">bookings</span>
                  </p>
                  <p className="text-sm font-bold text-sky-600 dark:text-sky-400 mt-1">
                    ₹{stats.deepAnalytics.channels.online.revenue.toFixed(2)}
                  </p>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                      <span>Booking Share</span>
                      <span className="font-bold">{stats.deepAnalytics.channels.online.bookingShare}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                      <div className="h-full bg-sky-500 rounded-full" style={{ width: `${stats.deepAnalytics.channels.online.bookingShare}%` }} />
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-100 dark:border-purple-900/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-purple-700 dark:text-purple-300">Walk-In Onsite</span>
                    <Car size={15} className="text-purple-500" />
                  </div>
                  <p className="text-2xl font-black text-slate-900 dark:text-white">
                    {stats.deepAnalytics.channels.walkIn.bookings}
                    <span className="text-xs text-gray-400 font-normal ml-1">bookings</span>
                  </p>
                  <p className="text-sm font-bold text-purple-600 dark:text-purple-400 mt-1">
                    ₹{stats.deepAnalytics.channels.walkIn.revenue.toFixed(2)}
                  </p>
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                      <span>Booking Share</span>
                      <span className="font-bold">{stats.deepAnalytics.channels.walkIn.bookingShare}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                      <div className="h-full bg-purple-500 rounded-full" style={{ width: `${stats.deepAnalytics.channels.walkIn.bookingShare}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Vehicle Category Breakdown */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm space-y-4">
              <SectionHeader
                title="Vehicle Distribution"
                sub="Booking demand across vehicle categories"
                right={<Layers size={18} className="text-amber-500" />}
              />

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800 text-center">
                  <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase">2-Wheeler</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {stats.deepAnalytics.vehicles.twoWheeler.bookings}
                  </p>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    ₹{stats.deepAnalytics.vehicles.twoWheeler.revenue.toFixed(0)}
                  </p>
                  <span className="text-[10px] text-gray-400 block mt-1">{stats.deepAnalytics.vehicles.twoWheeler.share}% share</span>
                </div>

                <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800 text-center">
                  <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase">4-Wheeler</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {stats.deepAnalytics.vehicles.fourWheeler.bookings}
                  </p>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    ₹{stats.deepAnalytics.vehicles.fourWheeler.revenue.toFixed(0)}
                  </p>
                  <span className="text-[10px] text-gray-400 block mt-1">{stats.deepAnalytics.vehicles.fourWheeler.share}% share</span>
                </div>

                <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800 text-center">
                  <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase">Heavy Vehicle</p>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {stats.deepAnalytics.vehicles.heavyWheeler.bookings}
                  </p>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    ₹{stats.deepAnalytics.vehicles.heavyWheeler.revenue.toFixed(0)}
                  </p>
                  <span className="text-[10px] text-gray-400 block mt-1">{stats.deepAnalytics.vehicles.heavyWheeler.share}% share</span>
                </div>
              </div>

              {/* Customer Insights Mini Banner */}
              <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100/60 dark:border-indigo-900/40 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
                  <Users size={16} className="text-indigo-500" />
                  <span>Unique Customers: <strong className="font-bold">{stats.deepAnalytics.customerInsights.uniqueCustomers}</strong></span>
                </div>
                <div className="text-indigo-600 dark:text-indigo-400 font-semibold">
                  Repeat Customer Rate: <strong className="font-bold">{stats.deepAnalytics.customerInsights.repeatCustomerRate}%</strong>
                </div>
              </div>
            </div>
          </div>

          {/* 3. 24-Hour Traffic Heatmap */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm">
            <SectionHeader
              title="24-Hour Traffic & Demand Pattern"
              sub="Distribution of driver arrivals throughout the day"
              right={
                <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 px-2.5 py-1 rounded-full">
                  <Clock size={13} /> Peak Hour Analysis
                </span>
              }
            />
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={stats.deepAnalytics.hourlyTraffic} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} strokeOpacity={0.4} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9ca3af', fontSize: 10 }} allowDecimals={false} />
                <Tooltip
                  content={({ active, payload, label }: any) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-xl border border-gray-700">
                        <p className="font-semibold mb-1">Time: {label}</p>
                        <p className="text-sky-400">Bookings: <span className="font-bold">{payload[0].value}</span></p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}