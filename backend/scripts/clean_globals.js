import mongoose from "mongoose";
import dotenv from "dotenv";
import RevenueConfig from "../models/RevenueConfig.js";
import { logger } from "../utils/logger.js";

dotenv.config();

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    logger.info("Connected to MongoDB.");

    const globals = await RevenueConfig.find({ scope: "global" }).sort({ updatedAt: -1 });
    logger.info(`Found ${globals.length} global rules.`);

    if (globals.length > 1) {
      for (let i = 1; i < globals.length; i++) {
        logger.info(`Deleting duplicate global rule: ${globals[i]._id}`);
        await RevenueConfig.findByIdAndDelete(globals[i]._id);
      }
      logger.info("Cleanup complete.");
    } else {
      logger.info("No duplicates found.");
    }
  } catch (err) {
    logger.error("Error:", err);
  } finally {
    mongoose.disconnect();
  }
}

run();
