import React from "react";
import {
  MdPhone,
  MdPhoneInTalk,
  MdCallEnd,
  MdMic,
  MdMicOff,
  MdCheck,
  MdClose,
  MdHourglassEmpty,
} from "react-icons/md";
import { useWebRTCCall } from "../hooks/useWebRTCCall";

interface WebRTCCallControlProps {
  ticket: any;
  socket: any;
  currentUser: any;
  isAgent?: boolean;
  className?: string;
}

export const WebRTCCallControl: React.FC<WebRTCCallControlProps> = ({
  ticket,
  socket,
  currentUser,
  isAgent = false,
  className = "",
}) => {
  const {
    callStatus,
    callerInfo,
    isMuted,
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
  } = useWebRTCCall({
    ticket,
    socket,
    currentUser,
    isAgent,
  });

  if (isTicketClosed) {
    return null;
  }

  return (
    <div className={`transition-all duration-200 select-none ${className}`}>
      {/* Hidden audio element for WebRTC incoming remote stream */}
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: "none" }} />

      {/* 1. IDLE STATE: Customer Request Call / Agent Call User */}
      {callStatus === "idle" && (
        <div className="flex items-center justify-between gap-2 p-2 px-3 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isAgent ? "Browser Voice Support" : "Voice Calling"}
            </span>
            <span className="text-slate-400 text-[11px] hidden sm:inline">
              {isAgent
                ? "Direct audio call with customer"
                : hasAssignedAgent
                ? "Speak directly with your assigned agent"
                : "Assign an agent to request a call"}
            </span>
          </div>

          <div>
            {!isAgent && canRequestCall && (
              <button
                type="button"
                onClick={requestCall}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Request a browser voice call with your assigned care agent"
              >
                <MdPhone className="text-sm" />
                <span>Request Call</span>
              </button>
            )}

            {!isAgent && !hasAssignedAgent && (
              <span className="text-[11px] text-amber-500 font-medium italic">
                Agent not yet assigned
              </span>
            )}

            {isAgent && canCallUser && (
              <button
                type="button"
                onClick={callUser}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                title="Initiate browser voice call to customer"
              >
                <MdPhone className="text-sm" />
                <span>Call User</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. REQUESTING: Customer waiting for request submission */}
      {callStatus === "requesting" && (
        <div className="flex items-center justify-between p-2.5 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <span className="inline-block w-3.5 h-3.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></span>
            <span>Requesting call with agent...</span>
          </div>
        </div>
      )}

      {/* 3. WAITING FOR AGENT (Customer View) */}
      {callStatus === "waiting_for_agent" && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
            </span>
            <span className="font-bold">Waiting for Agent to Accept Call...</span>
          </div>

          <button
            type="button"
            onClick={cancelRequest}
            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
          >
            Cancel Request
          </button>
        </div>
      )}

      {/* 4. USER REQUESTED CALL (Agent View - Prominent Notification) */}
      {callStatus === "user_requested_call" && isAgent && (
        <div className="p-3 rounded-xl bg-amber-500/15 border-2 border-amber-500 text-xs flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center text-base shadow-xs">
              <MdPhoneInTalk />
            </div>
            <div>
              <div className="font-extrabold text-amber-800 dark:text-amber-300 text-sm">
                User Requested a Voice Call
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-300">
                {callerInfo?.name || ticket?.userName || "Customer"} is waiting on this ticket
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={callUser}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer pointer-events-auto"
            >
              <MdPhone className="text-sm" />
              <span>Call User</span>
            </button>
            <button
              type="button"
              onClick={declineCall}
              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-bold text-xs shadow-xs transition flex items-center gap-1 cursor-pointer pointer-events-auto"
            >
              <MdClose className="text-sm" />
              <span>Dismiss</span>
            </button>
          </div>
        </div>
      )}

      {/* 5. CALLING USER (Agent Calling Customer) */}
      {callStatus === "calling_user" && isAgent && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-600 dark:text-indigo-300 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-500"></span>
            </span>
            <span className="font-bold">Calling {ticket?.userName || "Customer"}...</span>
          </div>

          <button
            type="button"
            onClick={endCall}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer pointer-events-auto"
          >
            <MdCallEnd />
            <span>Cancel</span>
          </button>
        </div>
      )}

      {/* 6. INCOMING CALL (Customer Receiving Call from Agent) */}
      {callStatus === "incoming_call" && !isAgent && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border-2 border-emerald-500 text-xs flex flex-wrap items-center justify-between gap-3 shadow-md relative z-30">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center text-lg shadow-xs">
              <MdPhoneInTalk className="animate-bounce" />
            </div>
            <div>
              <div className="font-extrabold text-emerald-800 dark:text-emerald-300 text-sm">
                Incoming Call from Customer Care
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                Agent: <span className="font-semibold">{callerInfo?.name || ticket?.assignedAgent?.agentName || "Customer Care"}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={acceptCall}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer pointer-events-auto"
            >
              <MdCheck className="text-sm" />
              <span>Answer Call</span>
            </button>
            <button
              type="button"
              onClick={declineCall}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer pointer-events-auto"
            >
              <MdClose className="text-sm" />
              <span>Reject Call</span>
            </button>
          </div>
        </div>
      )}

      {/* 7. CONNECTING */}
      {callStatus === "connecting" && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-600 dark:text-indigo-300 text-xs font-semibold">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-3.5 h-3.5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></span>
            <span>Connecting voice stream...</span>
          </div>
        </div>
      )}

      {/* 8. CONNECTED (ACTIVE IN-CALL BAR) */}
      {callStatus === "connected" && (
        <div className="p-2.5 px-4 rounded-xl bg-emerald-600/15 border-2 border-emerald-500 dark:bg-emerald-950/40 text-xs flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <div>
              <span className="font-bold text-emerald-800 dark:text-emerald-300">In Call: </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-200 ml-1">
                {formattedDuration}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mute / Unmute Button */}
            <button
              type="button"
              onClick={toggleMute}
              className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                isMuted
                  ? "bg-amber-500 text-white hover:bg-amber-600"
                  : "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-300"
              }`}
              title={isMuted ? "Unmute microphone" : "Mute microphone"}
            >
              {isMuted ? <MdMicOff className="text-sm" /> : <MdMic className="text-sm" />}
              <span>{isMuted ? "Muted" : "Mute"}</span>
            </button>

            {/* End Call Button */}
            <button
              type="button"
              onClick={endCall}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition flex items-center gap-1 shadow-xs cursor-pointer"
              title="Hang up call"
            >
              <MdCallEnd className="text-sm" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      )}

      {/* 9. RECONNECTING */}
      {callStatus === "reconnecting" && (
        <div className="flex items-center justify-between p-2.5 px-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></span>
            <span>Audio connection interrupted, reconnecting...</span>
          </div>
          <button
            type="button"
            onClick={endCall}
            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            End
          </button>
        </div>
      )}

      {/* 10. CALL ENDED / DECLINED / BUSY */}
      {(callStatus === "ended" || callStatus === "declined" || callStatus === "busy") && (
        <div className="p-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-between">
          <span>
            {callStatus === "declined"
              ? "Call was declined."
              : callStatus === "busy"
              ? "User is currently busy on another call."
              : "Call ended."}
          </span>
        </div>
      )}

      {/* 11. ERROR */}
      {callStatus === "error" && errorMessage && (
        <div className="p-2.5 px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
          <span className="font-bold">Error:</span>
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

export default WebRTCCallControl;
