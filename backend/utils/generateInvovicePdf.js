import PDFDocument from "pdfkit";
import streamifier from "streamifier";
import cloudinary from "../config/cloudinary.js";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

const SIGN_PATH = path.join(__dirname, "../assets/signed.png");

// ── Palette ───────────────────────────────────────────────────────────────────
const RED    = "#C62828";
const RED2   = "#B71C1C";
const RED3   = "#D32F2F";
const DARK   = "#1A1A1A";
const SLATE  = "#263238";
const TEXT   = "#555555";
const SUBTLE = "#777777";
const LIGHT  = "#F8F8F8";
const BORDER = "#E0E0E0";
const WHITE  = "#FFFFFF";

// ── Page geometry ─────────────────────────────────────────────────────────────
const PAGE_W  = 595.28;
const PAGE_H  = 841.89;
const MARGIN  = 48;
const CONTENT = PAGE_W - MARGIN * 2;   // 499.28

// ── Currency helper ───────────────────────────────────────────────────────────
// Helvetica built-in does NOT include the ₹ glyph – it renders as ' or a box.
// Use the ASCII-safe "Rs." prefix which always renders correctly.
const fmt = (n) => `Rs.${Number(n || 0).toFixed(2)}`;

export const generateInvoicePdf = async (booking) => {
  return new Promise((resolve, reject) => {

    const doc = new PDFDocument({ size: "A4", margin: 0 });
    const buffers = [];

    doc.on("data", (c) => buffers.push(c));
    doc.on("end",  async () => {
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
            (err, r) => (err ? rej(err) : res(r))
          );
          streamifier.createReadStream(pdfBuffer).pipe(uploadStream);
        });
        resolve(result.secure_url);
      } catch (e) { reject(e); }
    });

    // ── Derived values ────────────────────────────────────────────────────────
    const start   = new Date(booking.startTime);
    const end     = new Date(booking.sessionEndAt || booking.endTime);
    const duration = Math.max(1, (end - start) / (1000 * 60 * 60)).toFixed(1);

    const invoiceDate    = new Date().toLocaleDateString("en-IN");
    const parkingCharge  = Number(booking.basePrice        || booking.totalPrice || 0);
    const convenienceFee = Number(booking.convenienceFee   || 0);
    const handlingFee    = Number(booking.handlingFee      || 0);
    const lateFee        = Number(booking.lateFee          || 0);
    const discount       = Number(booking.discountAmount   || 0);
    const grandTotal     = Number(booking.totalPrice       || 0);

    // ══════════════════════════════════════════════════════════════════════════
    // 1.  HEADER
    // ══════════════════════════════════════════════════════════════════════════
    doc.rect(0, 0, PAGE_W, 90).fill("#FAFAFA");

    // brand left
    doc.font("Helvetica-Bold").fontSize(26).fillColor(RED)
       .text("PARKYOURVEHICLE", MARGIN, 28);
    doc.font("Helvetica").fontSize(10).fillColor(SUBTLE)
       .text("Parking Booking Invoice", MARGIN, 58);

    // invoice label + number right
    doc.font("Helvetica-Bold").fontSize(24).fillColor(DARK)
       .text("INVOICE", 0, 28, { align: "right", width: PAGE_W - MARGIN });
    doc.font("Helvetica").fontSize(10).fillColor(SUBTLE)
       .text(booking.invoiceNumber || "—", 0, 58,
             { align: "right", width: PAGE_W - MARGIN });

    // red divider
    doc.moveTo(MARGIN, 98).lineTo(PAGE_W - MARGIN, 98)
       .strokeColor(RED).lineWidth(1.5).stroke();

    // ══════════════════════════════════════════════════════════════════════════
    // 2.  CUSTOMER DETAILS  +  META TABLE
    // ══════════════════════════════════════════════════════════════════════════
    const topY = 120;

    // left – customer
    doc.font("Helvetica-Bold").fontSize(9).fillColor(SUBTLE)
       .text("CUSTOMER DETAILS", MARGIN, topY);

    doc.font("Helvetica-Bold").fontSize(13).fillColor(DARK)
       .text(
         booking.customerName || booking.user?.name || "Customer",
         MARGIN, topY + 16
       );

    [
      `Vehicle Number : ${booking.vehicleNumber || "—"}`,
      `Vehicle Type   : ${booking.vehicleType   || "—"}`,
      `Duration       : ${duration} Hours`,
    ].forEach((line, i) => {
      doc.font("Helvetica").fontSize(10).fillColor(TEXT)
         .text(line, MARGIN, topY + 38 + i * 18);
    });

    // right – meta grid
    const metaLabelX = 332;
    const metaValueX = 462;
    const metaValueW = PAGE_W - MARGIN - metaValueX;

    [
      ["Invoice Date", invoiceDate],
      ["Payment",      booking.paymentMethod || "Online"],
      ["Booking",      booking.status        || "Accepted"],
      ["Status",       booking.paymentStatus || "Paid"],
    ].forEach(([label, val], i) => {
      const ry = topY + i * 22;
      doc.font("Helvetica").fontSize(10).fillColor(SUBTLE)
         .text(`${label}:`, metaLabelX, ry);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(DARK)
         .text(val, metaValueX, ry, { width: metaValueW, align: "right" });
    });

    // ══════════════════════════════════════════════════════════════════════════
    // 3.  SUMMARY BAND
    // ══════════════════════════════════════════════════════════════════════════
    const bandY = topY + 116;
    const bandH = 54;
    const colW  = CONTENT / 4;

    [RED2, RED, RED3, SLATE].forEach((color, i) => {
      doc.rect(MARGIN + i * colW, bandY, colW, bandH).fill(color);
    });

    [
      ["Invoice",     booking.invoiceNumber || "—"],
      ["Vehicle",     booking.vehicleNumber || "—"],
      ["Duration",    `${duration} Hrs`],
      ["Total Paid",  fmt(grandTotal)],
    ].forEach(([label, value], i) => {
      const cx = MARGIN + i * colW + 12;
      doc.font("Helvetica").fontSize(8).fillColor(WHITE)
         .text(label, cx, bandY + 10, { width: colW - 16 });
      doc.font("Helvetica-Bold").fontSize(13).fillColor(WHITE)
         .text(value, cx, bandY + 26, { width: colW - 20 });
    });

    // ══════════════════════════════════════════════════════════════════════════
    // 4.  BOOKING DETAILS BOX
    // ══════════════════════════════════════════════════════════════════════════
    const boxY = bandY + bandH + 22;
    const boxH = 80;

    doc.roundedRect(MARGIN, boxY, CONTENT, boxH, 6)
       .strokeColor(BORDER).lineWidth(1).stroke();

    doc.font("Helvetica-Bold").fontSize(10).fillColor(DARK)
       .text("BOOKING DETAILS", MARGIN + 14, boxY + 13);

    doc.font("Helvetica").fontSize(10).fillColor(TEXT)
       .text(
         `Parking  :  ${booking.parkingSpace?.title || "Parking Space"}`,
         MARGIN + 14, boxY + 33
       );

    doc.font("Helvetica").fontSize(10).fillColor(TEXT)
       .text(`Check In  :  ${start.toLocaleString("en-IN")}`,
             MARGIN + 14, boxY + 56);
    doc.text(`Check Out :  ${end.toLocaleString("en-IN")}`,
             PAGE_W / 2 + 10, boxY + 56);

    // ══════════════════════════════════════════════════════════════════════════
    // 5.  CHARGES TABLE
    // ══════════════════════════════════════════════════════════════════════════
    const tblY  = boxY + boxH + 22;
    const descX = MARGIN + 10;
    const amtX  = PAGE_W - MARGIN - 80;   // right edge anchor for amounts

    // header row
    doc.font("Helvetica-Bold").fontSize(10).fillColor(DARK)
       .text("Description", descX, tblY)
       .text("Amount", amtX, tblY, { width: 80, align: "right" });

    doc.moveTo(MARGIN, tblY + 18).lineTo(PAGE_W - MARGIN, tblY + 18)
       .strokeColor(BORDER).lineWidth(0.8).stroke();

    // data rows
    const rows = [
      ["Parking Charges",  parkingCharge],
      ["Convenience Fee",  convenienceFee],
      ["Handling Fee",     handlingFee],
      ...(lateFee  > 0 ? [["Late Fee",         lateFee]]   : []),
      ...(discount > 0 ? [["Discount Applied", -discount]] : []),
    ];

    let rowY = tblY + 30;
    rows.forEach(([label, amount], i) => {
      if (i % 2 === 0) {
        doc.rect(MARGIN, rowY - 6, CONTENT, 28).fill(LIGHT);
      }
      doc.font("Helvetica").fontSize(10.5).fillColor(DARK)
         .text(label, descX, rowY);
      doc.font("Helvetica").fontSize(10.5).fillColor(DARK)
         .text(fmt(amount), amtX, rowY, { width: 80, align: "right" });

      doc.moveTo(MARGIN, rowY + 22).lineTo(PAGE_W - MARGIN, rowY + 22)
         .strokeColor(BORDER).lineWidth(0.5).stroke();

      rowY += 36;
    });

    // ══════════════════════════════════════════════════════════════════════════
    // 6.  TOTAL PAID
    // ══════════════════════════════════════════════════════════════════════════
    const totalY = rowY + 18;

    doc.moveTo(PAGE_W / 2, totalY - 6).lineTo(PAGE_W - MARGIN, totalY - 6)
       .strokeColor(BORDER).lineWidth(0.8).stroke();

    doc.font("Helvetica-Bold").fontSize(12).fillColor(RED)
       .text("TOTAL PAID", PAGE_W / 2 + 10, totalY + 6);
    doc.font("Helvetica-Bold").fontSize(13).fillColor(RED)
       .text(fmt(grandTotal), amtX, totalY + 6, { width: 80, align: "right" });

    // ══════════════════════════════════════════════════════════════════════════
    // 7.  PAID BADGE  (left)  +  SIGNATURE BLOCK  (right)
    //     Both sit on the same horizontal band so they never overlap.
    // ══════════════════════════════════════════════════════════════════════════
    const actionY = totalY + 48;

    // — badge —
    doc.roundedRect(MARGIN, actionY, 176, 34, 8).fill("#FBE9E7");
    doc.font("Helvetica-Bold").fontSize(11).fillColor(RED)
       .text(`PAID  •  ${booking.paymentMethod || "Online"}`,
             MARGIN + 14, actionY + 11);

    // — signature block: fixed to right side —
    const sigW      = 155;
    const sigBlockX = PAGE_W - MARGIN - sigW;
    const sigImgY   = actionY - 22;

    doc.image(SIGN_PATH, sigBlockX, sigImgY, { width: sigW });

    const lineY = sigImgY + sigW * 0.44;   // ≈ natural image-height proportion
    doc.moveTo(sigBlockX - 4, lineY)
       .lineTo(sigBlockX + sigW + 4, lineY)
       .strokeColor("#BBBBBB").lineWidth(0.8).stroke();

    doc.font("Helvetica").fontSize(8.5).fillColor(SUBTLE)
       .text("Authorized Signatory", sigBlockX, lineY + 5,
             { width: sigW, align: "center" });
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(DARK)
       .text("KIWI FOUNDATION", sigBlockX, lineY + 18,
             { width: sigW, align: "center" });

    // ══════════════════════════════════════════════════════════════════════════
    // 8.  DISCLAIMER NOTE
    // ══════════════════════════════════════════════════════════════════════════
    const noteY = actionY + 50;
    doc.font("Helvetica").fontSize(8.5).fillColor("#AAAAAA")
       .text(
         "Thank you for using ParkYourVehicle. This is a computer-generated invoice and does not require a physical signature.",
         MARGIN, noteY, { width: CONTENT, align: "center" }
       );

    // ══════════════════════════════════════════════════════════════════════════
    // 9.  FOOTER
    // ══════════════════════════════════════════════════════════════════════════
    const footerY = PAGE_H - 58;

    doc.moveTo(MARGIN, footerY).lineTo(PAGE_W - MARGIN, footerY)
       .strokeColor(RED).lineWidth(1).stroke();

    // const fColW = CONTENT / 3;
    // ["+91 00000 00000", "www.parkfinder.com", "support@parkfinder.com"]
    //   .forEach((v, i) => {
    //     doc.font("Helvetica").fontSize(9).fillColor(TEXT)
    //        .text(v, MARGIN + i * fColW, footerY + 12,
    //              { width: fColW, align: "center" });
    //   });

    // doc.font("Helvetica").fontSize(8).fillColor("#AAAAAA")
    //    .text(
    //      "ParkFinder  •  Secure Parking Solutions  •  India",
    //      MARGIN, footerY + 34, { width: CONTENT, align: "center" }
    //    );

    doc.end();
  });
};