// System agreement templates. Placeholders look like {{company.legalName}}; the full list of
// allowed placeholders lives in services/agreement.service.js (AGREEMENT_VARIABLES).
//
// IMPORTANT: these are starting points, not legal advice. Have the company's legal advisor
// review them before the first real agreement goes out. Bump SYSTEM_TEMPLATE_VERSION whenever
// the text below changes so existing databases pick up the new wording.

export const SYSTEM_TEMPLATE_VERSION = 1;

const parties = {
  heading: 'Parties',
  body:
    'This Partner Agreement (No. {{agreement.number}}) is made between {{company.legalName}} (GSTIN {{company.gstin}}), ' +
    'having its registered office at {{company.address}}, which operates the "{{company.brandName}}" platform ' +
    '(the "Company"), and {{seller.aadhaarName}} (name as per Aadhaar), Aadhaar {{seller.aadhaarMasked}}, ' +
    "father's/spouse's name {{seller.fatherName}}, residing at {{seller.address}} (the \"Partner\").",
};

const grant = {
  heading: 'Listing of the Parking Space',
  body:
    'The Partner wishes to list the parking space "{{space.title}}" (Parking ID {{space.parkingId}}) situated at ' +
    '{{space.address}}, having approximately {{space.totalSpots}} parking spots (the "Space") on the Company\'s platform. ' +
    'The Partner authorises the Company to display the Space, accept bookings from users, collect payments from users ' +
    'and settle the Partner\'s share in accordance with this Agreement.',
};

const obligations = {
  heading: "Partner's Obligations",
  body:
    'The Partner confirms and agrees that: (a) the Partner owns the Space or holds a valid right to let it out for parking, ' +
    'and has all permissions required by law or by the landlord/society/authority; (b) all information and documents ' +
    'given to the Company, including identity details, are true and complete; (c) the Partner will keep the Space, ' +
    'its availability, slots and prices accurate and up to date on the platform; (d) the Partner will honour every ' +
    'confirmed booking and provide a safe, accessible parking spot as described; (e) the Partner will not divert ' +
    'platform bookings to be settled outside the platform; and (f) the Partner will cooperate with verification ' +
    'visits and checks carried out by the Company or its captains.',
};

const commercial = {
  heading: 'Commercial Terms',
  body:
    '1. Commission: {{commercial.commission}}.\n' +
    '2. Settlement: the Partner\'s earnings are settled {{commercial.settlementCycle}}, and a completed paid booking becomes ' +
    'eligible for settlement {{commercial.holdPeriod}}.\n' +
    '3. Minimum withdrawal: {{commercial.minWithdrawal}}.\n' +
    '4. Taxes: {{commercial.gst}}.\n' +
    '5. Overtime / late exit: {{commercial.lateExit}}.\n' +
    '6. Payouts are made only to a bank account held in the name of the Partner. The Company may revise these commercial ' +
    'terms by giving at least 30 days\' prior notice through the platform or by email; if the Partner does not agree to ' +
    'the revision, the Partner may exit by serving notice under the "Notice Period and Exit" clause.',
};

const kyc = {
  heading: 'Identity Verification',
  body:
    'The Partner has provided the name as per Aadhaar, and the Company may verify the Partner\'s identity, ownership or ' +
    'right to use the Space, and bank account details at any time. The Company may withhold payouts and suspend the ' +
    'listing until verification is completed to its reasonable satisfaction. Only the last four digits of the ' +
    'Aadhaar number are recorded in this Agreement.',
};

const cancellations = {
  heading: 'Cancellations, Refunds and Disputes',
  body:
    'Cancellations, refunds, no-shows and user disputes are handled under the cancellation policy shown on the platform ' +
    'from time to time. Refunds that become payable to users on account of the Partner\'s default (for example, a ' +
    'space that is unavailable or not as described) may be adjusted against the Partner\'s pending settlements.',
};

const privacy = {
  heading: 'Confidentiality and Data Protection',
  body:
    'The Partner will use users\' personal data (such as names, phone numbers and vehicle details) only to fulfil ' +
    'bookings made through the platform, will keep it confidential, and will comply with applicable data protection laws. ' +
    'The Company will handle the Partner\'s personal data as described in its Privacy Policy.',
};

const suspension = {
  heading: 'Suspension and Termination by the Company',
  body:
    'The Company may suspend the Space or terminate this Agreement by written notice if the Partner materially breaches ' +
    'this Agreement and does not cure the breach within 7 days of notice, or immediately if the Partner is involved in ' +
    'fraud, misrepresentation, unlawful activity, or conduct that endangers the safety of users or their vehicles.',
};

const liability = {
  heading: 'Role of the Company and Liability',
  body:
    'The Company provides a technology platform that connects Partners and parking users and is not the operator of the ' +
    'Space. The Partner is responsible for the Space and for the safety of vehicles parked there, subject to applicable ' +
    'law, and agrees to indemnify the Company against third-party claims arising from the condition or operation of ' +
    'the Space or from the Partner\'s acts or omissions.',
};

const electronic = {
  heading: 'Electronic Acceptance',
  body:
    'The Partner accepts this Agreement electronically by entering the details requested, typing their full name as per ' +
    'Aadhaar and confirming acceptance on the platform. The Partner agrees that this is a valid acceptance under the ' +
    'Information Technology Act, 2000, and that the Company may record the time, IP address and device details of ' +
    'the acceptance as evidence. A copy of the accepted Agreement will be made available to the Partner.',
};

const law = {
  heading: 'Governing Law and Disputes',
  body:
    'This Agreement is governed by the laws of India. The parties will first try to resolve any dispute amicably within ' +
    '30 days of written notice of the dispute. Failing that, the courts at {{company.jurisdiction}} will have exclusive ' +
    'jurisdiction.',
};

const general = {
  heading: 'General',
  body:
    'This Agreement is the entire agreement between the parties on its subject and replaces earlier understandings. ' +
    'Any change must be in writing or made through the platform and accepted by the Partner. If any provision is held ' +
    'unenforceable, the rest remains in force. The Partner may not assign this Agreement without the Company\'s written ' +
    'consent. Nothing in this Agreement creates a partnership, employment or agency relationship. Notices may be sent ' +
    'to the email addresses recorded on the platform: {{company.email}} for the Company and {{seller.email}} for the Partner.',
};

const standardTerm = {
  heading: 'Term and Minimum Commitment',
  body:
    'This Agreement starts on the date of acceptance and continues for {{agreement.termMonths}} months (the "Initial ' +
    'Term"), until {{agreement.endDate}}. The Partner commits to keep the Space listed and available on the platform ' +
    'for the whole Initial Term. The Agreement may be renewed for a further period only by mutual written consent ' +
    '(including acceptance through the platform).',
};

const standardNotice = {
  heading: 'Notice Period and Exit',
  body:
    'The Partner may stop listing the Space before the end of the Initial Term, or after it, only by giving the Company ' +
    'not less than {{agreement.noticeDays}} days\' written notice (through the "Give notice" option on the platform or ' +
    'by email). During the notice period the Space stays live and the Partner must honour all bookings accepted up to ' +
    'the end of the notice period. The Company will take the Space offline when the notice period ends, and all ' +
    'earnings due up to that date will be settled in the usual course. If the Partner stops honouring bookings without ' +
    'serving notice, the Company may suspend the Partner\'s account.',
};

const trialTerm = {
  heading: 'Trial Term',
  body:
    'This Agreement starts on the date of acceptance and continues for {{agreement.termMonths}} months (the "Trial ' +
    'Period"), until {{agreement.endDate}}. The Partner commits to keep the Space listed and available for the Trial ' +
    'Period. At the end of the Trial Period the parties may enter into a longer Partner Agreement; if they do not, the ' +
    'Space will be taken offline.',
};

const trialNotice = {
  heading: 'Notice Period and Exit',
  body:
    'The Partner may stop listing the Space during the Trial Period only by giving the Company not less than ' +
    '{{agreement.noticeDays}} days\' written notice (through the "Give notice" option on the platform or by email). ' +
    'During the notice period the Space stays live and the Partner must honour all bookings accepted up to the end of ' +
    'the notice period.',
};

const gstClause = {
  heading: 'GST and Invoicing (Registered Business)',
  body:
    'The Partner is a registered business with GSTIN {{seller.gstin}} (business name: {{seller.entityName}}). The Partner ' +
    'is responsible for charging, collecting and depositing GST on its parking services as applicable, and for issuing ' +
    'valid tax invoices. The Company will issue tax invoices for its commission and platform fees. Both parties will ' +
    'deduct, collect and report taxes (including TDS/TCS) as required by law, and the Partner will keep its GST details ' +
    'accurate on the platform.',
};

export const SYSTEM_TEMPLATES = [
  {
    slug: 'standard-12m',
    name: 'Standard Partner Agreement (12 months, 30-day notice)',
    description:
      'Default bond-style agreement: the Partner commits to host for one year and must serve a one-month notice to leave.',
    defaults: { termMonths: 12, noticePeriodDays: 30 },
    clauses: [parties, grant, standardTerm, standardNotice, obligations, commercial, kyc, cancellations, privacy, suspension, liability, electronic, law, general],
  },
  {
    slug: 'registered-business-12m',
    name: 'Registered Business Partner Agreement (GST, 12 months)',
    description:
      'For Partners with a GSTIN: adds GST and tax-invoice responsibilities to the standard 12-month agreement.',
    defaults: { termMonths: 12, noticePeriodDays: 30 },
    clauses: [parties, grant, standardTerm, standardNotice, obligations, commercial, gstClause, kyc, cancellations, privacy, suspension, liability, electronic, law, general],
  },
  {
    slug: 'trial-3m',
    name: 'Short-Term Trial Agreement (3 months, 15-day notice)',
    description: 'A lighter agreement for new Partners who want to try the platform before committing for a year.',
    defaults: { termMonths: 3, noticePeriodDays: 15 },
    clauses: [parties, grant, trialTerm, trialNotice, obligations, commercial, kyc, cancellations, privacy, suspension, liability, electronic, law, general],
  },
];
