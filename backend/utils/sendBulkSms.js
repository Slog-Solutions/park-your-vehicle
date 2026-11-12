import { logger } from './logger.js';
import axios from "axios";

const normalizeSmsNumber = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return digits;
};

export const sendBulkSms = async (phone, otp) => {
  try {
const smsNumber = normalizeSmsNumber(phone);
if (!smsNumber) {
  throw new Error("Invalid phone number");
}
logger.info("Bulk SMS Request:", {
  number: smsNumber,
  otpLength: String(otp || "").length,
});

const message = `Your OTP for PARKV is ${otp}. This code is valid for ${ 60 } seconds. Please do not share this OTP with anyone for security reasons. Regards ParkyourVehicles`;
    const url = `http://bulksms.saakshisoftware.com/api/mt/SendSMS`;

    if (!process.env.SMS_GATEWAY_USER || !process.env.SMS_GATEWAY_PASSWORD) {
      throw new Error("SMS_GATEWAY_USER / SMS_GATEWAY_PASSWORD environment variables are not set");
    }

    const params = {
      user: process.env.SMS_GATEWAY_USER,
      password: process.env.SMS_GATEWAY_PASSWORD,
      senderid: "PARKYV",
      channel: "Trans",
      DCS: 0,
      flashsms: 0,
      number: smsNumber,
      text: message,
      route: "04",
      DLTTemplateId: "1207177485300497806",
      PEID: "1201160170437505773"
    };

    const response = await axios.get(url, { params });

    logger.info("Bulk SMS Response:", response.data);
    return true;

  } catch (error) {
    logger.error("Bulk SMS Error:", {
      message: error.message,
      response: error.response?.data,
    });
    return false;
  }
};
