import React, { useEffect, useState } from "react";
import api from "../../utils/api";

const MakeCaptain = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    userId: "",
    name: "",
    email: "",
    phone: "",
    region: "",
    captainAreas: [] as string[],
    pincodeFrom: "",
    pincodeTo: "",
    panNumber: "",
    aadhaarNumber: "",
  });

  const [files, setFiles] = useState<{
    panImage: File | null;
    aadhaarImage: File | null;
    selfPhoto: File | null;
  }>({
    panImage: null,
    aadhaarImage: null,
    selfPhoto: null,
  });

  const [areaInput, setAreaInput] = useState("");

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get("/hire-captain");
      if (res.data?.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
        setUsers(res.data.data);
        return;
      }
    } catch {
      // fallback if /hire-captain endpoint is unavailable
    }

    try {
      const uRes = await api.get("/admin/get-users", { params: { limit: 100 } });
      setUsers(uRes.data?.users || []);
    } catch (err) {
      console.error("Failed to fetch candidate users:", err);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFiles({ ...files, [e.target.name]: e.target.files[0] });
    }
  };

  const handleUserSelect = (userId: string) => {
    const selected: any = users.find((u: any) => u._id === userId);
    if (!selected) return;

    setFormData({
      ...formData,
      userId,
      name: selected.name || "",
      email: selected.email || "",
      phone: selected.phone || "",
    });
  };

  const addArea = () => {
    if (!areaInput.trim()) return;

    setFormData({
      ...formData,
      captainAreas: [...formData.captainAreas, areaInput.trim()],
    });

    setAreaInput("");
  };

  const removeArea = (index: number) => {
    const updated = formData.captainAreas.filter((_, i) => i !== index);
    setFormData({ ...formData, captainAreas: updated });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = new FormData();

      // text fields
      data.append("userId", formData.userId);
      data.append("name", formData.name);
      data.append("email", formData.email);
      data.append("phone", formData.phone);
      data.append("region", formData.region);
      data.append("panNumber", formData.panNumber);
      data.append("aadhaarNumber", formData.aadhaarNumber);

      // pincodeRange (IMPORTANT)
      data.append("pincodeRange[from]", formData.pincodeFrom);
      data.append("pincodeRange[to]", formData.pincodeTo);

      // areas
      formData.captainAreas.forEach((area, i) => {
        data.append(`captainAreas[${i}]`, area);
      });

      // files
      if (files.panImage) data.append("panImage", files.panImage);
      if (files.aadhaarImage) data.append("aadhaarImage", files.aadhaarImage);
      if (files.selfPhoto) data.append("selfPhoto", files.selfPhoto);

      await api.post("/hire-captain", data);

      alert("Captain created successfully");

      // reset form
      setFormData({
        userId: "",
        name: "",
        email: "",
        phone: "",
        region: "",
        captainAreas: [],
        pincodeFrom: "",
        pincodeTo: "",
        panNumber: "",
        aadhaarNumber: "",
      });

      setFiles({
        panImage: null,
        aadhaarImage: null,
        selfPhoto: null,
      });

    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Error creating captain");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200/90 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">Assign Area Captain</h2>
          <p className="text-xs text-gray-500 dark:text-slate-400 font-medium mt-0.5">
            Promote a user to captain, configure geographic control zones, and record KYC documentation
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/20">
            <svg className="w-4 h-4 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            Captain Onboarding
          </span>
        </div>
      </div>

      {/* Full-width Form Card */}
      <div className="w-full bg-white dark:bg-slate-900 rounded-2xl border border-gray-200/90 dark:border-slate-800 shadow-xs p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-8">

          {/* 1. USER SELECT */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center">1</span>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Select Candidate User</h3>
            </div>
            <div className="relative">
              <select
                value={formData.userId}
                onChange={(e) => handleUserSelect(e.target.value)}
                className="w-full px-4 py-3 bg-slate-50/60 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] transition-all shadow-xs cursor-pointer"
              >
                <option value="">-- Choose a registered user to promote --</option>
                {users.map((u: any) => (
                  <option key={u._id} value={u._id}>
                    {u.name || "Unnamed"} ({u.email || "No email"}) {u.phone ? `— ${u.phone}` : ""}
                  </option>
                ))}
              </select>
            </div>
            {formData.userId && (
              <p className="text-xs text-blue-700 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20 px-3 py-1.5 rounded-lg inline-block font-medium">
                ✓ Candidate selected: <span className="font-semibold">{formData.name}</span> ({formData.email})
              </p>
            )}
          </div>

          {/* 2. USER INFO */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">2</span>
              <h3 className="font-bold text-slate-900 text-sm">Captain Personal Details & Region</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <FormInput
                label="Full Name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g. Rahul Sharma"
                required
              />
              <FormInput
                label="Email Address"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="rahul@example.com"
                required
              />
              <FormInput
                label="Phone Number"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+91 9876543210"
                required
              />
              <FormInput
                label="Region (City / Zone)"
                name="region"
                value={formData.region}
                onChange={handleChange}
                placeholder="e.g. Dehradun"
              />
            </div>
          </div>

          {/* 3. PINCODE RANGE & IDENTIFICATION */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">3</span>
              <h3 className="font-bold text-slate-900 text-sm">Pincode Coverage & KYC Numbers</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <FormInput
                label="Pincode Range From"
                name="pincodeFrom"
                type="number"
                value={formData.pincodeFrom}
                onChange={handleChange}
                placeholder="e.g. 248001"
                required
              />
              <FormInput
                label="Pincode Range To"
                name="pincodeTo"
                type="number"
                value={formData.pincodeTo}
                onChange={handleChange}
                placeholder="e.g. 248197"
                required
              />
              <FormInput
                label="PAN Card Number"
                name="panNumber"
                value={formData.panNumber}
                onChange={handleChange}
                placeholder="ABCDE1234F"
                className="uppercase font-mono"
              />
              <FormInput
                label="Aadhaar Number"
                name="aadhaarNumber"
                value={formData.aadhaarNumber}
                onChange={handleChange}
                placeholder="12-digit Aadhaar"
                className="font-mono"
              />
            </div>
          </div>

          {/* 4. AREA ASSIGNMENT */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center">4</span>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">Assigned Control Zones / Areas</h3>
            </div>
            <div className="flex gap-2.5">
              <input
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addArea();
                  }
                }}
                placeholder="Enter area name (e.g. Clock Tower, Rajpur Road) and click Add"
                className="flex-1 px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] transition-all shadow-xs"
              />
              <button
                type="button"
                onClick={addArea}
                className="px-5 py-2.5 bg-slate-900 hover:bg-black dark:bg-blue-600 dark:hover:bg-blue-700 active:scale-95 text-white font-semibold text-sm rounded-xl transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Zone
              </button>
            </div>

            {formData.captainAreas.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-2">
                {formData.captainAreas.map((area, index) => (
                  <span
                    key={index}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold shadow-2xs group"
                  >
                    <svg className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    </svg>
                    {area}
                    <button
                      type="button"
                      onClick={() => removeArea(index)}
                      className="text-slate-400 hover:text-rose-600 ml-1 rounded-full p-0.5 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors cursor-pointer"
                      title="Remove Zone"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 dark:text-slate-500 italic">No specific zones added yet. You can add one or more above.</p>
            )}
          </div>

          {/* 5. FILES */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center">5</span>
              <h3 className="font-bold text-slate-900 text-sm">Identity Documents & Photo</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <FileUploadCard
                label="PAN Card Document"
                name="panImage"
                file={files.panImage}
                onChange={handleFileChange}
                accept="image/*,.pdf"
              />
              <FileUploadCard
                label="Aadhaar Card Document"
                name="aadhaarImage"
                file={files.aadhaarImage}
                onChange={handleFileChange}
                accept="image/*,.pdf"
              />
              <FileUploadCard
                label="Captain Self Photo"
                name="selfPhoto"
                file={files.selfPhoto}
                onChange={handleFileChange}
                accept="image/*"
              />
            </div>
          </div>

          {/* 6. SUBMIT BUTTON */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ensure user details and pincode coverage are accurate before submitting.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-8 py-3 bg-[#E01E42] hover:bg-[#c91838] active:scale-[0.99] text-white rounded-xl font-bold text-sm shadow-md shadow-[#E01E42]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Assigning Captain...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Assign Captain
                </>
              )}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
};

// 🔹 Reusable Styled Form Input
const FormInput = ({ label, className = "", ...props }: any) => (
  <div>
    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1.5">
      {label}
    </label>
    <input
      {...props}
      className={`w-full px-4 py-2.5 bg-slate-50/60 dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#E01E42]/20 focus:border-[#E01E42] transition-all shadow-xs ${className}`}
    />
  </div>
);

// 🔹 Reusable Styled Document Upload Card
const FileUploadCard = ({ label, name, file, onChange, accept = "image/*" }: any) => {
  return (
    <div className="relative">
      <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
        {label}
      </label>
      <label
        className={`w-full min-h-[110px] border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
          file
            ? "border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/60"
            : "border-slate-300 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-400"
        }`}
      >
        <input
          type="file"
          name={name}
          accept={accept}
          onChange={onChange}
          className="sr-only"
        />
        {file ? (
          <div className="flex flex-col items-center gap-1">
            <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-sm font-bold">
              ✓
            </span>
            <span className="text-xs font-semibold text-slate-900 truncate max-w-[200px]" title={file.name}>
              {file.name}
            </span>
            <span className="text-[10px] text-slate-400">
              {(file.size / 1024).toFixed(0)} KB • Click to change
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-slate-500">
            <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <span className="text-xs font-semibold text-slate-700">Choose file or drag & drop</span>
            <span className="text-[10px] text-slate-400">PNG, JPG, PDF up to 5MB</span>
          </div>
        )}
      </label>
    </div>
  );
};

export default MakeCaptain;
