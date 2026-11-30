import React, { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { agreementService, errMsg, type CompanyProfile } from '../../services/agreement.service';
import { Field, btnPrimary, inputCls } from './AgreementUI';

interface Props {
  company: CompanyProfile;
  missing: string[];
  canEdit: boolean;
  onSaved: () => void;
}

const FIELDS: { key: keyof CompanyProfile; label: string; hint?: string; wide?: boolean }[] = [
  { key: 'legalName', label: 'Legal name *', hint: 'As registered, e.g. on the GST certificate.' },
  { key: 'brandName', label: 'Brand name' },
  { key: 'gstin', label: 'GSTIN' },
  { key: 'jurisdictionCity', label: 'Court jurisdiction city *', hint: 'Disputes are subject to the courts of this city.' },
  { key: 'registeredAddress', label: 'Registered office address *', wide: true },
  { key: 'email', label: 'Contact email', hint: 'Printed in the agreement as the Company notice address.' },
  { key: 'phone', label: 'Contact phone' },
  { key: 'signatoryName', label: 'Authorised signatory name' },
  { key: 'signatoryTitle', label: 'Signatory designation' },
];

const CompanyTab: React.FC<Props> = ({ company, missing, canEdit, onSaved }) => {
  const [form, setForm] = useState(company);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => setForm(company), [company]);

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await agreementService.saveCompany(form);
      setMsg({ ok: true, text: 'Company profile saved' });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, 'Could not save') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2 ${missing.length ? 'border-signal-limited/30 bg-signal-limited/10' : 'border-signal-available/30 bg-signal-available/10'}`}>
        {missing.length ? <CircleAlert className="h-4 w-4 mt-0.5 text-signal-limited" /> : <CheckCircle2 className="h-4 w-4 mt-0.5 text-signal-available" />}
        <span className="text-ink-600 dark:text-white/80">
          {missing.length
            ? `Agreements cannot be emailed until these are filled: ${missing.join(', ')}.`
            : 'Company profile is complete. These details are printed on every new agreement.'}
        </span>
      </div>
      {!canEdit && <p className="text-xs text-ink-400">Only an admin can edit the company profile.</p>}

      <div className="grid sm:grid-cols-2 gap-3">
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint} className={f.wide ? 'sm:col-span-2' : ''}>
            {f.wide ? (
              <textarea rows={2} className={inputCls} disabled={!canEdit} value={form[f.key]} maxLength={500} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            ) : (
              <input className={inputCls} disabled={!canEdit} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
            )}
          </Field>
        ))}
      </div>

      {canEdit && (
        <div className="flex items-center gap-3">
          <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save company profile'}</button>
          {msg && <span className={`text-sm ${msg.ok ? 'text-signal-available' : 'text-brand-600'}`}>{msg.text}</span>}
        </div>
      )}
      <p className="text-xs text-ink-400">
        Changing this only affects agreements created or sent afterwards; documents already sent are never altered.
      </p>
    </div>
  );
};

export default CompanyTab;
