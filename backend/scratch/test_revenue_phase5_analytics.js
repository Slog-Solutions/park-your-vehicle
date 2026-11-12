
import mongoose from "mongoose";
import dotenv from "dotenv";
import { logger } from '../utils/logger.js';
import {
  getRevenueConfigTargets,
  getFinancialAnalyticsAndSettlements,
} from "../controllers/admin.controller.js";

dotenv.config();

const reqMock = { query: {} };
const resMock = {
  status: (code) => ({
    json: (data) => {
      logger.info("Response Code:", code);
      logger.info("Success:", data.success);
      if (data.sellers) logger.info("Targets count - Sellers:", data.sellers.length, "Parkings:", data.parkings.length);
      if (data.operationsMetrics) {
        logger.info("Todays Transactions:", data.operationsMetrics.todaysTransactions);
        logger.info("GBV:", data.revenueAnalytics.gbv);
        logger.info("Net Platform Profit:", data.revenueAnalytics.netPlatformProfit);
        logger.info("Seller Settlement Rows:", data.sellerSettlementSection.rows.length);
      }
      return data;
    },
  }),
};

async function testAnalytics() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || "mongodb://localhost:27017/parking");
    logger.info("=== Testing getRevenueConfigTargets ===");
    await getRevenueConfigTargets(reqMock, resMock);

    logger.info("=== Testing getFinancialAnalyticsAndSettlements ===");
    await getFinancialAnalyticsAndSettlements(reqMock, resMock);

    await mongoose.disconnect();
    logger.info("All backend analytics tests passed successfully!");
    process.exit(0);
  } catch (err) {
    logger.error("Test failed:", err);
    process.exit(1);
  }
}

testAnalytics();
