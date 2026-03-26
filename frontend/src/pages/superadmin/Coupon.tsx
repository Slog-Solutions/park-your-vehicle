import React, { useEffect, useState } from "react";
import api from "../../utils/api";

interface Coupon {
  _id: string;
  code: string;
  title: string;
  description: string;
  discountType: "percentage" | "flat";
  discountValue: number;
  maxDiscountAmount?: number;
  minimumOrderAmount?: number;
  usageLimit?: number;
  usedCount: number;
  validFrom: string;
  validTill: string;
  isActive: boolean;
}

const CouponPage: React.FC = () => {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);

  const [formData, setFormData] = useState<any>({
    code: "",
    title: "",
    description: "",
    discountType: "percentage",
    discountValue: "",
    maxDiscountAmount: "",
    minimumOrderAmount: "",
    usageLimit: "",
    validFrom: "",
    validTill: "",
  });

  // 🔥 FETCH
  const fetchCoupons = async () => {
    try {
      setLoading(true);
      const res = await api.get("/coupon/get-coupon");
      setCoupons(res.data.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  // 🔥 HANDLE CHANGE
  const handleChange = (e: any) => {
    const { name, value } = e.target;

    let updated = { ...formData, [name]: value };

    if (name === "discountType" && value === "flat") {
      updated.maxDiscountAmount = "";
    }

    setFormData(updated);
  };

  // 🔥 OPEN CREATE
  const openCreateModal = () => {
    setEditingCoupon(null);
    setFormData({
      code: "",
      title: "",
      description: "",
      discountType: "percentage",
      discountValue: "",
      maxDiscountAmount: "",
      minimumOrderAmount: "",
      usageLimit: "",
      validFrom: "",
      validTill: "",
    });
    setIsModalOpen(true);
  };

  // 🔥 OPEN EDIT
  const openEditModal = (coupon: Coupon) => {
    setEditingCoupon(coupon);
    setFormData({
      ...coupon,
      validFrom: coupon.validFrom?.slice(0, 10),
      validTill: coupon.validTill?.slice(0, 10),
    });
    setIsModalOpen(true);
  };

  // 🔥 SUBMIT
  const handleSubmit = async () => {
    try {
      // ✅ VALIDATION
      if (!formData.code || !formData.discountValue) {
        alert("Code & Discount required");
        return;
      }

      if (formData.validFrom > formData.validTill) {
        alert("Invalid date range");
        return;
      }

      // ✅ CLEAN PAYLOAD
      const payload = {
        ...formData,
        discountValue: Number(formData.discountValue),
        maxDiscountAmount:
          formData.discountType === "percentage" &&
          formData.maxDiscountAmount
            ? Number(formData.maxDiscountAmount)
            : null,
        minimumOrderAmount: formData.minimumOrderAmount
          ? Number(formData.minimumOrderAmount)
          : 0,
        usageLimit: formData.usageLimit
          ? Number(formData.usageLimit)
          : null,
      };

      setLoading(true);

      if (editingCoupon) {
        await api.put(
          `/coupon/update-coupon/${editingCoupon._id}`,
          payload
        );
      } else {
        await api.post("/coupon/create-coupon", payload);
      }

      setIsModalOpen(false);
      fetchCoupons();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // 🔥 DELETE
  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this coupon?")) return;

    try {
      await api.delete(`/coupon/delete-coupon/${id}`);
      setCoupons((prev) => prev.filter((c) => c._id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  // 🔥 TOGGLE
  const handleToggle = async (id: string) => {
    try {
      await api.patch(`/coupon/${id}/toggle-coupon`);
      fetchCoupons();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="p-6">
      {/* HEADER */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Coupon Management</h1>
        <button
          onClick={openCreateModal}
          className="bg-blue-600 text-white px-4 py-2 rounded"
        >
          + Create Coupon
        </button>
      </div>

      {/* TABLE */}
      <div className="overflow-auto bg-white shadow rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3">Code</th>
              <th>Type</th>
              <th>Discount</th>
              <th>Usage</th>
              <th>Status</th>
              <th>Validity</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {coupons.map((c) => {
              const isExpired = new Date(c.validTill) < new Date();

              return (
                <tr key={c._id} className="border-t">
                  <td className="p-3 font-semibold">{c.code}</td>

                  <td>{c.discountType}</td>

                  <td>
                    {c.discountType === "percentage"
                      ? `${c.discountValue}% (Max ₹${
                          c.maxDiscountAmount || "∞"
                        })`
                      : `₹${c.discountValue}`}
                  </td>

                  <td>
                    {c.usageLimit
                      ? `${c.usedCount}/${c.usageLimit}`
                      : "Unlimited"}
                  </td>

                  <td>
                    <span
                      className={`px-2 py-1 rounded text-white ${
                        isExpired
                          ? "bg-gray-500"
                          : c.isActive
                          ? "bg-green-500"
                          : "bg-red-500"
                      }`}
                    >
                      {isExpired
                        ? "Expired"
                        : c.isActive
                        ? "Active"
                        : "Inactive"}
                    </span>
                  </td>

                  <td>
                    {new Date(c.validFrom).toLocaleDateString()} -{" "}
                    {new Date(c.validTill).toLocaleDateString()}
                  </td>

                  <td className="space-x-2">
                    <button
                      onClick={() => openEditModal(c)}
                      className="bg-yellow-400 px-2 py-1 rounded"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDelete(c._id)}
                      className="bg-red-500 text-white px-2 py-1 rounded"
                    >
                      Delete
                    </button>

                    <button
                      onClick={() => handleToggle(c._id)}
                      className="bg-gray-700 text-white px-2 py-1 rounded"
                    >
                      Toggle
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {loading && <p className="p-4">Loading...</p>}
      </div>

      {/* MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 flex justify-center items-center">
          <div className="bg-white p-6 rounded w-[500px] space-y-3 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold">
              {editingCoupon ? "Update Coupon" : "Create Coupon"}
            </h2>

            <input
              name="code"
              placeholder="Code"
              disabled={!!editingCoupon}
              value={formData.code}
              onChange={handleChange}
              className="w-full border p-2 bg-gray-100"
            />

            <input
              name="title"
              placeholder="Title"
              value={formData.title}
              onChange={handleChange}
              className="w-full border p-2"
            />

            <textarea
              name="description"
              placeholder="Description"
              value={formData.description}
              onChange={handleChange}
              className="w-full border p-2"
            />

            <select
              name="discountType"
              value={formData.discountType}
              onChange={handleChange}
              className="w-full border p-2"
            >
              <option value="percentage">Percentage</option>
              <option value="flat">Flat</option>
            </select>

            <input
              name="discountValue"
              placeholder="Discount Value"
              value={formData.discountValue}
              onChange={handleChange}
              className="w-full border p-2"
              type="number"
            />

            {formData.discountType === "percentage" && (
              <input
                name="maxDiscountAmount"
                placeholder="Max Discount"
                value={formData.maxDiscountAmount}
                onChange={handleChange}
                className="w-full border p-2"
                type="number"
              />
            )}

            <input
              name="minimumOrderAmount"
              placeholder="Minimum Order Amount"
              value={formData.minimumOrderAmount}
              onChange={handleChange}
              className="w-full border p-2"
              type="number"
            />

            <input
              name="usageLimit"
              placeholder="Usage Limit (optional)"
              value={formData.usageLimit}
              onChange={handleChange}
              className="w-full border p-2"
              type="number"
            />

            <input
              type="date"
              name="validFrom"
              value={formData.validFrom}
              onChange={handleChange}
              className="w-full border p-2"
            />

            <input
              type="date"
              name="validTill"
              value={formData.validTill}
              onChange={handleChange}
              className="w-full border p-2"
            />

            <div className="flex justify-end space-x-2">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 border"
              >
                Cancel
              </button>

              <button
                onClick={handleSubmit}
                disabled={loading}
                className="bg-blue-600 text-white px-4 py-2 rounded"
              >
                {loading ? "Processing..." : editingCoupon ? "Update" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CouponPage;