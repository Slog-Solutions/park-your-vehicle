import 'dotenv/config';
import mongoose from 'mongoose';

async function checkStatus() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    const status = await db.command({ serverStatus: 1 });
    
    console.log("=== MongoDB Real-Time Status ===");
    console.log(`Uptime: ${status.uptime} seconds`);
    console.log(`Current Connections: ${status.connections.current}`);
    console.log(`Available Connections: ${status.connections.available}`);
    console.log(`Total Created Connections: ${status.connections.totalCreated}`);
    
    console.log("\n=== Operation Counters ===");
    console.log(`Queries: ${status.opcounters.query}`);
    console.log(`Inserts: ${status.opcounters.insert}`);
    console.log(`Updates: ${status.opcounters.update}`);
    console.log(`Deletes: ${status.opcounters.delete}`);
    console.log(`Commands: ${status.opcounters.command}`);
    
    console.log("\n=== Network Metrics ===");
    console.log(`Bytes In: ${status.network.bytesIn}`);
    console.log(`Bytes Out: ${status.network.bytesOut}`);
    console.log(`Num Requests: ${status.network.numRequests}`);
    
    if (status.opLatencies) {
      console.log("\n=== Operation Latencies (microseconds) ===");
      console.log("Reads:", status.opLatencies.reads.latency / (status.opLatencies.reads.ops || 1));
      console.log("Writes:", status.opLatencies.writes.latency / (status.opLatencies.writes.ops || 1));
      console.log("Commands:", status.opLatencies.commands.latency / (status.opLatencies.commands.ops || 1));
    }
    
    process.exit(0);
  } catch (e) {
    console.error("Error fetching status:", e.message);
    process.exit(1);
  }
}

checkStatus();
