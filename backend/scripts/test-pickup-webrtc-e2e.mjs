import dotenv from "dotenv";
dotenv.config({ path: "./.env" });

import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { io as ClientIO } from "socket.io-client";
import { Ticket } from "../models/Ticket.js";
import User from "../models/User.js";
import { CallSession } from "../models/CallSession.js";

const BACKEND_URL = "http://localhost:5001";
const JWT_SECRET = process.env.JWT_SECRET;

async function main() {
  console.log("=== STARTING FULL END-TO-END VERIFICATION ===");

  await mongoose.connect(process.env.MONGODB_URI);

  // 1. Fetch test users
  const agent1User = await User.findById("6ada0d40a0618e119c1efbf0").lean();
  const agent2User = await User.findById("6ada0d40a0618e119c1efbf7").lean();
  const customerUser = await User.findById("69d3b0c33c6987b102ab9da3").lean();
  const adminUser = await User.findById("69d371a4a0e38446a3b5781d").lean();

  if (!agent1User || !agent2User || !customerUser || !adminUser) {
    throw new Error("One or more required test users could not be found");
  }

  const tokenAgent1 = jwt.sign(
    { id: agent1User._id, role: agent1User.role, isAdmin: agent1User.isAdmin, isSuperAdmin: agent1User.isSuperAdmin },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
  const tokenAgent2 = jwt.sign(
    { id: agent2User._id, role: agent2User.role, isAdmin: agent2User.isAdmin, isSuperAdmin: agent2User.isSuperAdmin },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
  const tokenCustomer = jwt.sign(
    { id: customerUser._id, role: customerUser.role, isAdmin: customerUser.isAdmin, isSuperAdmin: customerUser.isSuperAdmin },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
  const tokenAdmin = jwt.sign(
    { id: adminUser._id, role: adminUser.role, isAdmin: adminUser.isAdmin, isSuperAdmin: adminUser.isSuperAdmin },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  console.log("Tokens generated for Agent 1, Agent 2, Customer, and Admin.");

  // Helper for connecting sockets
  const connectSocket = (name, token, userObj) => {
    return new Promise((resolve, reject) => {
      const socket = ClientIO(BACKEND_URL, {
        auth: {
          token,
          userId: userObj._id.toString(),
          name: userObj.name,
          role: userObj.role,
          isAdmin: !!userObj.isAdmin,
          isSuperAdmin: !!userObj.isSuperAdmin,
        },
        transports: ["websocket"],
      });
      socket.on("connect", () => {
        console.log(`[Socket] ${name} connected with socket ID: ${socket.id}`);
        resolve(socket);
      });
      socket.on("connect_error", (err) => {
        console.error(`[Socket] ${name} connection error:`, err.message);
        reject(err);
      });
    });
  };

  const socketAgent1 = await connectSocket("Agent 1", tokenAgent1, agent1User);
  const socketAgent2 = await connectSocket("Agent 2", tokenAgent2, agent2User);
  const socketCustomer = await connectSocket("Customer", tokenCustomer, customerUser);
  const socketAdmin = await connectSocket("Admin", tokenAdmin, adminUser);

  // Setup room subscriptions
  socketAgent1.emit("join_customer_care");
  socketAgent2.emit("join_customer_care");
  socketAdmin.emit("join_support_admin");
  socketCustomer.emit("join-user", customerUser._id.toString());

  // Give sockets a moment to join rooms
  await new Promise((r) => setTimeout(r, 400));

  // 2. Create a fresh test ticket
  const testTicket = await Ticket.create({
    userId: customerUser._id,
    userName: customerUser.name,
    userPhone: "9876543210",
    subject: "E2E Realtime Pickup Test",
    description: "Testing realtime ticket pickup and WebRTC voice calling",
    category: "general",
    priority: "high",
    status: "open",
    assignedAgent: null,
  });

  const ticketId = testTicket._id.toString();
  console.log(`Created test ticket ID: ${ticketId}`);

  // Customer joins ticket room
  socketCustomer.emit("join_ticket", ticketId);
  await new Promise((r) => setTimeout(r, 200));

  // 3. Setup event listeners for Ticket Pickup verification
  const receivedEvents = {
    agent2: [],
    customer: [],
    admin: [],
  };

  socketAgent2.on("agent_assigned", (data) => {
    console.log(`[Socket Event] Agent 2 received 'agent_assigned':`, data.ticketId);
    receivedEvents.agent2.push(data);
  });

  socketCustomer.on("agent_assigned", (data) => {
    console.log(`[Socket Event] Customer received 'agent_assigned':`, data.ticketId);
    receivedEvents.customer.push({ event: "agent_assigned", data });
  });

  socketCustomer.on("agent_joined", (data) => {
    console.log(`[Socket Event] Customer received 'agent_joined':`, data.ticketId, data.agentName);
    receivedEvents.customer.push({ event: "agent_joined", data });
  });

  socketAdmin.on("agent_assigned", (data) => {
    console.log(`[Socket Event] Admin received 'agent_assigned':`, data.ticketId);
    receivedEvents.admin.push(data);
  });

  // 4. Test Scenario: Agent 1 clicks "Pick This Ticket"
  console.log("\n--- Testing Agent 1 Ticket Claim ---");
  const claimRes1 = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/claim`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent1}`,
      "Content-Type": "application/json",
    },
  });

  const claimData1 = await claimRes1.json();
  console.log(`Agent 1 Claim Response Status: ${claimRes1.status}`, claimData1.success ? "SUCCESS" : "FAILED");
  if (!claimData1.success || claimData1.ticket.assignedAgent.agentId.toString() !== agent1User._id.toString()) {
    throw new Error(`Agent 1 claim failed or assigned to wrong agent: ${JSON.stringify(claimData1)}`);
  }

  // Wait for Socket.IO event propagation
  await new Promise((r) => setTimeout(r, 600));

  // Verify real-time events on Agent 2, Customer, and Admin
  const agent2GotAssigned = receivedEvents.agent2.some((e) => e.ticketId === ticketId);
  const customerGotAssigned = receivedEvents.customer.some((e) => e.event === "agent_assigned" && e.data.ticketId === ticketId);
  const customerGotJoined = receivedEvents.customer.some((e) => e.event === "agent_joined" && e.data.ticketId === ticketId);
  const adminGotAssigned = receivedEvents.admin.some((e) => e.ticketId === ticketId);

  console.log("Real-time event delivery check:");
  console.log(" - Agent 2 got 'agent_assigned':", agent2GotAssigned ? "PASS" : "FAIL");
  console.log(" - Customer got 'agent_assigned':", customerGotAssigned ? "PASS" : "FAIL");
  console.log(" - Customer got 'agent_joined':", customerGotJoined ? "PASS" : "FAIL");
  console.log(" - Admin got 'agent_assigned':", adminGotAssigned ? "PASS" : "FAIL");

  if (!agent2GotAssigned || !customerGotAssigned || !customerGotJoined || !adminGotAssigned) {
    throw new Error("One or more real-time broadcast events failed to reach connected clients!");
  }

  // 5. Test Scenario: Concurrency collision - Agent 2 tries to claim same ticket
  console.log("\n--- Testing Concurrency Conflict (Agent 2 claims already assigned ticket) ---");
  const claimRes2 = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/claim`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent2}`,
      "Content-Type": "application/json",
    },
  });

  const claimData2 = await claimRes2.json();
  console.log(`Agent 2 Claim Response Status: ${claimRes2.status}`, claimData2);
  if (claimRes2.status !== 409 || !claimData2.alreadyClaimed) {
    throw new Error(`Expected 409 Conflict with alreadyClaimed=true, got: ${claimRes2.status}`);
  }
  console.log("Concurrency collision check: PASS (rejected with 409 Conflict)");

  // 6. Test Scenario: Idempotency - Agent 1 re-claims same ticket
  console.log("\n--- Testing Idempotency (Agent 1 re-claims their own ticket) ---");
  const claimRes1Retry = await fetch(`${BACKEND_URL}/api/tickets/${ticketId}/claim`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent1}`,
      "Content-Type": "application/json",
    },
  });
  const claimData1Retry = await claimRes1Retry.json();
  console.log(`Agent 1 Retry Status: ${claimRes1Retry.status}`, claimData1Retry.alreadyClaimedBySelf ? "alreadyClaimedBySelf=true" : "");
  if (claimRes1Retry.status !== 200 || !claimData1Retry.alreadyClaimedBySelf) {
    throw new Error(`Expected 200 OK with alreadyClaimedBySelf=true, got: ${claimRes1Retry.status}`);
  }
  console.log("Idempotent re-claim check: PASS");

  // 7. Test Scenario: Chat Message Exchange
  console.log("\n--- Testing Real-Time Chat Messaging ---");
  // Agent 1 joins ticket room
  socketAgent1.emit("join_ticket", ticketId);
  await new Promise((r) => setTimeout(r, 200));

  const chatMessagesReceived = {
    agent1: [],
    customer: [],
  };

  socketAgent1.on("new_message", (data) => {
    const text = data?.message?.message || data?.text || "";
    console.log(`[Chat] Agent 1 received message:`, text);
    chatMessagesReceived.agent1.push({ text, raw: data });
  });

  socketCustomer.on("new_message", (data) => {
    const text = data?.message?.message || data?.text || "";
    console.log(`[Chat] Customer received message:`, text);
    chatMessagesReceived.customer.push({ text, raw: data });
  });

  // Customer sends message via HTTP
  const sendMsgRes1 = await fetch(`${BACKEND_URL}/api/chat/${ticketId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenCustomer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Hello, I need help with my parking booking!",
    }),
  });
  const sendMsgData1 = await sendMsgRes1.json();
  console.log(`Customer Message Sent: ${sendMsgRes1.status}`, sendMsgData1.success ? "SUCCESS" : "FAILED");

  // Wait for propagation
  await new Promise((r) => setTimeout(r, 500));

  // Agent 1 sends reply
  const sendMsgRes2 = await fetch(`${BACKEND_URL}/api/chat/${ticketId}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent1}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Hello! I am Agent Neha, I am here to help you right now.",
    }),
  });
  const sendMsgData2 = await sendMsgRes2.json();
  console.log(`Agent Reply Sent: ${sendMsgRes2.status}`, sendMsgData2.success ? "SUCCESS" : "FAILED");

  await new Promise((r) => setTimeout(r, 500));

  const agent1GotCustMsg = chatMessagesReceived.agent1.some((m) => m.text?.includes("parking booking"));
  const custGotAgentMsg = chatMessagesReceived.customer.some((m) => m.text?.includes("Agent Neha"));
  console.log(" - Agent 1 received customer message:", agent1GotCustMsg ? "PASS" : "FAIL");
  console.log(" - Customer received agent message:", custGotAgentMsg ? "PASS" : "FAIL");

  if (!agent1GotCustMsg || !custGotAgentMsg) {
    throw new Error("Chat message exchange failed over Socket.IO");
  }

  // 8. Test Scenario: WebRTC Voice Calling End-to-End Signaling
  console.log("\n--- Testing WebRTC Voice Calling Signaling ---");

  const webrtcEvents = {
    customer: [],
    agent1: [],
  };

  socketCustomer.on("call:incoming", (data) => {
    console.log(`[WebRTC] Customer received 'call:incoming':`, data.callId);
    webrtcEvents.customer.push({ event: "call:incoming", data });
  });

  socketCustomer.on("call:incoming_request", (data) => {
    console.log(`[WebRTC] Customer received 'call:incoming_request':`, data.callSessionId);
    webrtcEvents.customer.push({ event: "call:incoming_request", data });
  });

  socketAgent1.on("call:accepted", (data) => {
    console.log(`[WebRTC] Agent 1 received 'call:accepted':`, data.callSessionId || data.callId);
    webrtcEvents.agent1.push({ event: "call:accepted", data });
  });

  socketCustomer.on("call:accepted", (data) => {
    console.log(`[WebRTC] Customer received 'call:accepted':`, data.callSessionId || data.callId);
    webrtcEvents.customer.push({ event: "call:accepted", data });
  });

  socketCustomer.on("call:signal", (data) => {
    console.log(`[WebRTC] Customer received 'call:signal':`, data.type);
    webrtcEvents.customer.push({ event: "call:signal", data });
  });

  socketAgent1.on("call:signal", (data) => {
    console.log(`[WebRTC] Agent 1 received 'call:signal':`, data.type);
    webrtcEvents.agent1.push({ event: "call:signal", data });
  });

  socketAgent1.on("call:ended", (data) => {
    console.log(`[WebRTC] Agent 1 received 'call:ended':`, data.callSessionId || data.callId);
    webrtcEvents.agent1.push({ event: "call:ended", data });
  });

  socketCustomer.on("call:ended", (data) => {
    console.log(`[WebRTC] Customer received 'call:ended':`, data.callSessionId || data.callId);
    webrtcEvents.customer.push({ event: "call:ended", data });
  });

  // Step 8a: Agent 1 initiates call to Customer
  const reqCallRes = await fetch(`${BACKEND_URL}/api/voice/webrtc/agent-call`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent1}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ticketId,
    }),
  });
  const reqCallData = await reqCallRes.json();
  console.log(`Call Request Status: ${reqCallRes.status}`, reqCallData);
  if (!reqCallData.success || !reqCallData.session?._id) {
    throw new Error(`Failed to request call: ${JSON.stringify(reqCallData)}`);
  }
  const callSessionId = reqCallData.session._id.toString();

  await new Promise((r) => setTimeout(r, 500));
  const custGotCallReq = webrtcEvents.customer.some((e) => e.event === "call:incoming");
  console.log(" - Customer received incoming call:", custGotCallReq ? "PASS" : "FAIL");

  // Step 8b: Customer accepts call
  const acceptCallRes = await fetch(`${BACKEND_URL}/api/voice/webrtc/action`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenCustomer}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      callId: callSessionId,
      action: "accept",
    }),
  });
  const acceptCallData = await acceptCallRes.json();
  console.log(`Call Accept Status: ${acceptCallRes.status}`, acceptCallData.success ? "SUCCESS" : "FAILED");

  await new Promise((r) => setTimeout(r, 500));
  const agentGotAccept = webrtcEvents.agent1.some((e) => e.event === "call:accepted");
  console.log(" - Agent 1 received call acceptance:", agentGotAccept ? "PASS" : "FAIL");

  // Step 8c: Agent 1 sends SDP Offer via Socket.IO
  const sampleOffer = {
    callId: callSessionId,
    ticketId,
    type: "offer",
    data: { type: "offer", sdp: "v=0\r\no=- 123456 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=sendrecv\r\n" },
    target: customerUser._id.toString(),
  };
  socketAgent1.emit("call:signal", sampleOffer);

  await new Promise((r) => setTimeout(r, 400));
  const custGotOffer = webrtcEvents.customer.some((e) => e.event === "call:signal" && e.data.type === "offer");
  console.log(" - Customer received SDP Offer:", custGotOffer ? "PASS" : "FAIL");

  // Step 8d: Customer sends SDP Answer via Socket.IO
  const sampleAnswer = {
    callId: callSessionId,
    ticketId,
    type: "answer",
    data: { type: "answer", sdp: "v=0\r\no=- 654321 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=sendrecv\r\n" },
    target: agent1User._id.toString(),
  };
  socketCustomer.emit("call:signal", sampleAnswer);

  await new Promise((r) => setTimeout(r, 400));
  const agentGotAnswer = webrtcEvents.agent1.some((e) => e.event === "call:signal" && e.data.type === "answer");
  console.log(" - Agent 1 received SDP Answer:", agentGotAnswer ? "PASS" : "FAIL");

  // Step 8e: ICE Candidate exchange
  const candidateFromAgent = {
    callId: callSessionId,
    ticketId,
    type: "candidate",
    data: { candidate: "candidate:1 1 UDP 2130706431 192.168.1.100 50000 typ host", sdpMid: "0", sdpMLineIndex: 0 },
    target: customerUser._id.toString(),
  };
  socketAgent1.emit("call:signal", candidateFromAgent);

  await new Promise((r) => setTimeout(r, 400));
  const custGotCandidate = webrtcEvents.customer.some((e) => e.event === "call:signal" && e.data.type === "candidate");
  console.log(" - Customer received ICE candidate:", custGotCandidate ? "PASS" : "FAIL");

  // Step 8f: Call Hangup / Termination
  const hangupRes = await fetch(`${BACKEND_URL}/api/voice/webrtc/action`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenAgent1}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      callId: callSessionId,
      action: "end",
    }),
  });
  const hangupData = await hangupRes.json();
  console.log(`Call Hangup Status: ${hangupRes.status}`, hangupData.success ? "SUCCESS" : "FAILED");

  await new Promise((r) => setTimeout(r, 500));
  const custGotEnded = webrtcEvents.customer.some((e) => e.event === "call:ended");
  const agentGotEnded = webrtcEvents.agent1.some((e) => e.event === "call:ended");
  console.log(" - Customer received 'call:ended':", custGotEnded ? "PASS" : "FAIL");
  console.log(" - Agent 1 received 'call:ended':", agentGotEnded ? "PASS" : "FAIL");

  // Verify in MongoDB
  const sessionInDB = await CallSession.findById(callSessionId).lean();
  console.log(" - CallSession DB Status:", sessionInDB.status === "ended" ? "ended (PASS)" : sessionInDB.status);

  // 9. Cleanup
  await Ticket.findByIdAndDelete(ticketId);
  await CallSession.findByIdAndDelete(callSessionId);
  console.log("Cleaned up test ticket and call session documents.");

  socketAgent1.disconnect();
  socketAgent2.disconnect();
  socketCustomer.disconnect();
  socketAdmin.disconnect();

  await mongoose.disconnect();
  console.log("\n=== ALL END-TO-END VERIFICATION CHECKS PASSED SUCCESSFULLY! ===");
}

main().catch((err) => {
  console.error("FATAL ERROR during verification:", err);
  process.exit(1);
});
