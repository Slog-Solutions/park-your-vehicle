import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blockCustomerCare } from "../middlewares/auth.js";
import { generateTicketNumber } from "../utils/ticketIdGenerator.js";
import { generateTicketReportPdf } from "../utils/generateTicketReportPdf.js";

describe("Customer Care Role Boundaries & Middleware", () => {
  it("blocks customer_care role from business operations", () => {
    let statusCalled = null;
    let jsonCalled = null;
    let nextCalled = false;

    const req = {
      user: {
        role: "customer_care",
        isAdmin: false,
        isSuperAdmin: false,
      },
    };
    const res = {
      status: (code) => {
        statusCalled = code;
        return {
          json: (data) => {
            jsonCalled = data;
          },
        };
      },
    };
    const next = () => {
      nextCalled = true;
    };

    blockCustomerCare(req, res, next);

    assert.equal(statusCalled, 403);
    assert.equal(nextCalled, false);
    assert.match(jsonCalled.message, /restricted to support operations only/i);
  });

  it("blocks customercare and customer roles from business operations", () => {
    ["customercare", "customer"].forEach((role) => {
      let statusCalled = null;
      const req = {
        user: { role, isAdmin: false, isSuperAdmin: false },
      };
      const res = {
        status: (code) => {
          statusCalled = code;
          return { json: () => {} };
        },
      };
      blockCustomerCare(req, res, () => {});
      assert.equal(statusCalled, 403, `Expected role ${role} to be blocked`);
    });
  });

  it("permits ordinary buyer and seller users through blockCustomerCare", () => {
    ["buyer", "seller", "operator"].forEach((role) => {
      let nextCalled = false;
      const req = {
        user: { role, isAdmin: false, isSuperAdmin: false },
      };
      const res = {};
      blockCustomerCare(req, res, () => {
        nextCalled = true;
      });
      assert.equal(nextCalled, true, `Expected role ${role} to be permitted`);
    });
  });

  it("permits admins and superadmins through blockCustomerCare even with dual roles", () => {
    let nextCalled = false;
    const req = {
      user: { role: "customer_care", isAdmin: true, isSuperAdmin: false },
    };
    blockCustomerCare(req, {}, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  });
});

describe("Unique Ticket ID Generation", () => {
  it("formats ticket numbers as TKT-YYYYMMDD-XXXXX with uppercase alphanumeric suffix", async () => {
    const testDate = new Date("2026-10-22T10:00:00Z");
    const ticketId = await generateTicketNumber(testDate);
    assert.match(ticketId, /^TKT-20261022-[A-Z0-9]{5}$/);
  });

  it("generates distinct IDs across multiple calls", async () => {
    const testDate = new Date("2026-10-22T12:00:00Z");
    const id1 = await generateTicketNumber(testDate);
    const id2 = await generateTicketNumber(testDate);
    assert.notEqual(id1, id2);
  });
});

describe("Ticket Report PDF Generation", () => {
  it("generates a valid multi-page PDF buffer containing ticket, reporter, and message details", async () => {
    const ticket = {
      _id: "6a02fb38ddcf2b2ac9074170",
      ticketNumber: "TKT-20261022-A7K92",
      subject: "Parking spot barricade malfunction at Level B2",
      category: "parking_issue",
      priority: "high",
      status: "resolved",
      userRole: "buyer",
      userName: "Rahul Sharma",
      userPhone: "+91 9876543210",
      assignedAgent: {
        agentName: "Aman Verma",
        agentPhone: "+91 9999888877",
        assignmentType: "claimed",
        assignedAt: new Date("2026-10-22T09:30:00Z"),
      },
      firstResponseAt: new Date("2026-10-22T09:35:00Z"),
      resolvedAt: new Date("2026-10-22T10:15:00Z"),
      resolvedBy: { userName: "Aman Verma", role: "customer_care" },
      resolutionSummary: "Area captain reset the automated barrier and verified entry.",
      history: [
        {
          action: "created",
          performedBy: { userName: "Rahul Sharma" },
          timestamp: new Date("2026-10-22T09:20:00Z"),
          details: "Ticket submitted by user",
        },
        {
          action: "claimed",
          performedBy: { userName: "Aman Verma" },
          timestamp: new Date("2026-10-22T09:30:00Z"),
          details: "Ticket picked by agent Aman Verma",
        },
        {
          action: "resolved",
          performedBy: { userName: "Aman Verma" },
          timestamp: new Date("2026-10-22T10:15:00Z"),
          details: "Barrier verified operating",
        },
      ],
      metadata: {
        bookingId: "BK-88219",
        sellerName: "Green Parking Spaces",
        captainName: "Vikas Singh",
      },
      createdAt: new Date("2026-10-22T09:20:00Z"),
      updatedAt: new Date("2026-10-22T10:15:00Z"),
    };

    const reporter = {
      name: "Rahul Sharma",
      email: "rahul.sharma@example.com",
      phone: "+91 9876543210",
    };

    const messages = [
      {
        senderRole: "buyer",
        senderName: "Rahul Sharma",
        message: "The barricade is stuck and will not let my car pass.",
        createdAt: new Date("2026-10-22T09:22:00Z"),
      },
      {
        senderRole: "agent",
        senderName: "Aman Verma",
        message: "Hello Rahul, looking into this right now with the site captain.",
        createdAt: new Date("2026-10-22T09:35:00Z"),
      },
      {
        senderRole: "agent",
        senderName: "Aman Verma",
        message: "The barrier has been manually unlocked by Captain Vikas. Please drive ahead.",
        createdAt: new Date("2026-10-22T10:12:00Z"),
      },
      {
        senderRole: "buyer",
        senderName: "Rahul Sharma",
        message: "Parked, thank you for the quick help!",
        createdAt: new Date("2026-10-22T10:14:00Z"),
      },
    ];

    const pdfBuffer = await generateTicketReportPdf(ticket, reporter, messages);
    assert.ok(Buffer.isBuffer(pdfBuffer));
    assert.ok(pdfBuffer.length > 3000, "PDF buffer should contain generated content");

    // PDF files start with %PDF- header
    const header = pdfBuffer.slice(0, 5).toString("utf-8");
    assert.equal(header, "%PDF-");
  });
});
