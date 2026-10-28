import { useState, useEffect, useRef, useCallback } from "react";
import { voiceApi } from "../services/api";

export type CallStatus =
  | "idle"
  | "requesting"
  | "waiting_for_agent"
  | "user_requested_call"
  | "calling_user"
  | "incoming_call"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "ended"
  | "declined"
  | "busy"
  | "error";

interface CallerInfo {
  id?: string;
  name?: string;
  role?: string;
}

interface UseWebRTCCallProps {
  ticket: {
    _id: string;
    status?: string;
    userId?: string;
    assignedAgent?: { agentId?: string; agentName?: string };
    userName?: string;
    [key: string]: any;
  } | null;
  socket: any;
  currentUser: {
    _id?: string;
    id?: string;
    name?: string;
    role?: string;
    [key: string]: any;
  } | null;
  isAgent?: boolean;
}

export function useWebRTCCall({
  ticket,
  socket,
  currentUser,
  isAgent = false,
}: UseWebRTCCallProps) {
  const [callStatus, setCallStatus] = useState<CallStatus>("idle");
  const [callSession, setCallSession] = useState<any>(null);
  const [callerInfo, setCallerInfo] = useState<CallerInfo | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string>("");

  const localStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const queuedCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const durationTimerRef = useRef<any>(null);
  const statusResetTimerRef = useRef<any>(null);
  const callSessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const ringtoneTimerRef = useRef<any>(null);

  // Keep ref in sync & helper to normalize session IDs
  const setNormalizedSession = useCallback((session: any) => {
    if (!session) {
      setCallSession(null);
      callSessionRef.current = null;
      return;
    }
    const id = session._id || session.callId;
    const normalized = {
      ...session,
      _id: id,
      callId: id,
    };
    setCallSession(normalized);
    callSessionRef.current = normalized;
  }, []);

  const getCallId = useCallback(() => {
    return (
      callSession?._id ||
      callSession?.callId ||
      callSessionRef.current?._id ||
      callSessionRef.current?.callId ||
      null
    );
  }, [callSession]);

  useEffect(() => {
    if (callSession) {
      callSessionRef.current = callSession;
    }
  }, [callSession]);

  // Gentle ringtone generator using Web Audio API (no external asset needed)
  const startRingtone = useCallback(() => {
    try {
      if (typeof window === "undefined") return;
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      const playChime = () => {
        try {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const gain = ctx.createGain();

          osc1.type = "sine";
          osc2.type = "sine";
          osc1.frequency.setValueAtTime(440, ctx.currentTime); // A4
          osc2.frequency.setValueAtTime(554.37, ctx.currentTime); // C#5

          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);

          osc1.connect(gain);
          osc2.connect(gain);
          gain.connect(ctx.destination);

          osc1.start();
          osc2.start();
          osc1.stop(ctx.currentTime + 1.2);
          osc2.stop(ctx.currentTime + 1.2);
        } catch {}
      };

      playChime();
      ringtoneTimerRef.current = setInterval(playChime, 3000);
    } catch {}
  }, []);

  const stopRingtone = useCallback(() => {
    if (ringtoneTimerRef.current) {
      clearInterval(ringtoneTimerRef.current);
      ringtoneTimerRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
  }, []);

  // Duration Timer
  useEffect(() => {
    if (callStatus === "connected") {
      setCallDuration(0);
      durationTimerRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
        durationTimerRef.current = null;
      }
    }
    return () => {
      if (durationTimerRef.current) clearInterval(durationTimerRef.current);
    };
  }, [callStatus]);

  // Clean up WebRTC tracks and peer connection
  const cleanupMediaAndPeer = useCallback(() => {
    stopRingtone();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }

    if (peerConnectionRef.current) {
      try {
        peerConnectionRef.current.close();
      } catch {}
      peerConnectionRef.current = null;
    }

    queuedCandidatesRef.current = [];
    setIsMuted(false);

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  }, [stopRingtone]);

  // Revert status to idle after a brief message
  const setTemporaryStatus = useCallback((status: CallStatus, errorMsg = "", delay = 4000) => {
    setCallStatus(status);
    if (errorMsg) setErrorMessage(errorMsg);
    cleanupMediaAndPeer();

    if (statusResetTimerRef.current) clearTimeout(statusResetTimerRef.current);
    statusResetTimerRef.current = setTimeout(() => {
      setCallStatus("idle");
      setErrorMessage("");
      setCallSession(null);
      setCallerInfo(null);
    }, delay);
  }, [cleanupMediaAndPeer]);

  // Acquire local microphone with user permissions
  const acquireMicrophone = useCallback(async (): Promise<MediaStream> => {
    if (localStreamRef.current) return localStreamRef.current;

    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        throw new Error("Voice calling is not supported in this browser.");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      return stream;
    } catch (err: any) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        throw new Error("Microphone permission was denied. Please allow microphone access in your browser settings.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        throw new Error("No microphone was found on this device.");
      } else {
        throw new Error(err.message || "Failed to access microphone.");
      }
    }
  }, []);

  // Initialize RTCPeerConnection
  const setupPeerConnection = useCallback(async (ticketId: string, currentCallId: string): Promise<RTCPeerConnection> => {
    cleanupMediaAndPeer();

    // Fetch ICE servers securely from backend
    let iceServers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
    try {
      const res = await voiceApi.getIceServers();
      if (res?.iceServers && Array.isArray(res.iceServers)) {
        iceServers = res.iceServers;
      }
    } catch (e) {
      console.warn("[WebRTC] Using fallback STUN servers:", e);
    }

    const pc = new RTCPeerConnection({ iceServers });
    peerConnectionRef.current = pc;

    // Attach local audio tracks
    const stream = await acquireMicrophone();
    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    // Handle remote track with stream or standalone track fallback
    pc.ontrack = (event) => {
      const incomingStream =
        (event.streams && event.streams[0]) || new MediaStream([event.track]);
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = incomingStream;
        remoteAudioRef.current.play().catch((err) => {
          console.warn("[WebRTC] Autoplay prevented, waiting for user gesture:", err);
        });
      }
    };

    // Forward ICE candidates with target recipient
    pc.onicecandidate = (event) => {
      if (event.candidate && socket) {
        const targetUserId = isAgent ? ticket?.userId : ticket?.assignedAgent?.agentId;
        socket.emit("call:signal", {
          ticketId,
          callId: currentCallId,
          type: "candidate",
          data: event.candidate,
          target: targetUserId,
        });
      }
    };

    // Connection state changes
    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
        stopRingtone();
        setCallStatus("connected");
      } else if (state === "disconnected") {
        setCallStatus("reconnecting");
      } else if (state === "failed") {
        setTemporaryStatus("error", "Call connection failed. Please check network settings.");
      } else if (state === "closed") {
        cleanupMediaAndPeer();
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (state === "connected" || state === "completed") {
        stopRingtone();
        setCallStatus("connected");
      } else if (state === "disconnected") {
        setCallStatus("reconnecting");
      } else if (state === "failed") {
        setTemporaryStatus("error", "Call connection failed. STUN traversal unsuccessful.");
      }
    };

    return pc;
  }, [cleanupMediaAndPeer, acquireMicrophone, socket, stopRingtone, setTemporaryStatus]);

  // Check initial active call on load
  useEffect(() => {
    if (!ticket?._id) {
      setCallStatus("idle");
      setCallSession(null);
      cleanupMediaAndPeer();
      return;
    }

    let isMounted = true;
    voiceApi
      .getActiveCall(ticket._id)
      .then((res) => {
        if (!isMounted || !res?.call) return;
        const call = res.call;
        setNormalizedSession(call);

        if (call.status === "requested") {
          if (isAgent) {
            setCallStatus("user_requested_call");
            setCallerInfo({ name: ticket.userName || "Customer", role: "buyer" });
            // Do NOT start ringing on call request (Requirement 2)
          } else {
            setCallStatus("waiting_for_agent");
          }
        } else if (call.status === "ringing") {
          if (isAgent) {
            setCallStatus("calling_user");
          } else {
            setCallStatus("incoming_call");
            setCallerInfo({ name: ticket.assignedAgent?.agentName || "Customer Care Agent", role: "agent" });
            startRingtone();
          }
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [ticket?._id, isAgent, cleanupMediaAndPeer, startRingtone, setNormalizedSession]);

  // Handle incoming Socket.IO events for call signaling and state sync
  useEffect(() => {
    if (!socket || !ticket?._id) return;

    // Customer requested a call (received by agent)
    const handleIncomingRequest = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      setNormalizedSession(data);
      if (isAgent) {
        setCallStatus("user_requested_call");
        setCallerInfo(data.caller || { name: "Customer", role: "buyer" });
        // Do NOT start ringing on call request (Requirement 2)
      }
    };

    // Agent initiated a call to user (received by customer)
    const handleIncomingCall = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      setNormalizedSession(data);
      if (!isAgent) {
        setCallStatus("incoming_call");
        setCallerInfo(data.caller || { name: "Customer Care Agent", role: "agent" });
        startRingtone();
      }
    };

    // Call was accepted by either party -> Start WebRTC peer connection
    const handleCallAccepted = async (data: any) => {
      if (data.ticketId !== ticket._id) return;
      stopRingtone();
      setCallStatus("connecting");

      try {
        const currentCallId = data.callId || callSessionRef.current?._id;
        const pc = await setupPeerConnection(ticket._id, currentCallId);

        // If current user is the one who accepts (or agent), create Offer to initiate handshake
        if (isAgent) {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
          });
          await pc.setLocalDescription(offer);

          const targetUserId = isAgent ? ticket?.userId : ticket?.assignedAgent?.agentId;
          socket.emit("call:signal", {
            ticketId: ticket._id,
            callId: currentCallId,
            type: "offer",
            data: offer,
            target: targetUserId,
          });
        }
      } catch (err: any) {
        console.error("[WebRTC] Error initiating peer connection after accept:", err);
        setTemporaryStatus("error", err.message || "Failed to establish audio call.");
      }
    };

    // WebRTC Signaling data exchange (Offer, Answer, ICE Candidate)
    const handleSignal = async (payload: any) => {
      if (payload.ticketId !== ticket._id) return;
      const { type, data, callId } = payload;

      try {
        let pc = peerConnectionRef.current;

        // Received Offer
        if (type === "offer") {
          if (!pc) {
            pc = await setupPeerConnection(ticket._id, callId);
          }

          await pc.setRemoteDescription(new RTCSessionDescription(data));

          // Drain any queued candidates
          if (queuedCandidatesRef.current.length > 0) {
            for (const candidate of queuedCandidatesRef.current) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
              } catch (e) {
                console.warn("[WebRTC] Error adding buffered ICE candidate:", e);
              }
            }
            queuedCandidatesRef.current = [];
          }

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          const targetUserId = isAgent ? ticket?.userId : ticket?.assignedAgent?.agentId;
          socket.emit("call:signal", {
            ticketId: ticket._id,
            callId,
            type: "answer",
            data: answer,
            target: targetUserId,
          });
        }
        // Received Answer
        else if (type === "answer") {
          if (pc && pc.signalingState !== "stable") {
            await pc.setRemoteDescription(new RTCSessionDescription(data));

            // Drain queued candidates
            if (queuedCandidatesRef.current.length > 0) {
              for (const candidate of queuedCandidatesRef.current) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(candidate));
                } catch (e) {
                  console.warn("[WebRTC] Error adding buffered ICE candidate:", e);
                }
              }
              queuedCandidatesRef.current = [];
            }
          }
        }
        // Received ICE Candidate
        else if (type === "candidate" && data) {
          if (pc && pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data));
            } catch (e) {
              console.warn("[WebRTC] Error adding received ICE candidate:", e);
            }
          } else {
            queuedCandidatesRef.current.push(data);
          }
        }
      } catch (err: any) {
        console.error("[WebRTC] Signal handling error:", type, err);
      }
    };

    // Remote peer changed mute status
    const handlePeerMute = ({ isMuted: peerMuted }: any) => {
      // Optional state or visual indicator for peer mute
    };

    // Call was declined
    const handleCallDeclined = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      stopRingtone();
      setTemporaryStatus("declined", isAgent ? "Customer declined the call." : "Agent is currently unavailable.");
    };

    // Call request was cancelled by caller
    const handleCallCancelled = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      stopRingtone();
      setTemporaryStatus("idle", "Call request was cancelled.");
    };

    // Call ended
    const handleCallEnded = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      stopRingtone();
      setTemporaryStatus("ended", "Call ended.");
    };

    // Peer disconnected
    const handlePeerDisconnected = (data: any) => {
      if (data.ticketId !== ticket._id) return;
      stopRingtone();
      setTemporaryStatus("ended", "Call ended: The other participant disconnected.");
    };

    // Register socket listeners
    socket.on("call:incoming_request", handleIncomingRequest);
    socket.on("call:incoming", handleIncomingCall);
    socket.on("call:accepted", handleCallAccepted);
    socket.on("call:signal", handleSignal);
    socket.on("call:peer_mute_change", handlePeerMute);
    socket.on("call:declined", handleCallDeclined);
    socket.on("call:cancelled", handleCallCancelled);
    socket.on("call:ended", handleCallEnded);
    socket.on("call:peer_disconnected", handlePeerDisconnected);

    return () => {
      socket.off("call:incoming_request", handleIncomingRequest);
      socket.off("call:incoming", handleIncomingCall);
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call:signal", handleSignal);
      socket.off("call:peer_mute_change", handlePeerMute);
      socket.off("call:declined", handleCallDeclined);
      socket.off("call:cancelled", handleCallCancelled);
      socket.off("call:ended", handleCallEnded);
      socket.off("call:peer_disconnected", handlePeerDisconnected);
    };
  }, [socket, ticket?._id, isAgent, setupPeerConnection, stopRingtone, setTemporaryStatus]);

  // Clean up on component unmount
  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
      if (statusResetTimerRef.current) clearTimeout(statusResetTimerRef.current);
    };
  }, [cleanupMediaAndPeer]);

  // ================= ACTION HANDLERS =================

  // 1. Customer Requests a Call
  const requestCall = useCallback(async () => {
    if (!ticket?._id) return;
    setErrorMessage("");
    setCallStatus("requesting");

    try {
      const res = await voiceApi.requestCall(ticket._id);
      if (res?.session) {
        setNormalizedSession(res.session);
        setCallStatus("waiting_for_agent");
      }
    } catch (err: any) {
      setTemporaryStatus("error", err?.error || err?.message || "Failed to request call.");
    }
  }, [ticket?._id, setNormalizedSession, setTemporaryStatus]);

  // 2. Agent Initiates Call to Customer
  const callUser = useCallback(async () => {
    if (!ticket?._id) return;
    setErrorMessage("");
    setCallStatus("connecting");

    try {
      // First ensure microphone permission is available
      await acquireMicrophone();

      const res = await voiceApi.agentCallUser(ticket._id);
      if (res?.session) {
        setNormalizedSession(res.session);
        setCallStatus("calling_user");
      }
    } catch (err: any) {
      setTemporaryStatus("error", err?.error || err?.message || "Failed to initiate call.");
    }
  }, [ticket?._id, acquireMicrophone, setNormalizedSession, setTemporaryStatus]);

  // 3. Accept Incoming Call or Request
  const acceptCall = useCallback(async () => {
    const currentCallId = getCallId();
    if (!currentCallId || !ticket?._id) return;

    stopRingtone();
    setCallStatus("connecting");

    try {
      // Ensure microphone permission is available before accepting
      await acquireMicrophone();

      await voiceApi.callAction(currentCallId, "accept");
    } catch (err: any) {
      setTemporaryStatus("error", err?.error || err?.message || "Failed to accept call.");
    }
  }, [getCallId, ticket?._id, stopRingtone, acquireMicrophone, setTemporaryStatus]);

  // 4. Decline Call or Request
  const declineCall = useCallback(async () => {
    const currentCallId = getCallId();
    stopRingtone();

    if (currentCallId) {
      try {
        await voiceApi.callAction(currentCallId, "decline");
      } catch {}
    }
    setTemporaryStatus("idle");
  }, [getCallId, stopRingtone, setTemporaryStatus]);

  // 5. Cancel Pending Request (by Customer)
  const cancelRequest = useCallback(async () => {
    const currentCallId = getCallId();
    if (currentCallId) {
      try {
        await voiceApi.callAction(currentCallId, "cancel");
      } catch {}
    }
    setTemporaryStatus("idle");
  }, [getCallId, setTemporaryStatus]);

  // 6. Toggle Microphone Mute
  const toggleMute = useCallback(() => {
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        const nextMute = !isMuted;
        audioTrack.enabled = !nextMute;
        setIsMuted(nextMute);

        if (socket && ticket?._id) {
          socket.emit("call:mute", {
            ticketId: ticket._id,
            isMuted: nextMute,
          });
        }
      }
    }
  }, [isMuted, socket, ticket?._id]);

  // 7. End Active Call (Hangup)
  const endCall = useCallback(async () => {
    const currentCallId = getCallId();
    stopRingtone();

    if (currentCallId) {
      try {
        await voiceApi.callAction(currentCallId, "end");
      } catch {}
    }

    if (socket && ticket?._id) {
      socket.emit("call:hangup", {
        ticketId: ticket._id,
        callId: currentCallId,
      });
    }

    setTemporaryStatus("ended", "Call ended.");
  }, [getCallId, stopRingtone, socket, ticket?._id, setTemporaryStatus]);

  // Format MM:SS duration string
  const formattedDuration = `${String(Math.floor(callDuration / 60)).padStart(2, "0")}:${String(
    callDuration % 60
  ).padStart(2, "0")}`;

  const isTicketClosed = ticket?.status === "closed" || ticket?.status === "resolved";
  const hasAssignedAgent = Boolean(ticket?.assignedAgent?.agentId);
  const canRequestCall = !isTicketClosed && hasAssignedAgent && callStatus === "idle";
  const canCallUser = isAgent && !isTicketClosed && Boolean(ticket?.userId) && (callStatus === "idle" || callStatus === "user_requested_call");

  return {
    callStatus,
    callSession,
    callerInfo,
    isMuted,
    callDuration,
    formattedDuration,
    errorMessage,
    remoteAudioRef,
    canRequestCall,
    canCallUser,
    hasAssignedAgent,
    isTicketClosed,
    requestCall,
    callUser,
    acceptCall,
    declineCall,
    cancelRequest,
    toggleMute,
    endCall,
  };
}
