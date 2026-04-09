import React, { useEffect, useState } from "react";
import api from "../../utils/api";

const MakeCaptain = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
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

  const [files, setFiles] = useState({
    panImage: null,
    aadhaarImage: null,
    selfPhoto: null,
  });

  const [areaInput, setAreaInput] = useState("");

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    const res = await api.get("/hire-captain");
    setUsers(res.data?.data || []);
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleFileChange = (e) => {
    setFiles({ ...files, [e.target.name]: e.target.files[0] });
  };

  const handleUserSelect = (userId) => {
    const selected = users.find((u) => u._id === userId);
    if (!selected) return;

    setFormData({
      ...formData,
      userId,
      name: selected.name,
      email: selected.email,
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

  const removeArea = (index) => {
    const updated = formData.captainAreas.filter((_, i) => i !== index);
    setFormData({ ...formData, captainAreas: updated });
  };

  const handleSubmit = async (e) => {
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

      // reset (optional)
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

    } catch (err) {
      console.error(err);
      alert("Error creating captain");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6">
      <div className="bg-white shadow rounded-xl p-6 max-w-4xl mx-auto">

        <h2 className="text-2xl font-bold mb-6 text-gray-800">
          Assign Area Captain
        </h2>

        <form onSubmit={handleSubmit} className="space-y-6">

          {/* USER SELECT */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Select User
            </label>
            <select
              value={formData.userId}
              onChange={(e) => handleUserSelect(e.target.value)}
              className="w-full p-3 border rounded-lg"
            >
              <option value="">-- Select User --</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          {/* USER INFO */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            <Input label="Name" name="name" value={formData.name} onChange={handleChange} />
            <Input label="Email" name="email" value={formData.email} onChange={handleChange} />
            <Input label="Phone" name="phone" value={formData.phone} onChange={handleChange} />

            <Input
              label="Region (City / Zone)"
              name="region"
              value={formData.region}
              onChange={handleChange}
              placeholder="e.g. Dehradun"
            />

            {/* NEW FIELDS */}
            <Input label="Pincode From" name="pincodeFrom" value={formData.pincodeFrom} onChange={handleChange} />
            <Input label="Pincode To" name="pincodeTo" value={formData.pincodeTo} onChange={handleChange} />

            <Input label="PAN Number" name="panNumber" value={formData.panNumber} onChange={handleChange} />
            <Input label="Aadhaar Number" name="aadhaarNumber" value={formData.aadhaarNumber} onChange={handleChange} />
          </div>

          {/* FILES */}
<div className="grid grid-cols-1 md:grid-cols-3 gap-4">

  <div>
    <label className="block text-sm font-medium mb-2">PAN Image</label>
    <input type="file" name="panImage" onChange={handleFileChange} />
  </div>

  <div>
    <label className="block text-sm font-medium mb-2">Aadhaar Image</label>
    <input type="file" name="aadhaarImage" onChange={handleFileChange} />
  </div>

  <div>
    <label className="block text-sm font-medium mb-2">Self Photo</label>
    <input type="file" name="selfPhoto" onChange={handleFileChange} />
  </div>

</div>

          {/* AREA ASSIGNMENT */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Assign Areas (Captain Control Zones)
            </label>

            <div className="flex gap-2">
              <input
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder="Enter area name"
                className="flex-1 p-3 border rounded-lg"
              />
              <button
                type="button"
                onClick={addArea}
                className="bg-blue-600 text-white px-4 rounded-lg"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              {formData.captainAreas.map((area, index) => (
                <span
                  key={index}
                  className="bg-gray-200 px-3 py-1 rounded-full flex items-center gap-2"
                >
                  {area}
                  <button
                    type="button"
                    onClick={() => removeArea(index)}
                    className="text-red-500"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          </div>

          {/* SUBMIT */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium"
          >
            {loading ? "Assigning..." : "Assign Captain"}
          </button>

        </form>
      </div>
    </div>
  );
};

// 🔹 Reusable Input
const Input = ({ label, ...props }) => (
  <div>
    <label className="block text-sm font-medium mb-2">{label}</label>
    <input {...props} className="w-full p-3 border rounded-lg" />
  </div>
);

export default MakeCaptain;