// frontend/src/components/fastag/CaptainDeviceHealth.tsx
import React, { useState, useEffect } from 'react';
import { Cpu, RotateCw, CheckCircle, AlertTriangle, AlertCircle, Signal } from 'lucide-react';
import { fastagMockService, DeviceStatus } from '../../services/fastagMockService';

export default function CaptainDeviceHealth() {
  const [devices, setDevices] = useState<DeviceStatus[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchDevices = () => {
    setDevices(fastagMockService.getDevices());
    setLoading(false);
  };

  useEffect(() => {
    fetchDevices();
    const interval = setInterval(fetchDevices, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleToggleStatus = (deviceId: string) => {
    fastagMockService.toggleDeviceStatus(deviceId);
    fetchDevices();
  };

  const getStatusStyle = (status: DeviceStatus['status']) => {
    switch (status) {
      case 'ONLINE':
        return { bg: 'bg-emerald-50 text-emerald-700 border-emerald-100', icon: <CheckCircle size={14} className="text-emerald-500" />, label: 'Online' };
      case 'WARNING':
        return { bg: 'bg-amber-50 text-amber-700 border-amber-100', icon: <AlertTriangle size={14} className="text-amber-500" />, label: 'Warning' };
      case 'OFFLINE':
        return { bg: 'bg-red-50 text-red-700 border-red-100', icon: <AlertCircle size={14} className="text-red-500" />, label: 'Offline' };
      default:
        return { bg: 'bg-slate-50 text-slate-700 border-slate-100', icon: <CheckCircle size={14} />, label: 'Unknown' };
    }
  };

  const getDeviceIcon = (type: DeviceStatus['deviceType']) => {
    switch (type) {
      case 'RFID_READER':
        return <Signal size={16} className="text-indigo-500" />;
      case 'ANPR_CAMERA':
        return <Cpu size={16} className="text-sky-500" />;
      case 'BARRIER':
        return <RotateCw size={16} className="text-teal-500" />;
    }
  };

  // Mock Area collections data
  const revenueStats = {
    totalRevenue: '₹3,44,200',
    fastagRevenue: '₹2,10,500',
    otherRevenue: '₹1,33,700',
    fastagShare: '61%',
    totalLots: 3,
    totalSensors: devices.length,
    activeSensors: devices.filter(d => d.status === 'ONLINE').length
  };

  return (
    <div className="space-y-6">
      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Area RFID Revenue", value: revenueStats.fastagRevenue, sub: `${revenueStats.fastagShare} of total collections` },
          { label: "Total Area Revenue", value: revenueStats.totalRevenue, sub: "FASTag + Razorpay/QR" },
          { label: "Active Gate Lanes", value: `${revenueStats.activeSensors}/${revenueStats.totalSensors}`, sub: "Online sensor hardware" },
          { label: "Connected Spaces", value: `${revenueStats.totalLots} Lots`, sub: "Monitoring active" },
        ].map((m, idx) => (
          <div key={idx} className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{m.label}</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{m.value}</p>
            <p className="text-[11px] font-semibold text-slate-500 mt-1">{m.sub}</p>
          </div>
        ))}
      </div>

      {/* Hardware Status Monitoring Grid */}
      <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-black text-slate-950">Lane Hardware Integration registry</h3>
            <p className="text-xs font-semibold text-slate-400 mt-0.5">Click any sensor status to simulate status transitions (ONLINE → OFFLINE → WARNING).</p>
          </div>

          <button onClick={fetchDevices} className="h-9 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 transition">
            <RotateCw size={12} /> Refresh Status
          </button>
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-400 text-xs font-bold">Loading device logs...</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {devices.map((device) => {
              const style = getStatusStyle(device.status);
              return (
                <div key={device.deviceId} className="border border-slate-100 hover:border-slate-200 rounded-2xl p-4 bg-slate-50/50 flex flex-col justify-between transition">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div className="grid h-8 w-8 place-items-center rounded-xl bg-white border border-slate-100 shadow-sm shrink-0">
                        {getDeviceIcon(device.deviceType)}
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-slate-900 leading-tight">{device.deviceName}</h4>
                        <p className="text-[10px] font-bold text-slate-400 mt-0.5">{device.lotName} · {device.lane} Lane</p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleStatus(device.deviceId)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${style.bg} hover:brightness-95 transition`}
                      title="Click to simulate change"
                    >
                      {style.icon} {style.label}
                    </button>
                  </div>

                  <div className="border-t border-slate-100/60 pt-3 mt-4 flex items-center justify-between text-[9px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>IP: {device.ipAddress}</span>
                    <span>Firmware: {device.firmwareVersion}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
