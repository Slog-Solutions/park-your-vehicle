const crypto = require("crypto");

const order_id = "order_SVoC4HoXJqPD73";
const payment_id = "r_d11489a8_132395";
const secret = "BGzT1IIBANjZukY8LR9Pmjyy"; // 🔥 put your real secret here

const signature = crypto
  .createHmac("sha256", secret)
  .update(`${order_id}|${payment_id}`)
  .digest("hex");

console.log(signature);
