import nodemailer from'nodemailer'

import dotenv from 'dotenv'
dotenv.config()


const transporter = nodemailer.createTransport({
    host:process.env.SMTP_MAIL_HOST,
    port:Number(process.env.SMTP_MAIL_PORT),
    secure:true,
    auth:{
        user:process.env.SMTP_MAIL_USER,
        pass:process.env.SMTP_MAIL_PASS
    }
})


transporter.verify((error,sucess)=>{
    if(error){
        console.log("Smtp connection error : ", error)
    } else{
        console.log("Smtp conected sucessfully ")
    }
})

export const sendAgreementMail = async ({
  email,
  name,
  userCode,
  profileData,
  pdfUrl,
}) => {
  try {
    await transporter.sendMail({
      from: `"Park Your Vehicle" <${process.env.SMTP_MAIL_USER}>`,
      to: email,
      subject: "🎉 Onboarding Successful – Park Your Vehicle Agreement",

      // ✅ Plain text fallback
      text: `
Hello ${name},

Your onboarding has been successfully submitted.

User ID: ${userCode}

Park Name: ${profileData?.parkName}
Business Type: ${profileData?.businessType}

Download your agreement:
${pdfUrl}

- Team ParkFinder
      `,

      // ✅ Modern HTML Email
      html: `
        <div style="font-family: Arial, sans-serif; background:#f5f7fb; padding:20px;">
          
          <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:10px; padding:20px;">
            
            <h2 style="color:#4CAF50;">🚀 Welcome to ParkFinder</h2>
            
            <p>Hello <b>${name}</b>,</p>
            
            <p>Your onboarding has been <b>successfully submitted</b>.</p>

            <!-- ✅ User ID -->
            <div style="background:#eef7ff; padding:10px; border-radius:6px; margin:15px 0;">
              <p style="margin:0;"><b>🆔 Your User ID:</b> ${userCode}</p>
            </div>

            <!-- ✅ Details Section -->
            <h3 style="margin-top:20px;">📋 Submitted Details</h3>

            <table style="width:100%; border-collapse:collapse;">
              <tr>
                <td><b>Name</b></td>
                <td>${profileData?.name || "-"}</td>
              </tr>
              <tr>
                <td><b>Email</b></td>
                <td>${profileData?.email || "-"}</td>
              </tr>
              <tr>
                <td><b>Phone</b></td>
                <td>${profileData?.phone || "-"}</td>
              </tr>
              <tr>
                <td><b>Business Type</b></td>
                <td>${profileData?.businessType || "-"}</td>
              </tr>
              <tr>
                <td><b>Park Name</b></td>
                <td>${profileData?.parkName || "-"}</td>
              </tr>
              <tr>
                <td><b>City</b></td>
                <td>${profileData?.address?.city || "-"}</td>
              </tr>
              <tr>
                <td><b>State</b></td>
                <td>${profileData?.address?.state || "-"}</td>
              </tr>
            </table>

            <!-- ✅ Agreement Button -->
            <div style="margin-top:25px; text-align:center;">
              <a href="${pdfUrl}" 
                style="
                  display:inline-block;
                  padding:12px 25px;
                  background:#4CAF50;
                  color:white;
                  text-decoration:none;
                  border-radius:6px;
                  font-weight:bold;
                "
              >
                📄 View / Download Agreement
              </a>
            </div>

            <!-- ✅ Footer -->
            <p style="margin-top:30px; font-size:14px; color:#777;">
              Our team will review your application shortly.<br/>
              If approved, your parking will be live on ParkFinder.
            </p>

            <hr/>

            <p style="font-size:12px; color:#aaa;">
              Need help? Contact support anytime.<br/>
              — Team ParkFinder
            </p>

          </div>
        </div>
      `,
    });

    console.log("✅ Agreement email sent successfully");
  } catch (error) {
    console.error("❌ Email sending failed:", error);
  }
};

export const sendParkStatusMail = async ({
  email,
  name,
  parkName,
  status,
}) => {
  try {
    let subject = "";
    let message = "";

    // 🎯 Dynamic content based on status
    if (status === "submitted") {
      subject = " Your Parking is Submitted Successfully";
      message = "Your park has been approved. You can now start parking services.";
    }

    if (status === "approved") {
      subject = " Your Parking is Approved & Live";
      message = "Your park is now live and visible to users.";
    }

    if (status === "rejected") {
      subject = " Your Parking Submission was Rejected";
      message = "Your park submission was rejected. Please update details and try again.";
    }

          if (status === "active") {
  title = " Park is Now Active";
  body = "Your parking is now active and users can start booking.";
}

      if (status === "inactive") {
  title = " Park is Now In-Active";
  body = "Your parking is now in-active.";
}

    await transporter.sendMail({
      from: `"Park Your Vehicle" <${process.env.SMTP_MAIL_USER}>`,
      to: email,
      subject,

      // ✅ Plain text fallback
      text: `
Hello ${name},

Your parking "${parkName}" status has been updated to: ${status.toUpperCase()}

${message}

- Team ParkFinder
      `,

      // ✅ HTML Email
      html: `
        <div style="font-family: Arial, sans-serif; background:#f5f7fb; padding:20px;">
          
          <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:10px; padding:20px;">
            
            <h2 style="color:#4CAF50;">🚗 Park Status Update</h2>

            <p>Hello <b>${name}</b>,</p>

            <p>Your park <b>${parkName}</b> status has been updated.</p>

            <div style="background:#eef7ff; padding:12px; border-radius:6px; margin:15px 0;">
              <p style="margin:0;">
                📌 <b>Status:</b> ${status.toUpperCase()}
              </p>
            </div>

            <p>${message}</p>

            ${
              status === "approved"
                ? `<div style="margin-top:15px; padding:10px; background:#e6ffed; border-radius:6px;">
                     🚀 Your parking is now LIVE and users can book slots.
                   </div>`
                : ""
            }

            ${
              status === "rejected"
                ? `<div style="margin-top:15px; padding:10px; background:#ffe6e6; border-radius:6px;">
                     ❗ Please review your details and resubmit your park.
                   </div>`
                : ""
            }

            <p style="margin-top:30px; font-size:14px; color:#777;">
              If you have any questions, contact our support team.
            </p>

            <hr/>

            <p style="font-size:12px; color:#aaa;">
              — Team ParkFinder
            </p>

          </div>
        </div>
      `,
    });

    console.log("✅ Park status email sent successfully");

  } catch (error) {
    console.error("❌ Park status email failed:", error.message);
  }
};

export const sendInvoiceEmail = async ({
 email,
 name,
 booking,
 invoiceUrl
}) => {
 try{

 await transporter.sendMail({
  from:`"Park Your Vehicle" <${process.env.SMTP_MAIL_USER}>`,
  to:email,
  subject:`Payment Receipt - ${booking.invoiceNumber}`,

  text:`
Hello ${name},

Payment successful.

Invoice: ${booking.invoiceNumber}
Booking Id: ${booking._id}
Vehicle: ${booking.vehicleNumber}
Amount Paid: ₹${booking.totalPrice}

Download Receipt:
${invoiceUrl}

Team Park Your Vehicle
`,

 html:`
<div style="font-family:Arial;padding:20px;background:#f5f7fb">

<div style="
max-width:650px;
margin:auto;
background:#fff;
padding:30px;
border-radius:12px">

<h2>Payment Successful ✅</h2>

<p>Hello <b>${name}</b>,</p>

<p>Your payment was received successfully.</p>

<div style="
background:#eef7ff;
padding:15px;
border-radius:8px">

<p><b>Invoice:</b> ${booking.invoiceNumber}</p>
<p><b>Booking ID:</b> ${booking._id}</p>
<p><b>Vehicle:</b> ${booking.vehicleNumber}</p>
<p><b>Amount:</b> ₹${booking.totalPrice}</p>
<p><b>Method:</b> ${booking.paymentMethod}</p>
<p><b>Status:</b> Paid</p>

</div>

<div style="margin-top:25px;text-align:center">

<a href="${invoiceUrl}"
style="
background:#4CAF50;
color:white;
padding:12px 22px;
border-radius:8px;
text-decoration:none;
font-weight:bold;">
Download Receipt
</a>

</div>

<p style="margin-top:30px">
Thank you for using Park Your Vehicle.
</p>

</div>
</div>
`
 });

 console.log(
  "Invoice email sent successfully"
 );

 }catch(error){
   console.error(
    "Invoice email failed:",
     error.message
   );
 }

};

export default transporter