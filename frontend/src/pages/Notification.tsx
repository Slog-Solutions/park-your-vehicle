import React, { useState, useEffect } from "react";
import api from "../utils/api";
import { Send, Bell, User, CheckCircle2, AlertCircle, Sparkles } from "lucide-react";

interface UserItem {
  _id: string;
  fullname: { firstname: string; lastname: string };
  email: string;
  name?: string;
}

const Notification: React.FC = () => {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetType, setTargetType] = useState("deviceToken"); // deviceToken, username, email, userId, fullName, selectedUsers, allUsers
  const [targetValue, setTargetValue] = useState("");
  const [users, setUsers] = useState<UserItem[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Fetch all users from backend
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await api.get<{ users: UserItem[] }>("/admin/users");
        setUsers(res.data.users || []);
      } catch (err) {
        console.error(err);
        setErrorMsg("Failed to load users.");
      }
    };
    fetchUsers();
  }, []);

  const toggleUserSelection = (userId: string) => {
    setSelectedUsers((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  };

  const handleSendNotification = async () => {
    if (!title || !body) {
      setErrorMsg("Title and body are required.");
      return;
    }

    if (
      targetType !== "allUsers" &&
      targetType !== "selectedUsers" &&
      !targetValue
    ) {
      setErrorMsg("Please enter a target value.");
      return;
    }

    if (targetType === "selectedUsers" && selectedUsers.length === 0) {
      setErrorMsg("Please select at least one user.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const payload: Record<string, any> = { title, body };

      if (targetType === "allUsers") {
        payload.allUsers = true;
      } else if (targetType === "selectedUsers") {
        payload.userIds = selectedUsers;
      } else {
        payload[targetType] = targetValue;
      }

      await api.post("/admin/firebase", payload);

      setSuccessMsg("Notification sent successfully!");
      setTitle("");
      setBody("");
      setTargetValue("");
      setSelectedUsers([]);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.response?.data?.message || "Failed to send notification.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto animate-in fade-in duration-300">
      {/* Header Info */}
      <div className="mb-6">
        <h2 className="text-2xl font-black text-slate-805 dark:text-white tracking-tight flex items-center gap-2">
          <Bell className="w-6 h-6 text-rose-500 animate-pulse" />
          FCM Notification Desk
        </h2>
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
          Broadcast instant push notifications via Firebase Cloud Messaging.
        </p>
      </div>

      {/* Main Panel */}
      <div className="glass-card rounded-3xl border border-slate-200 dark:border-white/10 p-6 shadow-2xl bg-white dark:bg-slate-900/20 space-y-5">
        
        {/* Title */}
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">
            Notification Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-850 dark:text-white placeholder-slate-450 dark:placeholder-slate-500 focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
            placeholder="Enter announcement title..."
          />
        </div>

        {/* Body */}
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">
            Message Body *
          </label>
<<<<<<< HEAD
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-850 dark:text-white placeholder-slate-455 dark:placeholder-slate-500 focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
            placeholder="Write message details..."
          />
=======
          <div className="border p-2 rounded-md max-h-48 overflow-y-auto">
            {users.map((user) => (
              <div key={user._id} className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedUsers.includes(user._id)}
                  onChange={() => toggleUserSelection(user._id)}
                  className="mr-2"
                />
                <span>
                  {user.name || (user.fullname?.firstname ? `${user.fullname.firstname} ${user.fullname.lastname || ''}` : user.email)} ({user.email})
                </span>
              </div>
            ))}
          </div>
>>>>>>> origin/devops
        </div>

        {/* Target Type */}
        <div className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">
            Broadcast Target Group *
          </label>
          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value);
              setTargetValue("");
            }}
            className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-850 dark:text-white focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
          >
            <option value="deviceToken" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Device Token (Single Device)</option>
            <option value="username" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Username Reference</option>
            <option value="email" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">User Email Address</option>
            <option value="userId" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">User DB ID</option>
            <option value="fullName" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">User Full Name</option>
            <option value="selectedUsers" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">Custom Selected Users List</option>
            <option value="allUsers" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-white">All Registered Users (Broadcast)</option>
          </select>
        </div>

        {/* Target Value Input */}
        {targetType !== "allUsers" && targetType !== "selectedUsers" && (
          <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">
              Enter target {targetType.replace(/([A-Z])/g, ' $1')} *
            </label>
            <input
              type="text"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-white/10 rounded-2xl p-3.5 text-sm font-semibold text-slate-850 dark:text-white placeholder-slate-455 dark:placeholder-slate-500 focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 outline-none transition"
              placeholder={`e.g. ${targetType === "email" ? "user@domain.com" : "value"}`}
            />
          </div>
        )}

        {/* User Selection List */}
        {targetType === "selectedUsers" && (
          <div className="space-y-2 animate-in slide-in-from-top-2 duration-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-rose-500 dark:text-rose-400">
              Select Destination Profiles
            </label>
            <div className="border border-slate-200 dark:border-white/10 rounded-2xl bg-slate-50 dark:bg-slate-950/40 p-3 max-h-56 overflow-y-auto space-y-1.5 scrollbar-thin">
              {users.map((user) => (
                <label 
                  key={user._id} 
                  className={`flex items-center space-x-3 p-2.5 rounded-xl border transition cursor-pointer select-none ${
                    selectedUsers.includes(user._id)
                      ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-white"
                      : "bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedUsers.includes(user._id)}
                    onChange={() => toggleUserSelection(user._id)}
                    className="w-4.5 h-4.5 rounded border-slate-300 dark:border-white/10 bg-white dark:bg-slate-900 text-rose-500 focus:ring-rose-500/25"
                  />
                  <div className="text-xs font-bold">
                    <span>{user.fullname?.firstname} {user.fullname?.lastname}</span>
                    <span className="text-slate-400 dark:text-slate-500 font-normal ml-1.5">({user.email})</span>
                  </div>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Alerts */}
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500" />
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            {successMsg}
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={handleSendNotification}
          disabled={loading}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-rose-600/15 transition active:scale-[0.98] disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          {loading ? "Broadcasting..." : "Dispatch Notification"}
        </button>
      </div>
    </div>
  );
};

export default Notification;
