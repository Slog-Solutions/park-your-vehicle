import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, History, Mail, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Dialog } from '../ui/dialog';
import {
  agreementService,
  errMsg,
  renderLive,
  type AgreementFull,
  type Clause,
  type Commercial,
  type CompanyProfile,
  type Seller,
  type Variable,
} from '../../services/agreement.service';
import ClauseEditor from './ClauseEditor';
import { DocumentView, Field, StatusBadge, btnGhost, btnPrimary, fmtDateTime, inputCls } from './AgreementUI';

type Owner = { name?: string; email?: string };
type Full = AgreementFull & { owner?: Owner };

interface Props {
  id: string;
  variables: Variable[];
  company: CompanyProfile;
  companyMissing: string[];
  onBack: () => void;
  onChanged: () => void;
  onOpenCompany: () => void;
}

const SELLER_FIELDS: { key: keyof Seller; label: string; hint?: string; placeholder?: string }[] = [
  { key: 'aadhaarName', label: 'Name as per Aadhaar *', hint: 'English letters only, exactly as printed on the Aadhaar card.' },
  { key: 'aadhaarLast4', label: 'Aadhaar last 4 digits', hint: 'Only the last 4 digits are ever stored.', placeholder: '1234' },
  { key: 'fatherName', label: "Father's / spouse's name" },
  { key: 'address', label: 'Address as per Aadhaar *' },
  { key: 'phone', label: 'Phone' },
  { key: 'businessType', label: 'Business type', placeholder: 'registered / unregistered' },
  { key: 'gstin', label: 'GSTIN', hint: 'Needed for the Registered Business template.' },
  { key: 'entityName', label: 'Business / park name' },
];

const COMMERCIAL_FIELDS: { key: keyof Commercial; label: string }[] = [
  { key: 'commission', label: 'Commission' },
  { key: 'settlementCycle', label: 'Settlement cycle' },
  { key: 'holdPeriod', label: 'Hold before settlement' },
  { key: 'minWithdrawal', label: 'Minimum withdrawal' },
  { key: 'gst', label: 'Tax / GST wording' },
  { key: 'lateExit', label: 'Overtime / late exit wording' },
];

const AgreementEditor: React.FC<Props> = ({ id, variables, company, companyMissing, onBack, onChanged, onOpenCompany }) => {
  const [agreement, setAgreement] = useState<Full | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [terms, setTerms] = useState({ termMonths: 12, noticePeriodDays: 30 });
  const [seller, setSeller] = useState<Seller | null>(null);
  const [commercial, setCommercial] = useState<Commercial | null>(null);
  const [clauses, setClauses] = useState<Clause[]>([]);
  const [dirty, setDirty] = useState(false);

  const [sendOpen, setSendOpen] = useState(false);
  const [sendNote, setSendNote] = useState('');
  const [ccMe, setCcMe] = useState(true);
  const [showHistory, setShowHistory] = useState(false);

  const hydrate = useCallback((a: Full) => {
    // Only GET returns a populated owner; other responses carry a bare id, so keep what we already have.
    setAgreement((prev) => ({ ...a, owner: a.owner && typeof a.owner === 'object' ? a.owner : prev?.owner }));
    setTitle(a.title);
    setTerms({ termMonths: a.terms.termMonths, noticePeriodDays: a.terms.noticePeriodDays });
    setSeller({ ...a.seller });
    setCommercial({ ...a.commercial });
    setClauses(a.clauses.map((c) => ({ ...c })));
    setDirty(false);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      hydrate(await agreementService.get(id));
    } catch (e) {
      setError(errMsg(e, 'Could not load the agreement'));
    } finally {
      setLoading(false);
    }
  }, [id, hydrate]);

  useEffect(() => {
    load();
  }, [load]);

  const editable = agreement?.status === 'draft';
  const touch = () => setDirty(true);

  // Context for the live preview: server-resolved values overlaid with the unsaved edits.
  const liveCtx = useMemo(() => {
    if (!agreement || !seller || !commercial) return {} as Record<string, string>;
    const c = { ...agreement.rendered.context };
    // A draft picks up the latest company profile when it is sent, so preview it that way too.
    if (agreement.status === 'draft') {
      c['company.legalName'] = company.legalName;
      c['company.brandName'] = company.brandName;
      c['company.gstin'] = company.gstin;
      c['company.address'] = company.registeredAddress;
      c['company.email'] = company.email;
      c['company.phone'] = company.phone;
      c['company.signatoryName'] = company.signatoryName;
      c['company.jurisdiction'] = company.jurisdictionCity;
    }
    c['seller.aadhaarName'] = seller.aadhaarName;
    c['seller.aadhaarMasked'] = seller.aadhaarLast4 ? `XXXX XXXX ${seller.aadhaarLast4}` : '';
    c['seller.fatherName'] = seller.fatherName;
    c['seller.address'] = seller.address;
    c['seller.phone'] = seller.phone;
    c['seller.businessType'] = seller.businessType;
    c['seller.gstin'] = seller.gstin;
    c['seller.entityName'] = seller.entityName;
    c['agreement.termMonths'] = String(terms.termMonths);
    c['agreement.noticeDays'] = String(terms.noticePeriodDays);
    if (!agreement.terms.startDate) c['agreement.endDate'] = `the date falling ${terms.termMonths} months after the date of acceptance`;
    (Object.keys(commercial) as (keyof Commercial)[]).forEach((k) => (c[`commercial.${k}`] = commercial[k]));
    return c;
  }, [agreement, seller, commercial, terms, company]);

  const preview = useMemo(
    () => ({
      title: renderLive(title, liveCtx, variables),
      clauses: clauses.map((c) => ({ heading: renderLive(c.heading, liveCtx, variables), body: renderLive(c.body, liveCtx, variables) })),
    }),
    [title, clauses, liveCtx, variables]
  );

  const missing = useMemo(() => {
    const used = new Set<string>();
    clauses.forEach((c) => `${c.heading} ${c.body}`.replace(/\{\{\s*([a-zA-Z]+\.[a-zA-Z]+)\s*\}\}/g, (_m, k) => (used.add(k), '')));
    return variables.filter((v) => v.required && used.has(v.key) && !liveCtx[v.key]).map((v) => v.label);
  }, [clauses, variables, liveCtx]);

  const save = async (): Promise<boolean> => {
    if (!seller || !commercial) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await agreementService.update(id, { title, terms, seller, commercial, clauses });
      hydrate(saved);
      setNotice('Saved');
      onChanged();
      return true;
    } catch (e) {
      setError(errMsg(e, 'Could not save'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      if (ok) setNotice(ok);
      onChanged();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setSendOpen(false);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await agreementService.send(id, { note: sendNote, ccMe });
      hydrate(res.agreement as Full);
      setNotice(res.message);
      onChanged();
    } catch (e) {
      setError(errMsg(e, 'Could not send the agreement'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="py-16 text-center text-sm text-ink-400">Loading agreement…</div>;
  if (!agreement || !seller || !commercial)
    return (
      <div className="py-16 text-center space-y-3">
        <p className="text-sm text-brand-600">{error || 'Agreement not found'}</p>
        <button className={btnGhost} onClick={onBack}>Back</button>
      </div>
    );

  const canSend = (agreement.status === 'draft' || agreement.status === 'sent') && !dirty && missing.length === 0 && companyMissing.length === 0 && !busy;
  const sendBlockReason = dirty
    ? 'Save your changes first'
    : companyMissing.length
    ? 'Complete the Company profile first'
    : missing.length
    ? 'Fill the missing details first'
    : '';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3">
          <button className={btnGhost} onClick={onBack}><ArrowLeft className="h-4 w-4" /> Back</button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-ink dark:text-white">{agreement.number}</h2>
              <StatusBadge status={agreement.status} />
              <span className="text-xs text-ink-400">v{agreement.version}</span>
            </div>
            <p className="text-xs text-ink-400">
              {agreement.spaceSnapshot.title} · {agreement.spaceSnapshot.parkingId}
              {agreement.owner?.email ? ` · owner: ${agreement.owner.name ?? ''} <${agreement.owner.email}>` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnGhost} onClick={() => act(() => agreementService.staffPdf(id, agreement.number))} disabled={busy}>
            <Download className="h-4 w-4" /> PDF
          </button>
          {editable && (
            <>
              <button className={btnGhost} onClick={save} disabled={busy || !dirty}><Save className="h-4 w-4" /> Save</button>
              <button
                className={btnGhost}
                disabled={busy}
                onClick={() => window.confirm('Delete this draft?') && act(async () => { await agreementService.remove(id); onBack(); })}
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </>
          )}
          {(agreement.status === 'sent' || agreement.status === 'declined') && (
            <button
              className={btnGhost}
              disabled={busy}
              onClick={() => window.confirm('Reopen as a draft? The seller will no longer be able to accept the sent version.') && act(async () => hydrate((await agreementService.withdraw(id)) as Full), 'Reopened as draft')}
            >
              <RotateCcw className="h-4 w-4" /> Withdraw to edit
            </button>
          )}
          {(agreement.status === 'draft' || agreement.status === 'sent') && (
            <button className={btnPrimary} disabled={!canSend} title={sendBlockReason} onClick={() => setSendOpen(true)}>
              <Mail className="h-4 w-4" /> {agreement.status === 'sent' ? 'Resend email' : 'Send by email'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-700 dark:text-brand-300 text-sm px-4 py-2">{error}</div>}
      {notice && <div className="rounded-lg border border-signal-available/30 bg-signal-available/10 text-signal-available text-sm px-4 py-2">{notice}</div>}
      {!editable && (
        <div className="rounded-lg border border-line dark:border-line-dark text-sm px-4 py-2 text-ink-600 dark:text-white/70">
          This agreement is {agreement.status === 'sent' ? 'with the seller and locked' : 'no longer a draft'}.
          {agreement.delivery?.sentAt && ` Sent ${fmtDateTime(agreement.delivery.sentAt)}${agreement.delivery.viewedAt ? `, opened ${fmtDateTime(agreement.delivery.viewedAt)}` : ', not opened yet'}.`}
          {agreement.decline?.reason && ` Declined: "${agreement.decline.reason}".`}
        </div>
      )}
      {editable && companyMissing.length > 0 && (
        <div className="rounded-lg border border-signal-limited/30 bg-signal-limited/10 text-sm px-4 py-2 text-ink-600 dark:text-white/80">
          Company profile is incomplete (missing: {companyMissing.join(', ')}).{' '}
          <button className="underline font-semibold" onClick={onOpenCompany}>Complete it</button> before sending.
        </div>
      )}
      {editable && missing.length > 0 && (
        <div className="rounded-lg border border-signal-limited/30 bg-signal-limited/10 text-sm px-4 py-2 text-ink-600 dark:text-white/80">
          Still empty: <b>{missing.join(', ')}</b>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-2 items-start">
        {/* Left: form */}
        <div className="space-y-6">
          <Section title="Partner proforma (name as per Aadhaar)">
            <div className="grid sm:grid-cols-2 gap-3">
              {SELLER_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} hint={f.hint} className={f.key === 'address' ? 'sm:col-span-2' : ''}>
                  <input
                    className={inputCls}
                    disabled={!editable}
                    placeholder={f.placeholder}
                    maxLength={f.key === 'aadhaarLast4' ? 4 : undefined}
                    value={(seller[f.key] as string) ?? ''}
                    onChange={(e) => { setSeller({ ...seller, [f.key]: f.key === 'aadhaarLast4' ? e.target.value.replace(/\D/g, '') : e.target.value }); touch(); }}
                  />
                </Field>
              ))}
            </div>
            <p className="text-[11px] text-ink-400 mt-2">The seller will confirm or correct these details before accepting.</p>
          </Section>

          <Section title="Term and notice">
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Document title" className="sm:col-span-3">
                <input className={inputCls} disabled={!editable} value={title} onChange={(e) => { setTitle(e.target.value); touch(); }} />
              </Field>
              <Field label="Term (months)">
                <input type="number" min={1} max={120} className={inputCls} disabled={!editable} value={terms.termMonths}
                  onChange={(e) => { setTerms({ ...terms, termMonths: Number(e.target.value) }); touch(); }} />
              </Field>
              <Field label="Notice period (days)">
                <input type="number" min={0} max={365} className={inputCls} disabled={!editable} value={terms.noticePeriodDays}
                  onChange={(e) => { setTerms({ ...terms, noticePeriodDays: Number(e.target.value) }); touch(); }} />
              </Field>
            </div>
          </Section>

          <Section title="Commercial terms (pre-filled from your revenue settings)">
            <div className="grid gap-3">
              {COMMERCIAL_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <input className={inputCls} disabled={!editable} value={commercial[f.key]}
                    onChange={(e) => { setCommercial({ ...commercial, [f.key]: e.target.value }); touch(); }} />
                </Field>
              ))}
            </div>
          </Section>

          <Section title="Clauses">
            <ClauseEditor
              idPrefix="agr"
              clauses={clauses}
              variables={variables}
              disabled={!editable}
              onChange={(next) => { setClauses(next); touch(); }}
            />
          </Section>

          {agreement.history && agreement.history.length > 0 && (
            <div>
              <button className="text-xs font-semibold text-ink-600 dark:text-white/70 flex items-center gap-1" onClick={() => setShowHistory((v) => !v)}>
                <History className="h-3.5 w-3.5" /> Activity ({agreement.history.length})
              </button>
              {showHistory && (
                <ul className="mt-2 space-y-1 text-xs text-ink-600 dark:text-white/70">
                  {[...agreement.history].reverse().map((h, i) => (
                    <li key={i}>
                      <span className="text-ink-400">{fmtDateTime(h.at)}</span> — {h.action.replace('_', ' ')}{h.note ? ` (${h.note})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right: live preview */}
        <div className="xl:sticky xl:top-4">
          <p className="text-xs font-semibold text-ink-400 mb-2 uppercase tracking-wider">
            Live preview{dirty ? ' (unsaved changes)' : ''}
          </p>
          <div className="max-h-[80vh] overflow-y-auto rounded-2xl">
            <DocumentView title={preview.title} clauses={preview.clauses} meta={`${agreement.number} · v${agreement.version}`} />
          </div>
        </div>
      </div>

      <Dialog isOpen={sendOpen} onClose={() => setSendOpen(false)} title="Email agreement to seller" maxWidth="md">
        <div className="space-y-4 text-sm">
          <p className="text-ink-600 dark:text-white/80">
            The agreement PDF and a link to review and accept it will be emailed to{' '}
            <b>{agreement.owner?.email ?? "the space owner's account email"}</b>.
          </p>
          <Field label="Personal note (optional)" hint="Shown in the email above the agreement summary.">
            <textarea rows={3} className={inputCls} maxLength={1000} value={sendNote} onChange={(e) => setSendNote(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={ccMe} onChange={(e) => setCcMe(e.target.checked)} /> Send me a copy
          </label>
          <div className="flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setSendOpen(false)}>Cancel</button>
            <button className={btnPrimary} onClick={send}><Mail className="h-4 w-4" /> Send now</button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-5">
    <h3 className="text-sm font-extrabold text-ink dark:text-white mb-3">{title}</h3>
    {children}
  </section>
);

export default AgreementEditor;
