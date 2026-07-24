import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { api } from "../../../config/api";

const SpaceEditModal = ({ space, onClose, onSave }) => {
  const [formData, setFormData] = useState(space || {});
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    setFormData(space || {});
    setHasChanges(false);
  }, [space]);

  // ✅ basic change
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
    setHasChanges(true);
  };

  // ✅ nested change
  const handleNestedChange = (e) => {
    const { name, value } = e.target;
    const keys = name.split(".");
    let updated = { ...formData };
    let current = updated;

    for (let i = 0; i < keys.length - 1; i++) {
      current[keys[i]] = { ...current[keys[i]] };
      current = current[keys[i]];
    }

    current[keys[keys.length - 1]] = value;

    setFormData(updated);
    setHasChanges(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasChanges) return toast.warn("No changes to save");

    try {
      await api.put(`/api/admin/parkingspaces/${space._id}`, formData);
      toast.success("Updated successfully");
      onSave();
      onClose();
    } catch {
      toast.error("Update failed");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete this parking space?")) return;
    try {
      await api.delete(`/api/admin/parkingspaces/${space._id}`);
      toast.success("Deleted successfully");
      onSave();
      onClose();
    } catch {
      toast.error("Delete failed");
    }
  };

  // ✅ Add slab
  const addSlab = (vehicle) => {
    const slabs = formData.pricing?.hourly?.[vehicle]?.slabs || [];
    const updated = [...slabs, { fromHour: 0, toHour: 1, price: 0, type: "fixed" }];

    setFormData({
      ...formData,
      pricing: {
        ...formData.pricing,
        hourly: {
          ...formData.pricing?.hourly,
          [vehicle]: { slabs: updated },
        },
      },
    });

    setHasChanges(true);
  };

  // ✅ Update slab
  const updateSlab = (vehicle, index, field, value) => {
    const slabs = [...formData.pricing.hourly[vehicle].slabs];
    slabs[index][field] = value;

    setFormData({
      ...formData,
      pricing: {
        ...formData.pricing,
        hourly: {
          ...formData.pricing.hourly,
          [vehicle]: { slabs },
        },
      },
    });

    setHasChanges(true);
  };

  // ✅ Remove slab
  const removeSlab = (vehicle, index) => {
    const slabs = formData.pricing.hourly[vehicle].slabs.filter((_, i) => i !== index);

    setFormData({
      ...formData,
      pricing: {
        ...formData.pricing,
        hourly: {
          ...formData.pricing.hourly,
          [vehicle]: { slabs },
        },
      },
    });

    setHasChanges(true);
  };

  // ✅ Update pricing (deep)
  const updatePricing = (path, value) => {
    const keys = path.split(".");
    let updated = { ...formData };

    let current = updated.pricing;
    keys.forEach((k, i) => {
      if (i === keys.length - 1) {
        current[k] = value;
      } else {
        current[k] = { ...current[k] };
        current = current[k];
      }
    });

    setFormData(updated);
    setHasChanges(true);
  };

  const setField = (field, val) => {
    setFormData({ ...formData, [field]: val });
    setHasChanges(true);
  };

  const updateCoords = (index, val) => {
    const coords = [...(formData.location?.coordinates || [0, 0])];
    coords[index] = val;
    setFormData({ ...formData, location: { ...formData.location, coordinates: coords } });
    setHasChanges(true);
  };

  if (!space) return null;

  return (
    <div className="fixed inset-0 bg-white/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">

        {/* HEADER */}
        <div className="p-6 border-b flex justify-between items-center">
          <h3 className="text-xl font-bold">Edit Parking Space</h3>
          <button onClick={onClose}>✕</button>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">

          {/* BASIC */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="text-sm mb-1 block">Title</label>
              <input name="title" value={formData.title || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Title" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Description</label>
              <input name="description" value={formData.description || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Description" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Price / Hour</label>
              <input name="pricePerHour" type="number" value={formData.pricePerHour || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Price / Hour" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Parking Price</label>
              <input name="priceParking" type="number" value={formData.priceParking || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Parking Price" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Late Fee / Hour</label>
              <input name="lateFeePerHour" type="number" value={formData.lateFeePerHour || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Late Fee / Hour" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Total Spots</label>
              <input name="totalSpots" type="number" value={formData.totalSpots || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Total Spots" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Available Spots</label>
              <input name="availableSpots" type="number" value={formData.availableSpots || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Available Spots" />
            </div>
            <div>
              <label className="text-sm mb-1 block">Discount (%)</label>
              <input name="discount" type="number" value={formData.discount || ""} onChange={handleChange} className="p-3 border rounded-lg w-full" placeholder="Discount (%)" />
            </div>
          </div>

          {/* STATUS + TYPE */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="text-sm mb-1 block">Status</label>
              <select
                value={formData.status || ""}
                onChange={(e) => setField("status", e.target.value)}
                className="p-3 border rounded-lg w-full"
              >
                <option value="pending">Pending</option>
                <option value="submitted">Submitted</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="text-sm mb-1 block">Registration Type</label>
              <select
                value={formData.registrationType || ""}
                onChange={(e) => setField("registrationType", e.target.value)}
                className="p-3 border rounded-lg w-full"
              >
                <option value="permanent">Permanent</option>
                <option value="duration">Duration</option>
              </select>
            </div>
          </div>

          {/* ADDRESS */}
          <div>
            <h4 className="font-semibold mb-3">Address</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm mb-1 block">Street</label>
                <input name="address.street" value={formData.address?.street || ""} onChange={handleNestedChange} className="p-3 border rounded-lg w-full" placeholder="Street" />
              </div>
              <div>
                <label className="text-sm mb-1 block">City</label>
                <input name="address.city" value={formData.address?.city || ""} onChange={handleNestedChange} className="p-3 border rounded-lg w-full" placeholder="City" />
              </div>
              <div>
                <label className="text-sm mb-1 block">State</label>
                <input name="address.state" value={formData.address?.state || ""} onChange={handleNestedChange} className="p-3 border rounded-lg w-full" placeholder="State" />
              </div>
              <div>
                <label className="text-sm mb-1 block">Zip Code</label>
                <input name="address.zipCode" value={formData.address?.zipCode || ""} onChange={handleNestedChange} className="p-3 border rounded-lg w-full" placeholder="Zip Code" />
              </div>
            </div>
          </div>

          {/* LOCATION */}
          <div>
            <h4 className="font-semibold mb-3">Location</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm mb-1 block">Latitude</label>
                <input
                  type="number"
                  value={formData.location?.coordinates?.[1] || ""}
                  onChange={(e) => updateCoords(1, e.target.value)}
                  className="p-3 border rounded-lg w-full"
                  placeholder="Latitude"
                />
              </div>
              <div>
                <label className="text-sm mb-1 block">Longitude</label>
                <input
                  type="number"
                  value={formData.location?.coordinates?.[0] || ""}
                  onChange={(e) => updateCoords(0, e.target.value)}
                  className="p-3 border rounded-lg w-full"
                  placeholder="Longitude"
                />
              </div>
            </div>
          </div>

          {/* START & END DATE TIME */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="text-sm mb-1 block">Start Date &amp; Time</label>
              <input
                type="datetime-local"
                value={formData.startDateTime?.slice(0, 16) || ""}
                onChange={(e) => setField("startDateTime", e.target.value)}
                className="p-3 border rounded-lg w-full"
              />
            </div>
            <div>
              <label className="text-sm mb-1 block">End Date &amp; Time</label>
              <input
                type="datetime-local"
                value={formData.endDateTime?.slice(0, 16) || ""}
                onChange={(e) => setField("endDateTime", e.target.value)}
                className="p-3 border rounded-lg w-full"
              />
            </div>
          </div>

          {/* HOURLY PRICING - SLABS */}
          <div>
            <h4 className="font-semibold text-lg mb-4">Hourly Pricing (Time Slabs)</h4>

            {["twoWheeler", "fourWheeler", "heavyWheeler"].map((vehicle) => (
              <div key={vehicle} className="mb-6">
                <h5 className="font-medium mb-3 capitalize">{vehicle}</h5>

                {(formData.pricing?.hourly?.[vehicle]?.slabs || []).map((slab, index) => (
                  <div key={index} className="grid grid-cols-1 md:grid-cols-5 gap-3 mb-3">
                    <div>
                      <label className="text-xs mb-1 block">From Hour</label>
                      <input
                        type="number"
                        value={slab.fromHour}
                        onChange={(e) => updateSlab(vehicle, index, "fromHour", e.target.value)}
                        className="p-2 border rounded-lg w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs mb-1 block">To Hour</label>
                      <input
                        type="number"
                        value={slab.toHour}
                        onChange={(e) => updateSlab(vehicle, index, "toHour", e.target.value)}
                        className="p-2 border rounded-lg w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs mb-1 block">Price</label>
                      <input
                        type="number"
                        value={slab.price}
                        onChange={(e) => updateSlab(vehicle, index, "price", e.target.value)}
                        className="p-2 border rounded-lg w-full"
                      />
                    </div>
                    <div>
                      <label className="text-xs mb-1 block">Type</label>
                      <select
                        value={slab.type}
                        onChange={(e) => updateSlab(vehicle, index, "type", e.target.value)}
                        className="p-2 border rounded-lg w-full"
                      >
                        <option value="fixed">Fixed</option>
                        <option value="increment">Increment</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => removeSlab(vehicle, index)}
                        className="bg-red-500 text-white rounded-lg px-3 py-2 w-full"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => addSlab(vehicle)}
                  className="text-sm bg-blue-600 text-white px-3 py-1 rounded"
                >
                  + Add Slab
                </button>
              </div>
            ))}
          </div>

          {/* DAY PRICING */}
          <div>
            <h4 className="font-semibold text-lg mb-4">Day Pricing</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                <div key={v}>
                  <label className="text-sm mb-1 block capitalize">{v} Price (Per Day)</label>
                  <input
                    type="number"
                    value={formData.pricing?.day?.[v] || ""}
                    onChange={(e) => updatePricing(`day.${v}`, e.target.value)}
                    className="w-full p-3 border rounded-lg"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* PASS PRICING */}
          <div>
            <h4 className="font-semibold text-lg mb-4">Pass Pricing</h4>

            {/* WEEKLY */}
            <p className="font-medium mb-2">Weekly Pass</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                <div key={v}>
                  <label className="text-sm mb-1 block capitalize">{v}</label>
                  <input
                    type="number"
                    value={formData.pricing?.pass?.weekly?.[v] || ""}
                    onChange={(e) => updatePricing(`pass.weekly.${v}`, e.target.value)}
                    className="p-3 border rounded-lg w-full"
                  />
                </div>
              ))}
            </div>

            {/* MONTHLY */}
            <p className="font-medium mb-2">Monthly Pass</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {["twoWheeler", "fourWheeler", "heavyWheeler"].map((v) => (
                <div key={v}>
                  <label className="text-sm mb-1 block capitalize">{v}</label>
                  <input
                    type="number"
                    value={formData.pricing?.pass?.monthly?.[v] || ""}
                    onChange={(e) => updatePricing(`pass.monthly.${v}`, e.target.value)}
                    className="p-3 border rounded-lg w-full"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* AMENITIES */}
          <div>
            <h4 className="font-semibold mb-3">Amenities</h4>
            <input
              value={formData.amenities?.join(", ") || ""}
              onChange={(e) => {
                setFormData({
                  ...formData,
                  amenities: e.target.value.split(",").map((a) => a.trim()),
                });
                setHasChanges(true);
              }}
              className="w-full p-3 border rounded-lg"
              placeholder="e.g. CCTV, EV Charging, Security"
            />
          </div>

          {/* IMAGES */}
          {formData.photos?.length > 0 && (
            <div>
              <h4 className="font-semibold mb-3">Images</h4>
              <div className="grid grid-cols-3 gap-4">
                {formData.photos.map((img, i) => (
                  <img key={i} src={img} className="h-24 w-full object-cover rounded-lg border" alt={`photo-${i}`} />
                ))}
              </div>
            </div>
          )}

          {/* BUTTONS */}
          <div className="flex space-x-4">
            <button
              type="submit"
              disabled={!hasChanges}
              className={`flex-1 py-3 rounded-lg ${hasChanges ? "bg-blue-600 text-white" : "bg-gray-300"}`}
            >
              Save Changes
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex-1 bg-red-600 text-white py-3 rounded-lg"
            >
              Delete Space
            </button>
          </div>

        </form>

        {/* FOOTER */}
        <div className="p-6 border-t">
          <button onClick={onClose} className="w-full bg-gray-300 py-3 rounded-lg">Close</button>
        </div>

      </div>
    </div>
  );
};

export default SpaceEditModal;