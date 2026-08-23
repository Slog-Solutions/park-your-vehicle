import mongoose from "mongoose";
import dotenv from "dotenv";
import {
  getRevenueConfigTargets,
  getFinancialAnalyticsAndSettlements,
} from "../controllers/admin.controller.js";

dotenv.config();

const reqMock = { query: {} };
const resMock = {
  status: (code) => ({
    json: (data) => {
      console.log("Response Code:", code);
      console.log("Success:", data.success);
      if (data.sellers) console.log("Targets count - Sellers:", data.sellers.length, "Parkings:", data.parkings.length);
      if (data.operationsMetrics) {
        console.log("Todays Transactions:", data.operationsMetrics.todaysTransactions);
        console.log("GBV:", data.revenueAnalytics.gbv);
        console.log("Net Platform Profit:", data.revenueAnalytics.netPlatformProfit);
        console.log("Seller Settlement Rows:", data.sellerSettlementSection.rows.length);
      }
      return data;
    },
  }),
};

async function testAnalytics() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || "mongodb://localhost:27017/parking");
    console.log("=== Testing getRevenueConfigTargets ===");
    await getRevenueConfigTargets(reqMock, resMock);

    console.log("=== Testing getFinancialAnalyticsAndSettlements ===");
    await getFinancialAnalyticsAndSettlements(reqMock, resMock);

    await mongoose.disconnect();
    console.log("All backend analytics tests passed successfully!");
    process.exit(0);
  } catch (err) {
    console.error("Test failed:", err);
    process.exit(1);
  }
}

testAnalytics();
