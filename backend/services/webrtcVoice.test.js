import test, { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { getIceServers } from "../config/webrtc.js";
import { CallSession } from "../models/CallSession.js";
import { Ticket } from "../models/Ticket.js";
import User from "../models/User.js";
import {
  getIceServersConfig,
  requestCall,
  agentCallUser,
  handleCallAction,
  getActiveTicketCall,
} from "../controllers/webrtcVoice.controller.js";

describe("WebRTC Voice Calling & ICE Configuration", () => {
  it("provides default Google STUN servers when no env vars configured", () => {
    const servers = getIceServers();
    assert.ok(Array.isArray(servers));
    assert.ok(servers.length >= 1);
    assert.ok(servers[0].urls.some((u) => u.includes("stun.l.google.com")));
  });

  it("dynamically incorporates TURN server credentials when env vars are set", () => {
    const origTurn = process.env.TURN_SERVERS;
    const origUser = process.env.TURN_USERNAME;
    const origCred = process.env.TURN_CREDENTIAL;

    process.env.TURN_SERVERS = "turn:turn.example.com:3478,turns:turn.example.com:5349";
    process.env.TURN_USERNAME = "testuser";
    process.env.TURN_CREDENTIAL = "testpassword";

    try {
      const servers = getIceServers();
      assert.equal(servers.length, 2);
      const turnEntry = servers.find((s) => s.urls.some((u) => u.startsWith("turn:")));
      assert.ok(turnEntry);
      assert.equal(turnEntry.username, "testuser");
      assert.equal(turnEntry.credential, "testpassword");
    } finally {
      process.env.TURN_SERVERS = origTurn || "";
      process.env.TURN_USERNAME = origUser || "";
      process.env.TURN_CREDENTIAL = origCred || "";
    }
  });
});

describe("WebRTC Controller Lifecycle & Security Validation", () => {
  let customerUser;
  let otherCustomerUser;
  let agentUser;
  let testTicket;

  const mockReqRes = (user, body = {}, params = {}) => {
    const req = {
      user,
      body,
      params,
      app: {
        get: (key) => {
          if (key === "io") {
            return {
              to: () => ({
                emit: () => {},
              }),
            };
          }
          return null;
        },
      },
    };

    let statusCode = 200;
    let jsonBody = null;

    const res = {
      status: (code) => {
        statusCode = code;
        return res;
      },
      json: (data) => {
        jsonBody = data;
        return res;
      },
      getStatusCode: () => statusCode,
      getBody: () => jsonBody,
    };

    return { req, res };
  };

  let dbConnected = false;

  before(async () => {
    const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/park_finder_dev";
    try {
      if (mongoose.connection.readyState === 0) {
        await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
      }
      dbConnected = mongoose.connection.readyState === 1;
    } catch {
      dbConnected = false;
      return;
    }

    if (!dbConnected) return;

    customerUser = await User.create({
      name: "Call Test Buyer",
      email: `buyervoice_${Date.now()}@example.com`,
      phone: "+91 98888 11111",
      role: "buyer",
    });

    otherCustomerUser = await User.create({
      name: "Unrelated Buyer",
      email: `otherbuyer_${Date.now()}@example.com`,
      phone: "+91 98888 22222",
      role: "buyer",
    });

    agentUser = await User.create({
      name: "Assigned Care Agent",
      email: `agentvoice_${Date.now()}@example.com`,
      phone: "+91 97777 33333",
      role: "customer_care",
    });

    testTicket = await Ticket.create({
      ticketNumber: `TKT-${Date.now()}-VCE01`,
      userId: customerUser._id,
      userName: customerUser.name,
      userPhone: customerUser.phone,
      subject: "Gate sensor failed - Need voice support",
      status: "open",
      priority: "high",
      category: "parking_issue",
      assignedAgent: {
        agentId: agentUser._id,
        agentName: agentUser.name,
        agentPhone: agentUser.phone,
        assignedAt: new Date(),
      },
    });
  });

  after(async () => {
    if (!dbConnected) return;
    if (testTicket) {
      await CallSession.deleteMany({ ticketId: testTicket._id });
      await Ticket.findByIdAndDelete(testTicket._id);
    }
    if (customerUser) await User.findByIdAndDelete(customerUser._id);
    if (otherCustomerUser) await User.findByIdAndDelete(otherCustomerUser._id);
    if (agentUser) await User.findByIdAndDelete(agentUser._id);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("prevents unauthorized user from requesting a call on someone else's ticket", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const { req, res } = mockReqRes(otherCustomerUser, { ticketId: testTicket._id.toString() });
    await requestCall(req, res);
    assert.equal(res.getStatusCode(), 403);
    assert.match(res.getBody().error, /only request calls for your own tickets/i);
  });

  it("prevents call request if no agent is assigned yet", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const unassignedTicket = await Ticket.create({
      ticketNumber: `TKT-${Date.now()}-UNASG`,
      userId: customerUser._id,
      userName: customerUser.name,
      subject: "Unassigned ticket",
      status: "open",
    });

    try {
      const { req, res } = mockReqRes(customerUser, { ticketId: unassignedTicket._id.toString() });
      await requestCall(req, res);
      assert.equal(res.getStatusCode(), 400);
      assert.match(res.getBody().error, /No Customer Care agent has been assigned/i);
    } finally {
      await Ticket.findByIdAndDelete(unassignedTicket._id);
    }
  });

  it("allows ticket owner to request a call with the assigned agent", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const { req, res } = mockReqRes(customerUser, { ticketId: testTicket._id.toString() });
    await requestCall(req, res);
    assert.equal(res.getStatusCode(), 201);
    const body = res.getBody();
    assert.ok(body.success);
    assert.equal(body.session.status, "requested");
    assert.equal(body.session.initiatedBy, "user");
    assert.equal(body.session.callType, "webrtc");
  });

  it("prevents duplicate active call request on the same ticket", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const { req, res } = mockReqRes(customerUser, { ticketId: testTicket._id.toString() });
    await requestCall(req, res);
    assert.equal(res.getStatusCode(), 409);
    assert.match(res.getBody().error, /already exists/i);
  });

  it("allows assigned agent to accept the call request", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const activeCall = await CallSession.findOne({ ticketId: testTicket._id, status: "requested" });
    assert.ok(activeCall);

    const { req, res } = mockReqRes(agentUser, {
      callId: activeCall._id.toString(),
      action: "accept",
    });
    await handleCallAction(req, res);
    assert.equal(res.getStatusCode(), 200);
    assert.equal(res.getBody().session.status, "in-progress");
    assert.ok(res.getBody().session.answeredAt);
  });

  it("allows participant to end the call and calculates call duration", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const inProgressCall = await CallSession.findOne({ ticketId: testTicket._id, status: "in-progress" });
    assert.ok(inProgressCall);

    // Simulate 3 seconds call time
    inProgressCall.answeredAt = new Date(Date.now() - 3000);
    await inProgressCall.save();

    const { req, res } = mockReqRes(customerUser, {
      callId: inProgressCall._id.toString(),
      action: "end",
    });
    await handleCallAction(req, res);
    assert.equal(res.getStatusCode(), 200);
    const updated = res.getBody().session;
    assert.equal(updated.status, "completed");
    assert.ok(updated.duration >= 3);
  });

  it("allows assigned agent to initiate a direct voice call to the customer", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const { req, res } = mockReqRes(agentUser, { ticketId: testTicket._id.toString() });
    await agentCallUser(req, res);
    assert.equal(res.getStatusCode(), 201);
    const body = res.getBody();
    assert.ok(body.success);
    assert.equal(body.session.status, "ringing");
    assert.equal(body.session.initiatedBy, "agent");

    // Clean up
    await CallSession.findByIdAndUpdate(body.session._id, { status: "ended" });
  });

  it("retrieves active call session for authorized participants", async (t) => {
    if (!dbConnected) {
      t.skip("MongoDB offline / sandbox network blocked");
      return;
    }
    const ringingCall = await CallSession.create({
      ticketId: testTicket._id,
      userId: customerUser._id,
      agentId: agentUser._id,
      status: "ringing",
      initiatedBy: "agent",
      startedAt: new Date(),
    });

    try {
      const { req, res } = mockReqRes(customerUser, {}, { ticketId: testTicket._id.toString() });
      await getActiveTicketCall(req, res);
      assert.equal(res.getStatusCode(), 200);
      assert.equal(res.getBody().call._id.toString(), ringingCall._id.toString());
    } finally {
      await CallSession.findByIdAndDelete(ringingCall._id);
    }
  });

  after(async () => {
    if (customerUser) await User.findByIdAndDelete(customerUser._id);
    if (otherCustomerUser) await User.findByIdAndDelete(otherCustomerUser._id);
    if (agentUser) await User.findByIdAndDelete(agentUser._id);
    if (testTicket) await Ticket.findByIdAndDelete(testTicket._id);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
});
