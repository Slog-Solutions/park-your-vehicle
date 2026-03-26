const crypto = require("crypto");

const order_id = "order_SVlc1W8oMCCqdk";
const payment_id = "r_db58134a_041874";
const secret = "BGzT1IIBANjZukY8LR9Pmjyy"; // 🔥 put your real secret here

const signature = crypto
  .createHmac("sha256", secret)
  .update(`${order_id}|${payment_id}`)
  .digest("hex");

console.log(signature);
