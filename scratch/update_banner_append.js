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

    // Clear cache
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
