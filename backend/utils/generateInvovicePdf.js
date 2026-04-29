// import PDFDocument from "pdfkit";
// import streamifier from "streamifier";
// import cloudinary from "../config/cloudinary.js";

// export const generateInvoicePdf = async (booking)=>{

// return new Promise((resolve,reject)=>{

// const doc = new PDFDocument({
//  size:"A4",
//  margin:50
// });

// let buffers=[];

// doc.on("data",buffers.push.bind(buffers));

// doc.on("end", async()=>{

// try{

// const pdfBuffer=Buffer.concat(buffers);

// const result=await new Promise((res,rej)=>{
// const uploadStream=
// cloudinary.uploader.upload_stream(
// {
//  resource_type:"raw",
//  folder:"parking-invoices",
//  public_id:`invoice-${booking._id}`,
//  format:"pdf"
// },
// (error,result)=>{
//  if(error) rej(error);
//  else res(result);
// }
// );

// streamifier
// .createReadStream(pdfBuffer)
// .pipe(uploadStream);
// });

// resolve(result.secure_url);

// }catch(e){
// reject(e);
// }
// });


// // HEADER
// doc.rect(0,0,600,110)
// .fill("#ffffff");

// doc
// .fillColor("#0f766e")
// .fontSize(28)
// .text("INVOICE",400,40);

// doc
// .fillColor("#111")
// .fontSize(18)
// .text("KIWI FOUNDATION",50,40);

// doc
// .fontSize(11)
// .text("GSTIN: 05AAKCK1274H1ZK",50,65);

// doc
// .moveTo(50,100)
// .lineTo(550,100)
// .stroke();


// // Invoice Box
// doc.roundedRect(50,130,220,90,8)
// .fill("#0ea5a4");

// doc.fillColor("white")
// .fontSize(15)
// .text("Invoice To",70,145);

// doc.fontSize(11)
// .text(booking.userName || "Customer",70,170)
// .text(`Vehicle: ${booking.vehicleNumber}`,70,188);

// doc.fillColor("#111");

// doc.text(
// `Invoice No: ${booking.invoiceNumber}`,
// 360,
// 145
// );

// doc.text(
// `Date: ${new Date().toLocaleDateString()}`,
// 360,
// 195
// );


// // table
// let y=270;

// doc.rect(50,y,500,30)
// .fill("#0f766e");

// doc.fillColor("white")
// .text("Description",70,y+9)
// .text("Price",300,y+9)
// .text("Qty",390,y+9)
// .text("Total",470,y+9);

// y+=45;

// const rows=[
// ["Parking Charges",booking.totalPrice,1,booking.totalPrice],
// ["Convenience Fee",booking.convenienceFee||0,1,booking.convenienceFee||0],
// ["Handling Fee",booking.handlingFee||0,1,booking.handlingFee||0]
// ];

// rows.forEach(r=>{
// doc.fillColor("#111")
// .text(r[0],70,y)
// .text(r[1],300,y)
// .text(r[2],400,y)
// .text(r[3],480,y)

// doc.moveTo(50,y+22)
// .lineTo(550,y+22)
// .stroke();

// y+=40;
// });

// y+=20;


// // totals
// doc.text("Subtotal:",390,y)
// .text(`₹${booking.totalPrice}`,480,y)

// y+=25

// doc.font("Helvetica-Bold")
// .text("Grand Total:",390,y)
// .text(`₹${booking.totalPrice}`,480,y)


// // payment info
// y+=70

// doc.fillColor("#0f766e")
// .text("Payment Info",50,y)

// y+=25

// doc.fillColor("#111")
// .text(`Method: ${booking.paymentMethod}`,50,y)
// .text(`Status: Paid`,50,y+20)
// .text(`Booking ID: ${booking._id}`,50,y+40)


// // signature
// doc.text(
// "Authorized Signature",
// 390,
// y+70
// );

// doc.moveTo(390,y+60)
// .lineTo(520,y+60)
// .stroke();


// // footer
// doc.rect(0,760,600,40)
// .fill("#0f766e");

// doc.fillColor("white")
// .fontSize(10)
// .text(
// "parkyourvehicle1@gmail.com | Thank you for your business",
// 120,
// 775
// );

// doc.end();

// });
// }

import PDFDocument from "pdfkit";
import streamifier from "streamifier";
import cloudinary from "../config/cloudinary.js";

// ─── Brand colours (matching Kiwi Foundation invoice) ───────────────────────
const RED   = "#CC0000";   // header / accent red
const BLACK = "#1A1A1A";   // near-black for dark band
const WHITE = "#FFFFFF";
const LIGHT = "#F5F5F5";   // alternating row tint

// ─── Page geometry ───────────────────────────────────────────────────────────
const PAGE_W  = 595.28;   // A4 width  in points
const PAGE_H  = 841.89;   // A4 height in points
const MARGIN  = 50;
const CONTENT = PAGE_W - MARGIN * 2;   // 495.28

export const generateInvoicePdf = async (booking) => {
  return new Promise((resolve, reject) => {

    const doc = new PDFDocument({ size: "A4", margin: 0, autoFirstPage: true });

    const buffers = [];
    doc.on("data",  (c) => buffers.push(c));
    doc.on("end",   async () => {
      try {
        const pdfBuffer = Buffer.concat(buffers);
        const result = await new Promise((res, rej) => {
          const uploadStream = cloudinary.uploader.upload_stream(
            {
              resource_type : "raw",
              folder        : "parking-invoices",
              public_id     : `invoice-${booking._id}`,
              format        : "pdf",
            },
            (error, result) => (error ? rej(error) : res(result))
          );
          streamifier.createReadStream(pdfBuffer).pipe(uploadStream);
        });
        resolve(result.secure_url);
      } catch (e) {
        reject(e);
      }
    });

    // ── helpers ──────────────────────────────────────────────────────────────
    const fmt = (n) => `₹${Number(n || 0).toFixed(2)}`;

    // ════════════════════════════════════════════════════════════════════════
    //  1.  TOP-RIGHT TITLE  ("Invoice XXXXXXX / Tax invoice")
    // ════════════════════════════════════════════════════════════════════════
    doc
      .font("Helvetica-Bold")
      .fontSize(22)
      .fillColor(BLACK)
      .text(`Invoice ${booking.invoiceNumber}`, MARGIN, 42, {
        align : "right",
        width : CONTENT,
      });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#555555")
      .text("Tax invoice", MARGIN, 68, { align: "right", width: CONTENT });

    // ── organisation name (top-left, bold large) ─────────────────────────
    doc
      .font("Helvetica-Bold")
      .fontSize(20)
      .fillColor(RED)
      .text("KIWI", MARGIN, 42);

    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(BLACK)
      .text("FOUNDATION", MARGIN, 65);

    // ── thin red rule under logo area ─────────────────────────────────────
    doc
      .moveTo(MARGIN, 100)
      .lineTo(PAGE_W - MARGIN, 100)
      .lineWidth(1)
      .strokeColor(RED)
      .stroke();

    // ════════════════════════════════════════════════════════════════════════
    //  2.  BILL TO  +  ISSUE / DUE / REFERENCE block
    // ════════════════════════════════════════════════════════════════════════
    const billY = 120;
    const issueDate = new Date().toLocaleDateString("en-AU");
    const dueDate   = new Date(
      Date.now() + 15 * 24 * 60 * 60 * 1000
    ).toLocaleDateString("en-AU");

    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(BLACK)
      .text("BILL TO", MARGIN, billY);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(BLACK)
      .text(booking.userName || "Customer",      MARGIN, billY + 16)
      .text(`Vehicle: ${booking.vehicleNumber}`, MARGIN, billY + 30)
      .text("India",                             MARGIN, billY + 44);

    // right column labels + bold values
    const labelX = PAGE_W - MARGIN - 200;
    const valueX = PAGE_W - MARGIN - 80;
    const rowGap  = 18;

    [
      ["Issue date:",  issueDate],
      ["Due date:",    dueDate],
      ["Reference:",   booking.invoiceNumber],
    ].forEach(([label, value], i) => {
      const ry = billY + i * rowGap;
      doc.font("Helvetica").fontSize(10).fillColor("#555555").text(label, labelX, ry);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(BLACK).text(value, valueX, ry, { align: "right", width: 80 });
    });

    // ════════════════════════════════════════════════════════════════════════
    //  3.  COLOURED SUMMARY BAND  (red | red | red | black)
    // ════════════════════════════════════════════════════════════════════════
    const bandY = billY + 80;
    const bandH = 52;
    const cols  = [MARGIN, MARGIN + 124, MARGIN + 248, MARGIN + 372];
    const widths = [124, 124, 124, CONTENT - 372];

    // first 3 cells → red,  last cell → black
    const bgColors = [RED, RED, RED, BLACK];
    bgColors.forEach((color, i) => {
      doc.rect(cols[i], bandY, widths[i], bandH).fill(color);
    });

    // band labels (small, white)
    const bandLabels = ["Invoice No.", "Issue date", "Due date", "Total due (AUD)"];
    const bandValues = [booking.invoiceNumber, issueDate, dueDate, fmt(booking.totalPrice)];

    bandLabels.forEach((lbl, i) => {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(WHITE)
        .text(lbl, cols[i] + 10, bandY + 10, { width: widths[i] - 10 });
      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor(WHITE)
        .text(bandValues[i], cols[i] + 10, bandY + 24, { width: widths[i] - 10 });
    });

    // ════════════════════════════════════════════════════════════════════════
    //  4.  LINE-ITEM TABLE
    // ════════════════════════════════════════════════════════════════════════
    const tblY    = bandY + bandH + 24;
    const colDesc = MARGIN;
    const colQty  = MARGIN + 280;
    const colUnit = MARGIN + 340;
    const colAmt  = MARGIN + 420;

    // table header row (text only, no background)
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(BLACK)
      .text("Description",      colDesc, tblY)
      .text("Quantity",         colQty,  tblY, { width: 60, align: "center" })
      .text("Unit price (₹)",   colUnit, tblY, { width: 80, align: "right"  })
      .text("Amount (₹)",       colAmt,  tblY, { width: 75, align: "right"  });

    // thin rule under header
    doc
      .moveTo(MARGIN, tblY + 16)
      .lineTo(PAGE_W - MARGIN, tblY + 16)
      .lineWidth(0.5)
      .strokeColor("#CCCCCC")
      .stroke();

    // data rows
    const parkingPrice    = Number(booking.totalPrice)      || 0;
    const convenienceFee  = Number(booking.convenienceFee)  || 0;
    const handlingFee     = Number(booking.handlingFee)     || 0;

    const rows = [
      ["Parking Charges",   parkingPrice,   1, parkingPrice  ],
      ["Convenience Fee",   convenienceFee, 1, convenienceFee],
      ["Handling Fee",      handlingFee,    1, handlingFee   ],
    ];

    let rowY = tblY + 26;
    rows.forEach(([desc, unitPrice, qty, amount], idx) => {
      // alternating tint
      if (idx % 2 === 0) {
        doc.rect(MARGIN, rowY - 4, CONTENT, 22).fill(LIGHT);
      }

      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(BLACK)
        .text(desc,              colDesc, rowY)
        .text(String(qty),       colQty,  rowY, { width: 60, align: "center" })
        .text(unitPrice.toFixed(2), colUnit, rowY, { width: 80, align: "right" })
        .text(amount.toFixed(2), colAmt,  rowY, { width: 75, align: "right"  });

      // row separator
      doc
        .moveTo(MARGIN, rowY + 18)
        .lineTo(PAGE_W - MARGIN, rowY + 18)
        .lineWidth(0.5)
        .strokeColor("#CCCCCC")
        .stroke();

      rowY += 32;
    });

    // ════════════════════════════════════════════════════════════════════════
    //  5.  TOTALS BLOCK
    // ════════════════════════════════════════════════════════════════════════
    const subtotal   = parkingPrice + convenienceFee + handlingFee;
    const gst        = subtotal * 0.1;   // 10 % GST – adjust as needed
    const grandTotal = subtotal + gst;

    const totY      = rowY + 14;
    const labelCol  = PAGE_W - MARGIN - 200;
    const amtCol    = PAGE_W - MARGIN - 80;

    const totals = [
      ["Subtotal:",             subtotal,   false],
      ["GST 10%:",              gst,        false],
      ["Total (AUD):",          grandTotal, true ],
    ];

    totals.forEach(([lbl, val, bold], i) => {
      const ty = totY + i * 22;
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(10)
        .fillColor(bold ? RED : BLACK)
        .text(lbl, labelCol, ty)
        .text(fmt(val), amtCol, ty, { align: "right", width: 80 });
    });

    // ════════════════════════════════════════════════════════════════════════
    //  6.  STAMP  (centred, below totals)
    // ════════════════════════════════════════════════════════════════════════
    const stampCX = MARGIN + 110;          // left-centre of the page
    const stampCY = totY + totals.length * 22 + 70;
    const outerR  = 60;
    const innerR  = 52;

    // outer circle
    doc
      .circle(stampCX, stampCY, outerR)
      .lineWidth(2.5)
      .strokeColor(RED)
      .stroke();

    // inner circle
    doc
      .circle(stampCX, stampCY, innerR)
      .lineWidth(1)
      .strokeColor(RED)
      .stroke();

    // top arc text: "KIWI FOUNDATION"
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(RED)
      .text("KIWI  FOUNDATION", stampCX - 44, stampCY - outerR + 8, { width: 88, align: "center" });

    // centre text
    doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(RED)
      .text("★", stampCX - 6, stampCY - 6, { width: 12, align: "center" });

    // bottom arc text: "MAKING A DIFFERENCE"
    doc
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .fillColor(RED)
      .text("MAKING  A  DIFFERENCE", stampCX - 46, stampCY + outerR - 20, { width: 92, align: "center" });

    // ════════════════════════════════════════════════════════════════════════
    //  7.  FOOTER BAR
    // ════════════════════════════════════════════════════════════════════════
    const footerY = PAGE_H - 80;

    // thin red separator
    doc
      .moveTo(MARGIN, footerY)
      .lineTo(PAGE_W - MARGIN, footerY)
      .lineWidth(1)
      .strokeColor(RED)
      .stroke();

    // three footer columns
    const footerItems = [
      "+61200000000",
      "www.kiwifoundation.org",
      "info@kiwifoundation.org",
    ];
    const colW = CONTENT / 3;

    footerItems.forEach((item, i) => {
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#333333")
        .text(item, MARGIN + i * colW, footerY + 12, { width: colW, align: "center" });
    });

    // address block
    doc
      .font("Helvetica")
      .fontSize(8.5)
      .fillColor("#555555")
      .text("Kiwi Foundation | 5 Martin Pl, Sydney NSW 2000, Australia", MARGIN, footerY + 36, {
        width : CONTENT,
        align : "center",
      });

    doc.end();
  });
};