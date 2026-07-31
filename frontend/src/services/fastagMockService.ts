export interface BankConfig {
  merchantId: string;
  bankEndpoint: string;
  secretKey: string;
  certKey: string;
}

export interface AnomalyLog {
  id: string;
  type: string;
  timestamp: string;
  message: string;
  vehicleNumber: string;
  resolved: boolean;
}

export interface FastagVehicle {
  vehicleNumber: string;
  fastagId: string;
  issuerBank: string;
  verified: boolean;
  autoDebitConsent: boolean;
  consentTimestamp: string | null;
}

export interface ActiveSession {
  sessionId: string;
  vehicleNumber: string;
  fastagId: string;
  parkingSpaceName: string;
  parkingSpaceId: string;
  entryTime: string;
  durationMinutes: number;
  estimatedFee: number;
}

export interface PastSession {
  bookingId: string;
  parkingSpaceName: string;
  vehicleNumber: string;
  startTime: string;
  endTime: string;
  totalPrice: number;
  paymentStatus: 'paid' | 'pending';
  bookingType: 'fastag';
  feeSplit: {
    baseAmount: number;
    issuerCut: number; // 1.0%
    npciCut: number;   // 0.10%
    ihmclCut: number;  // 0.20%
    acquirerCut: number;
    sellerPayout: number;
  };
}

export interface DeviceStatus {
  deviceId: string;
  deviceName: string;
  deviceType: 'RFID_READER' | 'ANPR_CAMERA' | 'BARRIER';
  lane: 'Entry' | 'Exit';
  status: 'ONLINE' | 'OFFLINE' | 'WARNING';
  lotName: string;
  ipAddress: string;
  lastHeartbeat: string;
  firmwareVersion: string;
}

export interface ComplianceMetrics {
  retentionStatus: string;
  signatureValidationRate: number;
  fallbackUsageRate: number;
  imageRetentionStatus: string;
}

const DEFAULT_DEVICES: DeviceStatus[] = [
  { deviceId: 'DEV-RF-01', deviceName: 'Lane 1 RFID Entry Reader', deviceType: 'RFID_READER', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.10', lastHeartbeat: 'Just now', firmwareVersion: 'v4.1.2' },
  { deviceId: 'DEV-CAM-01', deviceName: 'Lane 1 ANPR Entry Camera', deviceType: 'ANPR_CAMERA', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.11', lastHeartbeat: 'Just now', firmwareVersion: 'v2.8.9' },
  { deviceId: 'DEV-BAR-01', deviceName: 'Lane 1 Entry Boom Barrier', deviceType: 'BARRIER', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.12', lastHeartbeat: 'Just now', firmwareVersion: 'v1.0.5' },
  { deviceId: 'DEV-RF-02', deviceName: 'Lane 1 RFID Exit Reader', deviceType: 'RFID_READER', lane: 'Exit', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.15', lastHeartbeat: '2 mins ago', firmwareVersion: 'v4.1.2' },
  { deviceId: 'DEV-CAM-02', deviceName: 'Lane 1 ANPR Exit Camera', deviceType: 'ANPR_CAMERA', lane: 'Exit', status: 'WARNING', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.16', lastHeartbeat: '5 mins ago', firmwareVersion: 'v2.8.9' },
  { deviceId: 'DEV-BAR-02', deviceName: 'Lane 1 Exit Boom Barrier', deviceType: 'BARRIER', lane: 'Exit', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.17', lastHeartbeat: 'Just now', firmwareVersion: 'v1.0.5' },

  { deviceId: 'DEV-RF-03', deviceName: 'Main Entrance RFID Reader', deviceType: 'RFID_READER', lane: 'Entry', status: 'ONLINE', lotName: 'Clock Tower Parking', ipAddress: '10.0.1.44', lastHeartbeat: 'Just now', firmwareVersion: 'v4.0.0' },
  { deviceId: 'DEV-CAM-03', deviceName: 'Main ANPR Camera', deviceType: 'ANPR_CAMERA', lane: 'Entry', status: 'OFFLINE', lotName: 'Clock Tower Parking', ipAddress: '10.0.1.45', lastHeartbeat: '1 hr ago', firmwareVersion: 'v2.5.4' },
  { deviceId: 'DEV-BAR-03', deviceName: 'Main Boom Barrier', deviceType: 'BARRIER', lane: 'Entry', status: 'ONLINE', lotName: 'Clock Tower Parking', ipAddress: '10.0.1.46', lastHeartbeat: 'Just now', firmwareVersion: 'v1.0.1' },
];

const DEFAULT_PAST_SESSIONS: PastSession[] = [
  {
    bookingId: 'FT-BOOK-001',
    parkingSpaceName: 'Mall of Dehradun Parking',
    vehicleNumber: 'UK07AB1234',
    startTime: new Date(Date.now() - 3 * 24 * 3600 * 1000 - 4 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() - 3 * 24 * 3600 * 1000 - 1.5 * 3600 * 1000).toISOString(),
    totalPrice: 150,
    paymentStatus: 'paid',
    bookingType: 'fastag',
    feeSplit: {
      baseAmount: 150,
      issuerCut: 1.50,
      npciCut: 0.15,
      ihmclCut: 0.30,
      acquirerCut: 2.25,
      sellerPayout: 145.80,
    }
  },
  {
    bookingId: 'FT-BOOK-002',
    parkingSpaceName: 'Clock Tower Parking',
    vehicleNumber: 'DL01CA9999',
    startTime: new Date(Date.now() - 1 * 24 * 3600 * 1000 - 2 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() - 1 * 24 * 3600 * 1000 - 0.5 * 3600 * 1000).toISOString(),
    totalPrice: 80,
    paymentStatus: 'paid',
    bookingType: 'fastag',
    feeSplit: {
      baseAmount: 80,
      issuerCut: 0.80,
      npciCut: 0.08,
      ihmclCut: 0.16,
      acquirerCut: 1.20,
      sellerPayout: 77.76,
    }
  }
];

export const fastagMockService = {
  // --- VEHICLES ---
  getVehicles(): FastagVehicle[] {
    const data = localStorage.getItem('fastag_vehicles');
    return data ? JSON.parse(data) : [];
  },

  getVehicleByNumber(vehicleNumber: string): FastagVehicle | undefined {
    return this.getVehicles().find(v => v.vehicleNumber === vehicleNumber);
  },

  linkVehicle(vehicleNumber: string, fastagId: string, issuerBank: string, consent: boolean): FastagVehicle {
    const list = this.getVehicles();
    const existingIdx = list.findIndex(v => v.vehicleNumber === vehicleNumber);
    const newVehicle: FastagVehicle = {
      vehicleNumber,
      fastagId,
      issuerBank,
      verified: true,
      autoDebitConsent: consent,
      consentTimestamp: consent ? new Date().toLocaleString('en-IN') : null,
    };

    if (existingIdx >= 0) {
      list[existingIdx] = newVehicle;
    } else {
      list.push(newVehicle);
    }
    localStorage.setItem('fastag_vehicles', JSON.stringify(list));
    return newVehicle;
  },

  unlinkVehicle(vehicleNumber: string) {
    const list = this.getVehicles();
    const updated = list.filter(v => v.vehicleNumber !== vehicleNumber);
    localStorage.setItem('fastag_vehicles', JSON.stringify(updated));
  },

  // --- SESSIONS ---
  getActiveSession(): ActiveSession | null {
    const data = localStorage.getItem('fastag_active_session');
    if (!data) {
      // By default, if nothing is active, let's create a realistic mock session in Dehradun
      const sampleSession: ActiveSession = {
        sessionId: 'FT-SES-9081',
        vehicleNumber: 'UK07DE8888',
        fastagId: 'INF882910839',
        parkingSpaceName: 'Mall of Dehradun Parking',
        parkingSpaceId: 'mock-space-01',
        entryTime: new Date(Date.now() - 2.5 * 3600 * 1000).toISOString(), // 2.5 hours ago
        durationMinutes: 150,
        estimatedFee: 120,
      };
      localStorage.setItem('fastag_active_session', JSON.stringify(sampleSession));
      return sampleSession;
    }
    const session: ActiveSession = JSON.parse(data);
    // recalculate fee & duration dynamically on read
    if (session) {
      const entryDate = new Date(session.entryTime);
      const diffMs = Date.now() - entryDate.getTime();
      session.durationMinutes = Math.floor(diffMs / 60000);
      // Mock fee: base ₹40 + ₹30 per hour
      const hrs = Math.max(1, Math.ceil(session.durationMinutes / 60));
      session.estimatedFee = 40 + (hrs - 1) * 30;
      localStorage.setItem('fastag_active_session', JSON.stringify(session));
    }
    return session;
  },

  createActiveSession(vehicleNumber: string, lotName: string, lotId: string): ActiveSession {
    const tag = this.getVehicleByNumber(vehicleNumber);
    const newSession: ActiveSession = {
      sessionId: `FT-SES-${Math.floor(1000 + Math.random() * 9000)}`,
      vehicleNumber,
      fastagId: tag?.fastagId || `INF${Math.floor(100000000 + Math.random() * 900000000)}`,
      parkingSpaceName: lotName,
      parkingSpaceId: lotId,
      entryTime: new Date().toISOString(),
      durationMinutes: 0,
      estimatedFee: 40,
    };
    localStorage.setItem('fastag_active_session', JSON.stringify(newSession));
    return newSession;
  },

  endActiveSession(): PastSession | null {
    const active = this.getActiveSession();
    if (!active) return null;

    const baseAmount = active.estimatedFee;
    const split = {
      baseAmount,
      issuerCut: Number((baseAmount * 0.01).toFixed(2)),
      npciCut: Number((baseAmount * 0.001).toFixed(2)),
      ihmclCut: Number((baseAmount * 0.002).toFixed(2)),
      acquirerCut: Number((baseAmount * 0.015).toFixed(2)),
      sellerPayout: Number((baseAmount * 0.972).toFixed(2)),
    };

    const past: PastSession = {
      bookingId: `FT-BOOK-${Math.floor(100 + Math.random() * 900)}`,
      parkingSpaceName: active.parkingSpaceName,
      vehicleNumber: active.vehicleNumber,
      startTime: active.entryTime,
      endTime: new Date().toISOString(),
      totalPrice: baseAmount,
      paymentStatus: 'paid',
      bookingType: 'fastag',
      feeSplit: split,
    };

    const list = this.getPastSessions();
    list.unshift(past);
    localStorage.setItem('fastag_past_sessions', JSON.stringify(list));
    localStorage.removeItem('fastag_active_session');

    return past;
  },

  getPastSessions(): PastSession[] {
    const data = localStorage.getItem('fastag_past_sessions');
    return data ? JSON.parse(data) : DEFAULT_PAST_SESSIONS;
  },

  // --- SYSTEM METRICS (Captain/Admin/Super Admin) ---
  getDevices(): DeviceStatus[] {
    const data = localStorage.getItem('fastag_devices');
    return data ? JSON.parse(data) : DEFAULT_DEVICES;
  },

  toggleDeviceStatus(deviceId: string): DeviceStatus | undefined {
    const list = this.getDevices();
    const item = list.find(d => d.deviceId === deviceId);
    if (item) {
      item.status = item.status === 'ONLINE' ? 'OFFLINE' : item.status === 'OFFLINE' ? 'WARNING' : 'ONLINE';
      item.lastHeartbeat = 'Just now';
      localStorage.setItem('fastag_devices', JSON.stringify(list));
    }
    return item;
  },

  getLedgerSummary(): LedgerSummary {
    const past = this.getPastSessions();
    const sum = past.reduce((acc, curr) => {
      acc.totalSettledAmount += curr.totalPrice;
      acc.issuerCut += curr.feeSplit.issuerCut;
      acc.npciCut += curr.feeSplit.npciCut;
      acc.ihmclCut += curr.feeSplit.ihmclCut;
      acc.acquirerCut += curr.feeSplit.acquirerCut;
      acc.sellerPayout += curr.feeSplit.sellerPayout;
      return acc;
    }, { totalSettledAmount: 0, issuerCut: 0, npciCut: 0, ihmclCut: 0, acquirerCut: 0, sellerPayout: 0 });

    // Round values
    return {
      totalSettledAmount: Number(sum.totalSettledAmount.toFixed(2)),
      issuerCut: Number(sum.issuerCut.toFixed(2)),
      npciCut: Number(sum.npciCut.toFixed(2)),
      ihmclCut: Number(sum.ihmclCut.toFixed(2)),
      acquirerCut: Number(sum.acquirerCut.toFixed(2)),
      sellerPayout: Number(sum.sellerPayout.toFixed(2)),
    };
  },

  getComplianceMetrics(): ComplianceMetrics {
    const data = localStorage.getItem('fastag_compliance');
    if (data) return JSON.parse(data);

    const defaultMetrics: ComplianceMetrics = {
      retentionStatus: 'Compliant (5-Year Data, 1-Year Video Storage Verified)',
      signatureValidationRate: 99.85,
      fallbackUsageRate: 3.12,
      imageRetentionStatus: 'Active Job - 100% ANPR Retained (Target: 1 Year)',
    };
    localStorage.setItem('fastag_compliance', JSON.stringify(defaultMetrics));
    return defaultMetrics;
  },

  // --- BANK INTEGRATION SETTINGS (Admin) ---
  getBankSettings() {
    const data = localStorage.getItem('fastag_bank_settings');
    if (data) return JSON.parse(data);

    const defaults = {
      acquirerBank: 'ICICI Bank',
      merchantId: 'MID_PARK_DEHRA_9981',
      terminalId: 'TID_MALL_DHRN_01',
      endpointUrl: 'https://api.icicibank.com/netc/parking/v2',
      apiSecret: '••••••••••••••••••••••••••••••••'
    };
    localStorage.setItem('fastag_bank_settings', JSON.stringify(defaults));
    return defaults;
  },

  saveBankSettings(settings: any) {
    localStorage.setItem('fastag_bank_settings', JSON.stringify(settings));
  },

  getBankConfig(): BankConfig {
    const settings = this.getBankSettings();
    return {
      merchantId: settings.merchantId || '',
      bankEndpoint: settings.endpointUrl || '',
      secretKey: settings.apiSecret || '',
      certKey: localStorage.getItem('fastag_cert_key') || ''
    };
  },

  saveBankConfig(config: BankConfig) {
    const settings = {
      acquirerBank: 'ICICI Bank',
      merchantId: config.merchantId,
      terminalId: 'TID_MALL_DHRN_01',
      endpointUrl: config.bankEndpoint,
      apiSecret: config.secretKey
    };
    this.saveBankSettings(settings);
    localStorage.setItem('fastag_cert_key', config.certKey);
  },

  getAnomalies(): AnomalyLog[] {
    const data = localStorage.getItem('fastag_anomalies');
    if (data) return JSON.parse(data);

    const defaults: AnomalyLog[] = [
      {
        id: 'ANOM-101',
        type: 'VRN_MISMATCH',
        timestamp: new Date(Date.now() - 3600000).toISOString(),
        message: 'RFID tag registered for DL01CA9999 scanned on vehicle UP32AB1234.',
        vehicleNumber: 'UP32AB1234',
        resolved: false
      },
      {
        id: 'ANOM-102',
        type: 'BLACKLISTED_TAG',
        timestamp: new Date(Date.now() - 7200000).toISOString(),
        message: 'Tag ID INF882910839 is on the NPCI national blacklist.',
        vehicleNumber: 'UK07DE8888',
        resolved: false
      }
    ];
    localStorage.setItem('fastag_anomalies', JSON.stringify(defaults));
    return defaults;
  }
};
