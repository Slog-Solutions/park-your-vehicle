import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import { useNavigate } from "react-router-dom";
import { MapPin, Layers3, Sparkles, ArrowRight, Loader2, CalendarDays } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../ui/card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

interface Space {
  _id: string;
  title: string;
  address: {
    street: string;
    city: string;
    state: string;
  };
  totalSpots: number;
  availableSpots: number;
}

const WalkInBooking = ({ onSelectSpace }: { onSelectSpace: (id: string) => void }) => {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetchSpaces();
  }, []);

  const fetchSpaces = async () => {
    try {
      const res = await api.get("/parking/my-spaces");
      setSpaces(res.data || []);
    } catch (err) {
      console.error("Error fetching spaces", err);
    } finally {
      setLoading(false);
    }
  };

  const getBookedPercentage = (total: number, available: number) => {
    const booked = total - available;
    return total === 0 ? 0 : Math.round((booked / total) * 100);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
        <p className="text-sm font-semibold">Fetching your parking spaces...</p>
      </div>
    );
  }

  return (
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
        </div>
      </div>

      {spaces.length === 0 ? (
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
                    </div>
                  </div>
                </div>

                <Button variant="primary" className="w-full justify-between">
                  <span>Issue Walk-in Ticket</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WalkInBooking;