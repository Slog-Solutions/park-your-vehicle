import React, { useEffect, useState } from "react";
import axios from "axios";
import { STATES } from "../superadmin/state";
import api from "../../utils/api";

type Fee = {
  amount: number;
  discountType: "flat" | "percentage";
  discountValue: number;
};

type Pricing = {
  _id?: string;
  state: string;
  convenienceFee: Fee;
  handlingFee: Fee;
  lateFee: Fee;
  gstPercent: number;
};

const defaultFee: Fee = {
  amount: 0,
  discountType: "flat",
  discountValue: 0,
};

const StatePricing = () => {
  const [list, setList] = useState<Pricing[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const [form, setForm] = useState<Pricing>({
    state: "",
    convenienceFee: { ...defaultFee },
    handlingFee: { ...defaultFee },
    lateFee: { ...defaultFee },
    gstPercent: 0,
  });

  // ✅ Fetch all
  const fetchData = async () => {
    const res = await api.get("/statepricing");
    setList(res.data.data || []);
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ✅ Handle change
  const handleFeeChange = (
    type: "convenienceFee" | "handlingFee" | "lateFee",
    field: keyof Fee,
    value: any
  ) => {
    setForm((prev) => ({
      ...prev,
      [type]: {
        ...prev[type],
        [field]: field === "amount" || field === "discountValue"
          ? Number(value)
          : value,
      },
    }));
  };

  // ✅ Submit
  const handleSubmit = async () => {
    await api.post("/statepricing/state-pricing", form);

    setShowForm(false);
    setEditId(null);
    setForm({
      state: "",
      convenienceFee: { ...defaultFee },
      handlingFee: { ...defaultFee },
      lateFee: { ...defaultFee },
      gstPercent: 0,
    });

    fetchData();
  };

  // ✅ Edit
  const handleEdit = (item: Pricing) => {
    setForm(item);
    setEditId(item._id || null);
    setShowForm(true);
  };

  // ✅ Delete
  const handleDelete = async (id: string) => {
    await axios.delete(`/statepricing/${id}`);
    fetchData();
  };

  return (
    <div className="p-6">
      {/* 🔥 Button */}
      <button
        onClick={() => setShowForm(true)}
        className="bg-blue-600 text-white px-4 py-2 rounded"
      >
        + Add State Pricing
      </button>

      {/* 🔥 Form Modal */}
{showForm && (
  <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50">
    <div className="bg-white p-6 rounded-lg w-[600px] shadow-lg relative">

      {/* ❌ Close button */}
      <button
        onClick={() => setShowForm(false)}
        className="absolute top-2 right-2 text-xl"
      >
        ✖
      </button>

      <h2 className="text-lg font-bold mb-4">
        {editId ? "Update" : "Create"} State Pricing
      </h2>

      {/* State */}
      <select
        value={form.state}
        onChange={(e) =>
          setForm({ ...form, state: e.target.value })
        }
        className="border p-2 mb-4 w-full"
      >
        <option value="">Select State</option>
        {STATES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      {/* Fees */}
      {["convenienceFee", "handlingFee", "lateFee"].map((type) => (
        <div key={type} className="mb-4">
          <h3 className="font-semibold capitalize mb-1">{type}</h3>

          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Amount"
              value={(form as any)[type].amount}
              onChange={(e) =>
                handleFeeChange(type as any, "amount", e.target.value)
              }
              className="border p-2 w-full"
            />

            <select
              value={(form as any)[type].discountType}
              onChange={(e) =>
                handleFeeChange(type as any, "discountType", e.target.value)
              }
              className="border p-2 w-full"
            >
              <option value="flat">Flat</option>
              <option value="percentage">%</option>
            </select>

            <input
              type="number"
              placeholder="Discount"
              value={(form as any)[type].discountValue}
              onChange={(e) =>
                handleFeeChange(type as any, "discountValue", e.target.value)
              }
              className="border p-2 w-full"
            />
          </div>
        </div>
      ))}

      {/* GST */}
<div className="mb-4">
  <h3 className="font-semibold mb-1">GST</h3>

  <div className="flex items-center gap-2">
    <input
      type="number"
      placeholder="Enter GST %"
      value={form.gstPercent}
      onChange={(e) =>
        setForm({ ...form, gstPercent: Number(e.target.value) })
      }
      className="border p-2 w-full"
    />

    <span className="text-gray-600 font-medium">%</span>
  </div>
</div>

      {/* Buttons */}
      <div className="flex justify-end gap-2">
        <button
          onClick={() => setShowForm(false)}
          className="bg-gray-400 text-white px-4 py-2 rounded"
        >
          Cancel
        </button>

        <button
          onClick={handleSubmit}
          className="bg-green-600 text-white px-4 py-2 rounded"
        >
          Save
        </button>
      </div>
    </div>
  </div>
)}

      {/* 🔥 List */}
<div className="mt-6">
  {list.map((item) => (
    <div
      key={item._id}
      className="border p-4 mb-4 rounded-lg shadow-sm bg-white"
    >
      {/* 🔹 State */}
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-bold text-lg capitalize">{item.state}</h2>

        <div>
          <button
            onClick={() => handleEdit(item)}
            className="bg-yellow-500 px-3 py-1 mr-2 text-white rounded"
          >
            Edit
          </button>

          <button
            onClick={() => handleDelete(item._id!)}
            className="bg-red-600 px-3 py-1 text-white rounded"
          >
            Delete
          </button>
        </div>
      </div>

      {/* 🔹 Fees Grid */}
      <div className="grid grid-cols-3 gap-4 text-sm">

        {/* Convenience */}
        <div className="border p-2 rounded bg-gray-50">
          <p className="font-semibold">Convenience</p>
          <p>₹{item.convenienceFee.amount}</p>
          <p className="text-gray-600">
            {item.convenienceFee.discountType} - {item.convenienceFee.discountValue}
          </p>
        </div>

        {/* Handling */}
        <div className="border p-2 rounded bg-gray-50">
          <p className="font-semibold">Handling</p>
          <p>₹{item.handlingFee.amount}</p>
          <p className="text-gray-600">
            {item.handlingFee.discountType} - {item.handlingFee.discountValue}
          </p>
        </div>

        {/* Late */}
        <div className="border p-2 rounded bg-gray-50">
          <p className="font-semibold">Late</p>
          <p>₹{item.lateFee.amount}</p>
          <p className="text-gray-600">
            {item.lateFee.discountType} - {item.lateFee.discountValue}
          </p>
        </div>
      </div>

      {/* 🔹 GST */}
      <div className="mt-3">
        <p className="font-medium">GST: {item.gstPercent}%</p>
      </div>
    </div>
  ))}
</div>
    </div>
  );
};

export default StatePricing;