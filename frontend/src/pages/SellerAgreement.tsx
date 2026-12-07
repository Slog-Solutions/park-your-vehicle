import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Download, ShieldCheck } from 'lucide-react';
import { Dialog } from '../components/ui/dialog';
import { DocumentView, Field, StatusBadge, btnGhost, btnPrimary, fmtDate, fmtDateTime, inputCls } from '../components/agreements/AgreementUI';
import { agreementService, errMsg, renderLive, type AgreementFull, type Variable } from '../services/agreement.service';

const OPTIONAL = new Set([
  'seller.fatherName', 'seller.phone', 'seller.email', 'seller.businessType', 'company.email', 'company.phone',
  'company.gstin', 'company.brandName', 'company.signatoryName', 'space.parkingId', 'space.totalSpots', 'seller.aadhaarMasked',
]);

const NAME_RE = /^[A-Za-z][A-Za-z .'-]{2,99}$/;
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

const SellerAgreement: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [a, setA] = useState<AgreementFull | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [aadhaarName, setAadhaarName] = useState('');
  const [last4, setLast4] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [signature, setSignature] = useState('');
  const [consent, setConsent] = useState(false);

  const [declineOpen, setDeclineOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [exitOpen, setExitOpen] = useState(false);

  const hydrate = useCallback((x: AgreementFull) => {
    setA(x);
    setAadhaarName(x.seller.aadhaarName || '');
    setLast4(x.seller.aadhaarLast4 || '');
    setFatherName(x.seller.fatherName || '');
    setAddress(x.seller.address || '');
    setPhone(x.seller.phone || '');
  }, []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    agreementService
      .mineOne(id)
      .then((x) => live && hydrate(x))
      .catch((e) => live && setError(errMsg(e, 'Could not load this agreement')))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [id, hydrate]);

  // Re-render the document live as the partner corrects their details.
  const preview = useMemo(() => {
    if (!a) return null;
    const ctx = { ...a.rendered.context };
    ctx['seller.aadhaarName'] = aadhaarName;
    ctx['seller.aadhaarMasked'] = last4 ? `XXXX XXXX ${last4}` : '';
    ctx['seller.fatherName'] = fatherName;
    ctx['seller.address'] = address;
    ctx['seller.phone'] = phone;
    const vars: Variable[] = Object.keys(ctx).map((key) => ({ key, label: key, group: '', required: !OPTIONAL.has(key) }));
    const open = a.status === 'sent';
    return {
      title: a.rendered.title,
      clauses: open
        ? a.clauses.map((c) => ({ heading: renderLive(c.heading, ctx, vars), body: renderLive(c.body, ctx, vars) }))
        : a.rendered.clauses,
    };
  }, [a, aadhaarName, last4, fatherName, address, phone]);

  const problems = useMemo(() => {
    const p: string[] = [];
    if (!NAME_RE.test(aadhaarName.trim())) p.push('Enter your name exactly as on your Aadhaar card (English letters)');
    if (!/^\d{4}$/.test(last4)) p.push('Enter the last 4 digits of your Aadhaar number');
    if (address.trim().length < 10) p.push('Enter your full address');
    if (!signature.trim() || norm(signature) !== norm(aadhaarName)) p.push('Type your full name below to sign — it must match your Aadhaar name');
    if (!consent) p.push('Tick the confirmation box');
    return p;
  }, [aadhaarName, last4, address, signature, consent]);

  const run = async (fn: () => Promise<AgreementFull>, ok: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      hydrate(await fn());
      setNotice(ok);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const accept = () =>
    run(
      () =>
        agreementService.accept(id, {
          version: a!.version,
          aadhaarName: aadhaarName.trim(),
          aadhaarLast4: last4,
          fatherName: fatherName.trim(),
          address: address.trim(),
          phone: phone.trim(),
          signatureName: signature.trim(),
          consent,
        }),
      'Agreement accepted. A signed copy has been emailed to you.'
    );

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-ink-400">Loading agreement…</div>;
  if (!a || !preview)
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="text-sm text-brand-600">{error || 'Agreement not found'}</p>
          <Link to="/dashboard" className={btnGhost}>Back to dashboard</Link>
        </div>
      </div>
    );

  const open = a.status === 'sent';

  return (
    <div className="min-h-screen bg-paper dark:bg-ink text-ink dark:text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">{a.rendered.context['company.brandName'] || 'Park Your Vehicle'}</p>
            <h1 className="text-2xl md:text-3xl font-extrabold">{a.title}</h1>
            <p className="text-sm text-ink-600 dark:text-white/70 mt-1 flex items-center gap-2">
              {a.number} · {a.spaceSnapshot.title} <StatusBadge status={a.status} />
            </p>
          </div>
          <div className="flex gap-2">
            <button className={btnGhost} onClick={() => agreementService.sellerPdf(a._id, a.number).catch((e) => setError(errMsg(e)))}>
              <Download className="h-4 w-4" /> Download PDF
            </button>
            <Link to="/dashboard" className={btnGhost}>Dashboard</Link>
          </div>
        </header>

        {error && <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-700 dark:text-brand-300 text-sm px-4 py-2">{error}</div>}
        {notice && <div className="rounded-lg border border-signal-available/30 bg-signal-available/10 text-signal-available text-sm px-4 py-2 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{notice}</div>}

        <div className="grid gap-6 lg:grid-cols-[1fr_380px] items-start">
          <DocumentView title={preview.title} clauses={preview.clauses} meta={`${a.number} · ${a.terms.termMonths} months · ${a.terms.noticePeriodDays}-day notice`} />

          <aside className="space-y-4 lg:sticky lg:top-4">
            {open && (
              <section className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-5 space-y-3">
                <h2 className="font-extrabold flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" /> Your details</h2>
                <p className="text-xs text-ink-600 dark:text-white/70">Confirm your identity as it appears on your Aadhaar card. We only keep the last 4 digits.</p>
                <Field label="Full name as per Aadhaar *">
                  <input className={inputCls} value={aadhaarName} onChange={(e) => setAadhaarName(e.target.value)} autoComplete="name" />
                </Field>
                <Field label="Aadhaar — last 4 digits *">
                  <input className={inputCls} inputMode="numeric" maxLength={4} placeholder="1234" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))} />
                </Field>
                <Field label="Father's / spouse's name">
                  <input className={inputCls} value={fatherName} onChange={(e) => setFatherName(e.target.value)} />
                </Field>
                <Field label="Address as per Aadhaar *">
                  <textarea rows={3} className={inputCls} value={address} onChange={(e) => setAddress(e.target.value)} />
                </Field>
                <Field label="Phone">
                  <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </Field>

                <hr className="border-line dark:border-line-dark" />
                <Field label="Type your full name to sign *" hint="This acts as your electronic signature.">
                  <input className={inputCls} value={signature} onChange={(e) => setSignature(e.target.value)} />
                </Field>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                  <span>I have read the whole agreement and agree to its terms, including the {a.terms.termMonths}-month term and the {a.terms.noticePeriodDays}-day notice period.</span>
                </label>
                {problems.length > 0 && (signature || consent || last4) && (
                  <ul className="text-xs text-signal-limited list-disc pl-4 space-y-0.5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
                )}
                <button className={`${btnPrimary} w-full`} disabled={busy || problems.length > 0} onClick={accept}>
                  {busy ? 'Submitting…' : 'Accept & sign'}
                </button>
                <button className={`${btnGhost} w-full`} disabled={busy} onClick={() => setDeclineOpen(true)}>Decline</button>
              </section>
            )}

            {(a.status === 'accepted' || a.status === 'notice_given' || a.status === 'terminated') && (
              <section className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-5 space-y-2 text-sm">
                <h2 className="font-extrabold">Agreement summary</h2>
                <Row k="Accepted" v={fmtDateTime(a.acceptance?.at)} />
                <Row k="Starts" v={fmtDate(a.terms.startDate)} />
                <Row k="Ends" v={fmtDate(a.terms.endDate)} />
                <Row k="Notice period" v={`${a.terms.noticePeriodDays} days`} />
                {a.status === 'notice_given' && (
                  <p className="rounded-lg bg-signal-limited/10 border border-signal-limited/30 p-3 text-ink-600 dark:text-white/80">
                    Notice given on {fmtDate(a.notice?.givenAt)}. Your space stays live and goes offline on <b>{fmtDate(a.notice?.effectiveAt)}</b>.
                  </p>
                )}
                {a.status === 'terminated' && <p className="text-ink-600 dark:text-white/70">This agreement ended on {fmtDate(a.notice?.effectiveAt)}.</p>}
                {a.status === 'accepted' && (
                  <button className={`${btnGhost} w-full mt-2`} onClick={() => setExitOpen(true)}>Give notice to leave</button>
                )}
              </section>
            )}

            {a.status === 'declined' && (
              <section className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-5 text-sm text-ink-600 dark:text-white/80">
                You declined this agreement on {fmtDate(a.decline?.at)}. Your captain can revise it and send it again.
              </section>
            )}
          </aside>
        </div>
      </div>

      <Dialog isOpen={declineOpen} onClose={() => setDeclineOpen(false)} title="Decline agreement" maxWidth="md">
        <div className="space-y-3 text-sm">
          <p className="text-ink-600 dark:text-white/80">Let your captain know what you'd like changed (optional).</p>
          <textarea rows={3} className={inputCls} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setDeclineOpen(false)}>Cancel</button>
            <button className={btnPrimary} disabled={busy} onClick={() => { setDeclineOpen(false); run(() => agreementService.decline(id, reason), 'You declined the agreement.'); }}>Decline</button>
          </div>
        </div>
      </Dialog>

      <Dialog isOpen={exitOpen} onClose={() => setExitOpen(false)} title="Give notice to leave" maxWidth="md">
        <div className="space-y-3 text-sm">
          <p className="text-ink-600 dark:text-white/80">
            You must give <b>{a.terms.noticePeriodDays} days</b> notice. Your space stays live and you must honour bookings until the notice period ends, after which it is taken offline.
          </p>
          <textarea rows={3} className={inputCls} maxLength={1000} placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setExitOpen(false)}>Cancel</button>
            <button className={btnPrimary} disabled={busy} onClick={() => { setExitOpen(false); run(() => agreementService.giveNotice(id, reason), 'Notice recorded.'); }}>Confirm notice</button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

const Row: React.FC<{ k: string; v: string }> = ({ k, v }) => (
  <div className="flex justify-between gap-3">
    <span className="text-ink-400">{k}</span>
    <span className="font-semibold text-right">{v}</span>
  </div>
);

export default SellerAgreement;
