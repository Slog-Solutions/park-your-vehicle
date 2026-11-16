import 'dotenv/config';
import dns from 'dns';
import net from 'net';
import mongoose from 'mongoose';
import { performance } from 'perf_hooks';

// Need to import Booking so the model is registered before we use it
import Booking from '../models/Booking.js';
import { logger } from '../utils/logger.js';

const ATLAS_HOST = 'cluster0.ii34a.mongodb.net';
const URI = process.env.MONGODB_URI;

async function measure(name, fn) {
  const start = performance.now();
  try {
    const res = await fn();
    const duration = performance.now() - start;
    logger.info(`[${name}] SUCCESS - ${duration.toFixed(2)}ms`);
    return { success: true, duration, result: res };
  } catch (err) {
    const duration = performance.now() - start;
    logger.info(`[${name}] FAILED - ${duration.toFixed(2)}ms - ${err.message}`);
    return { success: false, duration, error: err };
  }
}

async function runDiagnostics() {
  logger.info('==================================================');
  logger.info('MONGODB LATENCY DIAGNOSTICS');
  logger.info('==================================================\n');

  // 1. DNS
  logger.info('--- 1. DNS RESOLUTION ---');
  let srvRecords = [];
  await measure('DNS SRV lookup', () => {
    return new Promise((resolve, reject) => {
      dns.resolveSrv(`_mongodb._tcp.${ATLAS_HOST}`, (err, addresses) => {
        if (err) return reject(err);
        srvRecords = addresses;
        resolve(addresses);
      });
    });
  });

  if (srvRecords.length > 0) {
    const targetHost = srvRecords[0].name;
    logger.info(`Found SRV target: ${targetHost}`);
    await measure(`DNS A lookup for ${targetHost}`, () => {
      return new Promise((resolve, reject) => {
        dns.resolve(targetHost, (err, addresses) => {
          if (err) return reject(err);
          resolve(addresses);
        });
      });
    });

    // 2. TCP
    logger.info('\n--- 2. TCP CONNECTIVITY ---');
    await measure(`TCP Handshake to ${targetHost}:27017`, () => {
      return new Promise((resolve, reject) => {
        const socket = new net.Socket();
        socket.setTimeout(5000);
        socket.on('connect', () => {
          socket.destroy();
          resolve(true);
        });
        socket.on('timeout', () => {
          socket.destroy();
          reject(new Error('Timeout'));
        });
        socket.on('error', (err) => {
          reject(err);
        });
        socket.connect(27017, targetHost);
      });
    });
  }
  
  // 3. Mongoose Connection
  logger.info('\n--- 3. MONGOOSE CONNECTION ---');
  await measure('Mongoose Connect', async () => {
    return mongoose.connect(URI, {
      maxPoolSize: 50,
      minPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
  });
  
  logger.info(`State: ${mongoose.connection.readyState} (1 = connected)`);
  logger.info(`Host: ${mongoose.connection.host}`);
  
  const client = mongoose.connection.getClient();
  if (client) {
     const topology = client.topology;
     if (topology) {
        logger.info(`Topology description type: ${topology.description?.type}`);
     }
  }

  // 4. Server Selection Ping (Driver level)
  logger.info('\n--- 4. DRIVER LEVEL PING ---');
  await measure('admin.ping()', async () => {
    if (!client) throw new Error("No native client");
    const admin = client.db().admin();
    return admin.ping();
  });

  // 5. Trivial Queries
  logger.info('\n--- 5. TRIVIAL MONGOOSE QUERIES ---');
  
  logger.info('Warming up connection...');
  await measure('Warmup findOne', () => Booking.findOne({}).lean());
  logger.info('');
  
  await measure('findOne({}) #1', () => Booking.findOne({}).lean());
  await measure('findOne({}) #2', () => Booking.findOne({}).lean());
  await measure('findOne({}) #3', () => Booking.findOne({}).lean());
  await measure('findOne({}) #4', () => Booking.findOne({}).lean());
  await measure('findOne({}) #5', () => Booking.findOne({}).lean());
  
  await measure('countDocuments({})', () => Booking.countDocuments({}));
  await measure('aggregate([{$limit: 1}])', () => Booking.aggregate([{ $limit: 1 }]));

  logger.info('\n==================================================');
  logger.info('DIAGNOSTICS COMPLETE');
  logger.info('==================================================');
  
  await mongoose.connection.close();
  process.exit(0);
}

runDiagnostics().catch(err => {
  logger.error("FATAL:", err);
  process.exit(1);
});
