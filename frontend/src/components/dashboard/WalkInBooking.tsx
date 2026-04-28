import React, { useEffect, useState } from "react";
import api from "../../utils/api";
import { useNavigate } from "react-router-dom";
 // adjust path if needed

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

const WalkInBooking = ({onSelectSpace}) => {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate()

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
      <div className="wb-root">
        <style>{`@keyframes wb-spin{to{transform:rotate(360deg);}}.wb-root{font-family:'Segoe UI',system-ui,sans-serif;padding:48px;}.wb-loading{display:flex;align-items:center;gap:12px;color:#6b7280;font-size:15px;}.wb-spinner{width:20px;height:20px;border:3px solid #e5e7eb;border-top-color:#4f46e5;border-radius:50%;animation:wb-spin .8s linear infinite;}`}</style>
        <div className="wb-loading"><div className="wb-spinner"/><span>Loading your spaces…</span></div>
      </div>
    );
  }

  return (
    <div className="wb-root">
      <style>{`
        *{box-sizing:border-box;}
        .wb-root{font-family:'Segoe UI',system-ui,sans-serif;padding:24px;max-width:1280px;margin:0 auto;}
        @keyframes wb-spin{to{transform:rotate(360deg);}}
        .wb-spinner{width:20px;height:20px;border:3px solid #e5e7eb;border-top-color:#4f46e5;border-radius:50%;animation:wb-spin .8s linear infinite;}

        .wb-header{display:flex;align-items:center;gap:14px;margin-bottom:6px;}
        .wb-icon{width:44px;height:44px;background:linear-gradient(135deg,#4f46e5,#7c3aed);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;}
        .wb-title{font-size:24px;font-weight:800;margin:0;color:#111827;}
        .wb-sub{font-size:14px;color:#6b7280;margin:0 0 28px 58px;}

        .wb-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px;}
        @media(max-width:1024px){.wb-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}
        @media(max-width:600px){.wb-grid{grid-template-columns:1fr;}}

        .wb-card{background:#fff;border:1.5px solid #e5e7eb;border-radius:18px;overflow:hidden;cursor:pointer;transition:all .22s;}
        .wb-card:hover{border-color:#a5b4fc;box-shadow:0 10px 28px rgba(79,70,229,.13);transform:translateY(-3px);}

        .wb-card-top{background:linear-gradient(135deg,#4f46e5 0%,#6d28d9 100%);padding:20px 22px;position:relative;overflow:hidden;}
        .wb-card-bg{position:absolute;right:-12px;top:-14px;font-size:80px;opacity:.1;line-height:1;pointer-events:none;}
        .wb-card-name{font-size:17px;font-weight:800;color:#fff;margin:0 0 5px;position:relative;z-index:1;}
        .wb-card-addr{font-size:12px;color:rgba(255,255,255,.78);position:relative;z-index:1;display:flex;align-items:flex-start;gap:5px;line-height:1.4;}

        .wb-stats{display:flex;border-bottom:1px solid #f3f4f6;}
        .wb-stat{flex:1;padding:13px 10px;text-align:center;}
        .wb-stat+.wb-stat{border-left:1px solid #f3f4f6;}
        .wb-stat-val{font-size:22px;font-weight:800;display:block;line-height:1;}
        .wb-stat-lbl{font-size:10px;text-transform:uppercase;letter-spacing:.5px;font-weight:600;margin-top:3px;display:block;}
        .wb-stat-avail{background:#f0fdf4;color:#16a34a;}
        .wb-stat-booked{background:#fef2f2;color:#dc2626;}
        .wb-stat-total{background:#eff6ff;color:#4f46e5;}

        .wb-progress{padding:14px 20px 0;}
        .wb-progress-hd{display:flex;justify-content:space-between;font-size:12px;color:#6b7280;margin-bottom:6px;font-weight:500;}
        .wb-progress-track{height:9px;background:#f3f4f6;border-radius:10px;overflow:hidden;}
        .wb-progress-fill{height:100%;border-radius:10px;transition:width .4s ease;}

        .wb-card-foot{padding:14px 20px;display:flex;align-items:center;justify-content:space-between;}
        .wb-occ{font-size:13px;font-weight:700;color:#374151;}
        .wb-occ-sub{font-size:11px;color:#9ca3af;margin-top:2px;}
        .wb-select{padding:9px 18px;background:linear-gradient(135deg,#4f46e5,#6d28d9);color:#fff;border:none;border-radius:9px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;transition:opacity .15s;letter-spacing:.2px;}
        .wb-select:hover{opacity:.88;}

        .wb-empty{text-align:center;padding:64px 20px;color:#9ca3af;}
        .wb-empty-icon{font-size:56px;margin-bottom:14px;}
        .wb-empty-title{font-size:16px;font-weight:700;color:#6b7280;}
        .wb-empty-sub{font-size:13px;margin-top:4px;}
      `}</style>

      <div className="wb-header">
        <div className="wb-icon">🅿️</div>
        <h2 className="wb-title">Walk-in Booking</h2>
      </div>
      <p className="wb-sub">Select a space to create a walk-in booking</p>

      {spaces.length === 0 ? (
        <div className="wb-empty">
          <div className="wb-empty-icon">🏢</div>
          <div className="wb-empty-title">No parking spaces found</div>
          <div className="wb-empty-sub">Add a parking space to get started</div>
        </div>
      ) : (
        <div className="wb-grid">
          {spaces.map((space) => {
            const percentage = getBookedPercentage(space.totalSpots, space.availableSpots);
            const booked = space.totalSpots - space.availableSpots;
            const fillColor = percentage >= 80 ? '#dc2626' : percentage >= 50 ? '#f59e0b' : '#16a34a';

            return (
              <div key={space._id} className="wb-card" onClick={() => onSelectSpace(space._id)}>
                <div className="wb-card-top">
                  <div className="wb-card-bg">🅿</div>
                  <div className="wb-card-name">{space.title}</div>
                  <div className="wb-card-addr">
                    <span>📍</span>
                    <span>{space.address.street}, {space.address.city}, {space.address.state}</span>
                  </div>
                </div>

                <div className="wb-stats">
                  <div className="wb-stat wb-stat-avail">
                    <span className="wb-stat-val">{space.availableSpots}</span>
                    <span className="wb-stat-lbl">Available</span>
                  </div>
                  <div className="wb-stat wb-stat-booked">
                    <span className="wb-stat-val">{booked}</span>
                    <span className="wb-stat-lbl">Booked</span>
                  </div>
                  <div className="wb-stat wb-stat-total">
                    <span className="wb-stat-val">{space.totalSpots}</span>
                    <span className="wb-stat-lbl">Total</span>
                  </div>
                </div>

                <div className="wb-progress">
                  <div className="wb-progress-hd">
                    <span>Occupancy</span>
                    <span style={{ color: fillColor, fontWeight: 700 }}>{percentage}%</span>
                  </div>
                  <div className="wb-progress-track">
                    <div className="wb-progress-fill" style={{ width: `${percentage}%`, background: fillColor }} />
                  </div>
                </div>

                <div className="wb-card-foot">
                  <div>
                    <div className="wb-occ">{booked} / {space.totalSpots} occupied</div>
                    <div className="wb-occ-sub">{space.availableSpots} spot{space.availableSpots !== 1 ? 's' : ''} free</div>
                  </div>
                  <button className="wb-select">Select Space →</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WalkInBooking;