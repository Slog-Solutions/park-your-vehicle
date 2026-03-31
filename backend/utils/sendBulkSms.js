import axios from "axios";

export const sendBulkSms = async (phone, otp) => {
  try {
const message = `Your OTP for PARKV is ${otp}. This code is valid for ${ 60 } seconds. Please do not share this OTP with anyone for security reasons. Regards ParkyourVehicles`;
    const url = `http://bulksms.saakshisoftware.com/api/mt/SendSMS`;

    const params = {
      user: "SLOGSOLUTIONS",
      password: "7456000240",
      senderid: "PARKYV",
      channel: "Trans",
      DCS: 0,
      flashsms: 0,
      number: phone,
      text: message,
      route: "04",
      DLTTemplateId: "1207177485300497806",
      PEID: "1201160170437505773"
    };

    const response = await axios.get(url, { params });

    console.log("Bulk SMS Response:", response.data);
    return true;

  } catch (error) {
    console.error("Bulk SMS Error:", error.message);
    return false;
  }
};