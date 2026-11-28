import PDFDocument from 'pdfkit';
import { renderAgreement, fmtDateTime } from '../services/agreement.service.js';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 56;
const CONTENT = PAGE_W - MARGIN * 2;

const INK = '#1A1A1A';
const MUTED = '#666666';
const RULE = '#D9D9D9';
const ACCENT = '#B71C1C';

// Built-in PDF fonts only cover Latin-1. Map common punctuation and drop the rest
// (the proforma restricts the partner name to Latin letters for the same reason).
const latin = (s = '') =>
  String(s)
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/₹/g, 'Rs.')
    .replace(/[^\u0000-ÿ]/g, '?');

/** Renders the agreement to a PDF Buffer (nothing is stored; regenerated on demand). */
export const generateAgreementPdf = (agreement) =>
  new Promise((resolve, reject) => {
    const a = agreement.toObject ? agreement.toObject() : agreement;
    const r = renderAgreement(a);
    const ctx = r.context;

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN + 10, left: MARGIN, right: MARGIN },
      bufferPages: true,
      info: { Title: latin(r.title), Author: latin(ctx['company.legalName'] || 'Park Your Vehicle'), Subject: `Agreement ${a.number}` },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const ensureSpace = (h) => {
      if (doc.y + h > PAGE_H - MARGIN - 10) doc.addPage();
    };

    // ── Header ──
    doc.font('Helvetica-Bold').fontSize(9).fillColor(ACCENT).text(latin(ctx['company.brandName'] || '').toUpperCase(), { characterSpacing: 1.5 });
    doc.moveDown(0.2);
    doc.font('Helvetica-Bold').fontSize(18).fillColor(INK).text(latin(r.title));
    doc.moveDown(0.2);
    doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(
      latin(`Agreement No. ${a.number}    |    Date: ${ctx['agreement.date']}    |    Version ${a.version}`)
    );
    doc.moveDown(0.6);
    doc.moveTo(MARGIN, doc.y).lineTo(PAGE_W - MARGIN, doc.y).strokeColor(RULE).lineWidth(1).stroke();
    doc.moveDown(0.8);

    // ── Key terms table ──
    const rows = [
      ['Company', `${ctx['company.legalName']}${ctx['company.gstin'] ? ` (GSTIN ${ctx['company.gstin']})` : ''}`],
      ['Partner (as per Aadhaar)', `${ctx['seller.aadhaarName'] || '________'}${ctx['seller.aadhaarMasked'] ? `  -  Aadhaar ${ctx['seller.aadhaarMasked']}` : ''}`],
      ['Parking space', `${ctx['space.title']}${ctx['space.parkingId'] ? ` (${ctx['space.parkingId']})` : ''}`],
      ['Term', `${ctx['agreement.termMonths']} months from the date of acceptance`],
      ['Notice period', `${ctx['agreement.noticeDays']} days`],
    ];
    const labelW = 130;
    rows.forEach(([k, v]) => {
      const y = doc.y;
      doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text(latin(k), MARGIN, y, { width: labelW });
      const afterLabel = doc.y;
      doc.font('Helvetica').fontSize(10).fillColor(INK).text(latin(v), MARGIN + labelW, y, { width: CONTENT - labelW });
      doc.y = Math.max(afterLabel, doc.y) + 4;
    });
    doc.x = MARGIN;
    doc.moveDown(0.6);
    doc.moveTo(MARGIN, doc.y).lineTo(PAGE_W - MARGIN, doc.y).strokeColor(RULE).stroke();
    doc.moveDown(0.9);

    // ── Clauses ──
    r.clauses.forEach((c, i) => {
      ensureSpace(60);
      doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(latin(`${i + 1}. ${c.heading}`), MARGIN, doc.y, { width: CONTENT });
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(10).fillColor('#333333').text(latin(c.body), { width: CONTENT, align: 'justify', lineGap: 2 });
      doc.moveDown(0.8);
    });

    // ── Signatures ──
    ensureSpace(170);
    doc.moveDown(0.5);
    doc.moveTo(MARGIN, doc.y).lineTo(PAGE_W - MARGIN, doc.y).strokeColor(RULE).stroke();
    doc.moveDown(0.8);
    const top = doc.y;
    const colW = CONTENT / 2 - 12;

    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(latin(`For ${ctx['company.legalName']}`), MARGIN, top, { width: colW });
    doc.font('Helvetica').fontSize(9).fillColor(MUTED);
    doc.text('\n\n______________________________', MARGIN, doc.y, { width: colW });
    doc.text(latin(ctx['company.signatoryName'] || 'Name: ____________________'), { width: colW });
    doc.text(latin(a.company?.signatoryTitle || 'Authorised Signatory'), { width: colW });
    const leftEnd = doc.y;

    const x2 = MARGIN + colW + 24;
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text('Partner', x2, top, { width: colW });
    if (a.status === 'accepted' || a.status === 'notice_given' || a.status === 'terminated') {
      doc.font('Helvetica').fontSize(9).fillColor(INK);
      doc.text(latin(`\nElectronically accepted by ${a.acceptance?.signatureName || ctx['seller.aadhaarName']}`), x2, doc.y, { width: colW });
      doc.fillColor(MUTED).text(latin(`on ${fmtDateTime(a.acceptance?.at)}`), { width: colW });
    } else {
      doc.font('Helvetica').fontSize(9).fillColor(MUTED);
      doc.text('\n\n______________________________', x2, doc.y, { width: colW });
      doc.text(latin(`${ctx['seller.aadhaarName'] || 'Name as per Aadhaar'}`), { width: colW });
    }
    doc.y = Math.max(leftEnd, doc.y);
    doc.x = MARGIN;

    // ── e-acceptance record ──
    if (a.acceptance?.at) {
      doc.moveDown(1.2);
      ensureSpace(90);
      const boxY = doc.y;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(INK).text('ELECTRONIC ACCEPTANCE RECORD', MARGIN + 10, boxY + 8, { width: CONTENT - 20 });
      doc.font('Helvetica').fontSize(8).fillColor(MUTED);
      doc.text(latin(`Accepted by: ${a.acceptance.signatureName}   |   Time: ${fmtDateTime(a.acceptance.at)}   |   IP: ${a.acceptance.ip || 'n/a'}`), MARGIN + 10, doc.y + 2, { width: CONTENT - 20 });
      doc.text(`Document fingerprint (SHA-256): ${a.acceptance.hash || ''}`, MARGIN + 10, doc.y + 2, { width: CONTENT - 20 });
      const boxH = doc.y + 8 - boxY;
      doc.roundedRect(MARGIN, boxY, CONTENT, boxH, 4).strokeColor(RULE).stroke();
      doc.y = boxY + boxH;
      doc.x = MARGIN;
    }

    // ── Footer on every page ──
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0; // allow drawing inside the bottom margin without a page break
      doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(
        latin(`${ctx['company.legalName']}  |  Agreement ${a.number}  |  Page ${i + 1} of ${range.count}`),
        MARGIN,
        PAGE_H - 36,
        { width: CONTENT, align: 'center', lineBreak: false }
      );
      doc.page.margins.bottom = bottom;
    }

    doc.end();
  });
