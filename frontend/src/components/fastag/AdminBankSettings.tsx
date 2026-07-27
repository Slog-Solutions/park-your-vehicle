// frontend/src/components/fastag/AdminBankSettings.tsx
import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  ShieldCheck, Eye, EyeOff, AlertOctagon, Landmark, Save,
  Cpu, Settings, ToggleLeft, RefreshCw, Radio, Play, Trash2, PlusCircle, CheckCircle, Database
} from 'lucide-react';
import api from '../../utils/api';

interface Device {
  _id?: string;
  deviceId: string;
  deviceName: string;
  deviceType: 'RFID_READER' | 'ANPR_CAMERA' | 'BARRIER' | 'GATEWAY';
  lane: 'Entry' | 'Exit' | 'Both';
  status: 'ONLINE' | 'OFFLINE' | 'WARNING';
  lotName: string;
  ipAddress: string;
  firmwareVersion: string;
  lastHeartbeat?: string;
}

interface ParkingConfig {
  _id: string;
  parkingSpaceId: string;
  parkingSpaceName: string;
  fastagEnabled: boolean;
  entryReader: boolean;
  exitReader: boolean;
  entryCamera: boolean;
  exitCamera: boolean;
  boomBarrier: boolean;
  pricingRule: string;
}

interface SecurityEvent {
  _id: string;
  eventId: string;
  type: string;
  timestamp: string;
  message: string;
  vehicleNumber: string;
  resolved: boolean;
}

export default function AdminBankSettings() {
  const [activeTab, setActiveTab] = useState<'general' | 'parking' | 'hardware' | 'acquirer' | 'security' | 'threats'>('general');

  // Loading states
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // General Settings State
  const [generalSettings, setGeneralSettings] = useState({
    featureFlags: {
      fastag: true,
      anpr: true,
      rfid: true,
      barrier: true,
      settlement: true,
      notifications: true
    },
    enableAutoEntry: true,
    enableAutoExit: true,
    enableWalkInFastag: true,
    enableAdvanceBooking: true
  });

  // Security & Settlement Settings State
  const [securitySettings, setSecuritySettings] = useState({
    vrnMatchingRequired: true,
    tagSignatureValidation: true,
    webhookSignatureValidation: true,
    jwtBetweenServices: true,
    auditLogging: true,
    encryptionEnabled: true,
    gracePeriod: 15,
    duplicateScanWindow: 60,
    retryCount: 3,
    retryDelay: 5,
    maxParkingDuration: 72,
    minParkingCharge: 10,
    allowFallbackPayment: true,
    requireFallbackReason: true,
    settlementWindow: 'T+1',
    retrySchedule: '0 0 * * *',
    alertDelay: 60,
    autoReconciliation: true
  });

  // Acquirer Bank State
  const [acquirerSettings, setAcquirerSettings] = useState({
    bankName: 'ICICI Bank',
    environment: 'Sandbox',
    merchantId: '',
    terminalId: '',
    apiEndpoint: '',
    apiKey: '',
    certKey: '',
    connectionStatus: 'DISCONNECTED'
  });
  const [showSecret, setShowSecret] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);

  // Hardware State
  const [devices, setDevices] = useState<Device[]>([]);
  const [pingingDeviceId, setPingingDeviceId] = useState<string | null>(null);
  const [restartingDeviceId, setRestartingDeviceId] = useState<string | null>(null);
  const [showNewDeviceForm, setShowNewDeviceForm] = useState(false);
  const [newDevice, setNewDevice] = useState<Device>({
    deviceId: '',
    deviceName: '',
    deviceType: 'RFID_READER',
    lane: 'Entry',
    status: 'ONLINE',
    lotName: '',
    ipAddress: '',
    firmwareVersion: 'v1.0.0'
  });

  // Parking configurations State
  const [parkingConfigs, setParkingConfigs] = useState<ParkingConfig[]>([]);
  const [syncingParking, setSyncingParking] = useState(false);

  // Security Events / Threat logs State
  const [threatLogs, setThreatLogs] = useState<SecurityEvent[]>([]);

  // Fetch initial configuration on load or when tab changes
  useEffect(() => {
    fetchTabData();
  }, [activeTab]);

  const fetchTabData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'general') {
        const res = await api.get('/fastag/settings/general');
        if (res.data.success) {
          setGeneralSettings({
            featureFlags: res.data.featureFlags,
            enableAutoEntry: res.data.enableAutoEntry,
            enableAutoExit: res.data.enableAutoExit,
            enableWalkInFastag: res.data.enableWalkInFastag,
            enableAdvanceBooking: res.data.enableAdvanceBooking
          });
        }
      } else if (activeTab === 'security') {
        const resSec = await api.get('/fastag/settings/security');
        const resSet = await api.get('/fastag/settings/settlement');
        if (resSec.data.success && resSet.data.success) {
          setSecuritySettings(prev => ({
            ...prev,
            ...resSec.data,
            ...resSet.data
          }));
        }
      } else if (activeTab === 'acquirer') {
        const res = await api.get('/fastag/settings/acquirer');
        if (res.data.success) {
          setAcquirerSettings(res.data);
        }
      } else if (activeTab === 'hardware') {
        const res = await api.get('/fastag/devices');
        if (res.data.success) {
          setDevices(res.data.devices);
        }
      } else if (activeTab === 'parking') {
        const res = await api.get('/fastag/parking-config');
        if (res.data.success) {
          setParkingConfigs(res.data.configs);
        }
      } else if (activeTab === 'threats') {
        const res = await api.get('/fastag/security-events');
        if (res.data.success) {
          setThreatLogs(res.data.events);
        }
      }
    } catch (err: any) {
      toast.error(`Error loading data: ${err.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Handle Updates
  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/fastag/settings/general', generalSettings);
      if (res.data.success) {
        toast.success('General settings & feature flags updated successfully!');
      }
    } catch (err: any) {
      toast.error(`Error saving: ${err.response?.data?.message || err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const secRes = await api.put('/fastag/settings/security', securitySettings);
      const setRes = await api.put('/fastag/settings/settlement', securitySettings);
      if (secRes.data.success && setRes.data.success) {
        toast.success('Security, transaction rules & settlement updated!');
      }
    } catch (err: any) {
      toast.error(`Error saving: ${err.response?.data?.message || err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAcquirer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/fastag/settings/acquirer', acquirerSettings);
      if (res.data.success) {
        toast.success('Acquirer Bank settings saved successfully.');
        fetchTabData();
      }
    } catch (err: any) {
      toast.error(`Error saving: ${err.response?.data?.message || err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleTestBankConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await api.post('/fastag/acquirer/test-connection', {
        apiEndpoint: acquirerSettings.apiEndpoint
      });
      if (res.data.success) {
        setAcquirerSettings(p => ({ ...p, connectionStatus: 'CONNECTED' }));
        toast.success(`Handshake success: ${res.data.message} (Latency: ${res.data.latencyMs}ms)`);
      } else {
        setAcquirerSettings(p => ({ ...p, connectionStatus: 'FAILED' }));
        toast.error('Handshake failed. Check Endpoint or API keys.');
      }
    } catch (err: any) {
      setAcquirerSettings(p => ({ ...p, connectionStatus: 'FAILED' }));
      toast.error(`Connection check failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setTestingConnection(false);
    }
  };

  // Sync Parking spaces
  const handleSyncParkingSpaces = async () => {
    setSyncingParking(true);
    try {
      const res = await api.post('/fastag/parking-config/sync');
      if (res.data.success) {
        setParkingConfigs(res.data.configs);
        toast.success(res.data.message || 'Parking spaces synced successfully!');
      }
    } catch (err: any) {
      toast.error(`Sync failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setSyncingParking(false);
    }
  };

  // Update specific Parking Lot
  const handleUpdateParkingLot = async (configId: string, payload: Partial<ParkingConfig>) => {
    try {
      const res = await api.put(`/fastag/parking-config/${configId}`, payload);
      if (res.data.success) {
        setParkingConfigs(prev => prev.map(c => c._id === configId ? { ...c, ...payload } : c));
        toast.success('Parking configuration updated.');
      }
    } catch (err: any) {
      toast.error(`Update failed: ${err.response?.data?.message || err.message}`);
    }
  };

  // Restart Device
  const handleRestartDevice = async (id: string) => {
    setRestartingDeviceId(id);
    try {
      const res = await api.post(`/fastag/devices/${id}/restart`);
      if (res.data.success) {
        toast.success(res.data.message);
        fetchTabData();
      }
    } catch (err: any) {
      toast.error(`Restart failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setRestartingDeviceId(null);
    }
  };

  // Ping Device
  const handlePingDevice = async (id: string) => {
    setPingingDeviceId(id);
    try {
      const res = await api.post(`/fastag/devices/${id}/ping`);
      if (res.data.success) {
        toast.success(`${res.data.message} (RTT: ${res.data.latencyMs}ms)`);
      } else {
        toast.error(res.data.message || 'Ping failed.');
      }
    } catch (err: any) {
      toast.error(`Ping failed: ${err.response?.data?.message || err.message}`);
    } finally {
      setPingingDeviceId(null);
    }
  };

  // Add Device
  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/fastag/devices', newDevice);
      if (res.data.success) {
        toast.success('Hardware device registered!');
        setShowNewDeviceForm(false);
        setNewDevice({
          deviceId: '',
          deviceName: '',
          deviceType: 'RFID_READER',
          lane: 'Entry',
          status: 'ONLINE',
          lotName: '',
          ipAddress: '',
          firmwareVersion: 'v1.0.0'
        });
        fetchTabData();
      }
    } catch (err: any) {
      toast.error(`Registration failed: ${err.response?.data?.message || err.message}`);
    }
  };

  // Delete Device
  const handleDeleteDevice = async (id: string) => {
    if (!window.confirm('Are you sure you want to unregister this hardware device?')) return;
    try {
      const res = await api.delete(`/fastag/devices/${id}`);
      if (res.data.success) {
        toast.success('Device removed successfully.');
        fetchTabData();
      }
    } catch (err: any) {
      toast.error(`Delete failed: ${err.response?.data?.message || err.message}`);
    }
  };

  // Dismiss threat log
  const handleDismissAnomaly = async (id: string) => {
    try {
      const res = await api.post(`/fastag/security-events/dismiss/${id}`);
      if (res.data.success) {
        setThreatLogs(prev => prev.map(t => t._id === id ? { ...t, resolved: true } : t));
        toast.success('Threat alert resolved.');
      }
    } catch (err: any) {
      toast.error(`Action failed: ${err.response?.data?.message || err.message}`);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 text-slate-800 dark:text-white bg-[#F2F4F8] dark:bg-slate-950 min-h-screen">
      <div className="border-b border-slate-300 dark:border-slate-850 pb-5">
        <h2 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white">FASTag NETC Clearing Settings</h2>
        <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-0.5">Global Configuration, Acquirer Gateway & Device Management</p>
      </div>

      {/* Tabs list */}
      <div className="flex gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 overflow-x-auto no-scrollbar shadow-sm">
        {[
          { id: 'general', label: 'General Settings', icon: Settings },
          { id: 'parking', label: 'Parking Lots', icon: Database },
          { id: 'hardware', label: 'Hardware Management', icon: Cpu },
          { id: 'acquirer', label: 'Acquirer Bank', icon: Landmark },
          { id: 'security', label: 'Security & Rules', icon: ShieldCheck },
          { id: 'threats', label: 'Security Alerts', icon: AlertOctagon },
        ].map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 whitespace-nowrap ${
                active
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850'
              }`}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <RefreshCw className="animate-spin text-red-600 mb-3" size={32} />
          <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Loading configuration data...</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-850 p-6 shadow-sm">
          {/* TAB 1: GENERAL & FEATURE FLAGS */}
          {activeTab === 'general' && (
            <form onSubmit={handleSaveGeneral} className="space-y-6">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-3">System Feature Flags</h3>
                <p className="text-xs text-slate-500 mb-5 leading-relaxed">Toggle major modules of the FASTag execution stack globally. Disabled items skip logic without code updates.</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {[
                    { id: 'fastag', label: 'Global FASTag Module' },
                    { id: 'anpr', label: 'ANPR Camera Scans' },
                    { id: 'rfid', label: 'RFID Reader Scans' },
                    { id: 'barrier', label: 'Boom Barrier Control' },
                    { id: 'settlement', label: 'Settlement Engine' },
                    { id: 'notifications', label: 'Payment Notifications' }
                  ].map(flag => (
                    <div key={flag.id} className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                      <span className="text-xs font-bold">{flag.label}</span>
                      <input
                        type="checkbox"
                        checked={(generalSettings.featureFlags as any)[flag.id]}
                        onChange={e => setGeneralSettings({
                          ...generalSettings,
                          featureFlags: {
                            ...generalSettings.featureFlags,
                            [flag.id]: e.target.checked
                          }
                        })}
                        className="h-4 w-4 rounded accent-red-600"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <hr className="border-slate-100 dark:border-slate-800" />

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-3">General Gate Rules</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {[
                    { id: 'enableAutoEntry', label: 'Enable Automatic Lane Check-In', desc: 'Scan and log entry automatically if tag is active.' },
                    { id: 'enableAutoExit', label: 'Enable Automatic Lane Check-Out', desc: 'Auto-debit from tag balance and lift exit boom barrier.' },
                    { id: 'enableWalkInFastag', label: 'Enable Walk-In FASTag Integration', desc: 'Support on-spot FASTag ticketing for non-registered buyers.' },
                    { id: 'enableAdvanceBooking', label: 'Enable Advance Bookings via FASTag', desc: 'Let customers enter advance booking license numbers.' }
                  ].map(rule => (
                    <div key={rule.id} className="flex items-start justify-between p-4 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                      <div className="pr-3">
                        <label className="text-xs font-black block">{rule.label}</label>
                        <span className="text-[10px] text-slate-400 font-medium block mt-0.5 leading-relaxed">{rule.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={(generalSettings as any)[rule.id]}
                        onChange={e => setGeneralSettings({ ...generalSettings, [rule.id]: e.target.checked })}
                        className="h-4 w-4 rounded accent-red-600 flex-shrink-0 mt-1"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-red-600 text-white text-xs font-black uppercase tracking-wider hover:bg-red-500 shadow-sm active:scale-95 transition-all"
                >
                  {saving ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
                  Save Configurations
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PARKING CONFIGURATIONS */}
          {activeTab === 'parking' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Active Parking Lots</h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium leading-relaxed">Configure reader capabilities, cameras, and pricing templates per individual location.</p>
                </div>
                <button
                  onClick={handleSyncParkingSpaces}
                  disabled={syncingParking}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-extrabold transition-all"
                >
                  <RefreshCw className={syncingParking ? 'animate-spin' : ''} size={14} />
                  Sync Parking Spaces
                </button>
              </div>

              {parkingConfigs.length === 0 ? (
                <div className="text-center py-16">
                  <Database className="text-slate-300 mx-auto mb-3" size={40} />
                  <p className="text-sm font-black text-slate-800 dark:text-white mb-1">No configs synced yet</p>
                  <p className="text-xs text-slate-400 mb-5">Newly added parking spaces must be linked to FASTag configs.</p>
                  <button
                    onClick={handleSyncParkingSpaces}
                    className="h-10 px-6 rounded-xl bg-slate-900 text-white text-xs font-black uppercase hover:bg-slate-800"
                  >
                    Fetch & Sync Lots
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase font-black tracking-wider text-slate-400">
                        <th className="pb-3 pr-4">Location Name</th>
                        <th className="pb-3 pr-4">FASTag Active</th>
                        <th className="pb-3 pr-4">RFID Reader (In/Out)</th>
                        <th className="pb-3 pr-4">ANPR Camera (In/Out)</th>
                        <th className="pb-3 pr-4">Boom Barrier</th>
                        <th className="pb-3 pr-4">Pricing Template</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                      {parkingConfigs.map(config => (
                        <tr key={config._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/50 transition">
                          <td className="py-4 pr-4 font-black">{config.parkingSpaceName}</td>
                          <td className="py-4 pr-4">
                            <input
                              type="checkbox"
                              checked={config.fastagEnabled}
                              onChange={e => handleUpdateParkingLot(config._id, { fastagEnabled: e.target.checked })}
                              className="h-3.5 w-3.5 rounded accent-emerald-600"
                            />
                          </td>
                          <td className="py-4 pr-4">
                            <div className="flex gap-2">
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={config.entryReader}
                                  onChange={e => handleUpdateParkingLot(config._id, { entryReader: e.target.checked })}
                                  className="h-3 w-3 rounded accent-red-600"
                                />
                                <span className="text-[10px] font-bold">Entry</span>
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={config.exitReader}
                                  onChange={e => handleUpdateParkingLot(config._id, { exitReader: e.target.checked })}
                                  className="h-3 w-3 rounded accent-red-600"
                                />
                                <span className="text-[10px] font-bold">Exit</span>
                              </label>
                            </div>
                          </td>
                          <td className="py-4 pr-4">
                            <div className="flex gap-2">
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={config.entryCamera}
                                  onChange={e => handleUpdateParkingLot(config._id, { entryCamera: e.target.checked })}
                                  className="h-3 w-3 rounded accent-red-600"
                                />
                                <span className="text-[10px] font-bold">Entry</span>
                              </label>
                              <label className="flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={config.exitCamera}
                                  onChange={e => handleUpdateParkingLot(config._id, { exitCamera: e.target.checked })}
                                  className="h-3 w-3 rounded accent-red-600"
                                />
                                <span className="text-[10px] font-bold">Exit</span>
                              </label>
                            </div>
                          </td>
                          <td className="py-4 pr-4">
                            <input
                              type="checkbox"
                              checked={config.boomBarrier}
                              onChange={e => handleUpdateParkingLot(config._id, { boomBarrier: e.target.checked })}
                              className="h-3.5 w-3.5 rounded accent-red-600"
                            />
                          </td>
                          <td className="py-4 pr-4">
                            <select
                              value={config.pricingRule}
                              onChange={e => handleUpdateParkingLot(config._id, { pricingRule: e.target.value })}
                              className="h-8 px-2 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-900 font-extrabold focus:outline-none focus:border-red-500"
                            >
                              <option value="Standard">Standard (BBPS)</option>
                              <option value="Premium">Premium Lots</option>
                              <option value="Discount">Off-Peak Disc</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: HARDWARE DEVICES */}
          {activeTab === 'hardware' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">RFID & Camera Hardware</h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium leading-relaxed">Direct lane gateway integrations, sensor heartbeat logs, and restart controls.</p>
                </div>
                <button
                  onClick={() => setShowNewDeviceForm(!showNewDeviceForm)}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-red-600 text-white text-xs font-black uppercase hover:bg-red-500 transition shadow-xs"
                >
                  <PlusCircle size={14} />
                  Register Device
                </button>
              </div>

              {/* Add Device form */}
              {showNewDeviceForm && (
                <form onSubmit={handleAddDevice} className="bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold text-slate-700 dark:text-slate-350">
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Device ID</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. DEV-RF-99"
                      value={newDevice.deviceId}
                      onChange={e => setNewDevice({ ...newDevice, deviceId: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Device Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Entry RFID Reader"
                      value={newDevice.deviceName}
                      onChange={e => setNewDevice({ ...newDevice, deviceName: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Device Type</label>
                    <select
                      value={newDevice.deviceType}
                      onChange={e => setNewDevice({ ...newDevice, deviceType: e.target.value as any })}
                      className="w-full h-10 px-2.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    >
                      <option value="RFID_READER">RFID Reader</option>
                      <option value="ANPR_CAMERA">ANPR Camera</option>
                      <option value="BARRIER">Boom Barrier</option>
                      <option value="GATEWAY">Edge Gateway</option>
                    </select>
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">IP Address</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 192.168.1.10"
                      value={newDevice.ipAddress}
                      onChange={e => setNewDevice({ ...newDevice, ipAddress: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Lane Location</label>
                    <select
                      value={newDevice.lane}
                      onChange={e => setNewDevice({ ...newDevice, lane: e.target.value as any })}
                      className="w-full h-10 px-2.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    >
                      <option value="Entry">Entry Gate</option>
                      <option value="Exit">Exit Gate</option>
                      <option value="Both">Both (Shared)</option>
                    </select>
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Parking Lot Location</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mall of Dehradun"
                      value={newDevice.lotName}
                      onChange={e => setNewDevice({ ...newDevice, lotName: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Firmware Version</label>
                    <input
                      type="text"
                      placeholder="e.g. v1.2.0"
                      value={newDevice.firmwareVersion}
                      onChange={e => setNewDevice({ ...newDevice, firmwareVersion: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div className="col-span-1 flex items-end">
                    <button
                      type="submit"
                      className="w-full h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-extrabold hover:bg-slate-800"
                    >
                      Add & Register
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase font-black tracking-wider text-slate-400">
                      <th className="pb-3 pr-4">Device Info</th>
                      <th className="pb-3 pr-4">IP Address</th>
                      <th className="pb-3 pr-4">Lane / Lot</th>
                      <th className="pb-3 pr-4">Firmware / Heartbeat</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                    {devices.map(dev => (
                      <tr key={dev._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-850/50 transition">
                        <td className="py-3.5 pr-4">
                          <p className="font-black text-slate-900 dark:text-white">{dev.deviceName}</p>
                          <span className="text-[9px] uppercase tracking-wide text-slate-400 font-semibold">{dev.deviceId} • {dev.deviceType.replace('_', ' ')}</span>
                        </td>
                        <td className="py-3.5 pr-4 font-mono font-semibold text-slate-650 dark:text-slate-300">{dev.ipAddress}</td>
                        <td className="py-3.5 pr-4">
                          <p className="font-bold">{dev.lotName}</p>
                          <span className="text-[10px] font-semibold text-slate-400">{dev.lane} Lane</span>
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-mono text-slate-500">{dev.firmwareVersion}</p>
                          <span className="text-[10px] font-medium text-slate-400">
                            Heartbeat: {dev.lastHeartbeat ? new Date(dev.lastHeartbeat).toLocaleTimeString() : 'N/A'}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span className={`inline-flex items-center gap-1 text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                            dev.status === 'ONLINE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                              : dev.status === 'WARNING'
                              ? 'bg-amber-50 text-amber-700 border-amber-100'
                              : 'bg-red-50 text-red-700 border-red-100'
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${
                              dev.status === 'ONLINE' ? 'bg-emerald-500' : dev.status === 'WARNING' ? 'bg-amber-500' : 'bg-red-500'
                            }`} />
                            {dev.status}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4 text-right">
                          <div className="inline-flex gap-1.5">
                            <button
                              onClick={() => handlePingDevice(dev._id!)}
                              disabled={pingingDeviceId === dev._id}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-black uppercase hover:bg-slate-50 dark:hover:bg-slate-850 inline-flex items-center gap-1"
                            >
                              <Radio className={pingingDeviceId === dev._id ? 'animate-pulse' : ''} size={11} /> Ping
                            </button>
                            <button
                              onClick={() => handleRestartDevice(dev._id!)}
                              disabled={restartingDeviceId === dev._id}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-black uppercase hover:bg-slate-50 dark:hover:bg-slate-850 inline-flex items-center gap-1"
                            >
                              <RefreshCw className={restartingDeviceId === dev._id ? 'animate-spin' : ''} size={11} /> Restart
                            </button>
                            <button
                              onClick={() => handleDeleteDevice(dev._id!)}
                              className="h-8 w-8 rounded-lg border border-red-250 text-red-600 inline-flex items-center justify-center hover:bg-red-50"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: ACQUIRER BANK */}
          {activeTab === 'acquirer' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Landmark size={20} className="text-red-600" />
                    Clearing Bank Configuration
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium leading-relaxed">Specify clearing house merchant settings and credentials parameters.</p>
                </div>
                <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-3 py-1 rounded-full border ${
                  acquirerSettings.connectionStatus === 'CONNECTED'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                    : 'bg-red-50 text-red-700 border-red-100'
                }`}>
                  Connection: {acquirerSettings.connectionStatus}
                </span>
              </div>

              <form onSubmit={handleSaveAcquirer} className="space-y-4 text-xs font-bold text-slate-700 dark:text-slate-300">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Acquirer Bank Name</label>
                    <select
                      value={acquirerSettings.bankName}
                      onChange={e => setAcquirerSettings({ ...acquirerSettings, bankName: e.target.value })}
                      className="w-full h-11 px-3 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none"
                    >
                      <option value="ICICI Bank">ICICI Bank</option>
                      <option value="HDFC Bank">HDFC Bank</option>
                      <option value="State Bank of India">State Bank of India</option>
                      <option value="Axis Bank">Axis Bank</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Environment</label>
                    <select
                      value={acquirerSettings.environment}
                      onChange={e => setAcquirerSettings({ ...acquirerSettings, environment: e.target.value })}
                      className="w-full h-11 px-3 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none"
                    >
                      <option value="Sandbox">Sandbox (Staging)</option>
                      <option value="Production">Production (Live)</option>
                    </select>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">NPCI Merchant ID (MID)</label>
                    <input
                      type="text"
                      required
                      placeholder="NETC.PARK.M1920"
                      value={acquirerSettings.merchantId}
                      onChange={e => setAcquirerSettings({ ...acquirerSettings, merchantId: e.target.value })}
                      className="w-full h-11 px-4 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Terminal ID (TID)</label>
                    <input
                      type="text"
                      required
                      placeholder="TID_MALL_DHRN_01"
                      value={acquirerSettings.terminalId}
                      onChange={e => setAcquirerSettings({ ...acquirerSettings, terminalId: e.target.value })}
                      className="w-full h-11 px-4 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">Acquirer Base API URL</label>
                  <input
                    type="text"
                    required
                    placeholder="https://api.acquirerbank.com/netc/v2"
                    value={acquirerSettings.apiEndpoint}
                    onChange={e => setAcquirerSettings({ ...acquirerSettings, apiEndpoint: e.target.value })}
                    className="w-full h-11 px-4 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">API Security Key</label>
                  <div className="relative">
                    <input
                      type={showSecret ? 'text' : 'password'}
                      placeholder="Enter new API key or leaves masked to preserve existing"
                      value={acquirerSettings.apiKey}
                      onChange={e => setAcquirerSettings({ ...acquirerSettings, apiKey: e.target.value })}
                      className="w-full h-11 pl-4 pr-12 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600"
                    >
                      {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400 mb-1.5">TLS Certificate Key (PEM)</label>
                  <textarea
                    rows={4}
                    placeholder="-----BEGIN CERTIFICATE-----&#10;MIIEqDCCApCgAwIBAgIQC...&#10;-----END CERTIFICATE-----"
                    value={acquirerSettings.certKey}
                    onChange={e => setAcquirerSettings({ ...acquirerSettings, certKey: e.target.value })}
                    className="w-full p-4 border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 rounded-xl outline-none font-mono resize-none leading-relaxed text-[11px]"
                  />
                </div>

                <div className="flex justify-between items-center pt-2">
                  <button
                    type="button"
                    onClick={handleTestBankConnection}
                    disabled={testingConnection}
                    className="inline-flex items-center gap-1.5 h-11 px-5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-black uppercase"
                  >
                    <RefreshCw className={testingConnection ? 'animate-spin' : ''} size={14} />
                    Test Connection
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 h-11 px-6 rounded-xl bg-red-600 text-white text-xs font-black uppercase hover:bg-red-500 shadow-sm active:scale-95"
                  >
                    {saving ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
                    Save Configuration
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 5: SECURITY & RULES */}
          {activeTab === 'security' && (
            <form onSubmit={handleSaveSecurity} className="space-y-6">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-3">Verification & Cryptography Settings</h3>
                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {[
                    { id: 'vrnMatchingRequired', label: 'Require VRN (Plate) Match', desc: 'Deny gates scan checks if plate does not match RFID.' },
                    { id: 'tagSignatureValidation', label: 'Validate Tag Signatures', desc: 'Verify NPCI cryptographic signatures on tags.' },
                    { id: 'webhookSignatureValidation', label: 'Validate Webhook Signatures', desc: 'Secure bank credit/debit transaction webhooks.' },
                    { id: 'jwtBetweenServices', label: 'Use JWT Service Auth', desc: 'Enable auth headers for gateway microservices.' },
                    { id: 'auditLogging', label: 'Enable Settlement Audits', desc: 'Maintain encrypted records of exit check logs.' },
                    { id: 'encryptionEnabled', label: 'Encrypt Acquirer Credentials', desc: 'Secure database parameters with AES.' }
                  ].map(sec => (
                    <div key={sec.id} className="flex items-start justify-between p-3.5 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                      <div className="pr-2">
                        <span className="text-xs font-bold block">{sec.label}</span>
                        <span className="text-[9px] text-slate-400 leading-normal block mt-0.5">{sec.desc}</span>
                      </div>
                      <input
                        type="checkbox"
                        checked={(securitySettings as any)[sec.id]}
                        onChange={e => setSecuritySettings({ ...securitySettings, [sec.id]: e.target.checked })}
                        className="h-4 w-4 rounded accent-red-600 flex-shrink-0 mt-1"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <hr className="border-slate-100 dark:border-slate-800" />

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-3">Debits & Retry Parameters</h3>
                <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Free Grace Period (Mins)</label>
                    <input
                      type="number"
                      required
                      value={securitySettings.gracePeriod}
                      onChange={e => setSecuritySettings({ ...securitySettings, gracePeriod: Number(e.target.value) })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Duplicate Scan Window (Secs)</label>
                    <input
                      type="number"
                      required
                      value={securitySettings.duplicateScanWindow}
                      onChange={e => setSecuritySettings({ ...securitySettings, duplicateScanWindow: Number(e.target.value) })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">NPCI Retry Count</label>
                    <input
                      type="number"
                      required
                      value={securitySettings.retryCount}
                      onChange={e => setSecuritySettings({ ...securitySettings, retryCount: Number(e.target.value) })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Retry Interval Delay (Secs)</label>
                    <input
                      type="number"
                      required
                      value={securitySettings.retryDelay}
                      onChange={e => setSecuritySettings({ ...securitySettings, retryDelay: Number(e.target.value) })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>

              <hr className="border-slate-100 dark:border-slate-800" />

              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white mb-3">Settlement Windows</h3>
                <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Settlement Target</label>
                    <select
                      value={securitySettings.settlementWindow}
                      onChange={e => setSecuritySettings({ ...securitySettings, settlementWindow: e.target.value })}
                      className="w-full h-10 px-2.5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900"
                    >
                      <option value="T+1">T+1 (Standard)</option>
                      <option value="T+0">T+0 (Immediate)</option>
                      <option value="T+2">T+2 (Deferred)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5">Cron Reconcile Schedule</label>
                    <input
                      type="text"
                      required
                      value={securitySettings.retrySchedule}
                      onChange={e => setSecuritySettings({ ...securitySettings, retrySchedule: e.target.value })}
                      className="w-full h-10 px-3 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-2 pt-8 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={securitySettings.autoReconciliation}
                        onChange={e => setSecuritySettings({ ...securitySettings, autoReconciliation: e.target.checked })}
                        className="h-4 w-4 rounded accent-red-600"
                      />
                      <span>Auto Reconcile</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-red-600 text-white text-xs font-black uppercase tracking-wider hover:bg-red-500 shadow-sm active:scale-95"
                >
                  {saving ? <RefreshCw className="animate-spin" size={14} /> : <Save size={14} />}
                  Save Settings
                </button>
              </div>
            </form>
          )}

          {/* TAB 6: SECURITY ALERTS */}
          {activeTab === 'threats' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <AlertOctagon size={18} className="text-red-500 animate-bounce" />
                  Mismatched RFID & Blacklist Threat Log
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium leading-relaxed">Displays live security event logs, blacklisted FASTag scans, and manual overrides.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {threatLogs.map(log => (
                  <div
                    key={log._id}
                    className={`border rounded-2xl p-4 flex flex-col justify-between transition ${
                      log.resolved ? 'bg-slate-50 dark:bg-slate-850/50 border-slate-100 dark:border-slate-850 opacity-60' : 'bg-red-50/30 dark:bg-red-950/20 border-red-100/60 dark:border-red-900/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase tracking-wider text-red-650 bg-red-50 dark:bg-red-950/40 border border-red-150 dark:border-red-900/30 rounded px-1.5 py-0.5">
                          {log.type}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-2">{log.message}</p>
                      <p className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 mt-1.5 uppercase">VRN Scan: {log.vehicleNumber}</p>
                    </div>

                    {!log.resolved && (
                      <div className="flex justify-end mt-4">
                        <button
                          onClick={() => handleDismissAnomaly(log._id)}
                          className="h-7 px-3.5 rounded-lg bg-white dark:bg-slate-800 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 text-[10px] font-black uppercase hover:bg-red-50 transition"
                        >
                          Acknowledge
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {threatLogs.length === 0 && (
                  <div className="col-span-2 text-center py-16 text-slate-400 text-xs font-bold">
                    <CheckCircle className="text-emerald-500 mx-auto mb-2" size={32} />
                    All lanes report secure operations. No security warnings registered today.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
