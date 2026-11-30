import express from 'express';
import { cacheMiddleware } from '../middlewares/cache.js';
const router = express.Router()

// Full structured content from ParkYourVehicles_Seller_Terms.pdf
const sellerTermsContent = {
  title: "Terms & Conditions (Seller)",
  platform: "ParkYourVehicles",
  effectiveDate: "1 April 2026",
  operator: "Slog Solutions Pvt Ltd",
  sections: [
    {
      id: 1,
      title: "Introduction",
      content:
        "The Platform, ParkYourVehicles, operated by Slog Solutions Pvt Ltd, enables Sellers to list, manage, and offer parking spaces to Users for booking. By registering, the Seller confirms that they are legally authorized to offer the listed parking space and are competent to enter into binding agreements under applicable laws of India.",
    },
    {
      id: 2,
      title: "Definitions",
      definitions: {
        Seller: "Any individual or entity listing parking spaces on the Platform.",
        User: "Customers booking parking spaces.",
        Booking: "A confirmed reservation made by a User.",
        Platform: "ParkYourVehicles mobile application and services.",
        Commission: "The percentage fee charged by the Platform on each booking.",
      },
    },
    {
      id: 3,
      title: "Seller Registration",
      content: "To list parking spaces, the Seller must:",
      requirements: [
        "Provide accurate personal, business, and banking details.",
        "Submit valid identification and verification documents as required.",
        "Ensure that all information provided remains updated.",
      ],
      note: "The Platform reserves the right to approve, reject, or suspend any Seller account at its sole discretion.",
    },
    {
      id: 4,
      title: "Listing Requirements",
      content: "The Seller agrees to provide accurate details of the parking space, including:",
      listingDetails: [
        "Location",
        "Amenities (e.g., concrete, covered, open, valet)",
        "Availability timings",
        "Pricing details",
        "Photos of parking space",
      ],
      obligations: [
        "Ensure that the parking space is safe, accessible, and usable.",
        "Keep listing details updated at all times.",
      ],
      note: "Any misleading or incorrect listing may result in penalties or removal from the Platform.",
    },
    {
      id: 5,
      title: "Availability & Booking Obligations",
      rules: [
        "Sellers must honor all confirmed Bookings without exception.",
        "Double booking or denial of access to Users with confirmed Bookings is strictly prohibited.",
        "Sellers must ensure the parking space is available for the entire booked duration.",
      ],
      note: "Failure to comply may result in penalties, refunds to Users, or suspension of Seller account.",
    },
    {
      id: 6,
      title: "Pricing & Payments",
      rules: [
        "Parking prices may be set by the Seller or guided by Platform policies.",
        "All payments are processed through secure third-party payment gateways, including Razorpay.",
        "The Platform shall collect payments from Users on behalf of the Seller.",
      ],
    },
    {
      id: 7,
      title: "Commission & Payouts",
      content:
        "The Platform shall charge a Commission on each successful Booking. The applicable Commission percentage shall be communicated separately.",
      payoutDeductions: [
        "Commission",
        "Applicable taxes",
        "Refunds or penalties (if any)",
      ],
      note: "Payouts shall be credited to the Seller's registered bank account within a reasonable timeframe as determined by the Platform.",
    },
    {
      id: 8,
      title: "Seller Responsibilities",
      obligations: [
        "Maintain the safety and condition of the parking space.",
        "Ensure no obstruction or unauthorized use of the listed space.",
        "Comply with all applicable local laws, municipal regulations, and zoning requirements.",
        "Provide reasonable assistance to Users, if required.",
      ],
      note: "The Seller shall be solely responsible for any damage, loss, or claims arising from the use of their parking space.",
    },
    {
      id: 9,
      title: "Cancellations & Penalties",
      rules: [
        "Sellers shall not cancel confirmed Bookings without valid and justifiable reasons.",
      ],
      sellerInitiatedCancellation: [
        "The Platform may issue a full refund to the User.",
        "Penalties may be imposed on the Seller.",
      ],
      repeatedCancellationConsequences: [
        "Temporary suspension.",
        "Permanent removal from the Platform.",
      ],
    },
    {
      id: 10,
      title: "Limitation of Liability",
      content:
        "The Platform acts solely as an intermediary between Users and Sellers. To the fullest extent permitted by law, Slog Solutions Pvt Ltd shall not be liable for:",
      exclusions: [
        "Any disputes between Users and Sellers.",
        "Damage, theft, or loss related to vehicles parked at Seller locations.",
        "Any indirect, incidental, or consequential damages.",
      ],
      note: "The Seller agrees to indemnify and hold harmless the Platform from any claims arising out of their services.",
    },
    {
      id: 11,
      title: "Governing Law & Jurisdiction",
      content:
        "These Terms shall be governed by and construed in accordance with the laws of India. Any disputes arising under these Terms shall be subject to the exclusive jurisdiction of the courts located in Delhi, India.",
    },
  ],
};

// GET /api/seller-terms — full seller terms as JSON
router.get("/", cacheMiddleware(86400, { prefix: 'legal:seller-term' }), (req, res) => {
  res.status(200).json({
    success: true,
    data: sellerTermsContent,
  });
});

// GET /api/seller-terms/:sectionId — single section by number
router.get("/:sectionId", cacheMiddleware(86400, { prefix: 'legal:seller-term' }), (req, res) => {
  const id = parseInt(req.params.sectionId);
  const section = sellerTermsContent.sections.find((s) => s.id === id);

  if (!section) {
    return res.status(404).json({
      success: false,
      message: `Section ${id} not found. Valid sections are 1–${sellerTermsContent.sections.length}.`,
    });
  }

  res.status(200).json({
    success: true,
    data: {
      title: sellerTermsContent.title,
      platform: sellerTermsContent.platform,
      effectiveDate: sellerTermsContent.effectiveDate,
      section,
    },
  });
});

export default router;