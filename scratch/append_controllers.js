import fs from 'fs';
import path from 'path';

const bannerControllerPath = 'd:/Personal Use/Slog Solutions/ParkingVehicle/Latest/backend/controllers/banner.controller.js';
const partnerControllerPath = 'd:/Personal Use/Slog Solutions/ParkingVehicle/Latest/backend/controllers/partnershipBanner.controller.js';

const updateBannerCode = `
//
// ✅ UPDATE BANNER (Edit)
//
export const updateBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, order } = req.body;

    const banner = await Banner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found",
      });
    }

    if (title) banner.title = title;
    if (description !== undefined) banner.description = description;
    if (order !== undefined) banner.order = Number(order);

    if (req.file) {
      // Upload new image to Cloudinary
      const result = await uploadToCloudinary(req.file.buffer);
      banner.image = result.secure_url;
    }

    await banner.save();
    await clearBannerCache();

    return res.status(200).json({
      success: true,
      message: "Banner updated successfully",
      data: banner,
    });
  } catch (err) {
    console.error("Update Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update banner",
    });
  }
};
`;

const updatePartnerCode = `
//
// ✅ UPDATE PARTNERSHIP BANNER (Edit)
//
export const updatePartnershipBanner = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, order } = req.body;

    const banner = await PartnershipBanner.findById(id);
    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Partnership banner not found",
      });
    }

    if (title) banner.title = title;
    if (description !== undefined) banner.description = description;
    if (order !== undefined) banner.order = Number(order);

    if (req.file) {
      // Upload new image to Cloudinary
      const result = await uploadToCloudinary(req.file.buffer);
      banner.image = result.secure_url;
    }

    await banner.save();
    await clearPartnershipBannerCache();

    return res.status(200).json({
      success: true,
      message: "Partnership banner updated successfully",
      data: banner,
    });
  } catch (err) {
    console.error("Update Partnership Banner error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to update partnership banner",
    });
  }
};
`;

let bannerContent = fs.readFileSync(bannerControllerPath, 'utf8');
if (!bannerContent.includes('export const updateBanner =')) {
  fs.appendFileSync(bannerControllerPath, updateBannerCode);
}

let partnerContent = fs.readFileSync(partnerControllerPath, 'utf8');
if (!partnerContent.includes('export const updatePartnershipBanner =')) {
  fs.appendFileSync(partnerControllerPath, updatePartnerCode);
}
