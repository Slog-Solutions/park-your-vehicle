
import React, { useState } from "react";
import axios from "axios";
import { ToastContainer, toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { api } from "../config/api";

const inputBase =
  "w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-800 placeholder-gray-400 text-sm outline-none transition-all duration-200 focus:bg-white focus:border-red-400 focus:ring-2 focus:ring-red-100";

const labelBase =
  "block text-xs font-bold uppercase tracking-widest text-gray-500 mb-1.5";

function AdminRegister({role}) {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role:role,
  });

  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [showOtp, setShowOtp] = useState(false);
const [otp, setOtp] = useState("");

  const handleData = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

const handleSubmit = async (e) => {
  e.preventDefault();
  setLoading(true);

  try {
    const res = await api.post("/register", formData);

    toast.success(res.data.message);

    setShowOtp(true); // ✅ ADD THIS
  } catch (err) {
    toast.error(err.response?.data?.message || "Registration failed");
  } finally {
    setLoading(false);
  }
};

const handleVerifyOtp = async () => {
  try {
    const res = await api.post("/verify-otp", {
      email: formData.email,
      otp: otp,
    });

    toast.success(res.data.message);
    setShowOtp(false);
    navigate("/login");
  } catch (err) {
    toast.error(err.response?.data?.message || "Otp verification failed");
  }
};

  const filled = Object.values(formData).filter(Boolean).length;
  const progress = Math.round((filled / 5) * 100);

  return (
    <div className="w-full">

      {/* Brand */}
      <div className="flex items-center justify-center gap-3 mb-6">
        <div className="w-10 h-10 bg-red-600 rounded-xl flex items-center justify-center shadow-lg shadow-red-200">
          <svg
            className="w-5 h-5 text-white"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
        </div>

        <span className="text-xl font-black text-gray-800 tracking-tight">
          Admion<span className="text-red-600">Pro</span>
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-gray-100 w-full rounded-full mb-6">
        <div
          className="h-full bg-gradient-to-r from-red-500 to-orange-400 transition-all duration-500 rounded-full"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">

        {/* Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelBase}>First Name</label>
            <input
              className={inputBase}
              placeholder="John"
              name="firstName"
              value={formData.firstName}
              onChange={handleData}
              required
            />
          </div>

          <div>
            <label className={labelBase}>Last Name</label>
            <input
              className={inputBase}
              placeholder="Doe"
              name="lastName"
              value={formData.lastName}
              onChange={handleData}
              required
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label className={labelBase}>Email Address</label>

          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8"
                />
              </svg>
            </span>

            <input
              className={`${inputBase} pl-10`}
              type="email"
              placeholder="you@example.com"
              name="email"
              value={formData.email}
              onChange={handleData}
              required
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label className={labelBase}>Password</label>

          <div className="relative">
            <input
              className={`${inputBase} pr-10`}
              type={showPass ? "text" : "password"}
              placeholder="Min. 8 characters"
              name="password"
              value={formData.password}
              onChange={handleData}
              required
            />

            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
            >
              👁
            </button>
          </div>
        </div>

        {/* Role */}
        <div>
          <label className={labelBase}>Role</label>

          <input
            className={inputBase}
            name="role"
            value={formData.role}
            onChange={handleData}
            required
            disabled
          />

        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="w-full mt-2 bg-red-600 hover:bg-red-700 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl transition-all duration-200 shadow-lg shadow-red-200 flex items-center justify-center gap-2 text-sm tracking-wide"
        >
          {loading ? "Creating account..." : "Create Account →"}
        </button>
      </form>

      {showOtp && (
  <div className="mt-6 space-y-3">

    <label className={labelBase}>Enter OTP</label>

    <input
      type="text"
      maxLength="6"
      placeholder="Enter 6 digit OTP"
      className={inputBase}
      value={otp}
      onChange={(e) => setOtp(e.target.value)}
    />

    <button
      onClick={handleVerifyOtp}
      className="w-full bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl font-bold"
    >
      Verify OTP
    </button>

  </div>
)}

      {/* Divider */}
      <div className="flex items-center gap-3 my-6">
        <div className="flex-1 h-px bg-gray-200" />
        <span className="text-xs text-gray-400">already registered?</span>
        <div className="flex-1 h-px bg-gray-200" />
      </div>

      {/* Login */}
      <button
        onClick={() => navigate("/login")}
        className="w-full py-3 rounded-xl border-2 border-gray-200 hover:border-red-300 hover:text-red-600 text-gray-600 font-bold text-sm transition-all duration-200"
      >
        Sign In Instead
      </button>

      <ToastContainer position="top-right" />
    </div>
  );
}

export default AdminRegister;

