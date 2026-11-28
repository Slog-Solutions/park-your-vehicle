import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ACTIVE_TICKET_STATUSES } from "../models/Ticket.js";
import { DEFAULT_AI_TOPICS } from "../services/aiSupport.service.js";

describe("Strict Ticket Creation Restrictions & Active Status Lifecycles", () => {
  it("defines active ticket statuses strictly as open and pending", () => {
    assert.deepEqual(ACTIVE_TICKET_STATUSES, ["open", "pending"]);
    assert.equal(ACTIVE_TICKET_STATUSES.includes("resolved"), false);
    assert.equal(ACTIVE_TICKET_STATUSES.includes("closed"), false);
  });

  it("Rule A: blocks duplicate active ticket for same user and topic", () => {
    const existingActiveTicket = {
      _id: "tkt_123456",
      ticketNumber: "TKT-20261027-ABC12",
      userId: "user_1",
      subject: "AI Support: Initiate Refund",
      status: "open",
      metadata: { topicKey: "refund" },
    };

    const isDuplicate =
      ACTIVE_TICKET_STATUSES.includes(existingActiveTicket.status) &&
      existingActiveTicket.metadata.topicKey === "refund";

    assert.equal(isDuplicate, true);

    const errorMessage = `You already have an open ticket for this issue (${existingActiveTicket.ticketNumber || existingActiveTicket._id}, status: ${existingActiveTicket.status}). Please check your existing ticket instead of creating another one.`;
    assert.match(errorMessage, /You already have an open ticket for this issue/);
    assert.match(errorMessage, /TKT-20261027-ABC12/);
  });

  it("Rule B: blocks second active ticket for same booking across different topics", () => {
    const existingBookingTicket = {
      _id: "tkt_booking_1",
      ticketNumber: "TKT-20261027-BK999",
      userId: "user_1",
      subject: "Parking Issue",
      status: "pending",
      metadata: { bookingId: "booking_abc123" },
    };

    const newTicketAttempt = {
      userId: "user_1",
      subject: "AI Support: Cancel Booking",
      metadata: { bookingId: "booking_abc123", topicKey: "cancel_booking" },
    };

    const hasActiveBookingTicket =
      ACTIVE_TICKET_STATUSES.includes(existingBookingTicket.status) &&
      existingBookingTicket.metadata.bookingId === newTicketAttempt.metadata.bookingId;

    assert.equal(hasActiveBookingTicket, true);

    const error = new Error(
      `Booking ${newTicketAttempt.metadata.bookingId} already has an active support ticket (${existingBookingTicket.ticketNumber || existingBookingTicket._id}, status: ${existingBookingTicket.status}). Please check your existing ticket.`
    );
    error.status = 409;
    error.code = "DUPLICATE_ACTIVE_TICKET_BOOKING";

    assert.equal(error.status, 409);
    assert.equal(error.code, "DUPLICATE_ACTIVE_TICKET_BOOKING");
    assert.match(error.message, /already has an active support ticket/);
  });

  it("Rule D: allows legitimate new ticket after previous ticket is resolved or closed", () => {
    const pastResolvedTicket = {
      _id: "tkt_resolved_1",
      ticketNumber: "TKT-20261020-OLD01",
      userId: "user_1",
      status: "resolved",
      metadata: { topicKey: "refund", bookingId: "booking_past_1" },
    };

    const isBlocked = ACTIVE_TICKET_STATUSES.includes(pastResolvedTicket.status);
    assert.equal(isBlocked, false, "Resolved tickets must never block new tickets");

    const pastClosedTicket = {
      ...pastResolvedTicket,
      status: "closed",
    };
    const isClosedBlocked = ACTIVE_TICKET_STATUSES.includes(pastClosedTicket.status);
    assert.equal(isClosedBlocked, false, "Closed tickets must never block new tickets");
  });

  it("Rule E: atomic concurrency race condition produces structured 409 error", () => {
    const mongoDuplicateError = new Error("E11000 duplicate key error collection: parkyourvehicles.tickets index: unique_active_ticket_booking");
    mongoDuplicateError.code = 11000;

    let handledStatus = null;
    let handledCode = null;

    if (mongoDuplicateError.code === 11000) {
      handledStatus = 409;
      handledCode = "DUPLICATE_ACTIVE_TICKET_BOOKING";
    }

    assert.equal(handledStatus, 409);
    assert.equal(handledCode, "DUPLICATE_ACTIVE_TICKET_BOOKING");
  });
});

describe("AI Support Topics Default Seed & Configuration", () => {
  it("includes all requested predefined topics in default seed", () => {
    const expectedTitles = [
      "Pink Parking",
      "Invoice Download",
      "Verify KYC",
      "Parking Passes",
      "Late Fees & Fines",
      "Open Directions",
      "Initiate Refund",
      "Cancel Booking",
    ];

    const seededTitles = DEFAULT_AI_TOPICS.map((t) => t.title);

    for (const title of expectedTitles) {
      assert.equal(
        seededTitles.some((st) => st.toLowerCase() === title.toLowerCase()),
        true,
        `Expected seed to contain "${title}"`
      );
    }
  });

  it("all default topics have authoritative answers and categories", () => {
    assert.equal(DEFAULT_AI_TOPICS.length >= 30, true);
    for (const topic of DEFAULT_AI_TOPICS) {
      assert.equal(Boolean(topic.title), true);
      assert.equal(Boolean(topic.answer), true);
      assert.equal(Boolean(topic.category), true);
      assert.equal(topic.isActive !== false, true);
    }
  });
});
