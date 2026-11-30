import api from '../utils/api';

export type AgreementStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'notice_given' | 'terminated';

export interface Clause {
  heading: string;
  body: string;
}

export interface Variable {
  key: string;
  label: string;
  group: string;
  required?: boolean;
}

export interface CompanyProfile {
  legalName: string;
  brandName: string;
  gstin: string;
  registeredAddress: string;
  email: string;
  phone: string;
  signatoryName: string;
  signatoryTitle: string;
  jurisdictionCity: string;
}

export interface Template {
  _id: string;
  slug?: string;
  name: string;
  description: string;
  isSystem: boolean;
  defaults: { termMonths: number; noticePeriodDays: number };
  clauses: Clause[];
  version: number;
}

export interface Seller {
  aadhaarName: string;
  aadhaarLast4?: string;
  fatherName: string;
  address: string;
  phone: string;
  email: string;
  businessType: string;
  gstin: string;
  entityName: string;
}

export interface Commercial {
  commission: string;
  settlementCycle: string;
  holdPeriod: string;
  minWithdrawal: string;
  gst: string;
  lateExit: string;
}

export interface HistoryEntry {
  at: string;
  action: string;
  note?: string;
}

export interface AgreementFull {
  _id: string;
  number: string;
  status: AgreementStatus;
  version: number;
  title: string;
  clauses: Clause[];
  terms: { termMonths: number; noticePeriodDays: number; startDate?: string; endDate?: string };
  commercial: Commercial;
  seller: Seller;
  spaceSnapshot: { title: string; address: string; parkingId: string; totalSpots: number };
  template?: { name: string };
  delivery?: { sentAt?: string; sentTo?: string; viewedAt?: string; sendCount?: number; lastError?: string };
  acceptance?: { at?: string; signatureName?: string; ip?: string; hash?: string };
  decline?: { at?: string; reason?: string };
  notice?: { givenAt?: string; reason?: string; effectiveAt?: string };
  history?: HistoryEntry[];
  rendered: { title: string; clauses: Clause[]; context: Record<string, string> };
}

export interface AgreementRow {
  _id: string;
  number: string;
  status: AgreementStatus;
  version: number;
  title: string;
  seller?: { aadhaarName?: string };
  spaceSnapshot?: { title?: string; parkingId?: string };
  terms?: { termMonths?: number; noticePeriodDays?: number };
  delivery?: { sentAt?: string; viewedAt?: string };
  acceptance?: { at?: string };
  notice?: { effectiveAt?: string };
  updatedAt: string;
}

export interface EligibleSpace {
  _id: string;
  title: string;
  parkingId?: string;
  totalSpots?: number;
  address?: { city?: string; state?: string };
  owner?: { name?: string; email?: string };
  status?: string;
}

export const errMsg = (e: any, fallback = 'Something went wrong') => e?.response?.data?.message || fallback;

const base = '/agreements';

// The shared axios instance is typed with legacy promises (no .finally, data: unknown);
// normalise to a real Promise and give the payload its type here, once.
const unwrap = <T>(p: unknown): Promise<T> => Promise.resolve(p as PromiseLike<{ data: unknown }>).then((r) => r.data as T);

/** Replaces {{placeholders}} with context values (mirrors the server's renderer for live preview). */
export const renderLive = (text: string, ctx: Record<string, string>, variables: Variable[]) =>
  text.replace(/\{\{\s*([a-zA-Z]+\.[a-zA-Z]+)\s*\}\}/g, (raw, key) => {
    const v = variables.find((x) => x.key === key);
    if (!v) return raw;
    return ctx[key] || (v.required ? '________' : 'Not provided');
  });

export const agreementService = {
  // staff
  meta: () => unwrap<{ variables: Variable[]; company: CompanyProfile; settingsMissing: string[]; canEditSettings: boolean }>(api.get(`${base}/meta`)),
  saveCompany: (company: CompanyProfile) => unwrap<{ company: CompanyProfile; settingsMissing: string[] }>(api.put(`${base}/settings`, { company })),
  templates: () => unwrap<{ templates: Template[] }>(api.get(`${base}/templates`)).then((d) => d.templates),
  createTemplate: (t: Partial<Template>) => unwrap<{ template: Template }>(api.post(`${base}/templates`, t)).then((d) => d.template),
  updateTemplate: (id: string, t: Partial<Template>) => unwrap<{ template: Template }>(api.put(`${base}/templates/${id}`, t)).then((d) => d.template),
  duplicateTemplate: (id: string) => unwrap<{ template: Template }>(api.post(`${base}/templates/${id}/duplicate`)).then((d) => d.template),
  deleteTemplate: (id: string) => unwrap<{ ok: boolean }>(api.delete(`${base}/templates/${id}`)),
  list: (params: { status?: string; q?: string; page?: number }) =>
    unwrap<{ items: AgreementRow[]; total: number; pages: number; counts: Record<string, number> }>(api.get(`${base}/manage`, { params })),
  eligibleSpaces: (q?: string) => unwrap<{ spaces: EligibleSpace[] }>(api.get(`${base}/eligible-spaces`, { params: { q } })).then((d) => d.spaces),
  staffBySpace: (spaceId: string) => unwrap<{ agreement: AgreementRow | null }>(api.get(`${base}/manage/by-space/${spaceId}`)).then((d) => d.agreement),
  create: (spaceId: string, templateId: string) => unwrap<{ agreement: AgreementFull }>(api.post(`${base}/manage`, { spaceId, templateId })).then((d) => d.agreement),
  get: (id: string) => unwrap<{ agreement: AgreementFull }>(api.get(`${base}/manage/${id}`)).then((d) => d.agreement),
  update: (id: string, body: unknown) => unwrap<{ agreement: AgreementFull }>(api.patch(`${base}/manage/${id}`, body)).then((d) => d.agreement),
  remove: (id: string) => unwrap<{ ok: boolean }>(api.delete(`${base}/manage/${id}`)),
  send: (id: string, body: { note?: string; ccMe?: boolean }) => unwrap<{ agreement: AgreementFull; message: string }>(api.post(`${base}/manage/${id}/send`, body)),
  withdraw: (id: string) => unwrap<{ agreement: AgreementFull }>(api.post(`${base}/manage/${id}/withdraw`)).then((d) => d.agreement),

  // seller
  mine: () => unwrap<{ agreements: AgreementRow[] }>(api.get(`${base}/mine`)).then((d) => d.agreements),
  bySpace: (spaceId: string) => unwrap<{ agreement: AgreementRow | null }>(api.get(`${base}/my/by-space/${spaceId}`)).then((d) => d.agreement),
  mineOne: (id: string) => unwrap<{ agreement: AgreementFull }>(api.get(`${base}/my/${id}`)).then((d) => d.agreement),
  accept: (id: string, body: unknown) => unwrap<{ agreement: AgreementFull }>(api.post(`${base}/my/${id}/accept`, body)).then((d) => d.agreement),
  decline: (id: string, reason: string) => unwrap<{ agreement: AgreementFull }>(api.post(`${base}/my/${id}/decline`, { reason })).then((d) => d.agreement),
  giveNotice: (id: string, reason: string) => unwrap<{ agreement: AgreementFull }>(api.post(`${base}/my/${id}/notice`, { reason })).then((d) => d.agreement),

  /** Downloads the PDF through axios so the auth header is sent. */
  async downloadPdf(path: string, filename: string) {
    const blob = await unwrap<Blob>(api.get(path, { responseType: 'blob' }));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  staffPdf: (id: string, number: string) => agreementService.downloadPdf(`${base}/manage/${id}/pdf`, `${number}.pdf`),
  sellerPdf: (id: string, number: string) => agreementService.downloadPdf(`${base}/my/${id}/pdf`, `${number}.pdf`),
};
