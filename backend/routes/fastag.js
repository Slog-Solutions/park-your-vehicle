import express from 'express';
import { protect, superAdminOnly } from '../middleware/auth.js';
import FastagSettings from '../models/FastagSettings.js';
import FastagDevice from '../models/FastagDevice.js';
import ParkingFastagConfig from '../models/ParkingFastagConfig.js';
import FastagSecurityEvent from '../models/FastagSecurityEvent.js';
import ParkingSpace from '../models/ParkingSpace.js';

const router = express.Router();

// Helper to get or create settings
async function getOrCreateSettings() {
  let settings = await FastagSettings.findOne();
  if (!settings) {
    settings = await FastagSettings.create({});
  }
  return settings;
}

// Simulated Client
const MockAcquirerClient = {
  testConnection: async (endpoint) => {
    await new Promise(resolve => setTimeout(resolve, 600));
    if (!endpoint || !endpoint.startsWith('http')) {
      throw new Error('Invalid Acquirer API Endpoint URL.');
    }
    return {
      success: true,
      latencyMs: Math.floor(30 + Math.random() * 50),
      status: 'CONNECTED',
      message: 'Secure handshake successfully negotiated with clearing house.'
    };
  }
};

// -------------------------------------------------------------
// GLOBAL SETTINGS ENDPOINTS
// -------------------------------------------------------------

// GET General Settings
router.get('/settings/general', protect, superAdminOnly, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({
      success: true,
      featureFlags: settings.featureFlags,
      enableAutoEntry: settings.enableAutoEntry,
      enableAutoExit: settings.enableAutoExit,
      enableWalkInFastag: settings.enableWalkInFastag,
      enableAdvanceBooking: settings.enableAdvanceBooking
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT General Settings
router.put('/settings/general', protect, superAdminOnly, async (req, res) => {
  try {
    const { featureFlags, enableAutoEntry, enableAutoExit, enableWalkInFastag, enableAdvanceBooking } = req.body;
    const settings = await getOrCreateSettings();

    if (featureFlags) {
      settings.featureFlags = { ...settings.featureFlags, ...featureFlags };
    }
    if (enableAutoEntry !== undefined) settings.enableAutoEntry = enableAutoEntry;
    if (enableAutoExit !== undefined) settings.enableAutoExit = enableAutoExit;
    if (enableWalkInFastag !== undefined) settings.enableWalkInFastag = enableWalkInFastag;
    if (enableAdvanceBooking !== undefined) settings.enableAdvanceBooking = enableAdvanceBooking;

    await settings.save();
    return res.json({ success: true, message: 'General configurations updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET Security Settings
router.get('/settings/security', protect, superAdminOnly, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({
      success: true,
      vrnMatchingRequired: settings.vrnMatchingRequired,
      tagSignatureValidation: settings.tagSignatureValidation,
      webhookSignatureValidation: settings.webhookSignatureValidation,
      jwtBetweenServices: settings.jwtBetweenServices,
      auditLogging: settings.auditLogging,
      encryptionEnabled: settings.encryptionEnabled
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT Security Settings
router.put('/settings/security', protect, superAdminOnly, async (req, res) => {
  try {
    const { vrnMatchingRequired, tagSignatureValidation, webhookSignatureValidation, jwtBetweenServices, auditLogging, encryptionEnabled } = req.body;
    const settings = await getOrCreateSettings();

    if (vrnMatchingRequired !== undefined) settings.vrnMatchingRequired = vrnMatchingRequired;
    if (tagSignatureValidation !== undefined) settings.tagSignatureValidation = tagSignatureValidation;
    if (webhookSignatureValidation !== undefined) settings.webhookSignatureValidation = webhookSignatureValidation;
    if (jwtBetweenServices !== undefined) settings.jwtBetweenServices = jwtBetweenServices;
    if (auditLogging !== undefined) settings.auditLogging = auditLogging;
    if (encryptionEnabled !== undefined) settings.encryptionEnabled = encryptionEnabled;

    await settings.save();
    return res.json({ success: true, message: 'Security configurations updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET Settlement Settings
router.get('/settings/settlement', protect, superAdminOnly, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    return res.json({
      success: true,
      settlementWindow: settings.settlementWindow,
      retrySchedule: settings.retrySchedule,
      alertDelay: settings.alertDelay,
      autoReconciliation: settings.autoReconciliation
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT Settlement Settings
router.put('/settings/settlement', protect, superAdminOnly, async (req, res) => {
  try {
    const { settlementWindow, retrySchedule, alertDelay, autoReconciliation } = req.body;
    const settings = await getOrCreateSettings();

    if (settlementWindow !== undefined) settings.settlementWindow = settlementWindow;
    if (retrySchedule !== undefined) settings.retrySchedule = retrySchedule;
    if (alertDelay !== undefined) settings.alertDelay = alertDelay;
    if (autoReconciliation !== undefined) settings.autoReconciliation = autoReconciliation;

    await settings.save();
    return res.json({ success: true, message: 'Settlement configurations updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// GET Acquirer Settings
router.get('/settings/acquirer', protect, superAdminOnly, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    const responseApiKey = settings.apiKey ? '••••••••••••••••' : '';
    return res.json({
      success: true,
      bankName: settings.bankName,
      environment: settings.environment,
      merchantId: settings.merchantId,
      terminalId: settings.terminalId,
      apiEndpoint: settings.apiEndpoint,
      apiKey: responseApiKey,
      certKey: settings.certKey,
      connectionStatus: settings.connectionStatus
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT Acquirer Settings
router.put('/settings/acquirer', protect, superAdminOnly, async (req, res) => {
  try {
    const { bankName, environment, merchantId, terminalId, apiEndpoint, apiKey, certKey } = req.body;
    const settings = await getOrCreateSettings();

    if (bankName !== undefined) settings.bankName = bankName;
    if (environment !== undefined) settings.environment = environment;
    if (merchantId !== undefined) settings.merchantId = merchantId;
    if (terminalId !== undefined) settings.terminalId = terminalId;
    if (apiEndpoint !== undefined) settings.apiEndpoint = apiEndpoint;
    if (certKey !== undefined) settings.certKey = certKey;

    // Only update API Key if it's not the masked placeholder value and not blank
    if (apiKey !== undefined && apiKey !== '••••••••••••••••' && apiKey.trim() !== '') {
      settings.apiKey = apiKey.trim();
    }

    await settings.save();
    return res.json({ success: true, message: 'Acquirer Bank settings updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Acquirer Test Connection
router.post('/acquirer/test-connection', protect, superAdminOnly, async (req, res) => {
  try {
    const { apiEndpoint } = req.body;
    if (!apiEndpoint) {
      return res.status(400).json({ success: false, message: 'Acquirer bank API Endpoint is required for testing.' });
    }
    const testResult = await MockAcquirerClient.testConnection(apiEndpoint);
    return res.json(testResult);
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// HARDWARE DEVICES ENDPOINTS
// -------------------------------------------------------------

// GET Devices List
router.get('/devices', protect, superAdminOnly, async (req, res) => {
  try {
    let devices = await FastagDevice.find({});
    // Populate defaults if none exist
    if (devices.length === 0) {
      const defaults = [
        { deviceId: 'DEV-RF-01', deviceName: 'Lane 1 RFID Entry Reader', deviceType: 'RFID_READER', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.10', firmwareVersion: 'v4.1.2' },
        { deviceId: 'DEV-CAM-01', deviceName: 'Lane 1 ANPR Entry Camera', deviceType: 'ANPR_CAMERA', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.11', firmwareVersion: 'v2.8.9' },
        { deviceId: 'DEV-BAR-01', deviceName: 'Lane 1 Entry Boom Barrier', deviceType: 'BARRIER', lane: 'Entry', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.12', firmwareVersion: 'v1.0.5' },
        { deviceId: 'DEV-RF-02', deviceName: 'Lane 1 RFID Exit Reader', deviceType: 'RFID_READER', lane: 'Exit', status: 'ONLINE', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.15', firmwareVersion: 'v4.1.2' },
        { deviceId: 'DEV-CAM-02', deviceName: 'Lane 1 ANPR Exit Camera', deviceType: 'ANPR_CAMERA', lane: 'Exit', status: 'WARNING', lotName: 'Mall of Dehradun', ipAddress: '192.168.12.16', firmwareVersion: 'v2.8.9' }
      ];
      devices = await FastagDevice.insertMany(defaults);
    }
    return res.json({ success: true, devices });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Create Device
router.post('/devices', protect, superAdminOnly, async (req, res) => {
  try {
    const { deviceId, deviceName, deviceType, lane, lotName, ipAddress, firmwareVersion } = req.body;
    if (!deviceId || !deviceName || !deviceType || !lane || !lotName || !ipAddress) {
      return res.status(400).json({ success: false, message: 'All device properties are required.' });
    }
    const exists = await FastagDevice.findOne({ deviceId });
    if (exists) {
      return res.status(400).json({ success: false, message: `Device with ID ${deviceId} already exists.` });
    }
    const device = await FastagDevice.create({
      deviceId, deviceName, deviceType, lane, lotName, ipAddress, firmwareVersion: firmwareVersion || 'v1.0.0'
    });
    return res.status(201).json({ success: true, device, message: 'Hardware device registered successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT Update Device
router.put('/devices/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const { deviceName, lane, lotName, ipAddress, firmwareVersion, status } = req.body;
    const device = await FastagDevice.findByIdAndUpdate(
      req.params.id,
      { deviceName, lane, lotName, ipAddress, firmwareVersion, status, lastHeartbeat: new Date() },
      { new: true }
    );
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    return res.json({ success: true, device, message: 'Device details updated successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE Device
router.delete('/devices/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const device = await FastagDevice.findByIdAndDelete(req.params.id);
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });
    return res.json({ success: true, message: 'Device unregistered successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Device Ping
router.post('/devices/:id/ping', protect, superAdminOnly, async (req, res) => {
  try {
    const device = await FastagDevice.findById(req.params.id);
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });

    // Mock ping
    await new Promise(resolve => setTimeout(resolve, 300));
    if (device.status === 'OFFLINE') {
      return res.json({
        success: false,
        latencyMs: 0,
        message: `Ping timed out for device ${device.deviceName} at IP ${device.ipAddress}.`
      });
    }
    return res.json({
      success: true,
      latencyMs: Math.floor(2 + Math.random() * 12),
      message: `Ping response received from IP ${device.ipAddress}.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Device Restart
router.post('/devices/:id/restart', protect, superAdminOnly, async (req, res) => {
  try {
    const device = await FastagDevice.findById(req.params.id);
    if (!device) return res.status(404).json({ success: false, message: 'Device not found.' });

    await new Promise(resolve => setTimeout(resolve, 500));
    device.status = 'ONLINE';
    device.lastHeartbeat = new Date();
    await device.save();

    return res.json({
      success: true,
      message: `Device ${device.deviceName} has been restarted and is now broadcasting heartbeat.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// PARKING CONFIGURATIONS ENDPOINTS
// -------------------------------------------------------------

// GET Parking Configs
router.get('/parking-config', protect, superAdminOnly, async (req, res) => {
  try {
    let configs = await ParkingFastagConfig.find({});
    return res.json({ success: true, configs });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// PUT Parking Config
router.put('/parking-config/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const { fastagEnabled, entryReader, exitReader, entryCamera, exitCamera, boomBarrier, pricingRule } = req.body;
    const config = await ParkingFastagConfig.findById(req.params.id);
    if (!config) return res.status(404).json({ success: false, message: 'Parking configuration not found.' });

    if (fastagEnabled !== undefined) config.fastagEnabled = fastagEnabled;
    if (entryReader !== undefined) config.entryReader = entryReader;
    if (exitReader !== undefined) config.exitReader = exitReader;
    if (entryCamera !== undefined) config.entryCamera = entryCamera;
    if (exitCamera !== undefined) config.exitCamera = exitCamera;
    if (boomBarrier !== undefined) config.boomBarrier = boomBarrier;
    if (pricingRule !== undefined) config.pricingRule = pricingRule;

    await config.save();

    // Synchronize fastagEnabled flag to standard ParkingSpace document
    if (fastagEnabled !== undefined) {
      await ParkingSpace.findByIdAndUpdate(config.parkingSpaceId, { fastagEnabled });
    }

    return res.json({ success: true, config, message: 'Parking lot configurations successfully updated.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Sync Parking Spaces (Queries newly added spaces and registers default fastag configs)
router.post('/parking-config/sync', protect, superAdminOnly, async (req, res) => {
  try {
    const spaces = await ParkingSpace.find({ isDeleted: { $ne: true } });
    let createdCount = 0;

    for (const space of spaces) {
      const exists = await ParkingFastagConfig.findOne({ parkingSpaceId: space._id });
      if (!exists) {
        await ParkingFastagConfig.create({
          parkingSpaceId: space._id,
          parkingSpaceName: space.title,
          fastagEnabled: space.fastagEnabled || false
        });
        createdCount++;
      }
    }

    const configs = await ParkingFastagConfig.find({});
    return res.json({
      success: true,
      configs,
      message: `Sync operation completed. Added default configs for ${createdCount} new parking lot(s).`
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// SECURITY EVENT / THREAT ALERT ENDPOINTS
// -------------------------------------------------------------

// GET Threat Alerts
router.get('/security-events', protect, superAdminOnly, async (req, res) => {
  try {
    let events = await FastagSecurityEvent.find({});
    if (events.length === 0) {
      const defaults = [
        { eventType: 'plate_mismatch', vehicleNumber: 'UP32AB1234', detectedPlate: 'DL01CA9999', notes: 'RFID tag registered for DL01CA9999 scanned on vehicle UP32AB1234.', resolved: false },
        { eventType: 'fastag_mismatch', vehicleNumber: 'UK07DE8888', notes: 'Tag ID INF882910839 is on the NPCI national blacklist.', resolved: false }
      ];
      events = await FastagSecurityEvent.insertMany(defaults);
    }

    // Map to frontend-expected format
    const mappedEvents = events.map(e => ({
      _id: e._id,
      eventId: e._id.toString(),
      type: e.eventType ? e.eventType.toUpperCase() : 'UNKNOWN',
      timestamp: e.createdAt || new Date(),
      message: e.notes || `Security event: ${e.eventType}`,
      vehicleNumber: e.vehicleNumber || e.detectedPlate || 'UNKNOWN',
      resolved: e.resolved
    }));

    return res.json({ success: true, events: mappedEvents });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST Dismiss Threat Alert
router.post('/security-events/dismiss/:id', protect, superAdminOnly, async (req, res) => {
  try {
    const event = await FastagSecurityEvent.findByIdAndUpdate(
      req.params.id,
      { resolved: true },
      { new: true }
    );
    if (!event) return res.status(404).json({ success: false, message: 'Security event log entry not found.' });
    return res.json({ success: true, event, message: 'Threat alert successfully acknowledged and cleared.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// -------------------------------------------------------------
// LEGACY MOCK VERIFY ENDPOINT (FOR BACKWARD COMPATIBILITY)
// -------------------------------------------------------------
router.post('/verify', async (req, res) => {
  const { fastagId } = req.body;
  if (!fastagId || !fastagId.trim()) {
    return res.status(400).json({
      success: false,
      message: "Please enter a FASTag ID."
    });
  }
  return res.json({
    success: true,
    verified: true,
    fastagId: fastagId.trim(),
    vehicleNumber: "UP32AB1234",
    ownerName: "Demo User",
    status: "ACTIVE",
    issuerBank: "ICICI Bank"
  });
});

export default router;
