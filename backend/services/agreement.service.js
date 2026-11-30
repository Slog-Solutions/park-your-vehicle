import crypto from 'crypto';
import Agreement, { LIVE_STATUSES } from '../models/Agreement.js';
import AgreementTemplate from '../models/AgreementTemplate.js';
import AgreementSettings from '../models/AgreementSettings.js';
import CaptainProfile from '../models/CaptainProfile.model.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { resolveRevenueConfig } from './revenue.service.js';
import { SYSTEM_TEMPLATES, SYSTEM_TEMPLATE_VERSION } from '../constants/agreementTemplates.js';
import { regionKeysOf } from '../utils/captainRegion.js';
import { logger } from '../utils/logger.js';

// ───────────────────────── Placeholders ─────────────────────────
// `required` = the document must not be sent while this resolves to an empty value.
export const AGREEMENT_VARIABLES = [
  { key: 'company.legalName', label: 'Company legal name', group: 'Company', required: true },
  { key: 'company.brandName', label: 'Brand name', group: 'Company' },
  { key: 'company.gstin', label: 'Company GSTIN', group: 'Company' },
  { key: 'company.address', label: 'Company registered address', group: 'Company', required: true },
  { key: 'company.email', label: 'Company email', group: 'Company' },
  { key: 'company.phone', label: 'Company phone', group: 'Company' },
  { key: 'company.signatoryName', label: 'Authorised signatory', group: 'Company' },
  { key: 'company.jurisdiction', label: 'Court jurisdiction city', group: 'Company', required: true },

  { key: 'seller.aadhaarName', label: 'Partner name (as per Aadhaar)', group: 'Partner', required: true },
  { key: 'seller.aadhaarMasked', label: 'Aadhaar (masked, last 4)', group: 'Partner' },
  { key: 'seller.fatherName', label: "Father's / spouse's name", group: 'Partner' },
  { key: 'seller.address', label: 'Partner address', group: 'Partner', required: true },
  { key: 'seller.phone', label: 'Partner phone', group: 'Partner' },
  { key: 'seller.email', label: 'Partner email', group: 'Partner' },
  { key: 'seller.businessType', label: 'Business type', group: 'Partner' },
  { key: 'seller.gstin', label: 'Partner GSTIN', group: 'Partner', required: true },
  { key: 'seller.entityName', label: 'Partner business / park name', group: 'Partner', required: true },

  { key: 'space.title', label: 'Space name', group: 'Space', required: true },
  { key: 'space.address', label: 'Space address', group: 'Space', required: true },
  { key: 'space.parkingId', label: 'Parking ID', group: 'Space' },
  { key: 'space.totalSpots', label: 'Total spots', group: 'Space' },

  { key: 'agreement.number', label: 'Agreement number', group: 'Agreement' },
  { key: 'agreement.date', label: 'Agreement date', group: 'Agreement' },
  { key: 'agreement.termMonths', label: 'Term (months)', group: 'Agreement' },
  { key: 'agreement.noticeDays', label: 'Notice period (days)', group: 'Agreement' },
  { key: 'agreement.startDate', label: 'Start date', group: 'Agreement' },
  { key: 'agreement.endDate', label: 'End date', group: 'Agreement' },

  { key: 'commercial.commission', label: 'Commission', group: 'Commercial', required: true },
  { key: 'commercial.settlementCycle', label: 'Settlement cycle', group: 'Commercial', required: true },
  { key: 'commercial.holdPeriod', label: 'Hold period', group: 'Commercial', required: true },
  { key: 'commercial.minWithdrawal', label: 'Minimum withdrawal', group: 'Commercial', required: true },
  { key: 'commercial.gst', label: 'Tax / GST', group: 'Commercial', required: true },
  { key: 'commercial.lateExit', label: 'Overtime / late exit', group: 'Commercial', required: true },
];

const VARIABLE_MAP = new Map(AGREEMENT_VARIABLES.map((v) => [v.key, v]));
const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z]+\.[a-zA-Z]+)\s*\}\}/g;

export const findPlaceholders = (text = '') => [...String(text).matchAll(PLACEHOLDER_RE)].map((m) => m[1]);

/** Returns the unknown placeholders used across a list of clauses (empty list = OK). */
export const findUnknownPlaceholders = (clauses = []) => {
  const unknown = new Set();
  for (const c of clauses) {
    for (const k of [...findPlaceholders(c.heading), ...findPlaceholders(c.body)]) {
      if (!VARIABLE_MAP.has(k)) unknown.add(k);
    }
  }
  return [...unknown];
};

// Also catches malformed tokens like "{{ seller }}" or "{{seller.}}".
export const hasMalformedPlaceholders = (clauses = []) =>
  clauses.some((c) => {
    const all = `${c.heading || ''} ${c.body || ''}`;
    const braces = (all.match(/\{\{/g) || []).length;
    return braces !== findPlaceholders(all).length;
  });

const IST = 'Asia/Kolkata';
export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric', timeZone: IST }) : '';
export const fmtDateTime = (d) =>
  d
    ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: IST }) + ' IST'
    : '';

const BLANK = '________';

/** Builds the placeholder -> text map from an agreement document. */
export const buildContext = (a) => {
  const t = a.terms || {};
  const accepted = Boolean(t.startDate);
  const ctx = {
    'company.legalName': a.company?.legalName,
    'company.brandName': a.company?.brandName,
    'company.gstin': a.company?.gstin,
    'company.address': a.company?.address,
    'company.email': a.company?.email,
    'company.phone': a.company?.phone,
    'company.signatoryName': a.company?.signatoryName,
    'company.jurisdiction': a.company?.jurisdiction,

    'seller.aadhaarName': a.seller?.aadhaarName,
    'seller.aadhaarMasked': a.seller?.aadhaarLast4 ? `XXXX XXXX ${a.seller.aadhaarLast4}` : '',
    'seller.fatherName': a.seller?.fatherName,
    'seller.address': a.seller?.address,
    'seller.phone': a.seller?.phone,
    'seller.email': a.seller?.email,
    'seller.businessType': a.seller?.businessType,
    'seller.gstin': a.seller?.gstin,
    'seller.entityName': a.seller?.entityName,

    'space.title': a.spaceSnapshot?.title,
    'space.address': a.spaceSnapshot?.address,
    'space.parkingId': a.spaceSnapshot?.parkingId,
    'space.totalSpots': a.spaceSnapshot?.totalSpots != null ? String(a.spaceSnapshot.totalSpots) : '',

    'agreement.number': a.number,
    'agreement.date': fmtDate(a.delivery?.sentAt || a.createdAt || new Date()),
    'agreement.termMonths': t.termMonths != null ? String(t.termMonths) : '',
    'agreement.noticeDays': t.noticePeriodDays != null ? String(t.noticePeriodDays) : '',
    'agreement.startDate': accepted ? fmtDate(t.startDate) : 'the date of acceptance',
    'agreement.endDate': accepted
      ? fmtDate(t.endDate)
      : `the date falling ${t.termMonths} months after the date of acceptance`,

    'commercial.commission': a.commercial?.commission,
    'commercial.settlementCycle': a.commercial?.settlementCycle,
    'commercial.holdPeriod': a.commercial?.holdPeriod,
    'commercial.minWithdrawal': a.commercial?.minWithdrawal,
    'commercial.gst': a.commercial?.gst,
    'commercial.lateExit': a.commercial?.lateExit,
  };
  for (const [k, v] of Object.entries(ctx)) ctx[k] = v == null ? '' : String(v).trim();
  return ctx;
};

export const renderText = (text = '', ctx) =>
  String(text).replace(PLACEHOLDER_RE, (raw, key) => {
    if (!VARIABLE_MAP.has(key)) return raw;
    const v = ctx[key];
    if (v) return v;
    return VARIABLE_MAP.get(key).required ? BLANK : 'Not provided';
  });

export const renderAgreement = (a) => {
  const context = buildContext(a);
  return {
    title: renderText(a.title, context),
    clauses: (a.clauses || []).map((c) => ({
      heading: renderText(c.heading, context),
      body: renderText(c.body, context),
    })),
    context,
  };
};

/** Required placeholders that are used by the clauses but still empty. */
export const missingRequired = (a) => {
  const ctx = buildContext(a);
  const used = new Set();
  for (const c of a.clauses || []) {
    findPlaceholders(c.heading).forEach((k) => used.add(k));
    findPlaceholders(c.body).forEach((k) => used.add(k));
  }
  return [...used].filter((k) => VARIABLE_MAP.get(k)?.required && !ctx[k]).map((k) => VARIABLE_MAP.get(k).label);
};

export const documentHash = (a) => {
  const r = renderAgreement(a);
  const body = [r.title, ...r.clauses.map((c) => `${c.heading}\n${c.body}`)].join('\n\n');
  return crypto.createHash('sha256').update(body).digest('hex');
};

// ───────────────────────── Company settings ─────────────────────────
export const getSettings = async () => {
  let s = await AgreementSettings.findOne({ key: 'default' });
  if (!s) {
    try {
      s = await AgreementSettings.create({ key: 'default', company: { email: process.env.SMTP_MAIL_FROM || '' } });
    } catch (e) {
      if (e.code !== 11000) throw e;
      s = await AgreementSettings.findOne({ key: 'default' });
    }
  }
  return s;
};

export const settingsMissing = (company = {}) => {
  const missing = [];
  if (!company.legalName) missing.push('Legal name');
  if (!company.registeredAddress) missing.push('Registered address');
  if (!company.jurisdictionCity) missing.push('Court jurisdiction city');
  return missing;
};

// ───────────────────────── Templates ─────────────────────────
/**
 * Makes sure the built-in templates exist and are current. One cheap count on the happy path, so it
 * also self-heals if a template is ever deleted from the database (no process-level state).
 */
export const ensureSystemTemplates = async () => {
  const current = await AgreementTemplate.countDocuments({ isSystem: true, systemVersion: { $gte: SYSTEM_TEMPLATE_VERSION } });
  if (current >= SYSTEM_TEMPLATES.length) return;

  for (const t of SYSTEM_TEMPLATES) {
    try {
      const existing = await AgreementTemplate.findOne({ slug: t.slug });
      if (!existing) {
        await AgreementTemplate.create({ ...t, isSystem: true, systemVersion: SYSTEM_TEMPLATE_VERSION });
      } else if ((existing.systemVersion || 0) < SYSTEM_TEMPLATE_VERSION) {
        Object.assign(existing, { name: t.name, description: t.description, defaults: t.defaults, clauses: t.clauses, systemVersion: SYSTEM_TEMPLATE_VERSION });
        existing.version += 1;
        await existing.save();
      }
    } catch (e) {
      if (e.code !== 11000) throw e; // a concurrent request seeded it first
    }
  }
};

// ───────────────────────── Draft creation ─────────────────────────
const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}`;

const CYCLE = {
  instant: 'instantly',
  daily: 'daily',
  weekly: 'weekly',
  monthly: 'monthly',
  on_demand: 'on demand, when the Partner requests a withdrawal',
};

export const buildCommercials = async (space) => {
  let cfg = null;
  try {
    cfg = await resolveRevenueConfig({ parkingSpaceId: space._id, vendorId: space.owner?._id || space.owner });
  } catch (e) {
    logger.warn('[agreement] revenue config unavailable:', e.message);
  }

  const c = cfg?.commissionRule;
  let commission = "the commission rate notified by the Company on the Partner dashboard from time to time";
  if (c && Number(c.value) > 0) {
    if (c.type === 'fixed') commission = `a fixed commission of ${money(c.value)} per booking`;
    else if (c.type === 'hybrid') {
      commission = `${c.value}% of the parking revenue of each booking` +
        (c.minAmount ? `, subject to a minimum of ${money(c.minAmount)}` : '') +
        (c.maxAmount ? ` and a maximum of ${money(c.maxAmount)}` : '');
    } else commission = `${c.value}% of the parking revenue of each booking`;
  }

  const w = cfg?.withdrawalRule || {};
  const hold = Number(w.holdPeriodHours || 0);
  const g = cfg?.gstRule;
  const l = cfg?.lateExitRule;

  let lateExit = 'as per the overtime policy shown on the platform';
  if (l) {
    const grace = Number(l.graceMinutes || 0);
    lateExit =
      l.feeType === 'fixed_fine'
        ? `a fixed fine of ${money(l.fixedFine)} applies after a grace period of ${grace} minutes`
        : `overtime is charged at ${l.multiplier || 1}x the hourly rate after a grace period of ${grace} minutes`;
  }

  return {
    commission,
    settlementCycle: CYCLE[w.settlementCycle] || 'weekly',
    holdPeriod: hold > 0 ? `${hold} hours after the booking is completed` : 'immediately after the booking is completed',
    minWithdrawal: `${money(w.minWithdrawalAmount ?? 500)} per withdrawal request`,
    gst:
      g && Number(g.percent) > 0
        ? `GST at ${g.percent}% is charged on the Company's platform fees and commission as applicable`
        : 'GST is charged as applicable under law',
    lateExit,
  };
};

const onlyDigits12 = (v) => {
  const d = String(v || '').replace(/[\s-]/g, '');
  return /^\d{12}$/.test(d) ? d : '';
};

/** Prefill the partner proforma from the onboarding profile / user record. Never stores the full Aadhaar. */
export const buildSellerSnapshot = async (owner) => {
  const profile = await CaptainProfile.findOne({ user: owner._id }).lean();
  const aad = profile?.addressAsPerAadhar;
  const aadhaar = onlyDigits12(profile?.aadharNumber) || onlyDigits12(owner.adharNumber);
  const reg = profile?.businessType === 'registered';
  return {
    aadhaarName: profile?.name || owner.name || '',
    aadhaarLast4: aadhaar ? aadhaar.slice(-4) : undefined,
    fatherName: '',
    address: aad ? [aad.address, aad.city, aad.state, aad.pinCode].filter(Boolean).join(', ') : owner.userAddress?.fullAddress || '',
    phone: profile?.phone || owner.phone || '',
    email: profile?.email || owner.email || '',
    businessType: profile?.businessType || '',
    gstin: reg ? profile?.gstDetails?.gstNumber || '' : '',
    entityName: profile?.parkName || '',
  };
};

const NUMBER_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newNumber = () => {
  const d = new Date();
  const ym = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
  let r = '';
  for (let i = 0; i < 6; i++) r += NUMBER_ALPHABET[crypto.randomInt(NUMBER_ALPHABET.length)];
  return `PYV-AGR-${ym}-${r}`;
};

const spaceAddress = (s) => [s.address?.street, s.address?.city, s.address?.state, s.address?.zipCode].filter(Boolean).join(', ');

export class AgreementError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const createDraft = async ({ space, template, createdBy }) => {
  const existing = await Agreement.findOne({ space: space._id, status: { $in: LIVE_STATUSES } }).select('_id status');
  if (existing) throw new AgreementError(`This space already has an agreement (${existing.status}).`, 409);

  const [settings, commercial, seller] = await Promise.all([getSettings(), buildCommercials(space), buildSellerSnapshot(space.owner)]);
  const c = settings.company;

  const payload = {
    space: space._id,
    owner: space.owner._id || space.owner,
    createdBy,
    regionKeys: regionKeysOf(space),
    template: { id: template._id, name: template.name, version: template.version },
    title: template.name.replace(/\s*\(.*\)\s*$/, '') || 'Partner Agreement',
    clauses: template.clauses.map((x) => ({ heading: x.heading, body: x.body })),
    terms: { termMonths: template.defaults?.termMonths ?? 12, noticePeriodDays: template.defaults?.noticePeriodDays ?? 30 },
    commercial,
    company: {
      legalName: c.legalName,
      brandName: c.brandName,
      gstin: c.gstin,
      address: c.registeredAddress,
      email: c.email,
      phone: c.phone,
      signatoryName: c.signatoryName,
      signatoryTitle: c.signatoryTitle,
      jurisdiction: c.jurisdictionCity,
    },
    seller,
    spaceSnapshot: { title: space.title, address: spaceAddress(space), parkingId: space.parkingId, totalSpots: space.totalSpots },
    history: [{ by: createdBy, action: 'draft_created', note: `From template "${template.name}"` }],
  };

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await Agreement.create({ ...payload, number: newNumber() });
    } catch (e) {
      if (e.code === 11000 && e.keyPattern?.number) continue;
      if (e.code === 11000 && e.keyPattern?.liveSpaceKey) throw new AgreementError('This space already has an agreement.', 409);
      throw e;
    }
  }
  throw new AgreementError('Could not allocate an agreement number, please retry.', 500);
};

/** Auto-create a draft with the standard template (used when a captain approves a space). Never throws. */
export const createDraftOnApproval = async ({ space, createdBy }) => {
  try {
    await ensureSystemTemplates();
    const template = await AgreementTemplate.findOne({ slug: 'standard-12m', isActive: true });
    if (!template) return null;
    const full = await ParkingSpace.findById(space._id).populate('owner').lean();
    return await createDraft({ space: full, template, createdBy });
  } catch (e) {
    if (e.status !== 409) logger.error('[agreement] auto-draft failed:', e.message);
    return null;
  }
};

// ───────────────────────── Notice → termination ─────────────────────────
export const settleTerminations = async () => {
  const due = await Agreement.find({ status: 'notice_given', 'notice.effectiveAt': { $lte: new Date() } });
  for (const a of due) {
    a.status = 'terminated';
    a.history.push({ action: 'terminated', note: 'Notice period ended; space taken offline' });
    await a.save();
    await ParkingSpace.updateOne({ _id: a.space }, { $set: { isOnline: false, status: 'inactive' } });
  }
  return due.length;
};

// ───────────────────────── Views ─────────────────────────
export const toView = (doc, { forOwner = false } = {}) => {
  const a = doc.toObject ? doc.toObject() : doc;
  const rendered = renderAgreement(a);
  const view = { ...a, rendered };
  delete view.liveSpaceKey;
  delete view.__v;
  if (forOwner) {
    delete view.history;
    delete view.createdBy;
    if (view.delivery) view.delivery = { sentAt: view.delivery.sentAt, viewedAt: view.delivery.viewedAt };
    if (view.acceptance) delete view.acceptance.userAgent;
  }
  return view;
};
