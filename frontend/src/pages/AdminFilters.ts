export const userFilters = [
  {
    key: "isVerifiedFilter",
    label: "Email Verification",
    options: [
      { label: "All Email Verification", value: "" },
      { label: "Verified", value: "true" },
      { label: "Not Verified", value: "false" },
    ],
  },
  {
    key: "kycStatusFilter",
    label: "KYC Status",
    options: [
      { label: "All KYC Status", value: "" },
      { label: "Pending", value: "pending" },
      { label: "Submitted", value: "submitted" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ],
  },
  {
    key: "roleFilter", // 🔥 NEW (buyer/seller)
    label: "User Type",
    options: [
      { label: "All Users", value: "" },
      { label: "Buyers", value: "buyer" },
      { label: "Sellers", value: "seller" },
    ],
  },
];

export const locationFilters = {
  state: {
    key: "stateFilter",
    label: "State",
  },
  city: {
    key: "cityFilter",
    label: "City",
  },
};

export const captainFilters = [
  {
    key: "captainIsVerifiedFilter",
    label: "Email Verification",
    options: [
      { label: "All", value: "" },
      { label: "Verified", value: "true" },
      { label: "Not Verified", value: "false" },
    ],
  },
  {
    key: "captainKycStatusFilter",
    label: "KYC Status",
    options: [
      { label: "All", value: "" },
      { label: "Pending", value: "pending" },
      { label: "Submitted", value: "submitted" },
      { label: "Approved", value: "approved" },
      { label: "Rejected", value: "rejected" },
    ],
  },
  {
    key: "regionFilter",
    label: "Region",
    dynamic: true, // 👈 will come from data
  },
];

export const bookingFilters = [
  {
    key: "bookingStatusFilter",
    label: "Status",
    dynamic: true,
  },
  {
    key: "bookingCityFilter",
    label: "City",
    dynamic: true,
  },
];

export const spaceFilters = [
  {
    key: "spaceStatusFilter",
    label: "Status",
    dynamic: true,
  },
  {
    key: "spaceStateFilter",
    label: "State",
    dynamic: true,
  },
  {
    key: "spaceCityFilter",
    label: "City",
    dynamic: true,
  },
];