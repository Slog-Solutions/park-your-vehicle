import PDFDocument from "pdfkit";
import streamifier from "streamifier";
import cloudinary from "../config/cloudinary.js";

export const generateInvoicePdf = async (booking)=>{

return new Promise((resolve,reject)=>{

const doc = new PDFDocument({
 size:"A4",
 margin:50
});

let buffers=[];

doc.on("data",buffers.push.bind(buffers));

doc.on("end", async()=>{

try{

const pdfBuffer=Buffer.concat(buffers);

const result=await new Promise((res,rej)=>{
const uploadStream=
cloudinary.uploader.upload_stream(
{
 resource_type:"raw",
 folder:"parking-invoices",
 public_id:`invoice-${booking._id}`,
 format:"pdf"
},
(error,result)=>{
 if(error) rej(error);
 else res(result);
}
);

streamifier
.createReadStream(pdfBuffer)
.pipe(uploadStream);
});

resolve(result.secure_url);

}catch(e){
reject(e);
}
});


// HEADER
doc.rect(0,0,600,110)
.fill("#ffffff");

doc
.fillColor("#0f766e")
.fontSize(28)
.text("INVOICE",400,40);

doc
.fillColor("#111")
.fontSize(18)
.text("KIWI FOUNDATION",50,40);

doc
.fontSize(11)
.text("GSTIN: 05AAKCK1274H1ZK",50,65);

doc
.moveTo(50,100)
.lineTo(550,100)
.stroke();


// Invoice Box
doc.roundedRect(50,130,220,90,8)
.fill("#0ea5a4");

doc.fillColor("white")
.fontSize(15)
.text("Invoice To",70,145);

doc.fontSize(11)
.text(booking.userName || "Customer",70,170)
.text(`Vehicle: ${booking.vehicleNumber}`,70,188);

doc.fillColor("#111");

doc.text(
`Invoice No: ${booking.invoiceNumber}`,
360,
145
);

doc.text(
`Date: ${new Date().toLocaleDateString()}`,
360,
195
);


// table
let y=270;

doc.rect(50,y,500,30)
.fill("#0f766e");

doc.fillColor("white")
.text("Description",70,y+9)
.text("Price",300,y+9)
.text("Qty",390,y+9)
.text("Total",470,y+9);

y+=45;

const rows=[
["Parking Charges",booking.totalPrice,1,booking.totalPrice],
["Convenience Fee",booking.convenienceFee||0,1,booking.convenienceFee||0],
["Handling Fee",booking.handlingFee||0,1,booking.handlingFee||0]
];

rows.forEach(r=>{
doc.fillColor("#111")
.text(r[0],70,y)
.text(r[1],300,y)
.text(r[2],400,y)
.text(r[3],480,y)

doc.moveTo(50,y+22)
.lineTo(550,y+22)
.stroke();

y+=40;
});

y+=20;


// totals
doc.text("Subtotal:",390,y)
.text(`₹${booking.totalPrice}`,480,y)

y+=25

doc.font("Helvetica-Bold")
.text("Grand Total:",390,y)
.text(`₹${booking.totalPrice}`,480,y)


// payment info
y+=70

doc.fillColor("#0f766e")
.text("Payment Info",50,y)

y+=25

doc.fillColor("#111")
.text(`Method: ${booking.paymentMethod}`,50,y)
.text(`Status: Paid`,50,y+20)
.text(`Booking ID: ${booking._id}`,50,y+40)


// signature
doc.text(
"Authorized Signature",
390,
y+70
);

doc.moveTo(390,y+60)
.lineTo(520,y+60)
.stroke();


// footer
doc.rect(0,760,600,40)
.fill("#0f766e");

doc.fillColor("white")
.fontSize(10)
.text(
"parkyourvehicle1@gmail.com | Thank you for your business",
120,
775
);

doc.end();

});
}