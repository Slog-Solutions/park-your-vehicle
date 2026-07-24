import React, { useEffect, useState } from "react";
import api from "../../utils/api";
<<<<<<< HEAD
import { useNavigate } from "react-router-dom";
import { MapPin, Layers3, Sparkles, ArrowRight, Loader2, CalendarDays } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
=======
import { MapPin, Car, Users, CheckCircle, ChevronRight, ParkingCircle } from "lucide-react";
>>>>>>> origin/devops

interface Space {
  _id: string;
  title: string;
  address: { street: string; city: string; state: string };
  totalSpots: number;
  availableSpots: number;
}

const WalkInBooking = ({ onSelectSpace }: { onSelectSpace: (id: string) => void }) => {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
<<<<<<< HEAD
  const navigate = useNavigate();
=======
>>>>>>> origin/devops

  useEffect(() => { fetchSpaces(); }, []);

  const fetchSpaces = async () => {
    try {
      const res = await api.get("/parking/my-spaces");
      const approved = (res.data || []).filter(
        (s: any) => s.status === "submitted" || s.status === "approved" || s.status === "active" || s.approvedBy || s.approvedAt
      );
      setSpaces(approved);
    } catch (err) {
      console.error("Error fetching spaces", err);
    } finally {
      setLoading(false);
    }
  };

  const getOccupancy = (total: number, available: number) => {
    const booked = total - available;
    const pct = total === 0 ? 0 : Math.round((booked / total) * 100);
    return { booked, pct };
  };

  if (loading) {
    return (
<<<<<<< HEAD
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <p className="text-sm font-semibold">Fetching your parking spaces...</p>
=======
      <div className="min-h-[300px] flex flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400">
        <div className="w-10 h-10 border-[3px] border-gray-200 dark:border-gray-700 border-t-teal-500 rounded-full animate-spin" />
        <span className="text-sm font-medium">Loading your spaces…</span>
>>>>>>> origin/devops
      </div>
    );
  }

  return (
<<<<<<< HEAD
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 shadow-xl border border-white/60 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-rose-600 to-pink-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/25 flex-shrink-0">
            <CalendarDays className="w-7 h-7" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge variant="purple">Walk-In Management</Badge>
              <Sparkles className="w-3.5 h-3.5 text-rose-500" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Select Parking Location
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Choose a location to issue on-spot tickets or manage slot reservations
            </p>
          </div>
=======
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-500/20 flex-shrink-0">
          <ParkingCircle className="w-6 h-6 text-white" />
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900 dark:text-gray-100 dark:text-white">Walk-in Booking</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">Select a space to create a walk-in booking for a customer</p>
>>>>>>> origin/devops
        </div>
      </div>

      {/* Stats banner */}
      {spaces.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Total Spaces", value: spaces.length, color: "bg-teal-50 text-teal-700 dark:bg-teal-950/30 dark:text-teal-400" },
            { label: "Total Spots", value: spaces.reduce((a, s) => a + s.totalSpots, 0), color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400" },
            { label: "Available Now", value: spaces.reduce((a, s) => a + s.availableSpots, 0), color: "bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-400" },
          ].map(({ label, value, color }) => (
            <div key={label} className={`${color} rounded-xl p-4 text-center`}>
              <div className="text-2xl font-black">{value}</div>
              <div className="text-xs font-semibold mt-0.5 opacity-75">{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {spaces.length === 0 ? (
<<<<<<< HEAD
        <Card variant="glass" className="text-center py-16">
          <MapPin className="w-12 h-12 text-rose-500/60 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No parking locations found</h3>
          <p className="text-xs text-slate-400 mt-1">Please register a space before issuing walk-in bookings.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {spaces.map((space) => {
            const bookedPct = getBookedPercentage(space.totalSpots, space.availableSpots);
            const addressStr = `${space.address?.street || ""}, ${space.address?.city || ""}, ${space.address?.state || ""}`.replace(/^,\s*/, "");

            return (
              <Card
                key={space._id}
                variant="glass"
                className="flex flex-col justify-between group cursor-pointer hover:border-rose-500/40"
                onClick={() => onSelectSpace(space._id)}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors line-clamp-1">
                      {space.title}
                    </h3>
                    <Badge variant={space.availableSpots > 0 ? "success" : "danger"}>
                      {space.availableSpots > 0 ? "Open" : "Full"}
                    </Badge>
                  </div>

                  <div className="flex items-start text-xs text-slate-500 dark:text-slate-400 mb-4">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 mr-1.5 mt-0.5 flex-shrink-0" />
                    <span className="line-clamp-2 font-medium">{addressStr || "Main Location"}</span>
                  </div>

                  {/* Slot Overview Bar */}
                  <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/50 dark:border-slate-800/60 text-center mb-4">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Total</span>
                      <span className="text-base font-extrabold text-slate-900 dark:text-white">{space.totalSpots}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Available</span>
                      <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">{space.availableSpots}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Booked</span>
                      <span className="text-base font-extrabold text-rose-600 dark:text-rose-400">{bookedPct}%</span>
=======
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 dark:border-gray-800 rounded-2xl p-16 text-center">
          <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gray-50 dark:bg-gray-800 flex items-center justify-center">
            <ParkingCircle className="w-9 h-9 text-gray-400" />
          </div>
          <h3 className="text-lg font-bold text-gray-700 dark:text-gray-300">No parking spaces found</h3>
          <p className="text-sm text-gray-400 mt-1">Add and get a parking space approved to start walk-in bookings</p>
        </div>
      ) : (
        /* Spaces grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {spaces.map((space) => {
            const { booked, pct } = getOccupancy(space.totalSpots, space.availableSpots);
            const barColor = pct >= 80 ? "bg-red-500" : pct >= 50 ? "bg-amber-500" : "bg-green-500";
            const textColor = pct >= 80 ? "text-red-600" : pct >= 50 ? "text-amber-600" : "text-green-600";
            const availBg = space.availableSpots === 0 ? "text-red-600 bg-red-50 dark:bg-red-950/20 dark:text-red-400" : "text-green-600 bg-green-50 dark:bg-green-950/20 dark:text-green-400";

            return (
              <div
                key={space._id}
                onClick={() => onSelectSpace(space._id)}
                className="group bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 dark:border-gray-800 rounded-2xl overflow-hidden cursor-pointer hover:border-teal-400 hover:shadow-xl hover:shadow-teal-500/10 transition-all duration-200 hover:-translate-y-0.5"
              >
                {/* Card header */}
                <div className="bg-gradient-to-br from-teal-600 to-teal-700 px-5 py-4 relative overflow-hidden">
                  <div className="absolute -right-3 -top-3 text-white/10 text-8xl font-black leading-none select-none">P</div>
                  <div className="relative z-10">
                    <h3 className="text-white font-extrabold text-lg leading-tight mb-1.5">{space.title}</h3>
                    <div className="flex items-start gap-1.5 text-teal-100 text-xs">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                      <span className="leading-snug">{space.address.street}, {space.address.city}, {space.address.state}</span>
>>>>>>> origin/devops
                    </div>
                  </div>
                </div>

<<<<<<< HEAD
                <Button variant="primary" className="w-full justify-between">
                  <span>Issue Walk-in Ticket</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Card>
=======
                {/* Stats row */}
                <div className="grid grid-cols-3 divide-x divide-gray-100 dark:divide-gray-800 border-b border-gray-100 dark:border-gray-800">
                  <div className={`flex flex-col items-center py-3 ${availBg}`}>
                    <span className="text-xl font-black">{space.availableSpots}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider mt-0.5 opacity-75">Free</span>
                  </div>
                  <div className="flex flex-col items-center py-3 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400">
                    <span className="text-xl font-black">{booked}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider mt-0.5 opacity-75">Booked</span>
                  </div>
                  <div className="flex flex-col items-center py-3 bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400">
                    <span className="text-xl font-black">{space.totalSpots}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider mt-0.5 opacity-75">Total</span>
                  </div>
                </div>

                {/* Progress */}
                <div className="px-4 pt-3 pb-1">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs text-gray-500 dark:text-gray-400 font-medium">Occupancy</span>
                    <span className={`text-xs font-bold ${textColor}`}>{pct}%</span>
                  </div>
                  <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {/* Footer */}
                <div className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-gray-800 dark:text-gray-200">{booked} / {space.totalSpots} occupied</div>
                    <div className="text-xs text-gray-400 mt-0.5">{space.availableSpots} spot{space.availableSpots !== 1 ? "s" : ""} free</div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); onSelectSpace(space._id); }}
                    className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition-colors group-hover:bg-teal-700"
                  >
                    Select
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
>>>>>>> origin/devops
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WalkInBooking;