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
      from: `"ParkFinder" <${process.env.SMTP_MAIL_USER}>`,
      to: email,
      subject: "🎉 Onboarding Successful – ParkFinder Agreement",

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

export default transporter