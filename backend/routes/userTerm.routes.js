import express from 'express';
import { cacheMiddleware } from '../middlewares/cache.js';
const router = express.Router()

// Full structured content from ParkYourVehicles_User_Terms.pdf
const termsContent = {
  title: "Terms & Conditions (User)",
  platform: "ParkYourVehicles",
  effectiveDate: "1 April 2026",
  operator: "Slog Solutions Pvt Ltd",
  sections: [
    {
      id: 1,
      title: "Introduction",
      content:
        "The Platform, ParkYourVehicles, is operated by Slog Solutions Pvt Ltd, a company incorporated under the laws of India. The Platform facilitates discovery and booking of parking spaces listed by third-party providers ('Sellers'). By using the Platform, the User confirms that they are at least 18 years of age and legally competent to enter into a binding agreement under applicable laws.",
    },
    {
      id: 2,
      title: "Definitions",
      definitions: {
        User: "Any individual using the Platform.",
        Seller: "Parking providers.",
        Booking: "A confirmed reservation.",
        Platform: "ParkYourVehicles.",
        "Service Fee": "Charges by the Platform.",
      },
    },
    {
      id: 3,
      title: "User Account",
      content:
        "Users are required to create an account to access certain features of the Platform.",
      obligations: [
        "Provide accurate, current, and complete information.",
        "Maintain the confidentiality of login credentials.",
        "Be responsible for all activities under their account.",
      ],
      note: "The Platform reserves the right to suspend or terminate accounts in cases of fraud, misuse, or violation of these Terms.",
    },
    {
      id: 4,
      title: "Booking Terms",
      rules: [
        "All parking bookings are strictly time-bound and based on availability.",
        "A Booking is confirmed only upon successful payment.",
        "Users must park only in the designated parking space allocated in the Booking.",
        "Users must adhere to the start and end time of the Booking.",
      ],
      note: "Failure to vacate the parking space on time may result in additional charges or penalties as determined by the Seller or Platform.",
    },
    {
      id: 5,
      title: "Payments",
      content:
        "All payments are processed through secure third-party payment gateways, including Razorpay.",
      rules: [
        "Full payment must be completed before the Booking start time.",
        "If payment is not completed before the scheduled check-in/start time, the Booking shall be automatically cancelled.",
        "The Platform may charge applicable service fees and taxes.",
      ],
    },
    {
      id: 6,
      title: "Cancellation & Refund Policy",
      subSections: {
        "6.1 Automatic Cancellation":
          "Any Booking for which payment is not completed before the scheduled start time shall be automatically cancelled.",
        "6.2 User-Initiated Cancellation (After Payment)": {
          refundPolicy: [
            { condition: "Cancelled within 1 hour of booking start time", refund: "No refund" },
            { condition: "Cancelled within 1 day before start time", refund: "40% refund" },
            { condition: "Cancelled between 1 to 3 days before start time", refund: "60% refund" },
            { condition: "Cancelled more than 3 days before start time", refund: "85% refund" },
          ],
        },
        "6.3 Refund Processing": {
          details: [
            "Refunds shall be processed to the original payment method.",
            "Refunds will be credited within 3 to 5 working days, subject to payment gateway timelines.",
          ],
        },
      },
    },
    {
      id: 7,
      title: "User Responsibilities",
      obligations: [
        "Use the parking space only for lawful purposes.",
        "Not damage or misuse the parking property.",
        "Comply with all applicable local laws and regulations.",
        "Follow any instructions provided by the Seller.",
      ],
      note: "The User shall be liable for any damage caused to the parking space due to negligence or misconduct.",
    },
    {
      id: 8,
      title: "Prohibited Activities",
      prohibitions: [
        "Make fraudulent or fake bookings.",
        "Attempt to bypass or manipulate the Platform.",
        "Make payments outside the Platform for listed services.",
        "Engage in abusive, illegal, or harmful behavior.",
      ],
      note: "Violation of this clause may result in immediate suspension or termination of the User's account.",
    },
    {
      id: 9,
      title: "Limitation of Liability",
      content:
        "The Platform acts solely as an intermediary between Users and Sellers. To the maximum extent permitted by law, the Platform shall not be liable for:",
      exclusions: [
        "Theft, loss, or damage to vehicles or personal belongings.",
        "Disputes between Users and Sellers.",
        "Availability, condition, or suitability of parking spaces.",
      ],
      note: "All risks associated with parking are assumed by the User.",
    },
    {
      id: 10,
      title: "Location Accuracy",
      content:
        "The Platform may use GPS and mapping services to display parking locations.",
      acknowledgements: [
        "Location data may not always be accurate or precise.",
        "It is the User's responsibility to verify the location before parking.",
      ],
    },
    {
      id: 11,
      title: "Governing Law",
      content:
        "These Terms shall be governed by and construed in accordance with the laws of India. Any disputes arising out of or in connection with these Terms shall be subject to the exclusive jurisdiction of the courts located in Delhi.",
    },
  ],
};

// GET /api/terms — full terms as JSON
router.get("/", cacheMiddleware(86400, { prefix: 'legal:user-term' }), (req, res) => {
  res.status(200).json({
    success: true,
    data: termsContent,
  });
});

// GET /api/terms/:sectionId — single section by number
router.get("/:sectionId", cacheMiddleware(86400, { prefix: 'legal:user-term' }), (req, res) => {
  const id = parseInt(req.params.sectionId);
  const section = termsContent.sections.find((s) => s.id === id);

  if (!section) {
    return res.status(404).json({
      success: false,
      message: `Section ${id} not found. Valid sections are 1–${termsContent.sections.length}.`,
    });
  }

  res.status(200).json({
    success: true,
    data: {
      title: termsContent.title,
      platform: termsContent.platform,
      effectiveDate: termsContent.effectiveDate,
      section,
    },
  });
});

export default router;