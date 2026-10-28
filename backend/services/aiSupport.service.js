import mongoose from 'mongoose';
import { AiSupportTopic } from '../models/AiSupportTopic.js';

// ── 30 Default Initial Topics Seed ──────────────────────────────────────────
export const DEFAULT_AI_TOPICS = [
  {
    topicId: 'pink_parking',
    title: 'Pink Parking',
    category: 'general',
    requiresBooking: false,
    order: 1,
    answer:
      `🌸 **Pink Parking (Women-Only / Priority Spaces):**\n` +
      `Our platform designates dedicated women-priority parking spaces across verified facilities. These spots are colored pink on the map with a female symbol (♀).\n\n` +
      `**How to find them:**\n` +
      `• Open the map on the main screen.\n` +
      `• Enable the **"Pink Parking"** filter chip.\n` +
      `• The map will filter only verified, well-lit spaces with dedicated women-only slots.`,
    troubleshootingInstructions:
      `🛡️ **Pink Parking Safety & Amenities:**\n` +
      `• **Placement:** Pink spots are positioned close to main entry/exit gates, security booths, and elevator banks with 24/7 CCTV surveillance.\n` +
      `• **Eligibility:** Reserved for female drivers or women accompanied by family.\n` +
      `• **Pricing:** Standard hourly rates apply without any additional surcharge.\n` +
      `• Hosts must ensure these spots remain unobstructed by unauthorized commercial vehicles.`,
    escalationGuidance:
      `🚨 **Pink Parking Troubleshooting & Escalation:**\n` +
      `• If you arrive and your reserved Pink Parking spot is occupied or blocked by another vehicle, immediately notify the on-site parking attendant.\n` +
      `• You can also take a photo of the obstructing vehicle and raise a support ticket under **"Parking Facility Problem"** for immediate reassignment or area captain dispatch.`,
  },
  {
    topicId: 'invoice_download',
    title: 'Invoice Download',
    category: 'payment',
    requiresBooking: true,
    order: 2,
    answer:
      `📄 **Download Invoice PDF:**\n` +
      `You can download an official GST tax invoice for any completed payment:\n\n` +
      `1. Go to **My Bookings** (\`/bookings\`).\n` +
      `2. Select the booking card.\n` +
      `3. Tap **"Download Invoice PDF"**.\n` +
      `The file will download directly to your device.`,
    troubleshootingInstructions:
      `🔍 **Invoice Requirements & Fields:**\n` +
      `• **Payment Status:** Invoices are generated only after payment succeeds.\n` +
      `• **Breakdown:** Invoices include base parking fee, convenience fee, handling charges, vehicle license plate, and State GST numbers.\n` +
      `• Unpaid or cancelled bookings do not generate tax invoices.`,
    escalationGuidance:
      `🛠️ **Invoice Troubleshooting:**\n` +
      `• If tapping the download button opens a blank page, check if your mobile browser's pop-up blocker is active.\n` +
      `• Newly paid bookings take up to 60 seconds to compile the PDF on our document server.\n` +
      `• If the invoice is still unavailable, our billing team can manually regenerate and email it to your registered address.`,
  },
  {
    topicId: 'verify_kyc',
    title: 'Verify KYC',
    category: 'account',
    requiresBooking: false,
    order: 3,
    answer:
      `🆔 **KYC Verification Steps:**\n` +
      `KYC verifies your identity for parking space listings and check-ins. You can complete verification in two ways:\n\n` +
      `1. **Driving License (DL):** Submit your DL number, Full Name, DOB, RTO, and license validity.\n` +
      `2. **DigiLocker:** Instant verification using your DigiLocker Document ID.\n\n` +
      `Visit **Profile** (\`/profileuser\`) -> **Update KYC** or navigate to \`/kyc\`.`,
    troubleshootingInstructions:
      `📋 **KYC Guidelines & Timelines:**\n` +
      `• **Name Matching:** Ensure the name on your Driving License matches your profile name exactly.\n` +
      `• **Document Quality:** Ensure images are crisp, glare-free, and showing all four borders.\n` +
      `• **Review Time:** Automated DigiLocker takes seconds; manual DL review is completed within 24-48 business hours.`,
    escalationGuidance:
      `⚠️ **KYC Approval Help:**\n` +
      `• Common rejection reasons: expired license, blurry photo, or mismatched RTO records.\n` +
      `• If your status has been "submitted" for more than 48 hours without approval, our compliance desk can prioritize your manual review.`,
  },
  {
    topicId: 'parking_passes',
    title: 'Parking Passes',
    category: 'booking',
    requiresBooking: true,
    order: 4,
    answer:
      `🎟️ **Weekly & Monthly Parking Passes:**\n` +
      `Parking passes provide unlimited entries and guaranteed slot reservation for a designated duration:\n\n` +
      `• **Pass Types:** Weekly (7 Days) and Monthly (30 Days).\n` +
      `• **Where to view:** Purchased passes appear under **My Bookings** (\`/bookings\`) marked with the "Pass" badge.\n` +
      `• **Check-in:** Present your Pass Code or QR to the facility attendant upon arrival.`,
    troubleshootingInstructions:
      `📅 **Pass Validity & Terms:**\n` +
      `• Pass validity begins on the selected start date and expires automatically at 23:59 on the end date.\n` +
      `• Passes are tied to a specific registered vehicle license plate.\n` +
      `• Passes cannot be paused, refunded after activation, or transferred to another vehicle.`,
    escalationGuidance:
      `🔧 **Pass Scanning or Display Issues:**\n` +
      `• If the attendant's scanner does not recognize your pass, show the pass details screen under **My Bookings**.\n` +
      `• The attendant can verify your booking ID manually via the Host Operator Portal.\n` +
      `• If your pass is not appearing, verify that your payment succeeded and that you are logged into the correct account.`,
  },
  {
    topicId: 'late_fees_fines',
    title: 'Late Fees & Fines',
    category: 'payment',
    requiresBooking: true,
    order: 5,
    answer:
      `⚠️ **Overdue & Late Fee Rules:**\n` +
      `If your vehicle stays in the parking space beyond the booked end time, the booking transitions to status **'overdue'**.\n\n` +
      `• **Why fines apply:** An overdue vehicle continues to physically occupy the spot, preventing other drivers from parking.\n` +
      `• **Fee calculation:** Calculated according to official State Pricing rules (fixed late fee penalty + hourly overdue rate).`,
    troubleshootingInstructions:
      `💳 **How Overdue Fines are Cleared:**\n` +
      `• **Digital Payment:** You can pay the overdue balance on your booking screen via UPI, QR, or Card.\n` +
      `• **Host Checkout:** Once paid, the host verifies exit and completes the session.`,
    escalationGuidance:
      `🛡️ **Disputing an Unjust Late Fee:**\n` +
      `• If you were charged a fine due to app latency, gate barrier delays, or host scanner failures while physically exiting on time, do not pay cash.\n` +
      `• You can escalate a dispute with your actual exit timestamp so our support team can adjust or refund the penalty.`,
  },
  {
    topicId: 'open_directions',
    title: 'Open Directions',
    category: 'parking_issue',
    requiresBooking: true,
    order: 6,
    answer:
      `🗺️ **Directions to Parking Spot:**\n` +
      `To start navigation:\n` +
      `1. Open **My Bookings** (\`/bookings\`).\n` +
      `2. Tap the **"Track Now"** button on your active booking.\n` +
      `3. This opens our in-app tracker with GPS route guidance.`,
    troubleshootingInstructions:
      `🧭 **External Maps Integration:**\n` +
      `• From the in-app tracker screen (\`/track\`), you can launch navigation directly in **Google Maps**, **Apple Maps**, or **Waze**.\n` +
      `• Coordinates navigate directly to the facility entry gate rather than a generic street center.`,
    escalationGuidance:
      `📍 **Gate Access & Landmark Assistance:**\n` +
      `• If Google Maps leads to a closed barrier or service alley, check the specific gate instructions written in the space details.\n` +
      `• You can also tap **"Call Host"** on your booking card to speak directly with the on-site attendant for live directions.`,
  },
  {
    topicId: 'initiate_refund',
    title: 'Initiate Refund',
    category: 'payment',
    requiresBooking: true,
    order: 7,
    answer:
      `💰 **Initiating a Booking Refund:**\n` +
      `Eligible refunds are processed automatically when you cancel an upcoming reservation:\n\n` +
      `1. Go to **My Bookings** (\`/bookings\`).\n` +
      `2. Select your booking.\n` +
      `3. Tap **"Cancel Booking"**.\n` +
      `The calculated refund amount will be displayed before you confirm.`,
    troubleshootingInstructions:
      `⏱️ **Refund Eligibility & Rules:**\n` +
      `• **> 1 Hour Prior to Start:** Standard refund processed back to original payment source minus non-refundable convenience charges.\n` +
      `• **< 1 Hour Before Start:** Non-refundable, as the host has reserved capacity for your vehicle.`,
    escalationGuidance:
      `🏦 **Refund Settlement Timelines:**\n` +
      `• Once initiated, refunds are processed via Razorpay back to your original source (UPI/Card/NetBanking).\n` +
      `• Normal banking settlement takes **5 to 7 business days**.\n` +
      `• If 7 business days have passed since cancellation, escalate below with your bank statement so our finance team can trace the payment.`,
  },
  {
    topicId: 'cancel_booking',
    title: 'Cancel Booking',
    category: 'booking',
    requiresBooking: true,
    order: 8,
    answer:
      `🚫 **How to Cancel a Booking:**\n` +
      `1. Navigate to **My Bookings** (\`/bookings\`).\n` +
      `2. Click on the booking card you wish to cancel.\n` +
      `3. Tap the red **"Cancel Booking"** button.\n` +
      `4. Review the refund breakdown and confirm cancellation.\n\n` +
      `Status updates to **'cancelled'** immediately and the slot is freed.`,
    troubleshootingInstructions:
      `📋 **Cancellation Prerequisites:**\n` +
      `• **Allowed Statuses:** Only bookings in **'pending'** or **'accepted'** status can be cancelled.\n` +
      `• **Disallowed Statuses:** Bookings marked **'active'** (checked in), **'completed'**, or **'overdue'** cannot be cancelled.`,
    escalationGuidance:
      `⚠️ **Cancellation Cutoff Policy:**\n` +
      `• Platform policy does not allow online cancellation within 1 hour of scheduled start time.\n` +
      `• If your booking cannot be cancelled due to a host closure or emergency, our support desk can perform an administrative review.`,
  },
  {
    topicId: 'booking_confirmation',
    title: 'Booking Confirmation',
    category: 'booking',
    requiresBooking: true,
    order: 9,
    answer:
      `✅ **Booking Confirmation Details:**\n` +
      `When a reservation is confirmed, its status updates to **'accepted'**.\n\n` +
      `• **Check-in OTP:** Found directly on your booking card in **My Bookings**.\n` +
      `• A confirmation SMS/Email is dispatched automatically once payment succeeds.`,
    troubleshootingInstructions:
      `🔍 **Where to Find Your Booking:**\n` +
      `• Bookings appear immediately under **My Bookings** (\`/bookings\`).\n` +
      `• If it is not showing, swipe down to refresh or check if your payment status was confirmed.`,
    escalationGuidance:
      `📞 **Host Confirmation Issues:**\n` +
      `• If the host states they cannot see your booking in their terminal, show them the Booking Reference and OTP.\n` +
      `• Our customer care agent can reach out to the host directly to verify slot allotment.`,
  },
  {
    topicId: 'payment_failed',
    title: 'Payment Failed',
    category: 'payment',
    requiresBooking: false,
    order: 10,
    answer:
      `❌ **Payment Failed Resolution:**\n` +
      `If a transaction fails during checkout, your card or bank account will not be billed.\n\n` +
      `• Common causes: bank server timeouts, incorrect UPI PIN, or expired session.\n` +
      `• Return to the parking spot screen and try again with another payment method (UPI / Card / NetBanking).`,
    troubleshootingInstructions:
      `🔄 **Payment Retry Guidelines:**\n` +
      `• Use UPI apps (GPay / PhonePe / Paytm) with active mandates.\n` +
      `• Ensure network connectivity remains stable while the gateway processes.\n` +
      `• Avoid pressing the browser back button during authorization.`,
    escalationGuidance:
      `💳 **Persistent Gateway Failures:**\n` +
      `• If payments fail repeatedly across multiple cards, your account may be flagged by banking fraud filters.\n` +
      `• Escalate with our billing desk for alternative payment link generation.`,
  },
  {
    topicId: 'payment_deducted_not_confirmed',
    title: 'Payment Deducted but Not Confirmed',
    category: 'payment',
    requiresBooking: false,
    order: 11,
    answer:
      `⏳ **Money Deducted but No Booking Confirmation:**\n` +
      `This happens when your bank deducts the amount but the gateway handshake drops before notifying our server.\n\n` +
      `• **Auto-Reconciliation:** Our system reconciles pending webhooks with Razorpay every 15 minutes.\n` +
      `• Once reconciled, your booking will automatically activate or the amount will auto-reverse.`,
    troubleshootingInstructions:
      `🔎 **What to Check First:**\n` +
      `1. Wait 10-15 minutes and refresh **My Bookings**.\n` +
      `2. Check your banking SMS for the UTR / RRN (Bank Reference Number).\n` +
      `3. If the payment failed at the gateway level, your bank auto-refunds within 24-48 business hours.`,
    escalationGuidance:
      `🚨 **Billing Desk Escalation:**\n` +
      `• If money was deducted and more than 30 minutes have elapsed without confirmation, provide the Bank UTR / Payment ID below.\n` +
      `• We will manually trace the funds with Razorpay and either activate the booking or issue an immediate refund.`,
  },
  {
    topicId: 'parking_location_problems',
    title: 'Parking Location Problems',
    category: 'parking_issue',
    requiresBooking: true,
    order: 12,
    answer:
      `📍 **Trouble Locating Parking Spot:**\n` +
      `1. Open your booking card in **My Bookings**.\n` +
      `2. Tap **"Track Now"** to view real-time turn-by-turn directions.\n` +
      `3. Check the space details for specific gate numbers, floor levels, or nearby landmarks.`,
    troubleshootingInstructions:
      `🏢 **Facility Access Guidance:**\n` +
      `• Many spaces are located inside commercial basements or residential gates with dedicated visitor lanes.\n` +
      `• Look for the Park Your Vehicle sign board or ask building security for the designated visitor parking area.`,
    escalationGuidance:
      `🚨 **On-Site Host Dispatch:**\n` +
      `• If the location is completely inaccessible, gates are locked, or the host is unresponsive, escalate immediately.\n` +
      `• Our team will contact the nearest Area Captain to assist you on-site or assign an alternative space.`,
  },
  {
    topicId: 'entry_exit_issues',
    title: 'Entry or Exit Issues',
    category: 'parking_issue',
    requiresBooking: true,
    order: 13,
    answer:
      `🚧 **Entry / Exit Gate Problems:**\n` +
      `• **Entry:** Show your Check-in OTP or Pass QR code to the gate security guard.\n` +
      `• **Exit:** The host or attendant verifies your session completion. Make sure any overdue fine is paid before exiting.`,
    troubleshootingInstructions:
      `⚠️ **Barrier / Boom-Gate Malfunctions:**\n` +
      `• If an automated boom barrier does not open, present your booking confirmation screen to the manual security post.\n` +
      `• Verify that your vehicle license plate matches the registration on the booking.`,
    escalationGuidance:
      `🆘 **Immediate Gate Assistance:**\n` +
      `• If you are trapped at the gate or the operator is demanding unauthorized cash, escalate right away.\n` +
      `• Customer care will call the facility manager directly to clear your vehicle.`,
  },
  {
    topicId: 'extend_parking_duration',
    title: 'Extend Parking Duration',
    category: 'booking',
    requiresBooking: true,
    order: 14,
    answer:
      `⏰ **Extending Your Parking Time:**\n` +
      `1. Go to **My Bookings** and open your active booking.\n` +
      `2. Tap **"Extend Time"**.\n` +
      `3. Choose the additional hours needed and pay the standard rate.\n\n` +
      `Extending before your session ends protects you from overdue penalties!`,
    troubleshootingInstructions:
      `📋 **Extension Availability:**\n` +
      `• Extensions depend on spot availability for the subsequent slot.\n` +
      `• If another driver has already pre-booked that spot, extension may not be possible.\n` +
      `• In that case, you must retrieve your vehicle before the scheduled end time.`,
    escalationGuidance:
      `🔧 **Extension Error Assistance:**\n` +
      `• If the extension button is not working but you need extra time, inform customer care.\n` +
      `• We can contact the host to accommodate extra duration.`,
  },
  {
    topicId: 'change_booking_details',
    title: 'Change Booking Details',
    category: 'booking',
    requiresBooking: true,
    order: 15,
    answer:
      `✏️ **Changing Booking Details:**\n` +
      `• **Vehicle Number:** You can update the assigned vehicle from your booking details screen prior to check-in.\n` +
      `• **Dates & Times:** Cannot be modified directly. Please cancel and re-book for the correct time window.`,
    troubleshootingInstructions:
      `🚗 **Vehicle Switch Rules:**\n` +
      `• The replacement vehicle must belong to the same vehicle category (e.g. 4-Wheeler Car for Car spots).\n` +
      `• Two-wheelers cannot use dedicated four-wheeler slots and vice-versa.`,
    escalationGuidance:
      `🛠️ **Admin Modification Request:**\n` +
      `• For pass holders needing to permanently update their registered vehicle plate, escalate below with your vehicle RC book.`,
  },
  {
    topicId: 'booking_history',
    title: 'Booking History',
    category: 'booking',
    requiresBooking: false,
    order: 16,
    answer:
      `📜 **Viewing Booking History:**\n` +
      `Navigate to **My Bookings** (\`/bookings\`).\n\n` +
      `• Switch tabs between **Active**, **Completed**, and **Cancelled** to view your past parking history, receipts, and invoices.`,
    troubleshootingInstructions:
      `🔍 **Missing Historical Records:**\n` +
      `• Ensure you are logged into the same account (phone/email) used when making the reservation.\n` +
      `• Guest reservations made before registration can be linked by contacting support.`,
    escalationGuidance:
      `📁 **Account History Audit:**\n` +
      `• If past bookings are missing after an app update, escalate below with your mobile number for database reconciliation.`,
  },
  {
    topicId: 'download_booking_receipt',
    title: 'Download Booking Receipt',
    category: 'payment',
    requiresBooking: true,
    order: 17,
    answer:
      `🧾 **Download Booking Receipt:**\n` +
      `1. Open **My Bookings**.\n` +
      `2. Tap on any completed or active booking.\n` +
      `3. Tap **"Receipt"** to view and download your payment summary.`,
    troubleshootingInstructions:
      `📄 **Receipt vs Tax Invoice:**\n` +
      `• A Booking Receipt summarizes charges and payment confirmation.\n` +
      `• For formal GST expense claims, use the **"Download Invoice PDF"** option instead.`,
    escalationGuidance:
      `✉️ **Receipt Email Delivery:**\n` +
      `• If the in-app receipt won't download, customer support can email the official PDF receipt to you directly.`,
  },
  {
    topicId: 'refund_status',
    title: 'Refund Status',
    category: 'payment',
    requiresBooking: true,
    order: 18,
    answer:
      `🔍 **Checking Refund Status:**\n` +
      `• Open **My Bookings** -> tap the cancelled booking.\n` +
      `• The refund status will show: **Initiated**, **Processing**, or **Refunded**.\n` +
      `• Normal refund credit time: **5 to 7 business days**.`,
    troubleshootingInstructions:
      `⏱️ **Banking Timelines:**\n` +
      `• UPI refunds usually arrive within 24-48 hours.\n` +
      `• Credit and debit cards take 5 to 7 business days depending on your bank's billing cycle.`,
    escalationGuidance:
      `🏦 **Overdue Refund Trace:**\n` +
      `• If more than 7 business days have passed since status showed "Refunded", escalate below.\n` +
      `• We will provide the bank ARN/UTR code so your bank can trace the credit.`,
  },
  {
    topicId: 'double_payment',
    title: 'Double Payment',
    category: 'payment',
    requiresBooking: false,
    order: 19,
    answer:
      `💳💳 **Double Charge for One Booking:**\n` +
      `If you were charged twice for the same reservation, the duplicate transaction will be detected by our gateway reconciliation.\n\n` +
      `• Duplicate charges are automatically queued for refund back to your payment source.`,
    troubleshootingInstructions:
      `🔎 **Verification Steps:**\n` +
      `1. Check if two separate bookings were created under **My Bookings**.\n` +
      `2. If only one booking exists, the second deduction will reverse within 3-5 business days.`,
    escalationGuidance:
      `🚨 **Immediate Duplicate Refund:**\n` +
      `• Provide both transaction IDs or bank reference numbers below.\n` +
      `• Our billing department will verify the duplicate and trigger an immediate reversal.`,
  },
  {
    topicId: 'parking_availability',
    title: 'Parking Availability',
    category: 'general',
    requiresBooking: false,
    order: 20,
    answer:
      `🅿️ **Checking Parking Availability:**\n` +
      `• Search for any area, landmark, or city on our home map screen.\n` +
      `• Each marker shows live available spots, pricing, amenities, and security badges.\n` +
      `• Filter by 2-Wheeler, 4-Wheeler, Pink Parking, EV Charging, or Covered Parking.`,
    troubleshootingInstructions:
      `🟢 **Color Indicators:**\n` +
      `• Green: Ample spots available.\n` +
      `• Yellow: Limited spots remaining (book fast!).\n` +
      `• Red: Currently fully booked for the selected time window.`,
    escalationGuidance:
      `🏢 **Bulk or Event Reservation:**\n` +
      `• Need multiple spots or reserved corporate slots for an event? Escalate below to speak with our business team.`,
  },
  {
    topicId: 'wrong_parking_charges',
    title: 'Wrong Parking Charges',
    category: 'payment',
    requiresBooking: true,
    order: 21,
    answer:
      `💰 **Disputing Incorrect Parking Charges:**\n` +
      `If the total amount charged differs from the agreed rate at booking time:\n\n` +
      `• Check the breakdown on your invoice for hourly rate, peak-hour multiplier, or overdue penalties.\n` +
      `• Hosts are strictly forbidden from demanding offline cash surcharges.`,
    troubleshootingInstructions:
      `📋 **Charge Calculation Formula:**\n` +
      `• Total = Base Parking Rate + Platform Convenience Fee + Taxes.\n` +
      `• Review your booking receipt for itemized line items.`,
    escalationGuidance:
      `🛡️ **Billing Adjustment:**\n` +
      `• If you were overcharged or an attendant collected unauthorized cash, escalate below with a receipt copy for immediate reimbursement.`,
  },
  {
    topicId: 'report_facility_problem',
    title: 'Report Facility Problem',
    category: 'parking_issue',
    requiresBooking: true,
    order: 22,
    answer:
      `⚠️ **Reporting Parking Facility Issues:**\n` +
      `Help us maintain high quality standards! You can report:\n` +
      `• Blocked or inaccessible spots.\n` +
      `• Broken lights, CCTV issues, or lack of security.\n` +
      `• Cleanliness, water logging, or gate barrier damage.`,
    troubleshootingInstructions:
      `📸 **Documentation Tips:**\n` +
      `• Take a quick photo of the facility issue or blocking vehicle.\n` +
      `• Photos help us penalize non-compliant space hosts and issue instant credits.`,
    escalationGuidance:
      `🚨 **Safety / Emergency Hazard:**\n` +
      `• If there is an urgent safety hazard or property damage, escalate immediately so our dispatch team can intervene.`,
  },
  {
    topicId: 'vehicle_details',
    title: 'Vehicle Details',
    category: 'account',
    requiresBooking: false,
    order: 23,
    answer:
      `🚗 **Managing Your Vehicles:**\n` +
      `1. Go to **Profile** (\`/profileuser\`) -> **My Vehicles**.\n` +
      `2. Add or update license plate numbers, vehicle make, model, and type.\n` +
      `3. Set a primary vehicle for quick 1-click booking checkout.`,
    troubleshootingInstructions:
      `📝 **Vehicle Plate Format:**\n` +
      `• Enter Indian RTO format (e.g. DL01AB1234, MH02CD5678) without dashes or spaces.\n` +
      `• Ensure the correct vehicle type (2-Wheeler vs 4-Wheeler) is selected.`,
    escalationGuidance:
      `🔧 **Vehicle Switch Assistance:**\n` +
      `• If you need to switch vehicles on an active booking, reach out below with your updated plate number.`,
  },
  {
    topicId: 'update_phone_number',
    title: 'Update Phone Number',
    category: 'account',
    requiresBooking: false,
    order: 24,
    answer:
      `📱 **Updating Registered Phone Number:**\n` +
      `1. Go to **Profile** (\`/profileuser\`) -> **Edit Profile**.\n` +
      `2. Tap on the phone number field.\n` +
      `3. Verify the new number using SMS OTP.`,
    troubleshootingInstructions:
      `🔐 **Security Requirements:**\n` +
      `• Changing phone numbers requires entering an OTP sent to your existing number first, followed by the new number.`,
    escalationGuidance:
      `🆘 **Lost Access to Old Phone:**\n` +
      `• If you have lost access to your old SIM, escalate below with government ID proof to update your profile.`,
  },
  {
    topicId: 'update_profile_details',
    title: 'Update Profile Details',
    category: 'account',
    requiresBooking: false,
    order: 25,
    answer:
      `👤 **Editing Profile Details:**\n` +
      `1. Go to **Profile** (\`/profileuser\`) -> **Edit Profile**.\n` +
      `2. Update Name, Email, Address, Pincode, and Emergency Contact.\n` +
      `3. Tap **"Save Changes"**.`,
    troubleshootingInstructions:
      `📋 **Name Consistency:**\n` +
      `• Make sure your name matches your Driving License and KYC records to avoid verification delays.`,
    escalationGuidance:
      `📧 **Email Change Issues:**\n` +
      `• If verification emails fail to arrive, escalate with customer care for manual email confirmation.`,
  },
  {
    topicId: 'otp_login_issues',
    title: 'OTP or Login Issues',
    category: 'account',
    requiresBooking: false,
    order: 26,
    answer:
      `🔑 **Resolving OTP & Login Issues:**\n` +
      `• Ensure good mobile network reception.\n` +
      `• Wait 60 seconds before tapping **"Resend OTP"**.\n` +
      `• Check if your SMS inbox is full or if DND (Do Not Disturb) is blocking transactional messages.`,
    troubleshootingInstructions:
      `🌐 **Browser / App Cache:**\n` +
      `• If the login button is unresponsive, clear browser cookies or open an incognito window.\n` +
      `• You can also log in using your registered Email & Password.`,
    escalationGuidance:
      `🔓 **Account Unlock:**\n` +
      `• If your account was locked due to excessive failed attempts, customer care can reset your login credentials.`,
  },
  {
    topicId: 'kyc_rejected',
    title: 'KYC Rejected',
    category: 'account',
    requiresBooking: false,
    order: 27,
    answer:
      `❌ **KYC Rejection Details:**\n` +
      `Common reasons for KYC rejection include:\n` +
      `• Blurry or cropped Driving License photo.\n` +
      `• Expired license validity.\n` +
      `• Name on document does not match account name.`,
    troubleshootingInstructions:
      `📸 **Re-submission Steps:**\n` +
      `1. Go to **Profile** -> **KYC**.\n` +
      `2. Review the rejection note provided by our compliance reviewer.\n` +
      `3. Take a fresh, clear photo in good lighting and re-submit.`,
    escalationGuidance:
      `📋 **Priority Review:**\n` +
      `• Once you re-upload, let us know here so our verification team can approve your profile immediately.`,
  },
  {
    topicId: 'parking_pass_not_showing',
    title: 'Parking Pass Not Showing',
    category: 'booking',
    requiresBooking: true,
    order: 28,
    answer:
      `🎟️ **Missing Parking Pass in App:**\n` +
      `1. Go to **My Bookings** (\`/bookings\`).\n` +
      `2. Passes appear at the top of the list marked with the **"Pass"** chip.\n` +
      `3. Swipe down to refresh the list.`,
    troubleshootingInstructions:
      `🔍 **Payment Verification:**\n` +
      `• Check your bank or UPI transaction to confirm payment was successful.\n` +
      `• If payment status is pending, the pass activates once the bank confirms.`,
    escalationGuidance:
      `⚡ **Instant Pass Activation:**\n` +
      `• If paid and still not showing, escalate with your payment reference so our agent can link the pass to your account.`,
  },
  {
    topicId: 'contact_customer_support',
    title: 'Contact Customer Support',
    category: 'general',
    requiresBooking: false,
    order: 29,
    answer:
      `🧑‍💼 **Customer Support Options:**\n` +
      `Our dedicated customer support team is available 24/7:\n\n` +
      `• **AI Assistant:** Instant self-help and booking resolution.\n` +
      `• **Live Ticket:** Raise a ticket anytime for manual investigation.\n` +
      `• **Phone Support:** Request a callback from a live agent on active bookings.`,
    troubleshootingInstructions:
      `⚡ **Fastest Resolution:**\n` +
      `• For booking-related issues, selecting your booking card provides our agents with immediate context to solve your inquiry faster.`,
    escalationGuidance:
      `🎫 **Connect with a Live Agent:**\n` +
      `• Tap below to connect directly with a Customer Care specialist.`,
  },
  {
    topicId: 'other_booking_parking_issues',
    title: 'Other Booking or Parking Issues',
    category: 'general',
    requiresBooking: false,
    order: 30,
    answer:
      `💬 **Other Inquiry or Feedback:**\n` +
      `Have a question or request that isn't covered in the options above?\n\n` +
      `• Tell us what happened in the chat input or raise a direct customer support ticket.\n` +
      `• Our team reviews all inquiries promptly.`,
    troubleshootingInstructions:
      `💡 **Helpful Details to Include:**\n` +
      `• Vehicle number, location name, time of incident, and any relevant screenshots or payment references.`,
    escalationGuidance:
      `🎫 **Submit a Support Ticket:**\n` +
      `• Tap below to create a custom ticket for our support desk.`,
  },
];

// Seed initial topics if collection is empty
export const seedDefaultTopicsIfNeeded = async () => {
  try {
    const count = await AiSupportTopic.countDocuments();
    if (count === 0) {
      console.log('Seeding initial 30 AI Support Topics into database...');
      await AiSupportTopic.insertMany(DEFAULT_AI_TOPICS);
      console.log('Seeded 30 AI Support Topics successfully.');
    }
  } catch (err) {
    console.warn('Error checking/seeding AI support topics:', err);
  }
};

// Public: Get all active topics for user-facing chat
export const getActiveTopics = async () => {
  await seedDefaultTopicsIfNeeded();
  return AiSupportTopic.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).lean();
};

// Admin: Get all topics (active & inactive)
export const getAllTopicsForAdmin = async ({ category, search } = {}) => {
  await seedDefaultTopicsIfNeeded();
  const filter = {};
  if (category && category !== 'all') {
    filter.category = category;
  }
  if (search) {
    const regex = new RegExp(search.trim(), 'i');
    filter.$or = [{ title: regex }, { topicId: regex }, { answer: regex }];
  }
  return AiSupportTopic.find(filter).sort({ order: 1, createdAt: 1 }).lean();
};

const buildIdOrTopicIdQuery = (id) => {
  const trimmed = String(id || '').trim();
  if (mongoose.Types.ObjectId.isValid(trimmed)) {
    return { $or: [{ _id: trimmed }, { topicId: trimmed.toLowerCase() }] };
  }
  return { topicId: trimmed.toLowerCase() };
};

// Admin: Get single topic
export const getTopicById = async (id) => {
  return AiSupportTopic.findOne(buildIdOrTopicIdQuery(id)).lean();
};

// Admin: Create new topic
export const createTopic = async (data) => {
  if (!data.title?.trim()) {
    throw new Error('Question title is required.');
  }
  if (!data.answer?.trim()) {
    throw new Error('AI answer is required.');
  }

  // Generate unique topicId
  const baseId = (data.topicId || data.title)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  let topicId = baseId || `topic_${Date.now()}`;
  const existing = await AiSupportTopic.findOne({ topicId });
  if (existing) {
    topicId = `${baseId}_${Date.now().toString().slice(-4)}`;
  }

  const highestOrder = await AiSupportTopic.findOne().sort({ order: -1 }).select('order').lean();
  const order = data.order !== undefined ? data.order : (highestOrder?.order || 0) + 1;

  const topic = await AiSupportTopic.create({
    topicId,
    title: data.title.trim(),
    category: data.category || 'general',
    requiresBooking: Boolean(data.requiresBooking),
    answer: data.answer.trim(),
    troubleshootingInstructions: data.troubleshootingInstructions?.trim() || '',
    escalationGuidance: data.escalationGuidance?.trim() || '',
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
    order,
    metadata: data.metadata || {},
  });

  return topic;
};

// Admin: Update topic
export const updateTopic = async (id, data) => {
  const topic = await AiSupportTopic.findOne(buildIdOrTopicIdQuery(id));

  if (!topic) {
    throw new Error('AI Support Topic not found.');
  }

  if (data.title !== undefined) topic.title = data.title.trim();
  if (data.answer !== undefined) topic.answer = data.answer.trim();
  if (data.category !== undefined) topic.category = data.category;
  if (data.requiresBooking !== undefined) topic.requiresBooking = Boolean(data.requiresBooking);
  if (data.troubleshootingInstructions !== undefined)
    topic.troubleshootingInstructions = data.troubleshootingInstructions.trim();
  if (data.escalationGuidance !== undefined)
    topic.escalationGuidance = data.escalationGuidance.trim();
  if (data.isActive !== undefined) topic.isActive = Boolean(data.isActive);
  if (data.order !== undefined) topic.order = Number(data.order);
  if (data.metadata !== undefined) topic.metadata = data.metadata;

  await topic.save();
  return topic;
};

// Admin: Toggle active status
export const toggleTopicStatus = async (id) => {
  const topic = await AiSupportTopic.findOne(buildIdOrTopicIdQuery(id));
  if (!topic) {
    throw new Error('AI Support Topic not found.');
  }
  topic.isActive = !topic.isActive;
  await topic.save();
  return topic;
};

// Admin: Deactivate topic (preferred over delete)
export const deactivateTopic = async (id) => {
  const topic = await AiSupportTopic.findOne(buildIdOrTopicIdQuery(id));
  if (!topic) {
    throw new Error('AI Support Topic not found.');
  }
  topic.isActive = false;
  await topic.save();
  return topic;
};
