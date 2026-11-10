import mongoose from "mongoose";
import dotenv from "dotenv";
import RevenueConfig from "../models/RevenueConfig.js";

dotenv.config();

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log("Connected to MongoDB.");

    const globals = await RevenueConfig.find({ scope: "global" }).sort({ updatedAt: -1 });
    console.log(`Found ${globals.length} global rules.`);

    if (globals.length > 1) {
      for (let i = 1; i < globals.length; i++) {
        console.log(`Deleting duplicate global rule: ${globals[i]._id}`);
        await RevenueConfig.findByIdAndDelete(globals[i]._id);
      }
      console.log("Cleanup complete.");
    } else {
      console.log("No duplicates found.");
    }
  } catch (err) {
    console.error("Error:", err);
  } finally {
    mongoose.disconnect();
  }
}

run();
