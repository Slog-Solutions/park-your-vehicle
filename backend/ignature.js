// const crypto = require("crypto");
import crypto from 'crypto'
import dotenv from 'dotenv'
dotenv.config()

const order_id = "order_Scvs1iJmcrb5Ug";
const payment_id = "pay_test123";
const secret = process.env.RAZORPAY_KEY_SECRET;
if (!secret) {
  throw new Error('RAZORPAY_KEY_SECRET is not set — add it to .env before running this script');
}

const body = order_id + "|" + payment_id;

const signature = crypto
  .createHmac("sha256", secret)
  .update(body)
  .digest("hex");

console.log(signature);