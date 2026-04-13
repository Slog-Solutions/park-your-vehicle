// const crypto = require("crypto");
import crypto from 'crypto'
const order_id = "order_Scvs1iJmcrb5Ug";
const payment_id = "pay_test123";
const secret = "rzp_test_eQoJ7XZxUf37D7"; // your test secret

const body = order_id + "|" + payment_id;

const signature = crypto
  .createHmac("sha256", secret)
  .update(body)
  .digest("hex");

console.log(signature);