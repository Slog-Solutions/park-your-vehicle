import PDFDocument from "pdfkit";

// Professional Palette — preserved exactly
const PRIMARY = "#312E81"; // Indigo-900
const SECONDARY = "#4338CA"; // Indigo-700
const DARK = "#0F172A"; // Slate-900
const TEXT_MUTED = "#64748B"; // Slate-500
const BORDER_COLOR = "#E2E8F0"; // Slate-200
const BG_LIGHT = "#F8FAFC"; // Slate-50
const BG_ALT = "#F1F5F9"; // Slate-100

const formatDateTime = (dateVal) => {
  if (!dateVal) return "Not available";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "Not available";
    return d.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      hour12: true,
    });
  } catch {
    return "Not available";
  }
};

/**
 * Generates a comprehensive, professional Ticket Report PDF Buffer
 * @param {Object} ticket - Ticket document
 * @param {Object} reporter - Reporter user details
 * @param {Array} messages - Chronological messages
 * @returns {Promise<Buffer>}
 */
export const generateTicketReportPdf = async (ticket, reporter = {}, messages = []) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        margins: { top: 40, bottom: 44, left: 40, right: 40 },
        bufferPages: true,
      });

      const buffers = [];
      doc.on("data", (chunk) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", (err) => reject(err));

      const PAGE_WIDTH = doc.page.width; // 595.28 pt
      const MARGIN = 40;
      const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 515.28 pt
      const BOTTOM_LIMIT = doc.page.height - 44; // Safe bottom limit above footer (797.89 pt)

      const ticketIdText = ticket.ticketNumber || `TKT-${ticket._id}`;

      // Running header for subsequent pages (Page 2+)
      const drawRunningHeader = () => {
        doc.rect(0, 0, PAGE_WIDTH, 32).fill(PRIMARY);
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#FFFFFF")
          .text("PARK YOUR VEHICLE  |  Incident & Resolution Report", MARGIN, 11, { lineBreak: false });

        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor("#C7D2FE")
          .text(`Ticket ID: ${ticketIdText}`, PAGE_WIDTH - MARGIN - 240, 11, {
            width: 240,
            align: "right",
            lineBreak: false,
          });

        doc.y = 44;
      };

      // Clean pagination check preventing unnecessary page breaks
      const checkPageBreak = (neededHeight = 25) => {
        if (doc.y > 50 && doc.y + neededHeight > BOTTOM_LIMIT) {
          doc.addPage();
          drawRunningHeader();
        }
      };

      // ── 1. HEADER BANNER ───────────────────────────────────────────────────
      doc.rect(0, 0, PAGE_WIDTH, 66).fill(PRIMARY);

      // Organization brand & Title
      doc
        .font("Helvetica-Bold")
        .fontSize(17)
        .fillColor("#FFFFFF")
        .text("PARK YOUR VEHICLE", MARGIN, 16, { lineBreak: false });

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#C7D2FE")
        .text("Customer Support Incident & Ticket Resolution Report", MARGIN, 40, { lineBreak: false });

      // Report Generation Date & Ticket ID on right side with dedicated width
      doc
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .fillColor("#FFFFFF")
        .text(ticketIdText, PAGE_WIDTH - MARGIN - 250, 18, {
          width: 250,
          align: "right",
          lineBreak: false,
        });

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#C7D2FE")
        .text(
          `Generated: ${formatDateTime(new Date())}`,
          PAGE_WIDTH - MARGIN - 250,
          36,
          { width: 250, align: "right", lineBreak: false }
        );

      doc.y = 76;

      // ── Helper to draw section title ───────────────────────────────────────
      const drawSectionTitle = (title) => {
        checkPageBreak(26);
        const y = doc.y + 3;
        doc.rect(MARGIN, y, 3.5, 12).fill(SECONDARY);
        doc
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .fillColor(DARK)
          .text(title, MARGIN + 8, y + 1, { lineBreak: false });
        doc.y = y + 17;
      };

      // ── 2. TICKET OVERVIEW & METRICS GRID ──────────────────────────────────
      drawSectionTitle("Ticket Summary");

      const summaryY = doc.y;
      const boxH = 64;
      doc.rect(MARGIN, summaryY, CONTENT_WIDTH, boxH).fillAndStroke(BG_LIGHT, BORDER_COLOR);

      // Row 1: Dedicated space for Ticket ID (210pt) to guarantee zero text wrapping or collisions
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("TICKET ID", MARGIN + 10, summaryY + 7, { lineBreak: false });

      doc
        .font("Helvetica-Bold")
        .fontSize(ticketIdText.length > 22 ? 9 : 10)
        .fillColor(SECONDARY)
        .text(ticketIdText, MARGIN + 10, summaryY + 18, {
          width: 210,
          lineBreak: false,
          ellipsis: true,
        });

      // Status
      const statusColors = {
        open: "#2563EB",
        pending: "#D97706",
        resolved: "#059669",
        closed: "#475569",
      };
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("STATUS", MARGIN + 230, summaryY + 7, { lineBreak: false });

      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(statusColors[ticket.status] || DARK)
        .text((ticket.status || "open").toUpperCase(), MARGIN + 230, summaryY + 18, {
          width: 85,
          lineBreak: false,
        });

      // Priority
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("PRIORITY", MARGIN + 325, summaryY + 7, { lineBreak: false });

      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(DARK)
        .text((ticket.priority || "medium").toUpperCase(), MARGIN + 325, summaryY + 18, {
          width: 85,
          lineBreak: false,
        });

      // Category
      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("CATEGORY", MARGIN + 420, summaryY + 7, { lineBreak: false });

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(DARK)
        .text(
          (ticket.category || "general").replace(/_/g, " ").toUpperCase(),
          MARGIN + 420,
          summaryY + 18,
          { width: 85, lineBreak: false, ellipsis: true }
        );

      // Horizontal Divider separating Row 1 from Row 2
      doc
        .moveTo(MARGIN, summaryY + 33)
        .lineTo(MARGIN + CONTENT_WIDTH, summaryY + 33)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();

      // Row 2: Secondary Metadata
      const drawSummaryMetricRow2 = (x, label, val, w) => {
        doc
          .font("Helvetica")
          .fontSize(7)
          .fillColor(TEXT_MUTED)
          .text(label, x, summaryY + 38, { lineBreak: false });
        doc
          .font("Helvetica-Bold")
          .fontSize(8)
          .fillColor(DARK)
          .text(val, x, summaryY + 48, { width: w, lineBreak: false, ellipsis: true });
      };

      drawSummaryMetricRow2(MARGIN + 10, "REPORTER ROLE", (ticket.userRole || "Buyer").toUpperCase(), 110);
      drawSummaryMetricRow2(MARGIN + 130, "CREATED DATE", formatDateTime(ticket.createdAt), 120);
      drawSummaryMetricRow2(MARGIN + 260, "FIRST RESPONSE", formatDateTime(ticket.firstResponseAt), 120);
      drawSummaryMetricRow2(MARGIN + 390, "RESOLVED / CLOSED", formatDateTime(ticket.resolvedAt || ticket.closedAt), 115);

      doc.y = summaryY + boxH + 6;

      // ── 3. ISSUE SUBJECT & DESCRIPTION ─────────────────────────────────────
      drawSectionTitle("Issue Details");

      const subjText = ticket.subject || "No subject provided";
      const descText =
        ticket.metadata?.description ||
        ticket.metadata?.details ||
        (messages.find((m) => m.senderRole === "buyer" || m.senderRole === "seller")?.message !== subjText
          ? messages.find((m) => m.senderRole === "buyer" || m.senderRole === "seller")?.message
          : null);

      doc.font("Helvetica").fontSize(8.5);
      const subjH = doc.heightOfString(subjText, { width: CONTENT_WIDTH - 72, lineGap: 1.5 });
      const descH = descText ? doc.heightOfString(descText, { width: CONTENT_WIDTH - 20, lineGap: 1.5 }) + 14 : 0;
      const issueBoxH = Math.max(30, 16 + subjH + (descH ? descH + 2 : 0));

      checkPageBreak(issueBoxH + 4);
      const currentIssueY = doc.y;
      doc.rect(MARGIN, currentIssueY, CONTENT_WIDTH, issueBoxH).fillAndStroke(BG_LIGHT, BORDER_COLOR);

      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor(DARK)
        .text("Subject:", MARGIN + 10, currentIssueY + 7, { width: 50, lineBreak: false });

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#1E293B")
        .text(subjText, MARGIN + 62, currentIssueY + 7, { width: CONTENT_WIDTH - 72, lineGap: 1.5 });

      if (descText) {
        const descTopY = currentIssueY + 10 + subjH + 4;
        doc
          .moveTo(MARGIN + 10, descTopY - 2)
          .lineTo(MARGIN + CONTENT_WIDTH - 10, descTopY - 2)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.5)
          .stroke();

        doc
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .fillColor(TEXT_MUTED)
          .text("DETAILS / DESCRIPTION:", MARGIN + 10, descTopY, { lineBreak: false });

        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#334155")
          .text(descText, MARGIN + 10, descTopY + 10, { width: CONTENT_WIDTH - 20, lineGap: 1.5 });
      }

      doc.y = currentIssueY + issueBoxH + 6;

      // ── 4. REPORTER & ASSIGNMENT DETAILS (2 Columns) ────────────────────────
      drawSectionTitle("Parties Involved");

      const colGap = 12;
      const halfW = (CONTENT_WIDTH - colGap) / 2;
      const partyH = 76;

      checkPageBreak(partyH + 4);
      const partyY = doc.y;

      // Left Box: Reporter Information
      doc.rect(MARGIN, partyY, halfW, partyH).fillAndStroke(BG_LIGHT, BORDER_COLOR);
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(SECONDARY)
        .text("REPORTER INFORMATION", MARGIN + 10, partyY + 7, { lineBreak: false });

      doc
        .moveTo(MARGIN, partyY + 18)
        .lineTo(MARGIN + halfW, partyY + 18)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();

      const printPartyRow = (boxX, label, val, rowIdx) => {
        const ry = partyY + 22 + rowIdx * 12.5;
        doc
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .fillColor(TEXT_MUTED)
          .text(label, boxX + 10, ry, { width: 48, lineBreak: false });
        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor(DARK)
          .text(val || "Not available", boxX + 60, ry, { width: halfW - 70, lineBreak: false, ellipsis: true });
      };

      printPartyRow(MARGIN, "Name:", ticket.userName || reporter.name || "Customer", 0);
      printPartyRow(MARGIN, "Phone:", ticket.userPhone || reporter.phone || "Not available", 1);
      printPartyRow(MARGIN, "Email:", reporter.email || "Not available", 2);
      printPartyRow(MARGIN, "User ID:", ticket.userId ? String(ticket.userId) : "Not available", 3);

      // Right Box: Care Executive
      const rightX = MARGIN + halfW + colGap;
      doc.rect(rightX, partyY, halfW, partyH).fillAndStroke(BG_LIGHT, BORDER_COLOR);
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(SECONDARY)
        .text("ASSIGNED CARE EXECUTIVE", rightX + 10, partyY + 7, { lineBreak: false });

      doc
        .moveTo(rightX, partyY + 18)
        .lineTo(rightX + halfW, partyY + 18)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();

      const assignmentType =
        ticket.assignedAgent?.assignmentType === "claimed"
          ? "Claimed by Agent"
          : ticket.assignedAgent?.assignmentType === "admin_assigned"
            ? "Assigned by Admin"
            : ticket.assignedAgent?.agentName
              ? "Assigned"
              : "Not assigned";

      printPartyRow(rightX, "Agent:", ticket.assignedAgent?.agentName || "Unassigned", 0);
      printPartyRow(rightX, "Phone:", ticket.assignedAgent?.agentPhone || "Not available", 1);
      printPartyRow(rightX, "Type:", assignmentType, 2);
      printPartyRow(rightX, "Assigned:", formatDateTime(ticket.assignedAgent?.assignedAt), 3);

      doc.y = partyY + partyH + 6;

      // ── 5. LINKED BOOKING / PARKING METADATA (IF PRESENT) ───────────────────
      if (ticket.metadata && Object.keys(ticket.metadata).length > 0) {
        const meta = ticket.metadata;
        const hasContext =
          meta.bookingId ||
          meta.parkingSpaceId ||
          meta.sellerName ||
          meta.captainName ||
          meta.vehicleNumber ||
          meta.supportItemId;

        if (hasContext) {
          drawSectionTitle("Associated Booking & Operational Reference");
          const hasRow2 = Boolean(meta.parkingSpaceId || meta.vehicleNumber);
          const metaBoxH = hasRow2 ? 52 : 32;
          checkPageBreak(metaBoxH + 4);
          const metaY = doc.y;
          doc.rect(MARGIN, metaY, CONTENT_WIDTH, metaBoxH).fillAndStroke(BG_LIGHT, BORDER_COLOR);

          const mColW = CONTENT_WIDTH / 3;
          const printMetaItem = (colIdx, rowIdx, label, val) => {
            const mx = MARGIN + 10 + colIdx * mColW;
            const my = metaY + 7 + rowIdx * 21;
            doc
              .font("Helvetica-Bold")
              .fontSize(7)
              .fillColor(TEXT_MUTED)
              .text(label.toUpperCase(), mx, my, { lineBreak: false });
            doc
              .font("Helvetica-Bold")
              .fontSize(8)
              .fillColor(DARK)
              .text(val, mx, my + 9, { width: mColW - 15, lineBreak: false, ellipsis: true });
          };

          printMetaItem(0, 0, "Booking Ref", meta.bookingId || meta.supportItemId || "N/A");
          printMetaItem(1, 0, "Host / Seller", meta.sellerName || "N/A");
          printMetaItem(2, 0, "Area Captain", meta.captainName || "N/A");

          if (hasRow2) {
            printMetaItem(0, 1, "Parking Spot", meta.parkingSpaceId || "N/A");
            printMetaItem(1, 1, "Vehicle No", meta.vehicleNumber || "N/A");
          }

          doc.y = metaY + metaBoxH + 6;
        }
      }

      // ── 6. TIMELINE & RESOLUTION AUDIT ─────────────────────────────────────
      drawSectionTitle("Resolution & Status Audit");

      const isResolvedOrClosed = ticket.status === "resolved" || ticket.status === "closed";
      const resNote =
        ticket.resolutionSummary ||
        (isResolvedOrClosed
          ? "Ticket marked as resolved by Customer Care agent."
          : "Ticket is currently active and awaiting resolution.");

      doc.font("Helvetica").fontSize(8);
      const noteH = doc.heightOfString(resNote, { width: CONTENT_WIDTH - 85, lineGap: 1 });
      const resBoxH = Math.max(40, 24 + noteH);

      checkPageBreak(resBoxH + 4);
      const resY = doc.y;
      doc.rect(MARGIN, resY, CONTENT_WIDTH, resBoxH).fillAndStroke(BG_LIGHT, BORDER_COLOR);

      const resolvedByName =
        ticket.resolvedBy?.userName ||
        (ticket.status === "resolved" ? ticket.assignedAgent?.agentName : null) ||
        "Not available";
      const resolutionDate = formatDateTime(ticket.resolvedAt || ticket.closedAt);

      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("RESOLVED BY:", MARGIN + 10, resY + 7, { lineBreak: false });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(DARK)
        .text(resolvedByName, MARGIN + 80, resY + 7, { width: 140, lineBreak: false, ellipsis: true });

      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("DATE:", MARGIN + 230, resY + 7, { lineBreak: false });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(DARK)
        .text(resolutionDate, MARGIN + 265, resY + 7, { width: 230, lineBreak: false });

      doc
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .fillColor(TEXT_MUTED)
        .text("SUMMARY:", MARGIN + 10, resY + 20, { lineBreak: false });
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(DARK)
        .text(resNote, MARGIN + 80, resY + 20, { width: CONTENT_WIDTH - 90, lineGap: 1 });

      doc.y = resY + resBoxH + 6;

      // ── 7. AUDIT TRAIL (IF RECORDED) ───────────────────────────────────────
      if (ticket.history && ticket.history.length > 0) {
        drawSectionTitle("Audit Trail & Action Log");
        ticket.history.forEach((h) => {
          checkPageBreak(16);
          const time = formatDateTime(h.timestamp);
          const actor = h.performedBy?.userName || "System";
          const actionText = (h.action || "Update").toUpperCase();
          const detail = h.details ? ` - ${h.details}` : "";

          const itemY = doc.y;
          // Crisp vector dot bullet
          doc.circle(MARGIN + 6, itemY + 4, 1.8).fill(SECONDARY);

          doc
            .font("Helvetica-Bold")
            .fontSize(8)
            .fillColor(SECONDARY)
            .text(`[${time}] `, MARGIN + 14, itemY, { continued: true })
            .font("Helvetica-Bold")
            .fillColor(DARK)
            .text(`${actor} (${actionText})`, { continued: true })
            .font("Helvetica")
            .fillColor(TEXT_MUTED)
            .text(detail, { lineBreak: false, ellipsis: true });
          doc.y = itemY + 13;
        });
        doc.y += 4;
      }

      // ── 8. CONVERSATION HISTORY (CHRONOLOGICAL) ────────────────────────────
      drawSectionTitle(`Conversation History (${messages.length} messages)`);

      if (messages.length === 0) {
        doc
          .font("Helvetica-Oblique")
          .fontSize(8.5)
          .fillColor(TEXT_MUTED)
          .text("No conversation messages recorded for this ticket.", MARGIN + 8, doc.y);
        doc.y += 8;
      } else {
        messages.forEach((msg) => {
          const isAgent = msg.senderRole === "agent";
          const isSystem = msg.senderRole === "system" || msg.senderRole === "ai";
          const bubbleBg = isAgent ? "#EEF2FF" : isSystem ? BG_ALT : "#FFFFFF";
          const borderColor = isAgent ? "#C7D2FE" : BORDER_COLOR;
          const roleLabel =
            msg.senderRole === "agent"
              ? "Customer Care Agent"
              : msg.senderRole === "buyer"
                ? "Buyer / User"
                : msg.senderRole === "seller"
                  ? "Host / Seller"
                  : msg.senderRole === "ai"
                    ? "Support AI"
                    : "System";

          const senderTitle = `${msg.senderName || "User"} (${roleLabel})`;
          const timeStr = formatDateTime(msg.createdAt);
          const messageText = String(msg.message || "").trim();

          const textMargin = MARGIN + 10;
          const textW = CONTENT_WIDTH - 20;

          doc.font("Helvetica").fontSize(8.5);
          const textHeight = doc.heightOfString(messageText, { width: textW, lineGap: 1.5 });
          const totalBoxH = Math.max(30, textHeight + 18);

          // Check page break BEFORE drawing bubble box
          checkPageBreak(totalBoxH + 5);
          const startY = doc.y;

          // Draw bubble box
          doc.rect(MARGIN, startY, CONTENT_WIDTH, totalBoxH).fillAndStroke(bubbleBg, borderColor);

          // Sender & Timestamp
          doc
            .font("Helvetica-Bold")
            .fontSize(8)
            .fillColor(isAgent ? SECONDARY : DARK)
            .text(senderTitle, textMargin, startY + 5, { continued: true })
            .font("Helvetica")
            .fontSize(7.5)
            .fillColor(TEXT_MUTED)
            .text(`  |  ${timeStr}`);

          // Message Body
          doc
            .font("Helvetica")
            .fontSize(8.5)
            .fillColor("#1E293B")
            .text(messageText, textMargin, startY + 15, {
              width: textW,
              lineGap: 1.5,
            });

          doc.y = startY + totalBoxH + 4;
        });
      }

      // ── 9. FOOTERS & PAGE NUMBERS ACROSS ALL PAGES ─────────────────────────
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);

        // Temporarily clear bottom margin so footer text within bottom margin does NOT trigger auto-page-break
        const oldBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        // Divider stroke
        doc
          .moveTo(MARGIN, doc.page.height - 28)
          .lineTo(PAGE_WIDTH - MARGIN, doc.page.height - 28)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.5)
          .stroke();

        // Footer left: Confidentiality
        doc
          .font("Helvetica")
          .fontSize(7.5)
          .fillColor(TEXT_MUTED)
          .text(
            "Park Your Vehicle Support Operations  |  Confidential Ticket Record",
            MARGIN,
            doc.page.height - 20,
            { width: 340, lineBreak: false }
          );

        // Footer right: Page X of Y
        doc
          .font("Helvetica")
          .fontSize(7.5)
          .fillColor(TEXT_MUTED)
          .text(
            `Page ${i + 1} of ${range.count}`,
            PAGE_WIDTH - MARGIN - 120,
            doc.page.height - 20,
            { width: 120, align: "right", lineBreak: false }
          );

        doc.page.margins.bottom = oldBottom;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};
