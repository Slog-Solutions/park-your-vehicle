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

export default transporter