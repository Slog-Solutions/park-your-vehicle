import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { Ticket } from "./models/Ticket.js";
import User from "./models/User.js";
import { Message } from "./models/Message.js";
import { blockCustomerCare } from "./middlewares/auth.js";
import { generateTicketReportPdf } from "./utils/generateTicketReportPdf.js";
import {
  createTicket as create,
  claimTicket as claim,
  updateTicketStatus,
  assignAgent as assign,
  getTicketById,
} from "./services/ticket.service.js";

dotenv.config();

const runVerification = async () => {
  console.log("=== Starting Complete Customer Care Lifecycle Verification ===");

  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  await mongoose.connect(uri);

  // 1. Role Boundary: blockCustomerCare middleware test
  console.log("\n1. Testing Customer Care Role Restrictions...");
  let ccBlocked = false;
  blockCustomerCare(
    { user: { role: "customer_care", isAdmin: false, isSuperAdmin: false } },
    {
      status: (code) => {
        if (code === 403) ccBlocked = true;
        return { json: () => {} };
      },
    },
    () => {}
  );
  if (!ccBlocked) throw new Error("Customer Care role was NOT blocked from business operations!");
  console.log("✓ Customer Care agent is strictly blocked from customer/seller business operations (403 Forbidden).");

  // Create mock users for verification
  const testBuyer = await User.create({
    name: "Verification Buyer",
    email: `buyer_${Date.now()}@example.com`,
    phone: "9998887771",
    role: "buyer",
    password: "hashedpassword123",
  });

  const agent1 = await User.create({
    name: "Agent Neha",
    email: `agent1_${Date.now()}@example.com`,
    phone: "9998887772",
    role: "customer_care",
    password: "hashedpassword123",
  });

  const agent2 = await User.create({
    name: "Agent Vikram",
    email: `agent2_${Date.now()}@example.com`,
    phone: "9998887773",
    role: "customer_care",
    password: "hashedpassword123",
  });

  const adminUser = await User.create({
    name: "Platform SuperAdmin",
    email: `admin_${Date.now()}@example.com`,
    role: "none",
    isAdmin: true,
    isSuperAdmin: true,
    password: "hashedpassword123",
  });

  try {
    // 2. User-raised ticket creation & Unassigned queue
    console.log("\n2. Testing User Ticket Creation & Unassigned Queue...");
    const ticket1 = await create({
      userId: testBuyer._id,
      userRole: "buyer",
      userName: testBuyer.name,
      userPhone: testBuyer.phone,
      subject: "Parking barrier at Mall of Dehradun not opening",
      category: "parking_issue",
      priority: "high",
      status: "open",
    });

    console.log(`✓ Ticket created with permanent ID: ${ticket1.ticketNumber}`);
    if (!ticket1.ticketNumber || !ticket1.ticketNumber.startsWith("TKT-")) {
      throw new Error(`Invalid ticketNumber format: ${ticket1.ticketNumber}`);
    }

    const unassignedTickets = await Ticket.find({
      "assignedAgent.agentId": null,
      status: { $in: ["open", "pending"] },
      _id: ticket1._id,
    });
    if (unassignedTickets.length !== 1) throw new Error("Ticket not found in unassigned queue!");
    console.log("✓ Ticket successfully appears in Unassigned Tickets queue.");

    // 3. Claiming ticket & Concurrency prevention
    console.log("\n3. Testing Agent Claiming & Concurrency Protection...");
    const claimResult = await claim(ticket1._id, agent1);
    if (!claimResult.success || claimResult.ticket.assignedAgent?.agentId?.toString() !== agent1._id.toString()) {
      throw new Error("Failed to claim ticket for Agent 1!");
    }
    console.log(`✓ Agent 1 (${agent1.name}) claimed ticket successfully. Status: ${claimResult.ticket.status}`);

    // Try claiming same ticket with Agent 2 (simulating concurrent claim)
    let collisionHandled = false;
    try {
      await claim(ticket1._id, agent2);
    } catch (err) {
      if (err.status === 409 && err.alreadyClaimed) {
        collisionHandled = true;
      }
    }
    if (!collisionHandled) throw new Error("Concurrency collision was NOT prevented!");
    console.log("✓ Concurrency collision prevented: Agent 2 received 409 Conflict with alreadyClaimed metadata.");

    // 4. Admin-assigned ticket
    console.log("\n4. Testing Admin Ticket Assignment...");
    const ticket2 = await create({
      userId: testBuyer._id,
      userRole: "buyer",
      userName: testBuyer.name,
      userPhone: testBuyer.phone,
      subject: "Refund request for cancelled booking",
      category: "payment",
      priority: "medium",
      status: "open",
    });

    const assignedTicket = await assign(ticket2._id, {
      agentId: agent1._id,
      agentName: agent1.name,
      agentPhone: agent1.phone,
      user: adminUser,
    });
    if (assignedTicket.assignedAgent?.assignmentType !== "admin_assigned") {
      throw new Error("Admin assignmentType was not recorded!");
    }
    console.log(`✓ Admin assigned ticket2 to Agent 1. Assignment type: ${assignedTicket.assignedAgent.assignmentType}`);

    // 5. Agent Support Chat & First Response Tracking
    console.log("\n5. Testing Support Chat & Conversation Authorization...");
    const message1 = await Message.create({
      ticketId: ticket1._id,
      senderId: testBuyer._id,
      senderRole: "buyer",
      senderName: testBuyer.name,
      message: "The sensor doesn't detect my vehicle license plate.",
    });

    const message2 = await Message.create({
      ticketId: ticket1._id,
      senderId: agent1._id,
      senderRole: "agent",
      senderName: agent1.name,
      message: "Hello! I am notifying the site captain to open the barrier manually right now.",
    });

    // Update firstResponseAt
    await Ticket.updateOne({ _id: ticket1._id }, { $set: { firstResponseAt: new Date() } });

    console.log(`✓ Support chat recorded: ${message1.senderRole} -> ${message2.senderRole}`);

    // Verify Agent 2 cannot access Agent 1's ticket
    const agent2Access = await getTicketById(ticket1._id, agent2);
    if (agent2Access !== null) {
      throw new Error("Agent 2 was improperly allowed to access Agent 1's assigned ticket!");
    }
    console.log("✓ Strict authorization enforced: Agent 2 cannot access Agent 1's assigned ticket.");

    // 6. Resolving Ticket
    console.log("\n6. Testing Ticket Resolution...");
    const resolvedTicket = await updateTicketStatus(
      ticket1._id,
      { status: "resolved", resolutionSummary: "Gate barrier opened by captain" },
      agent1
    );
    if (resolvedTicket.status !== "resolved" || !resolvedTicket.resolvedAt) {
      throw new Error("Ticket status was not resolved!");
    }
    if (resolvedTicket.resolvedBy?.userName !== agent1.name) {
      throw new Error("resolvedBy metadata not properly stored!");
    }
    console.log(`✓ Ticket resolved by Agent 1. ResolvedAt: ${resolvedTicket.resolvedAt}, ResolvedBy: ${resolvedTicket.resolvedBy.userName}`);

    // Agent 1 can view resolved ticket
    const agent1ResolvedView = await getTicketById(ticket1._id, agent1);
    if (!agent1ResolvedView) throw new Error("Agent 1 could not view their own resolved ticket!");
    console.log("✓ Agent 1 can view their resolved ticket.");

    // 7. PDF Report Download
    console.log("\n7. Testing Ticket Report PDF Generation...");
    const messages = await Message.find({ ticketId: ticket1._id }).sort({ createdAt: 1 }).lean();
    const pdfBuffer = await generateTicketReportPdf(resolvedTicket, testBuyer, messages);

    if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 3000) {
      throw new Error("PDF buffer is empty or corrupted!");
    }
    const pdfHeader = pdfBuffer.slice(0, 5).toString("utf-8");
    if (pdfHeader !== "%PDF-") throw new Error(`Invalid PDF header: ${pdfHeader}`);
    console.log(`✓ Professional PDF report generated successfully! File size: ${pdfBuffer.length} bytes, format: %PDF-`);

    console.log("\n=== ALL 7 END-TO-END VERIFICATION CHECKS PASSED ===");
  } finally {
    // Cleanup mock data
    await Ticket.deleteMany({ userId: testBuyer._id });
    await Message.deleteMany({ senderId: { $in: [testBuyer._id, agent1._id, agent2._id] } });
    await User.deleteMany({ _id: { $in: [testBuyer._id, agent1._id, agent2._id, adminUser._id] } });
    await mongoose.disconnect();
    console.log("Cleaned up verification test data and closed DB connection.");
  }
};

runVerification()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exit(1);
  });
