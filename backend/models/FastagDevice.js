import mongoose from 'mongoose';

const fastagDeviceSchema = new mongoose.Schema({
  deviceId: {
    type: String,
    required: true,
    unique: true
  },
  deviceName: {
    type: String,
    required: true
  },
  deviceType: {
    type: String,
    enum: ['RFID_READER', 'ANPR_CAMERA', 'BARRIER', 'GATEWAY'],
    required: true
  },
  lane: {
    type: String,
    enum: ['Entry', 'Exit', 'Both'],
    required: true
  },
  status: {
    type: String,
    enum: ['ONLINE', 'OFFLINE', 'WARNING'],
    default: 'ONLINE'
  },
  lotName: {
    type: String,
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  firmwareVersion: {
    type: String,
    default: 'v1.0.0'
  },
  lastHeartbeat: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

export default mongoose.models.FastagDevice || mongoose.model('FastagDevice', fastagDeviceSchema);
