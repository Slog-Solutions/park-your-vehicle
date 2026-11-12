import 'dotenv/config';
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

async function checkStatus() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    const status = await db.command({ serverStatus: 1 });
    
    logger.info("=== MongoDB Real-Time Status ===");
    logger.info(`Uptime: ${status.uptime} seconds`);
    logger.info(`Current Connections: ${status.connections.current}`);
    logger.info(`Available Connections: ${status.connections.available}`);
    logger.info(`Total Created Connections: ${status.connections.totalCreated}`);
    
    logger.info("\n=== Operation Counters ===");
    logger.info(`Queries: ${status.opcounters.query}`);
    logger.info(`Inserts: ${status.opcounters.insert}`);
    logger.info(`Updates: ${status.opcounters.update}`);
    logger.info(`Deletes: ${status.opcounters.delete}`);
    logger.info(`Commands: ${status.opcounters.command}`);
    
    logger.info("\n=== Network Metrics ===");
    logger.info(`Bytes In: ${status.network.bytesIn}`);
    logger.info(`Bytes Out: ${status.network.bytesOut}`);
    logger.info(`Num Requests: ${status.network.numRequests}`);
    
    if (status.opLatencies) {
      logger.info("\n=== Operation Latencies (microseconds) ===");
      logger.info("Reads:", status.opLatencies.reads.latency / (status.opLatencies.reads.ops || 1));
      logger.info("Writes:", status.opLatencies.writes.latency / (status.opLatencies.writes.ops || 1));
      logger.info("Commands:", status.opLatencies.commands.latency / (status.opLatencies.commands.ops || 1));
    }
    
    process.exit(0);
  } catch (e) {
    logger.error("Error fetching status:", e.message);
    process.exit(1);
  }
}

checkStatus();
