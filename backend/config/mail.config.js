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

export const sendAgreementMail = async ({ email, name, pdfUrl }) => {
  try {
    await transporter.sendMail({
      from: `"ParkFinder" <${process.env.SMTP_MAIL_USER}>`,
      to: email,
      subject: "Your Parking Agreement 📄",

      // ✅ Plain text fallback
      text: `Hello ${name}, your agreement is ready: ${pdfUrl}`,

      // ✅ Beautiful HTML email
      html: `
        <div style="font-family: Arial; padding: 20px;">
          <h2>Welcome to ParkFinder 🚀</h2>
          
          <p>Hello <b>${name}</b>,</p>
          
          <p>Your onboarding has been successfully submitted.</p>
          
          <p>Please find your agreement document below:</p>

          <a href="${pdfUrl}" 
             style="
               display:inline-block;
               padding:10px 20px;
               background:#4CAF50;
               color:white;
               text-decoration:none;
               border-radius:5px;
             "
          >
            📄 View / Download Agreement
          </a>

          <p style="margin-top:20px;">
            If you have any questions, feel free to contact us.
          </p>

          <p>— Team ParkFinder</p>
        </div>
      `,
    });

    console.log("Agreement email sent successfully");
  } catch (error) {
    console.error("Email sending failed:", error);
  }
};

export default transporter