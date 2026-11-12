import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { Ticket } from "./models/Ticket.js";
import User from "./models/User.js";
import {
  createTicket,
  claimTicket,
  updateTicketStatus,
  releaseTicket,
  getTicketById,
} from "./services/ticket.service.js";
import {
  getCustomerCareTickets,
  downloadTicketReport,
} from "./controllers/ticket.controller.js";
import { getMessages } from "./controllers/chat.controller.js";

const createMockRes = () => {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
      return this;
    },
    send(buf) {
      this.body = buf;
      return this;
    },
    end() {
      return this;
    },
  };
};

async function runTests() {
  console.log("Connecting to MongoDB...");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected successfully to DB.");

  const createdTicketIds = [];
  const testRunTag = `TEST-${Date.now()}`;

  try {
    // Define 3 test accounts: Agent A, Agent B, and Super Admin
    const agentAId = new mongoose.Types.ObjectId();
    const agentBId = new mongoose.Types.ObjectId();
    const superAdminId = new mongoose.Types.ObjectId();
    const customerId = new mongoose.Types.ObjectId();

    const agentA = {
      _id: agentAId,
      id: agentAId.toString(),
      name: "Agent Alice",
      role: "customer_care",
      email: "alice@parkyourvehicle.com",
    };

    const agentB = {
      _id: agentBId,
      id: agentBId.toString(),
      name: "Agent Bob",
      role: "customer_care",
      email: "bob@parkyourvehicle.com",
    };

    const superAdmin = {
      _id: superAdminId,
      id: superAdminId.toString(),
      name: "Super Administrator",
      role: "superadmin",
      isSuperAdmin: true,
      isAdmin: true,
      email: "superadmin@parkyourvehicle.com",
    };

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 1: Historical ticket visibility for new agents");
    console.log("=======================================================");
    // Create a ticket with creation date way before Agent B's account
    const oldDate = new Date("2025-06-01T10:00:00Z");
    const historicalTicket = await Ticket.create({
      ticketNumber: `TKT-HIST-${Date.now()}`,
      userId: customerId,
      userName: "Historical Customer",
      subject: `Historical issue before Agent B joined [${testRunTag}]`,
      description: "Old ticket from 2025",
      status: "open",
      category: "booking",
      priority: "medium",
      createdAt: oldDate,
      updatedAt: oldDate,
    });
    createdTicketIds.push(historicalTicket._id);

    // Call getCustomerCareTickets as Agent B (who "joined" later)
    const req1 = {
      user: agentB,
      query: { section: "all", limit: 50 },
    };
    const res1 = createMockRes();
    await getCustomerCareTickets(req1, res1);

    const foundInAll = res1.body?.tickets?.some(
      (t) => t._id.toString() === historicalTicket._id.toString()
    );
    if (!foundInAll) {
      throw new Error("FAILED Scenario 1: Historical ticket not visible to Agent B in section=all");
    }
    console.log("✔ PASSED: Agent B can see historical ticket created in 2025:", historicalTicket.ticketNumber);

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 2: Ticket claiming and access control");
    console.log("=======================================================");
    // Create an unassigned pending ticket
    const ticketToClaim = await Ticket.create({
      ticketNumber: `TKT-CLAIM-${Date.now()}`,
      userId: customerId,
      userName: "Claimable Customer",
      subject: `Claim test ticket [${testRunTag}]`,
      description: "Needs support",
      status: "open",
      category: "parking_issue",
      priority: "high",
    });
    createdTicketIds.push(ticketToClaim._id);

    // Agent A claims ticket
    const claimResult = await claimTicket(ticketToClaim._id, agentA);
    console.log("✔ Agent A claimed ticket:", claimResult.ticket.ticketNumber, "Status:", claimResult.ticket.status);

    // Agent B fetches ticket list: sees ticket ID, status, and assigned agent
    const req2List = {
      user: agentB,
      query: { section: "all", limit: 50 },
    };
    const res2List = createMockRes();
    await getCustomerCareTickets(req2List, res2List);

    const ticketInList = res2List.body?.tickets?.find(
      (t) => t._id.toString() === ticketToClaim._id.toString()
    );
    if (!ticketInList) {
      throw new Error("FAILED Scenario 2: Claimed ticket missing from Agent B's list");
    }
    if (ticketInList.assignedAgent?.agentId?.toString() !== agentA.id) {
      throw new Error("FAILED Scenario 2: Assigned agent mismatch for Agent B");
    }
    console.log("✔ Agent B sees ticket in list with assignedAgent:", ticketInList.assignedAgent.agentName);

    // Agent B attempts to claim the same ticket -> must fail with 409 alreadyClaimed
    let claimFailedAsExpected = false;
    try {
      await claimTicket(ticketToClaim._id, agentB);
    } catch (err) {
      if (err.status === 409 && err.alreadyClaimed) {
        claimFailedAsExpected = true;
        console.log("✔ Agent B claiming attempt blocked with 409:", err.message);
      } else {
        throw new Error(`Unexpected error on duplicate claim: ${err.message}`);
      }
    }
    if (!claimFailedAsExpected) {
      throw new Error("FAILED Scenario 2: Agent B was able to claim a ticket already claimed by Agent A!");
    }

    // Agent B attempts to read ticket conversation (/chat/:id/messages) -> must be 403 Forbidden
    const req2Chat = {
      params: { ticketId: ticketToClaim._id.toString() },
      query: {},
      user: agentB,
    };
    const res2Chat = createMockRes();
    await getMessages(req2Chat, res2Chat);
    if (res2Chat.statusCode !== 403) {
      throw new Error(`FAILED Scenario 2: Agent B received status ${res2Chat.statusCode} instead of 403 Forbidden when accessing chat`);
    }
    console.log("✔ Agent B chat access blocked with HTTP 403 Forbidden");

    // Agent A accesses chat -> allowed (HTTP 200)
    const req2ChatA = {
      params: { ticketId: ticketToClaim._id.toString() },
      query: {},
      user: agentA,
    };
    const res2ChatA = createMockRes();
    await getMessages(req2ChatA, res2ChatA);
    if (res2ChatA.statusCode !== 200) {
      throw new Error(`FAILED Scenario 2: Agent A (assigned agent) was blocked with ${res2ChatA.statusCode}`);
    }
    console.log("✔ Agent A (assigned agent) chat access granted with HTTP 200");

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 3: Agent A resolves ticket #8763 and downloads report");
    console.log("=======================================================");
    const ticket8763 = await Ticket.create({
      ticketNumber: "TKT-8763",
      userId: customerId,
      userName: "Resolvable Customer",
      subject: `Resolution test #8763 [${testRunTag}]`,
      description: "To be resolved by Agent A",
      status: "pending",
      assignedAgent: {
        agentId: agentA._id,
        agentName: agentA.name,
        assignedAt: new Date(),
        assignmentType: "claimed",
      },
      category: "payment",
      priority: "urgent",
    });
    createdTicketIds.push(ticket8763._id);

    // Agent A resolves ticket #8763
    await updateTicketStatus(
      ticket8763._id,
      {
        status: "resolved",
        resolutionSummary: "Issue resolved by refunding payment through gateway.",
      },
      agentA
    );
    console.log("✔ Agent A resolved ticket #8763");

    // Verify it appears in Agent A's Resolved Tickets section
    const req3ResolvedA = {
      user: agentA,
      query: { section: "resolved" },
    };
    const res3ResolvedA = createMockRes();
    await getCustomerCareTickets(req3ResolvedA, res3ResolvedA);

    const ticketInAResolved = res3ResolvedA.body?.tickets?.find(
      (t) => t._id.toString() === ticket8763._id.toString()
    );
    if (!ticketInAResolved) {
      throw new Error("FAILED Scenario 3: Ticket #8763 missing from Agent A's Resolved section");
    }
    if (ticketInAResolved.resolvedBy?.userId?.toString() !== agentA.id) {
      throw new Error("FAILED Scenario 3: resolvedBy.userId does not match Agent A");
    }
    console.log("✔ Ticket #8763 is present in Agent A's Resolved section with resolvedBy:", ticketInAResolved.resolvedBy.userName);

    // Agent A downloads ticket #8763 report
    const req3DownloadA = {
      params: { ticketId: ticket8763._id.toString() },
      user: agentA,
    };
    const res3DownloadA = createMockRes();
    await downloadTicketReport(req3DownloadA, res3DownloadA);
    if (res3DownloadA.statusCode !== 200 || !res3DownloadA.headers["Content-Type"]?.includes("pdf")) {
      throw new Error(`FAILED Scenario 3: Agent A download returned status ${res3DownloadA.statusCode}`);
    }
    console.log("✔ Agent A successfully downloaded PDF ticket report for #8763 (Buffer length:", res3DownloadA.body?.length, "bytes)");

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 4: Agent B cannot download ticket #8763");
    console.log("=======================================================");
    // Agent B should NOT see ticket #8763 in Agent B's Resolved Tickets section
    const req4ResolvedB = {
      user: agentB,
      query: { section: "resolved" },
    };
    const res4ResolvedB = createMockRes();
    await getCustomerCareTickets(req4ResolvedB, res4ResolvedB);
    const inBResolved = res4ResolvedB.body?.tickets?.some(
      (t) => t._id.toString() === ticket8763._id.toString()
    );
    if (inBResolved) {
      throw new Error("FAILED Scenario 4: Ticket #8763 erroneously appeared in Agent B's Resolved Tickets section!");
    }
    console.log("✔ Ticket #8763 is strictly excluded from Agent B's Resolved section");

    // Agent B directly calls download API for ticket #8763
    const req4DownloadB = {
      params: { ticketId: ticket8763._id.toString() },
      user: agentB,
    };
    const res4DownloadB = createMockRes();
    await downloadTicketReport(req4DownloadB, res4DownloadB);
    if (res4DownloadB.statusCode !== 403) {
      throw new Error(`FAILED Scenario 4: Agent B download returned status ${res4DownloadB.statusCode} instead of 403 Forbidden`);
    }
    console.log("✔ Agent B download blocked with HTTP 403:", res4DownloadB.body?.error);

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 5: Super Admin can download ticket #8763 & see all resolved");
    console.log("=======================================================");
    // Super Admin queries resolved tickets -> sees ticket #8763
    const req5ResolvedAdmin = {
      user: superAdmin,
      query: { section: "resolved" },
    };
    const res5ResolvedAdmin = createMockRes();
    await getCustomerCareTickets(req5ResolvedAdmin, res5ResolvedAdmin);
    const inAdminResolved = res5ResolvedAdmin.body?.tickets?.some(
      (t) => t._id.toString() === ticket8763._id.toString()
    );
    if (!inAdminResolved) {
      throw new Error("FAILED Scenario 5: Super Admin cannot see ticket #8763 in resolved section");
    }
    console.log("✔ Super Admin sees ticket #8763 in resolved tickets list");

    // Super Admin downloads report for ticket #8763
    const req5DownloadAdmin = {
      params: { ticketId: ticket8763._id.toString() },
      user: superAdmin,
    };
    const res5DownloadAdmin = createMockRes();
    await downloadTicketReport(req5DownloadAdmin, res5DownloadAdmin);
    if (res5DownloadAdmin.statusCode !== 200 || !res5DownloadAdmin.headers["Content-Type"]?.includes("pdf")) {
      throw new Error(`FAILED Scenario 5: Super Admin download returned ${res5DownloadAdmin.statusCode}`);
    }
    console.log("✔ Super Admin successfully downloaded PDF for #8763 (Buffer length:", res5DownloadAdmin.body?.length, "bytes)");

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 6: Historical resolved tickets resolver verification");
    console.log("=======================================================");
    // Check existing resolved tickets in the database
    const resolvedInDb = await Ticket.find({ status: { $in: ["resolved", "closed"] } }).lean();
    console.log(`Found ${resolvedInDb.length} resolved/closed tickets in database.`);

    let withResolver = 0;
    let withoutResolver = 0;
    for (const t of resolvedInDb) {
      if (t.resolvedBy?.userId) {
        withResolver++;
      } else {
        withoutResolver++;
      }
    }
    console.log(`- Resolved tickets with verified resolver: ${withResolver}`);
    console.log(`- Legacy resolved tickets without resolver metadata: ${withoutResolver}`);

    // If there is an existing resolved ticket with a resolver, verify filtering
    const verifiedTicket = resolvedInDb.find((t) => t.resolvedBy?.userId);
    if (verifiedTicket) {
      const actualResolverUser = {
        _id: verifiedTicket.resolvedBy.userId,
        id: verifiedTicket.resolvedBy.userId.toString(),
        name: verifiedTicket.resolvedBy.userName || "Actual Resolver",
        role: "customer_care",
      };

      const otherAgent = {
        _id: new mongoose.Types.ObjectId(),
        id: new mongoose.Types.ObjectId().toString(),
        name: "Unrelated Agent",
        role: "customer_care",
      };

      // Check resolver sees it
      const resResolver = createMockRes();
      await getCustomerCareTickets({ user: actualResolverUser, query: { section: "resolved" } }, resResolver);
      const inResolverList = resResolver.body?.tickets?.some((t) => t._id.toString() === verifiedTicket._id.toString());

      // Check other agent does NOT see it
      const resOther = createMockRes();
      await getCustomerCareTickets({ user: otherAgent, query: { section: "resolved" } }, resOther);
      const inOtherList = resOther.body?.tickets?.some((t) => t._id.toString() === verifiedTicket._id.toString());

      if (!inResolverList || inOtherList) {
        throw new Error("FAILED Scenario 6: Historical resolver filtering mismatch!");
      }
      console.log(`✔ Verified: Historical ticket ${verifiedTicket.ticketNumber || verifiedTicket._id} appears for resolver (${verifiedTicket.resolvedBy.userName}) but NOT for other agents.`);
    }

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 7: Simultaneous race condition ticket claim");
    console.log("=======================================================");
    const raceTicket = await Ticket.create({
      ticketNumber: `TKT-RACE-${Date.now()}`,
      userId: customerId,
      userName: "Race Customer",
      subject: `Simultaneous race claim [${testRunTag}]`,
      description: "Two agents claim at once",
      status: "open",
      category: "parking_issue",
      priority: "medium",
    });
    createdTicketIds.push(raceTicket._id);

    // Run simultaneous claims
    const [resultA, resultB] = await Promise.allSettled([
      claimTicket(raceTicket._id, agentA),
      claimTicket(raceTicket._id, agentB),
    ]);

    const successes = [resultA, resultB].filter((r) => r.status === "fulfilled");
    const rejections = [resultA, resultB].filter((r) => r.status === "rejected");

    if (successes.length !== 1 || rejections.length !== 1) {
      throw new Error(`FAILED Scenario 7: Race condition failed! Successes: ${successes.length}, Rejections: ${rejections.length}`);
    }
    const winner = resultA.status === "fulfilled" ? "Agent A" : "Agent B";
    const loserReason = rejections[0].reason?.message;
    console.log(`✔ Race condition resolved atomically: ${winner} won the claim, other agent failed with: "${loserReason}"`);

    console.log("\n=======================================================");
    console.log("RUNNING SCENARIO 8: Unauthorized requests, manipulated IDs, pagination & filters, release");
    console.log("=======================================================");
    // 8a: Manipulated ticket ID for download
    const fakeId = new mongoose.Types.ObjectId();
    const req8Fake = { params: { ticketId: fakeId.toString() }, user: agentA };
    const res8Fake = createMockRes();
    await downloadTicketReport(req8Fake, res8Fake);
    if (res8Fake.statusCode !== 404) {
      throw new Error(`Expected 404 for manipulated ID, got ${res8Fake.statusCode}`);
    }
    console.log("✔ Manipulated ticket ID returns 404 Not Found");

    // 8b: Download unresolved ticket
    const req8Unresolved = { params: { ticketId: raceTicket._id.toString() }, user: agentA };
    const res8Unresolved = createMockRes();
    await downloadTicketReport(req8Unresolved, res8Unresolved);
    if (res8Unresolved.statusCode !== 400) {
      throw new Error(`Expected 400 for uncompleted ticket download, got ${res8Unresolved.statusCode}`);
    }
    console.log("✔ Downloading unresolved ticket returns 400 Bad Request");

    // 8c: Ticket release and re-claiming
    // Whichever agent claimed raceTicket releases it
    const winnerAgent = winner === "Agent A" ? agentA : agentB;
    const otherAgent = winner === "Agent A" ? agentB : agentA;

    const releasedDoc = await releaseTicket(raceTicket._id, winnerAgent);
    if (releasedDoc.status !== "open" || releasedDoc.assignedAgent?.agentId != null) {
      throw new Error("FAILED Scenario 8: Release did not reset status to open or clear assignedAgent");
    }
    console.log("✔ Ticket released by assignee back to status 'open' and assignedAgent cleared");

    // Now other agent can claim it
    const reClaim = await claimTicket(raceTicket._id, otherAgent);
    if (reClaim.ticket.assignedAgent?.agentId?.toString() !== otherAgent.id) {
      throw new Error("FAILED Scenario 8: Re-claiming after release failed");
    }
    console.log(`✔ Other agent (${otherAgent.name}) claimed released ticket successfully`);

    // 8d: Pagination and status filter testing
    const req8Page1 = {
      user: agentA,
      query: { section: "all", page: 1, limit: 2 },
    };
    const res8Page1 = createMockRes();
    await getCustomerCareTickets(req8Page1, res8Page1);
    if (res8Page1.body?.tickets?.length !== 2) {
      throw new Error(`Expected limit=2 to return 2 tickets, got ${res8Page1.body?.tickets?.length}`);
    }
    if (!res8Page1.body?.pagination || res8Page1.body.pagination.page !== 1) {
      throw new Error("Pagination metadata incorrect");
    }
    console.log("✔ Pagination limit=2 returned 2 tickets with total pages:", res8Page1.body.pagination.pages);

    // Status filter
    const req8StatusFilter = {
      user: agentA,
      query: { section: "all", status: "resolved" },
    };
    const res8StatusFilter = createMockRes();
    await getCustomerCareTickets(req8StatusFilter, res8StatusFilter);
    const nonResolved = res8StatusFilter.body?.tickets?.filter((t) => t.status !== "resolved");
    if (nonResolved && nonResolved.length > 0) {
      throw new Error(`Status filter returned non-resolved tickets!`);
    }
    console.log(`✔ Status filter 'status=resolved' returned only resolved tickets (${res8StatusFilter.body?.tickets?.length} tickets)`);

    console.log("\n=======================================================");
    console.log("ALL 8 SCENARIOS PASSED SUCCESSFULLY!");
    console.log("=======================================================\n");
  } finally {
    // Clean up created test tickets
    if (createdTicketIds.length > 0) {
      console.log(`Cleaning up ${createdTicketIds.length} test tickets from database...`);
      await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
      console.log("Test tickets cleaned up.");
    }
    await mongoose.disconnect();
  }
}

runTests().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
