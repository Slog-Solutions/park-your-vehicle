import React from 'react';
import {
  MdFemale,
  MdReceipt,
  MdVerifiedUser,
  MdConfirmationNumber,
  MdWarning,
  MdNavigation,
  MdCurrencyRupee,
  MdCancel,
  MdCheckCircle,
  MdErrorOutline,
  MdHourglassTop,
  MdPlace,
  MdMeetingRoom,
  MdMoreTime,
  MdEditCalendar,
  MdHistory,
  MdDownload,
  MdSavings,
  MdLayers,
  MdLocalParking,
  MdAttachMoney,
  MdReportProblem,
  MdDirectionsCar,
  MdPhone,
  MdPerson,
  MdLock,
  MdCancelScheduleSend,
  MdSearchOff,
  MdSupportAgent,
  MdHelpOutline,
} from 'react-icons/md';

export interface SupportContextInfo {
  userName: string;
  selectedBooking?: any;
  hasBookings: boolean;
}

export interface SupportOption {
  id: string;
  label: string;
  category: 'payment' | 'booking' | 'parking_issue' | 'account' | 'general';
  requiresBooking: boolean;
  icon: React.ReactNode;
  attempt1: (ctx: SupportContextInfo) => string;
  attempt2: (ctx: SupportContextInfo) => string;
  attempt3: (ctx: SupportContextInfo) => string;
}

// ── 30 Verified Predefined Options ─────────────────────────────────────────────

export const SUPPORT_OPTIONS: SupportOption[] = [
  // 1. Pink Parking
  {
    id: 'pink_parking',
    label: 'Pink Parking',
    category: 'general',
    requiresBooking: false,
    icon: React.createElement(MdFemale, { className: 'text-pink-500' }),
    attempt1: () =>
      `🌸 **Pink Parking (Women-Only / Priority Spaces):**\n` +
      `Our platform designates dedicated women-priority parking spaces across verified facilities. These spots are colored pink on the map with a female symbol (♀).\n\n` +
      `**How to find them:**\n` +
      `• Open the map on the main screen.\n` +
      `• Enable the **"Pink Parking"** filter chip.\n` +
      `• The map will filter only verified, well-lit spaces with dedicated women-only slots.`,
    attempt2: () =>
      `🛡️ **Pink Parking Safety & Amenities:**\n` +
      `• **Placement:** Pink spots are positioned close to main entry/exit gates, security booths, and elevator banks with 24/7 CCTV surveillance.\n` +
      `• **Eligibility:** Reserved for female drivers or women accompanied by family.\n` +
      `• **Pricing:** Standard hourly rates apply without any additional surcharge.\n` +
      `• Hosts must ensure these spots remain unobstructed by unauthorized commercial vehicles.`,
    attempt3: () =>
      `🚨 **Pink Parking Troubleshooting & Escalation:**\n` +
      `• If you arrive and your reserved Pink Parking spot is occupied or blocked by another vehicle, immediately notify the on-site parking attendant.\n` +
      `• You can also take a photo of the obstructing vehicle and raise a support ticket under **"Parking Facility Problem"** for immediate reassignment or area captain dispatch.`,
  },

  // 2. Invoice Download
  {
    id: 'invoice_download',
    label: 'Invoice Download',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdReceipt, { className: 'text-emerald-500' }),
    attempt1: ({ selectedBooking }) => {
      const bTitle = selectedBooking?.parkingSpace?.title || 'Parking Space';
      const bId = selectedBooking?._id ? `#${selectedBooking._id.slice(-6).toUpperCase()}` : '';
      return (
        `📄 **Download Invoice PDF${bId ? ` for ${bTitle} (${bId})` : ''}:**\n` +
        `You can download an official GST tax invoice for any completed payment:\n\n` +
        `1. Go to **My Bookings** (\`/bookings\`).\n` +
        `2. Select the booking card.\n` +
        `3. Tap **"Download Invoice PDF"**.\n` +
        `The file will download directly to your device.`
      );
    },
    attempt2: ({ selectedBooking }) =>
      `🔍 **Invoice Requirements & Fields:**\n` +
      `• **Payment Status:** Invoices are generated only after payment succeeds (status: **${selectedBooking?.paymentStatus || 'paid'}**).\n` +
      `• **Breakdown:** Invoices include base parking fee, convenience fee, handling charges, vehicle license plate, and State GST numbers.\n` +
      `• Unpaid or cancelled bookings do not generate tax invoices.`,
    attempt3: ({ selectedBooking }) =>
      `🛠️ **Invoice Troubleshooting:**\n` +
      `• If tapping the download button opens a blank page, check if your mobile browser's pop-up blocker is active.\n` +
      `• Newly paid bookings take up to 60 seconds to compile the PDF on our document server.\n` +
      `• If the invoice is still unavailable for booking ${selectedBooking?._id || ''}, our billing team can manually regenerate and email it to your registered address.`,
  },

  // 3. Verify KYC
  {
    id: 'verify_kyc',
    label: 'Verify KYC',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdVerifiedUser, { className: 'text-indigo-500' }),
    attempt1: () =>
      `🆔 **KYC Verification Steps:**\n` +
      `KYC verifies your identity for parking space listings and check-ins. You can complete verification in two ways:\n\n` +
      `1. **Driving License (DL):** Submit your DL number, Full Name, DOB, RTO, and license validity.\n` +
      `2. **DigiLocker:** Instant verification using your DigiLocker Document ID.\n\n` +
      `Visit **Profile** (\`/profileuser\`) -> **Update KYC** or navigate to \`/kyc\`.`,
    attempt2: () =>
      `📋 **KYC Guidelines & Timelines:**\n` +
      `• **Name Matching:** Ensure the name on your Driving License matches your profile name exactly.\n` +
      `• **Document Quality:** Ensure images are crisp, glare-free, and showing all four borders.\n` +
      `• **Review Time:** Automated DigiLocker takes seconds; manual DL review is completed within 24-48 business hours.`,
    attempt3: () =>
      `⚠️ **KYC Approval Help:**\n` +
      `• Common rejection reasons: expired license, blurry photo, or mismatched RTO records.\n` +
      `• If your status has been "submitted" for more than 48 hours without approval, our compliance desk can prioritize your manual review.`,
  },

  // 4. Parking Passes
  {
    id: 'parking_passes',
    label: 'Parking Passes',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdConfirmationNumber, { className: 'text-purple-500' }),
    attempt1: ({ selectedBooking }) =>
      `🎟️ **Weekly & Monthly Parking Passes:**\n` +
      `Parking passes provide unlimited entries and guaranteed slot reservation for a designated duration:\n\n` +
      `• **Pass Types:** Weekly (7 Days) and Monthly (30 Days).\n` +
      `• **Where to view:** Purchased passes appear under **My Bookings** (\`/bookings\`) marked with the "Pass" badge${selectedBooking?.passCode ? ` (Pass Code: ${selectedBooking.passCode})` : ''}.\n` +
      `• **Check-in:** Present your Pass Code or QR to the facility attendant upon arrival.`,
    attempt2: ({ selectedBooking }) =>
      `📅 **Pass Validity & Terms:**\n` +
      `• Pass validity begins on the selected start date and expires automatically at 23:59 on the end date.\n` +
      `• Passes are tied to a specific registered vehicle license plate (${selectedBooking?.vehicleNumber || 'your vehicle'}).\n` +
      `• Passes cannot be paused, refunded after activation, or transferred to another vehicle.`,
    attempt3: ({ selectedBooking }) =>
      `🔧 **Pass Scanning or Display Issues:**\n` +
      `• If the attendant's scanner does not recognize your pass, show the pass details screen under **My Bookings**.\n` +
      `• The attendant can verify your booking ID (${selectedBooking?._id || 'booking'}) manually via the Host Operator Portal.\n` +
      `• If your pass is not appearing, verify that your payment succeeded and that you are logged into the correct account.`,
  },

  // 5. Late Fees & Fines
  {
    id: 'late_fees_fines',
    label: 'Late Fees & Fines',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdWarning, { className: 'text-amber-500' }),
    attempt1: ({ selectedBooking }) => {
      const bStatus = selectedBooking?.status || 'overdue';
      return (
        `⚠️ **Overdue & Late Fee Rules:**\n` +
        `If your vehicle stays in the parking space beyond the booked end time, the booking transitions to status **'${bStatus}'**.\n\n` +
        `• **Why fines apply:** An overdue vehicle continues to physically occupy the spot, preventing other drivers from parking.\n` +
        `• **Fee calculation:** Calculated according to official State Pricing rules (fixed late fee penalty + hourly overdue rate).`
      );
    },
    attempt2: ({ selectedBooking }) =>
      `💳 **How Overdue Fines are Cleared:**\n` +
      `• **Digital Payment:** You can pay the overdue balance on your booking screen via UPI, QR, or Card.\n` +
      `• **Host Checkout:** Once paid, the host verifies exit and completes the session.\n` +
      `• Current Booking Status: **${selectedBooking?.status || 'Active/Overdue'}** | Fine Paid: **${selectedBooking?.overdueFinePaid ? 'Yes' : 'No'}**.`,
    attempt3: ({ selectedBooking }) =>
      `🛡️ **Disputing an Unjust Late Fee:**\n` +
      `• If you were charged a fine due to app latency, gate barrier delays, or host scanner failures while physically exiting on time, do not pay cash.\n` +
      `• You can escalate a dispute with your actual exit timestamp so our support team can adjust or refund the penalty.`,
  },

  // 6. Open Directions
  {
    id: 'open_directions',
    label: 'Open Directions',
    category: 'parking_issue',
    requiresBooking: true,
    icon: React.createElement(MdNavigation, { className: 'text-sky-500' }),
    attempt1: ({ selectedBooking }) => {
      const title = selectedBooking?.parkingSpace?.title || 'Parking Spot';
      const addr = selectedBooking?.parkingSpace?.address || '';
      return (
        `🗺️ **Directions to ${title}:**\n` +
        `${addr ? `📍 Address: ${addr}\n\n` : ''}` +
        `To start navigation:\n` +
        `1. Open **My Bookings** (\`/bookings\`).\n` +
        `2. Tap the **"Track Now"** button on your active booking.\n` +
        `3. This opens our in-app tracker with GPS route guidance.`
      );
    },
    attempt2: () =>
      `🧭 **External Maps Integration:**\n` +
      `• From the in-app tracker screen (\`/track\`), you can launch navigation directly in **Google Maps**, **Apple Maps**, or **Waze**.\n` +
      `• Coordinates navigate directly to the facility entry gate rather than a generic street center.`,
    attempt3: ({ selectedBooking }) =>
      `📍 **Gate Access & Landmark Assistance:**\n` +
      `• If Google Maps leads to a closed barrier or service alley, check the specific gate instructions written in the space details.\n` +
      `• You can also tap **"Call Host"** on your booking card to speak directly with the on-site attendant for live directions.`,
  },

  // 7. Initiate Refund
  {
    id: 'initiate_refund',
    label: 'Initiate Refund',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdCurrencyRupee, { className: 'text-rose-500' }),
    attempt1: ({ selectedBooking }) => {
      const status = selectedBooking?.status;
      return (
        `💰 **Initiating a Booking Refund:**\n` +
        `Eligible refunds are processed automatically when you cancel an upcoming reservation:\n\n` +
        `1. Go to **My Bookings** (\`/bookings\`).\n` +
        `2. Select your booking (${selectedBooking?._id ? `#${selectedBooking._id.slice(-6).toUpperCase()}` : ''}).\n` +
        `3. Tap **"Cancel Booking"**.\n` +
        `${status ? `Current booking status: **${status}**.\n` : ''}` +
        `The calculated refund amount will be displayed before you confirm.`
      );
    },
    attempt2: ({ selectedBooking }) => {
      const isPastCutoff = selectedBooking?.startTime
        ? (new Date(selectedBooking.startTime).getTime() - Date.now()) / (1000 * 60 * 60) <= 1
        : false;
      return (
        `⏱️ **Refund Eligibility & Rules:**\n` +
        `• **> 1 Hour Prior to Start:** Standard refund processed back to original payment source minus non-refundable convenience charges.\n` +
        `• **< 1 Hour Before Start:** Non-refundable, as the host has reserved capacity for your vehicle.\n` +
        `• Status: ${isPastCutoff ? '⚠️ Booking is within 1 hour cutoff.' : '✅ Eligible for online cancellation refund.'}`
      );
    },
    attempt3: ({ selectedBooking }) =>
      `🏦 **Refund Settlement Timelines:**\n` +
      `• Once initiated, refunds are processed via Razorpay back to your original source (UPI/Card/NetBanking).\n` +
      `• Normal banking settlement takes **5 to 7 business days**.\n` +
      `• If 7 business days have passed since cancellation of booking ${selectedBooking?._id || ''}, escalate below with your bank statement so our finance team can trace the payment.`,
  },

  // 8. Cancel Booking
  {
    id: 'cancel_booking',
    label: 'Cancel Booking',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdCancel, { className: 'text-red-500' }),
    attempt1: ({ selectedBooking }) =>
      `🚫 **How to Cancel a Booking:**\n` +
      `1. Navigate to **My Bookings** (\`/bookings\`).\n` +
      `2. Click on the booking card you wish to cancel.\n` +
      `3. Tap the red **"Cancel Booking"** button.\n` +
      `4. Review the refund breakdown and confirm cancellation.\n\n` +
      `Status updates to **'cancelled'** immediately and the slot is freed.`,
    attempt2: ({ selectedBooking }) => {
      const status = selectedBooking?.status || 'pending';
      return (
        `📋 **Cancellation Prerequisites:**\n` +
        `• **Allowed Statuses:** Only bookings in **'pending'** or **'accepted'** status can be cancelled.\n` +
        `• **Disallowed Statuses:** Bookings marked **'active'** (checked in), **'completed'**, or **'overdue'** cannot be cancelled.\n` +
        `• Current Status: **${status}**.`
      );
    },
    attempt3: ({ selectedBooking }) =>
      `⚠️ **Cancellation Cutoff Policy:**\n` +
      `• Platform policy does not allow online cancellation within 1 hour of scheduled start time.\n` +
      `• If your booking ${selectedBooking?._id ? `#${selectedBooking._id.slice(-6).toUpperCase()}` : ''} cannot be cancelled due to a host closure or emergency, our support desk can perform an administrative review.`,
  },

  // 9. Booking Confirmation
  {
    id: 'booking_confirmation',
    label: 'Booking Confirmation',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdCheckCircle, { className: 'text-emerald-500' }),
    attempt1: ({ selectedBooking }) => {
      const bTitle = selectedBooking?.parkingSpace?.title || 'Parking Space';
      const bId = selectedBooking?._id ? `#${selectedBooking._id.slice(-6).toUpperCase()}` : '';
      return (
        `✅ **Booking Confirmation Details${bId ? ` (${bId})` : ''}:**\n` +
        `When a reservation is confirmed, its status updates to **'accepted'**.\n\n` +
        `• **Parking Facility:** ${bTitle}\n` +
        `• **Status:** ${selectedBooking?.status || 'accepted'}\n` +
        `• **Check-in OTP:** Found directly on your booking card in **My Bookings**.\n` +
        `• A confirmation SMS/Email is dispatched automatically once payment succeeds.`
      );
    },
    attempt2: ({ selectedBooking }) =>
      `📱 **What to do on Arrival:**\n` +
      `• Drive to the entrance gate indicated in your booking card.\n` +
      `• Present your 4-digit **Check-in OTP** to the attendant or host.\n` +
      `• Once verified, your status transitions to **'active'** (checked in).\n` +
      `• Vehicle Number: **${selectedBooking?.vehicleNumber || 'Registered vehicle'}**.`,
    attempt3: ({ selectedBooking }) =>
      `🔄 **Confirmation Delays:**\n` +
      `• If your payment was deducted but the status shows "pending", pull down to refresh **My Bookings**.\n` +
      `• Razorpay webhooks can take up to 2 minutes during peak bank traffic.\n` +
      `• If booking ${selectedBooking?._id || ''} remains unconfirmed, our support agents can verify transaction status in real-time.`,
  },

  // 10. Payment Failed
  {
    id: 'payment_failed',
    label: 'Payment Failed',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdErrorOutline, { className: 'text-red-500' }),
    attempt1: () =>
      `❌ **Payment Failed Troubleshooting:**\n` +
      `If your payment fails during checkout, the slot is not confirmed and no funds are captured.\n\n` +
      `**Common Causes:**\n` +
      `• Bank OTP timeout or SMS delivery delay.\n` +
      `• Daily UPI transaction limits reached.\n` +
      `• Card 3D-Secure authentication declined by issuing bank.\n` +
      `• Temporary bank server downtime.`,
    attempt2: () =>
      `💳 **How to Retry Checkout:**\n` +
      `1. Return to the parking space listing.\n` +
      `2. Reselect your arrival and departure hours.\n` +
      `3. Choose an alternative payment method (e.g., switch from UPI Apps to NetBanking, or Debit/Credit Card).\n` +
      `4. Verify your mobile number is active to receive bank authentication codes.`,
    attempt3: () =>
      `⚠️ **Was Money Debited from Your Account?**\n` +
      `• If your bank debited the amount despite a "Payment Failed" message, do not pay again immediately.\n` +
      `• Banks automatically reverse failed transaction debits within 24-48 hours.\n` +
      `• You can select topic **"Payment Deducted but Booking Not Confirmed"** for dedicated tracking.`,
  },

  // 11. Payment Deducted but Booking Not Confirmed
  {
    id: 'payment_deducted_no_booking',
    label: 'Payment Deducted but Not Confirmed',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdHourglassTop, { className: 'text-amber-600' }),
    attempt1: () =>
      `⏳ **Payment Deducted but No Booking Confirmed:**\n` +
      `This happens when your bank approves the charge, but network latency delays the gateway webhook confirmation to our server.\n\n` +
      `• **Wait Window:** Most transactions auto-reconcile within **10 to 15 minutes**.\n` +
      `• **Check:** Refresh **My Bookings** (\`/bookings\`) to see if the status updated to 'accepted'.`,
    attempt2: () =>
      `🔄 **Automatic Gateway Reversals:**\n` +
      `• If the session expired before confirmation was received, Razorpay automatically marks the payment as uncaptured.\n` +
      `• Uncaptured amounts are automatically refunded to your source bank account within **5 to 7 business days**.\n` +
      `• Please keep your bank reference number (UTR or RRN) handy from your banking SMS.`,
    attempt3: () =>
      `🚨 **Support Escalation for Payment Reconciliation:**\n` +
      `• If 15 minutes have passed and no booking appears in **My Bookings**, escalate below.\n` +
      `• Our finance team can look up the transaction in the Razorpay gateway console and manually link the booking or trigger an expedited refund.`,
  },

  // 12. Parking Location Problems
  {
    id: 'location_problems',
    label: 'Parking Location Problems',
    category: 'parking_issue',
    requiresBooking: true,
    icon: React.createElement(MdPlace, { className: 'text-red-500' }),
    attempt1: ({ selectedBooking }) => {
      const title = selectedBooking?.parkingSpace?.title || 'Parking Space';
      const addr = selectedBooking?.parkingSpace?.address || '';
      return (
        `📍 **Finding ${title}:**\n` +
        `${addr ? `Address: ${addr}\n\n` : ''}` +
        `• Open **My Bookings** (\`/bookings\`) and tap **"Track Now"** for turn-by-turn navigation.\n` +
        `• Check the booking card for specific landmark notes (e.g., Basement Entry, Gate 2, Metro Pillar).`
      );
    },
    attempt2: ({ selectedBooking }) =>
      `📞 **Contacting the Host or Area Captain:**\n` +
      `• Tap the **"Call Host"** button in your booking card to speak directly with the on-site attendant.\n` +
      `• For verified commercial spaces, look for the official **Park Your Vehicle** signboard at the perimeter gate.\n` +
      `• Booking Reference: **#${selectedBooking?._id ? selectedBooking._id.slice(-6).toUpperCase() : 'N/A'}**.`,
    attempt3: () =>
      `🚨 **On-Ground Dispatch & Captain Intervention:**\n` +
      `• If the location is unreachable, the gate is permanently locked, or the space does not exist as described, do not leave your vehicle unattended in an unauthorized area.\n` +
      `• Escalate this ticket to alert our local Area Captain for emergency relocation or immediate full refund.`,
  },

  // 13. Entry or Exit Issues
  {
    id: 'entry_exit_issues',
    label: 'Entry or Exit Issues',
    category: 'parking_issue',
    requiresBooking: true,
    icon: React.createElement(MdMeetingRoom, { className: 'text-blue-500' }),
    attempt1: ({ selectedBooking }) =>
      `🚪 **Check-in & Check-out Verification:**\n` +
      `• **For Entry:** Provide the 4-digit **Check-in OTP** from your booking card to the gate attendant.\n` +
      `• **For Exit:** Ask the attendant to scan your exit, and confirm with your **Checkout OTP**.\n` +
      `• Status: **${selectedBooking?.status || 'accepted'}** | Vehicle: **${selectedBooking?.vehicleNumber || 'Registered'}**.`,
    attempt2: ({ selectedBooking }) =>
      `📱 **Scanner Offline & Manual Fallback:**\n` +
      `• If the attendant's device has no internet or is offline, they can verify your entry manually by entering your Booking ID (${selectedBooking?._id || 'booking'}).\n` +
      `• Ensure your vehicle license plate matches your booking details.`,
    attempt3: () =>
      `🛑 **Uncooperative Attendant / Gate Demand:**\n` +
      `• Attendants are strictly prohibited from demanding cash at the gate for confirmed app bookings.\n` +
      `• If you are denied entry or exit, escalate immediately below. Our operations team can remotely authorize check-in or contact facility supervisors.`,
  },

  // 14. Extend Parking Duration
  {
    id: 'extend_parking',
    label: 'Extend Parking Duration',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdMoreTime, { className: 'text-teal-500' }),
    attempt1: ({ selectedBooking }) =>
      `⏱️ **How to Extend Your Parking:**\n` +
      `You can extend active parking before your scheduled end time:\n\n` +
      `1. Open **My Bookings** (\`/bookings\`).\n` +
      `2. Select your active booking (${selectedBooking?._id ? `#${selectedBooking._id.slice(-6).toUpperCase()}` : ''}).\n` +
      `3. Tap **"Extend Booking"**.\n` +
      `4. Select the extra hours and complete payment.`,
    attempt2: ({ selectedBooking }) => {
      const end = selectedBooking?.endTime ? new Date(selectedBooking.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'scheduled time';
      return (
        `📊 **Extension Availability & Pricing:**\n` +
        `• Extensions are subject to slot availability (checking that no other driver has reserved that spot immediately after ${end}).\n` +
        `• Additional time is billed at the space's standard hourly rate without extra penalties.\n` +
        `• Once extended, your new check-out deadline updates immediately in the app.`
      );
    },
    attempt3: () =>
      `⚠️ **Extension Not Available:**\n` +
      `• If "Extend Booking" is disabled or shows "Slot Reserved", another customer has booked that spot.\n` +
      `• In this case, you must check out before your scheduled end time to avoid overdue penalty fees, or book an adjacent slot in the same facility.`,
  },

  // 15. Change Booking Details
  {
    id: 'change_booking_details',
    label: 'Change Booking Details',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdEditCalendar, { className: 'text-indigo-500' }),
    attempt1: ({ selectedBooking }) =>
      `✏️ **Modifying Vehicle Number or Time Slots:**\n` +
      `To protect parking allocation integrity, confirmed bookings cannot be directly edited for vehicle plate numbers or date intervals.\n\n` +
      `• **Standard Process:** If your reservation is > 1 hour away, cancel the booking for a refund and re-book with the updated details.`,
    attempt2: ({ selectedBooking }) => {
      const hoursUntil = selectedBooking?.startTime
        ? (new Date(selectedBooking.startTime).getTime() - Date.now()) / (1000 * 60 * 60)
        : null;
      return (
        `⏱️ **Cancellation & Re-booking Window:**\n` +
        `• If more than 1 hour remains before start time, full refund minus platform fee is credited to your payment source.\n` +
        `• Booking Reference: **#${selectedBooking?._id ? selectedBooking._id.slice(-6).toUpperCase() : 'N/A'}**.\n` +
        `• Hours until start: **${hoursUntil !== null ? `${Math.max(0, hoursUntil).toFixed(1)} hrs` : 'N/A'}**.`
      );
    },
    attempt3: ({ selectedBooking }) =>
      `🚗 **Driving an Alternate Vehicle in Emergency:**\n` +
      `• If you cannot cancel because start time is < 1 hour away, you can inform the host via in-app booking chat.\n` +
      `• Provide the host with your new license plate number so they can verify entry manually. Or escalate to support below to append an admin note.`,
  },

  // 16. Booking History
  {
    id: 'booking_history',
    label: 'Booking History',
    category: 'booking',
    requiresBooking: false,
    icon: React.createElement(MdHistory, { className: 'text-slate-600' }),
    attempt1: () =>
      `📚 **Accessing Your Booking History:**\n` +
      `All current and past reservations are recorded in your account:\n\n` +
      `1. Open **My Bookings** (\`/bookings\`).\n` +
      `2. Use the tabs to toggle between **Active**, **Completed**, and **Cancelled** sessions.\n` +
      `3. Tap any booking card to review dates, vehicle numbers, invoices, and ratings.`,
    attempt2: () =>
      `📊 **What Information is Saved:**\n` +
      `• Check-in & Check-out timestamps verified by host.\n` +
      `• Itemized payment breakdown and tax invoices.\n` +
      `• Space title, host contact records, and parking pass codes.`,
    attempt3: () =>
      `🔍 **Missing Bookings from Older Accounts:**\n` +
      `• If you do not see past bookings, ensure you are logged into the same email or mobile number used during payment.\n` +
      `• Guest bookings must be linked by verifying the phone number on your profile.`,
  },

  // 17. Download Booking Receipt
  {
    id: 'download_receipt',
    label: 'Download Booking Receipt',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdDownload, { className: 'text-emerald-600' }),
    attempt1: ({ selectedBooking }) =>
      `🧾 **Download Payment Receipt:**\n` +
      `Your booking receipt acts as a verified proof of payment:\n\n` +
      `1. Go to **My Bookings** (\`/bookings\`).\n` +
      `2. Select booking #${selectedBooking?._id ? selectedBooking._id.slice(-6).toUpperCase() : ''}.\n` +
      `3. Tap **"Download Invoice PDF"** to save your official receipt.`,
    attempt2: ({ selectedBooking }) =>
      `💼 **Reimbursement & Expense Claims:**\n` +
      `• The receipt includes GSTIN, SAC Code (997212 - Parking Services), base tariff, and convenience fees.\n` +
      `• Accepted for corporate and tax travel expense reimbursements.\n` +
      `• Paid Amount: **₹${selectedBooking?.totalPrice || selectedBooking?.totalAmount || '0'}**.`,
    attempt3: () =>
      `📧 **Receipt Not Generating:**\n` +
      `• Receipts are compiled after payment status updates to 'paid'.\n` +
      `• If your download fails or you require a consolidated monthly receipt for multiple bookings, request support assistance below.`,
  },

  // 18. Refund Status
  {
    id: 'refund_status',
    label: 'Refund Status',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdSavings, { className: 'text-amber-500' }),
    attempt1: ({ selectedBooking }) => {
      const rStatus = selectedBooking?.refundStatus || selectedBooking?.refund?.status || 'pending';
      const rAmount = selectedBooking?.refund?.amount ? `₹${selectedBooking.refund.amount}` : '';
      return (
        `💸 **Checking Refund Status:**\n` +
        `• **Booking:** #${selectedBooking?._id ? selectedBooking._id.slice(-6).toUpperCase() : 'N/A'}\n` +
        `• **Current Refund Status:** **${rStatus}** ${rAmount ? `(${rAmount})` : ''}\n` +
        `• **Where to check:** Open **My Bookings** -> tap **Cancelled** tab -> view the refund tracker on the booking card.`
      );
    },
    attempt2: () =>
      `⏳ **Banking Cycles & Timelines:**\n` +
      `• **UPI Payments:** Usually credited within 24 to 48 hours.\n` +
      `• **Credit/Debit Cards & Net Banking:** Banks take 5 to 7 business days to reflect in your card statement.\n` +
      `• Weekends and public bank holidays are not counted as business days.`,
    attempt3: ({ selectedBooking }) => {
      const refId = selectedBooking?.refund?.razorpayRefundId || 'rfnd_...';
      return (
        `🔍 **Tracing Your Refund with Your Bank:**\n` +
        `• Razorpay Refund ID: **${refId}**.\n` +
        `• Provide this ARN/Refund ID to your bank branch or UPI support app (GPay/PhonePe/Paytm) to locate the credit.\n` +
        `• If 7 business days have passed without credit, escalate below for banking reconciliation.`
      );
    },
  },

  // 19. Double Payment
  {
    id: 'double_payment',
    label: 'Double Payment',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdLayers, { className: 'text-indigo-600' }),
    attempt1: () =>
      `💳 **Double Payment Resolution:**\n` +
      `If you were charged twice for a single booking attempt:\n\n` +
      `• One payment confirms the parking slot.\n` +
      `• The second duplicate transaction is detected by the Razorpay payment gateway and marked as an uncaptured charge.\n` +
      `• Uncaptured duplicate charges auto-refund within 5 to 7 business days.`,
    attempt2: () =>
      `📑 **Verifying Bank Statement:**\n` +
      `• Check your net banking statement or UPI transaction history.\n` +
      `• Locate the two separate Transaction IDs / UTR numbers.\n` +
      `• Ensure that you do not have two separate active bookings in **My Bookings**.`,
    attempt3: () =>
      `🚨 **Escalating for Duplicate Charge Refund:**\n` +
      `• If both charges show as captured after 48 hours and no reversal appears on your bank statement, escalate below.\n` +
      `• Provide both transaction IDs so our billing team can process an immediate gateway refund for the duplicate transaction.`,
  },

  // 20. Parking Availability
  {
    id: 'parking_availability',
    label: 'Parking Availability',
    category: 'general',
    requiresBooking: false,
    icon: React.createElement(MdLocalParking, { className: 'text-blue-600' }),
    attempt1: () =>
      `🅿️ **Real-Time Slot Availability:**\n` +
      `Our platform tracks parking slot inventory dynamically:\n\n` +
      `• **Map Pins:** Green pins indicate spaces with open slots; red pins indicate full spaces.\n` +
      `• **Vehicle Breakdown:** Each facility shows live slot counters for **Two-Wheelers** and **Four-Wheelers**.\n` +
      `• **Hold Slot:** During checkout, the slot is locked for you for 5 minutes while you pay.`,
    attempt2: () =>
      `⏱️ **Peak Hours & Advance Booking:**\n` +
      `• Availability changes dynamically as vehicles check in and out.\n` +
      `• You can book up to 7 days in advance to guarantee parking near high-traffic hubs like airports, metro stations, and shopping malls.`,
    attempt3: () =>
      `🔔 **Sold Out Facilities:**\n` +
      `• If your preferred parking facility is full, check the map for nearby partner parking spaces within 500 meters.\n` +
      `• Slots frequently open up as existing reservations check out.`,
  },

  // 21. Wrong Parking Charges
  {
    id: 'wrong_charges',
    label: 'Wrong Parking Charges',
    category: 'payment',
    requiresBooking: true,
    icon: React.createElement(MdAttachMoney, { className: 'text-red-600' }),
    attempt1: ({ selectedBooking }) =>
      `⚠️ **Disputing Wrong Charges:**\n` +
      `All fares are calculated transparently:\n` +
      `\`Total = (Hourly Rate x Duration) + Convenience Fee + Handling Fee - Coupon Discount\`\n\n` +
      `• Open **My Bookings** and check your **Invoice PDF** to view the itemized breakdown.\n` +
      `• Current Booking Fare: **₹${selectedBooking?.totalPrice || selectedBooking?.totalAmount || '0'}**.`,
    attempt2: ({ selectedBooking }) =>
      `🔍 **Common Billing Questions:**\n` +
      `• **Overdue Fees:** Exceeding your booked duration incurs state-mandated overdue rates.\n` +
      `• **Coupon Discounts:** Verify whether a coupon expired or vehicle type pricing applied (2-wheeler vs 4-wheeler).`,
    attempt3: ({ selectedBooking }) =>
      `⚖️ **Submit a Fee Correction Ticket:**\n` +
      `• If you were charged for extra hours despite checking out on time, or charged an unauthorized attendant fee, escalate below.\n` +
      `• Our finance team reviews checkout logs and issues prompt refund adjustments for any improper charges on booking ${selectedBooking?._id || ''}.`,
  },

  // 22. Report a Parking Facility Problem
  {
    id: 'report_facility_problem',
    label: 'Report Facility Problem',
    category: 'parking_issue',
    requiresBooking: true,
    icon: React.createElement(MdReportProblem, { className: 'text-orange-500' }),
    attempt1: ({ selectedBooking }) => {
      const title = selectedBooking?.parkingSpace?.title || 'Parking Space';
      return (
        `📢 **Reporting Facility Issues at ${title}:**\n` +
        `We enforce strict hygiene, safety, and security standards across all verified partner spaces.\n\n` +
        `**Reportable Issues:**\n` +
        `• Blocked parking slot or unauthorized parked vehicles.\n` +
        `• Broken boom barrier, waterlogging, or zero lighting.\n` +
        `• Host/Attendant misbehavior or uncooperative staff.`
      );
    },
    attempt2: () =>
      `📸 **Documenting the Problem:**\n` +
      `• Take a quick photo of the physical issue or parking ticket discrepancy.\n` +
      `• Note the spot number or basement pillar.\n` +
      `• Our operations team penalizes non-compliant hosts and suspends unsafe spaces.`,
    attempt3: () =>
      `🚨 **Captain Deployment & Emergency Escalation:**\n` +
      `• If the facility is unsafe or access is blocked, escalate below.\n` +
      `• Our Super Admin desk and on-ground Area Captains will be alerted immediately to intervene and resolve your issue.`,
  },

  // 23. Vehicle Details
  {
    id: 'vehicle_details',
    label: 'Vehicle Details',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdDirectionsCar, { className: 'text-blue-600' }),
    attempt1: () =>
      `🚗 **Managing Your Registered Vehicles:**\n` +
      `You can add and manage your vehicles for quick checkout:\n\n` +
      `1. Visit **Vehicle Details** (\`/vehicle-details\`).\n` +
      `2. Tap **"Add Vehicle"** (\`/add-vehicle\`) to register a new vehicle.\n` +
      `3. Enter Vehicle Number (e.g. DL01AB1234), Type (Car/Bike), and Model.`,
    attempt2: () =>
      `✅ **Why Vehicle Accuracy Matters:**\n` +
      `• Host entry scanners verify your license plate at the boom barrier.\n` +
      `• Booking a 4-wheeler spot with a 2-wheeler or vice-versa may cause slot size incompatibility.\n` +
      `• You can set a primary vehicle for one-tap checkout.`,
    attempt3: () =>
      `✏️ **Editing Saved Vehicles:**\n` +
      `• To update or delete an old vehicle, open \`/vehicle-details\` and select the vehicle card.\n` +
      `• Note: Updating your vehicle profile does not automatically change vehicle numbers on existing active bookings.`,
  },

  // 24. Update Phone Number
  {
    id: 'update_phone_number',
    label: 'Update Phone Number',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdPhone, { className: 'text-emerald-500' }),
    attempt1: () =>
      `📱 **How to Update Your Phone Number:**\n` +
      `You can manage your contact number directly from your profile:\n\n` +
      `1. Go to **Profile** (\`/profileuser\`).\n` +
      `2. In the **Personal Information** section, tap **"Add Phone"** or **"Edit Phone"**.\n` +
      `3. Enter your standard 10-digit mobile number and save.`,
    attempt2: () =>
      `🔒 **Phone Validation & Rules:**\n` +
      `• Must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.\n` +
      `• Phone numbers must be unique across accounts; duplicate numbers already tied to another customer are rejected for account security.\n` +
      `• Saved numbers are marked as entered/unverified until verified via OTP.`,
    attempt3: () =>
      `🔄 **Where Updates are Reflected:**\n` +
      `• Updated numbers synchronize immediately across check-in OTP delivery, SMS booking confirmations, and customer care voice support.\n` +
      `• If you cannot save your number due to a "Phone already registered" error, you may have created another account using that phone.`,
  },

  // 25. Update Profile Details
  {
    id: 'update_profile',
    label: 'Update Profile Details',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdPerson, { className: 'text-indigo-600' }),
    attempt1: () =>
      `👤 **Editing Profile Information:**\n` +
      `To update your account information:\n\n` +
      `1. Open **Profile** (\`/profileuser\`).\n` +
      `2. Tap **"Edit Profile"** (\`/edit-profile\`).\n` +
      `3. Update your Full Name, Short Bio, Residential Address, or City.`,
    attempt2: () =>
      `🛡️ **Locked & Verified Fields:**\n` +
      `• **Email:** Linked to your login credentials and requires verification if changed.\n` +
      `• **Aadhaar / Driving License:** Permanently locked once official KYC approval is granted to satisfy platform security compliance.`,
    attempt3: () =>
      `📝 **Legal Name & Identity Changes:**\n` +
      `• If you have legally changed your name or need to update your KYC document after renewal, visit \`/kyc?update=true\` to submit an official KYC amendment request.`,
  },

  // 26. OTP or Login Issues
  {
    id: 'otp_login_issues',
    label: 'OTP or Login Issues',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdLock, { className: 'text-amber-500' }),
    attempt1: () =>
      `🔐 **Troubleshooting OTP & Login:**\n` +
      `Park Your Vehicle provides multiple sign-in methods on \`/login\`:\n\n` +
      `• **Email & Password** login.\n` +
      `• **Phone OTP** login.\n` +
      `• **Google One-Tap** & **Apple Sign-In**.\n\n` +
      `If an SMS OTP is delayed, try Google login for instant access.`,
    attempt2: () =>
      `📱 **SMS OTP Delivery Checklist:**\n` +
      `1. Check if Do-Not-Disturb (DND) or SMS spam filtering is enabled on your phone.\n` +
      `2. Verify that cellular reception is stable.\n` +
      `3. Wait 60 seconds before clicking "Resend OTP".`,
    attempt3: () =>
      `🔑 **Password Reset & Account Lockouts:**\n` +
      `• If you forgot your password, tap **"Forgot Password?"** on the login screen to receive a secure password reset link via email.\n` +
      `• If you triggered a rate-limit alert, wait 15 minutes before retrying.`,
  },

  // 27. KYC Rejected
  {
    id: 'kyc_rejected',
    label: 'KYC Rejected',
    category: 'account',
    requiresBooking: false,
    icon: React.createElement(MdCancelScheduleSend, { className: 'text-rose-600' }),
    attempt1: () =>
      `❌ **KYC Rejection Details:**\n` +
      `If your KYC was rejected, you can review the specific reason by visiting \`/kyc\`:\n\n` +
      `• Common reasons: Blurry DL photo, expired license date, name mismatch, or unreadable RTO stamp.\n` +
      `• You can re-submit immediately using high-quality photos or DigiLocker.`,
    attempt2: () =>
      `📄 **How to Resubmit for Quick Approval:**\n` +
      `1. Open \`/kyc?update=true\`.\n` +
      `2. For fastest automated verification, choose **DigiLocker**.\n` +
      `3. If uploading a Driving License manually, ensure all text and validity dates are clearly legible.`,
    attempt3: () =>
      `⚖️ **Disputing a Wrong KYC Rejection:**\n` +
      `• If you believe your document was rejected in error, escalate below.\n` +
      `• Our compliance supervisor will review your submitted document manually and approve it if valid.`,
  },

  // 28. Parking Pass Not Showing
  {
    id: 'pass_not_showing',
    label: 'Parking Pass Not Showing',
    category: 'booking',
    requiresBooking: true,
    icon: React.createElement(MdSearchOff, { className: 'text-purple-600' }),
    attempt1: ({ selectedBooking }) =>
      `🔍 **Locating Your Purchased Pass:**\n` +
      `• Active and upcoming passes appear under **My Bookings** (\`/bookings\`).\n` +
      `• Ensure you are signed into the exact account (email/phone) used during payment.\n` +
      `• Selected Pass Booking: **#${selectedBooking?._id ? selectedBooking._id.slice(-6).toUpperCase() : 'N/A'}**.`,
    attempt2: () =>
      `📅 **Pass Activation Date:**\n` +
      `• If your pass was purchased for a future date (e.g. next month), it remains in "Upcoming" until its start date.\n` +
      `• On the activation date, the pass code and QR check-in become active automatically.`,
    attempt3: () =>
      `💳 **Payment Verification for Missing Passes:**\n` +
      `• If money was debited but the pass is not appearing, check topic "Payment Deducted but Booking Not Confirmed".\n` +
      `• Our support team can search by payment ID and attach the pass to your profile.`,
  },

  // 29. Contact Customer Support
  {
    id: 'contact_support',
    label: 'Contact Customer Support',
    category: 'general',
    requiresBooking: false,
    icon: React.createElement(MdSupportAgent, { className: 'text-rose-600' }),
    attempt1: () =>
      `🧑‍💼 **Customer Support Options:**\n` +
      `Our dedicated customer care team is here to help:\n\n` +
      `• **Raise a Ticket:** Tap "Raise Ticket" on the top right of this page.\n` +
      `• **AI Escalation:** Rejecting an answer in this AI chat automatically raises a live ticket.\n` +
      `• **Live Chat & Calling:** Once assigned, agents chat in real time and can initiate WebRTC voice calls.`,
    attempt2: () =>
      `⏱️ **Support Operating Hours & Response Time:**\n` +
      `• Standard ticket response time is under 15 minutes during operating hours (8:00 AM - 11:00 PM).\n` +
      `• Critical on-ground parking issues are prioritized for instant area captain dispatch.`,
    attempt3: () =>
      `🎫 **Direct Escalation:**\n` +
      `• If your issue requires human intervention right now, click **"No, I need more help"** below.\n` +
      `• The system will create an official support ticket and connect you to an agent.`,
  },

  // 30. Other Booking or Parking Issues
  {
    id: 'other_issues',
    label: 'Other Booking or Parking Issues',
    category: 'general',
    requiresBooking: true,
    icon: React.createElement(MdHelpOutline, { className: 'text-slate-500' }),
    attempt1: ({ selectedBooking }) =>
      `❓ **Other Issues & Inquiries:**\n` +
      `If your inquiry is not covered by the standard topics above:\n\n` +
      `• Please describe your question or issue in the chat box below.\n` +
      `• If it concerns a specific booking${selectedBooking?._id ? ` (#${selectedBooking._id.slice(-6).toUpperCase()})` : ''}, we will attach the booking reference for fast handling.`,
    attempt2: () =>
      `🛠️ **General Troubleshooting:**\n` +
      `• Ensure your app is updated to the latest version.\n` +
      `• Check your internet connection.\n` +
      `• Verify your account and vehicle details before proceeding to checkout.`,
    attempt3: () =>
      `🎫 **Automatic Support Ticket Escalation:**\n` +
      `• If our AI suggestions cannot resolve your unique issue, clicking **"No, I need more help"** below will immediately create an official support ticket for personal agent assistance.`,
  },
];

// Helper to find option by id or matching query text
export function topicItemToSupportOption(topic: any): SupportOption {
  // If static definition exists, reuse its icon and structure
  const staticOpt = SUPPORT_OPTIONS.find(
    (s) => s.id === topic.topicId || s.label.toLowerCase() === (topic.title || '').toLowerCase()
  );

  return {
    id: topic.topicId || topic._id,
    label: topic.title,
    category: topic.category || 'general',
    requiresBooking: Boolean(topic.requiresBooking),
    icon: staticOpt?.icon || React.createElement(MdHelpOutline, { className: 'text-[#E01E42]' }),
    attempt1: (ctx) => {
      let ans = topic.answer || staticOpt?.attempt1(ctx) || '';
      if (ctx.selectedBooking) {
        ans = ans
          .replace(/\$\{selectedBooking\?\._id\}/g, ctx.selectedBooking._id)
          .replace(/\$\{selectedBooking\?\.title\}/g, ctx.selectedBooking.title)
          .replace(/\$\{selectedBooking\?\.status\}/g, ctx.selectedBooking.status);
      }
      return ans;
    },
    attempt2: (ctx) => {
      if (topic.troubleshootingInstructions && topic.troubleshootingInstructions.trim()) {
        let ans = topic.troubleshootingInstructions;
        if (ctx.selectedBooking) {
          ans = ans
            .replace(/\$\{selectedBooking\?\._id\}/g, ctx.selectedBooking._id)
            .replace(/\$\{selectedBooking\?\.title\}/g, ctx.selectedBooking.title)
            .replace(/\$\{selectedBooking\?\.status\}/g, ctx.selectedBooking.status);
        }
        return ans;
      }
      return staticOpt?.attempt2(ctx) || topic.answer;
    },
    attempt3: (ctx) => {
      if (topic.escalationGuidance && topic.escalationGuidance.trim()) {
        let ans = topic.escalationGuidance;
        if (ctx.selectedBooking) {
          ans = ans
            .replace(/\$\{selectedBooking\?\._id\}/g, ctx.selectedBooking._id)
            .replace(/\$\{selectedBooking\?\.title\}/g, ctx.selectedBooking.title)
            .replace(/\$\{selectedBooking\?\.status\}/g, ctx.selectedBooking.status);
        }
        return ans;
      }
      return staticOpt?.attempt3(ctx) || topic.answer;
    },
  };
}

export const findSupportOption = (
  queryOrId: string,
  optionsList: SupportOption[] = SUPPORT_OPTIONS
): SupportOption => {
  const q = queryOrId.trim().toLowerCase();
  // 1. Direct ID match
  const byId = optionsList.find((o) => o.id.toLowerCase() === q);
  if (byId) return byId;

  // 2. Direct label match or label includes query
  const byLabel = optionsList.find((o) => o.label.toLowerCase() === q || o.label.toLowerCase().includes(q));
  if (byLabel) return byLabel;

  // 3. Keyword heuristic on static list
  if (q.includes('pink') || q.includes('female') || q.includes('woman') || q.includes('women')) {
    return optionsList.find((o) => o.id === 'pink_parking') || SUPPORT_OPTIONS[0];
  }
  if (q.includes('invoice') || q.includes('tax') || q.includes('gst')) {
    return optionsList.find((o) => o.id === 'invoice_download') || SUPPORT_OPTIONS[1];
  }

  if (q.includes('kyc') && (q.includes('reject') || q.includes('fail'))) {
    return SUPPORT_OPTIONS[26]; // kyc_rejected
  }
  if (q.includes('kyc') || q.includes('license') || q.includes('dl') || q.includes('digilocker')) {
    return SUPPORT_OPTIONS[2]; // verify_kyc
  }
  if ((q.includes('pass') || q.includes('passes')) && q.includes('not showing')) {
    return SUPPORT_OPTIONS[27]; // pass_not_showing
  }
  if (q.includes('pass') || q.includes('passes') || q.includes('monthly') || q.includes('weekly')) {
    return SUPPORT_OPTIONS[3]; // parking_passes
  }
  if (q.includes('late') || q.includes('fine') || q.includes('overdue') || q.includes('penalty')) {
    return SUPPORT_OPTIONS[4]; // late_fees_fines
  }
  if (q.includes('direction') || q.includes('map') || q.includes('navigate') || q.includes('gps')) {
    return SUPPORT_OPTIONS[5]; // open_directions
  }
  if (q.includes('initiate refund') || q.includes('get refund') || q.includes('want refund')) {
    return SUPPORT_OPTIONS[6]; // initiate_refund
  }
  if (q.includes('refund status') || q.includes('where is refund')) {
    return SUPPORT_OPTIONS[17]; // refund_status
  }
  if (q.includes('cancel') || q.includes('cancellation')) {
    return SUPPORT_OPTIONS[7]; // cancel_booking
  }
  if (q.includes('confirm') || q.includes('status') || q.includes('accepted')) {
    return SUPPORT_OPTIONS[8]; // booking_confirmation
  }
  if (q.includes('deducted') || q.includes('debited') || q.includes('money cut')) {
    return SUPPORT_OPTIONS[10]; // payment_deducted_no_booking
  }
  if (q.includes('double') || q.includes('twice') || q.includes('duplicate payment')) {
    return SUPPORT_OPTIONS[18]; // double_payment
  }
  if (q.includes('payment') && (q.includes('fail') || q.includes('decline') || q.includes('error'))) {
    return SUPPORT_OPTIONS[9]; // payment_failed
  }
  if (q.includes('wrong charge') || q.includes('overcharge') || q.includes('extra fee')) {
    return SUPPORT_OPTIONS[20]; // wrong_charges
  }
  if (q.includes('location') || q.includes('where') || q.includes('reach') || q.includes('find spot')) {
    return SUPPORT_OPTIONS[11]; // location_problems
  }
  if (q.includes('entry') || q.includes('exit') || q.includes('barrier') || q.includes('gate') || q.includes('otp')) {
    if (q.includes('login') || q.includes('sms')) return SUPPORT_OPTIONS[25]; // otp_login_issues
    return SUPPORT_OPTIONS[12]; // entry_exit_issues
  }
  if (q.includes('extend') || q.includes('more time') || q.includes('prolong')) {
    return SUPPORT_OPTIONS[13]; // extend_parking
  }
  if (q.includes('change') || q.includes('modify') || q.includes('alter')) {
    return SUPPORT_OPTIONS[14]; // change_booking_details
  }
  if (q.includes('history') || q.includes('past')) {
    return SUPPORT_OPTIONS[15]; // booking_history
  }
  if (q.includes('receipt') || q.includes('bill')) {
    return SUPPORT_OPTIONS[16]; // download_receipt
  }
  if (q.includes('available') || q.includes('availability') || q.includes('spots left')) {
    return SUPPORT_OPTIONS[19]; // parking_availability
  }
  if (q.includes('facility') || q.includes('problem') || q.includes('dirty') || q.includes('blocked')) {
    return SUPPORT_OPTIONS[21]; // report_facility_problem
  }
  if (q.includes('vehicle') || q.includes('car') || q.includes('bike') || q.includes('plate') || q.includes('registration')) {
    return SUPPORT_OPTIONS[22]; // vehicle_details
  }
  if (q.includes('phone') || q.includes('mobile') || q.includes('number')) {
    return SUPPORT_OPTIONS[23]; // update_phone_number
  }
  if (q.includes('profile') || q.includes('name') || q.includes('address') || q.includes('bio')) {
    return SUPPORT_OPTIONS[24]; // update_profile
  }
  if (q.includes('login') || q.includes('sign in') || q.includes('password') || q.includes('otp')) {
    return SUPPORT_OPTIONS[25]; // otp_login_issues
  }
  if (q.includes('agent') || q.includes('human') || q.includes('call') || q.includes('support')) {
    return SUPPORT_OPTIONS[28]; // contact_support
  }

  // Default fallback
  return SUPPORT_OPTIONS[29]; // other_issues
};
