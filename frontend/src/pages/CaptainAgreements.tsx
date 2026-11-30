import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FilePlus2, Search } from 'lucide-react';
import { Dialog } from '../components/ui/dialog';
import AgreementEditor from '../components/agreements/AgreementEditor';
import TemplatesTab from '../components/agreements/TemplatesTab';
import CompanyTab from '../components/agreements/CompanyTab';
import { Field, StatusBadge, btnGhost, btnPrimary, fmtDate, inputCls, statusLabel } from '../components/agreements/AgreementUI';
import {
  agreementService,
  errMsg,
  type AgreementRow,
  type AgreementStatus,
  type CompanyProfile,
  type EligibleSpace,
  type Template,
  type Variable,
} from '../services/agreement.service';

type Tab = 'agreements' | 'templates' | 'company';

const STATUS_ORDER: AgreementStatus[] = ['draft', 'sent', 'accepted', 'declined', 'notice_given', 'terminated'];

const emptyCompany: CompanyProfile = {
  legalName: '', brandName: '', gstin: '', registeredAddress: '', email: '', phone: '', signatoryName: '', signatoryTitle: '', jurisdictionCity: '',
};

const CaptainAgreements: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [tab, setTab] = useState<Tab>('agreements');
  const [variables, setVariables] = useState<Variable[]>([]);
  const [company, setCompany] = useState<CompanyProfile>(emptyCompany);
  const [companyMissing, setCompanyMissing] = useState<string[]>([]);
  const [canEditCompany, setCanEditCompany] = useState(false);
  const [metaError, setMetaError] = useState('');

  const [rows, setRows] = useState<AgreementRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<string>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [newOpen, setNewOpen] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const m = await agreementService.meta();
      setVariables(m.variables);
      setCompany(m.company);
      setCompanyMissing(m.settingsMissing);
      setCanEditCompany(m.canEditSettings);
      setMetaError('');
    } catch (e: any) {
      setMetaError(e?.response?.status === 403 ? 'Only admins and hired captains can manage agreements.' : errMsg(e, 'Could not load agreement settings'));
    }
  }, []);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const r = await agreementService.list({ status, q: q || undefined, page });
      setRows(r.items);
      setCounts(r.counts);
      setPages(r.pages || 1);
      setListError('');
    } catch (e) {
      setListError(errMsg(e, 'Could not load agreements'));
    } finally {
      setLoading(false);
    }
  }, [status, q, page]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const t = setTimeout(loadList, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadList, q]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  if (metaError)
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <p className="text-sm text-brand-600">{metaError}</p>
          <Link to="/captain" className={btnGhost}>Back to captain dashboard</Link>
        </div>
      </div>
    );

  return (
    <div className="min-h-screen bg-paper dark:bg-ink text-ink dark:text-white p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-brand-600 uppercase">Captain</p>
            <h1 className="text-3xl font-extrabold">Agreements</h1>
            <p className="text-sm text-ink-600 dark:text-white/70 mt-1">Partner contracts, templates and company details.</p>
          </div>
          <div className="flex gap-2">
            <Link to="/captain" className={btnGhost}>Space reviews</Link>
            {!id && tab === 'agreements' && (
              <button className={btnPrimary} onClick={() => setNewOpen(true)}><FilePlus2 className="h-4 w-4" /> New agreement</button>
            )}
          </div>
        </header>

        {id ? (
          <AgreementEditor
            key={id}
            id={id}
            variables={variables}
            company={company}
            companyMissing={companyMissing}
            onBack={() => navigate('/captain/agreements')}
            onChanged={loadList}
            onOpenCompany={() => { navigate('/captain/agreements'); setTab('company'); }}
          />
        ) : (
          <>
            <nav className="flex gap-1 border-b border-line dark:border-line-dark">
              {(['agreements', 'templates', 'company'] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-sm font-semibold capitalize border-b-2 -mb-px transition-colors ${tab === t ? 'border-brand-600 text-brand-600' : 'border-transparent text-ink-600 dark:text-white/70 hover:text-ink dark:hover:text-white'}`}
                >
                  {t}
                  {t === 'company' && companyMissing.length > 0 && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-signal-limited" />}
                </button>
              ))}
            </nav>

            {tab === 'agreements' && (
              <section className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => { setStatus('all'); setPage(1); }} className={chip(status === 'all')}>All <b>{total}</b></button>
                  {STATUS_ORDER.map((s) => (
                    <button key={s} onClick={() => { setStatus(s); setPage(1); }} className={chip(status === s)}>
                      {statusLabel(s)} <b>{counts[s] ?? 0}</b>
                    </button>
                  ))}
                </div>
                <div className="relative max-w-sm">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input className={`${inputCls} pl-9`} placeholder="Search number, partner, space…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
                </div>

                {listError && <p className="text-sm text-brand-600">{listError}</p>}
                {loading ? (
                  <p className="text-sm text-ink-400 py-10 text-center">Loading…</p>
                ) : rows.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line dark:border-line-dark py-14 text-center">
                    <p className="font-bold">No agreements here yet</p>
                    <p className="text-sm text-ink-600 dark:text-white/70 mt-1">
                      Approving a space creates a draft automatically, or press “New agreement”.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800">
                    <table className="w-full text-sm">
                      <thead className="text-left text-xs uppercase tracking-wider text-ink-400">
                        <tr>
                          <th className="px-4 py-3">Agreement</th>
                          <th className="px-4 py-3">Space</th>
                          <th className="px-4 py-3">Partner</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Term</th>
                          <th className="px-4 py-3">Updated</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r._id} className="border-t border-line dark:border-line-dark hover:bg-ink/[0.03] dark:hover:bg-white/5 cursor-pointer" onClick={() => navigate(`/captain/agreements/${r._id}`)}>
                            <td className="px-4 py-3 font-semibold">{r.number}</td>
                            <td className="px-4 py-3">{r.spaceSnapshot?.title}<div className="text-xs text-ink-400">{r.spaceSnapshot?.parkingId}</div></td>
                            <td className="px-4 py-3">{r.seller?.aadhaarName || '—'}</td>
                            <td className="px-4 py-3">
                              <StatusBadge status={r.status} />
                              {r.status === 'sent' && <div className="text-xs text-ink-400 mt-1">{r.delivery?.viewedAt ? 'Opened' : 'Not opened yet'}</div>}
                              {r.status === 'notice_given' && <div className="text-xs text-ink-400 mt-1">Ends {fmtDate(r.notice?.effectiveAt)}</div>}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">{r.terms?.termMonths} mo · {r.terms?.noticePeriodDays}d notice</td>
                            <td className="px-4 py-3 whitespace-nowrap text-ink-600 dark:text-white/70">{fmtDate(r.updatedAt)}</td>
                            <td className="px-4 py-3 text-right text-brand-600 font-semibold">Open</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {pages > 1 && (
                  <div className="flex items-center justify-end gap-2 text-sm">
                    <button className={btnGhost} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                    <span className="text-ink-600 dark:text-white/70">Page {page} of {pages}</span>
                    <button className={btnGhost} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
                  </div>
                )}
              </section>
            )}

            {tab === 'templates' && <TemplatesTab variables={variables} />}
            {tab === 'company' && <CompanyTab company={company} missing={companyMissing} canEdit={canEditCompany} onSaved={loadMeta} />}
          </>
        )}
      </div>

      <NewAgreementDialog
        isOpen={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(agreementId) => { setNewOpen(false); loadList(); navigate(`/captain/agreements/${agreementId}`); }}
      />
    </div>
  );
};

const chip = (active: boolean) =>
  `px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${active ? 'bg-brand-600 border-brand-600 text-white' : 'border-line dark:border-line-dark text-ink-600 dark:text-white/80 hover:bg-ink/5 dark:hover:bg-white/10'} [&>b]:ml-1.5`;

const NewAgreementDialog: React.FC<{ isOpen: boolean; onClose: () => void; onCreated: (id: string) => void }> = ({ isOpen, onClose, onCreated }) => {
  const [spaces, setSpaces] = useState<EligibleSpace[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [q, setQ] = useState('');
  const [spaceId, setSpaceId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSpaceId('');
    setError('');
    agreementService.templates().then((t) => { setTemplates(t); setTemplateId((cur) => cur || t[0]?._id || ''); }).catch((e) => setError(errMsg(e)));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => agreementService.eligibleSpaces(q || undefined).then(setSpaces).catch((e) => setError(errMsg(e))), 250);
    return () => clearTimeout(t);
  }, [isOpen, q]);

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const a = await agreementService.create(spaceId, templateId);
      onCreated(a._id);
    } catch (e) {
      setError(errMsg(e, 'Could not create the agreement'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="New agreement" maxWidth="xl">
      <div className="space-y-4 text-sm">
        <Field label="Template">
          <select className={inputCls} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            {templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Parking space" hint="Pending requests and approved spaces that don't have an agreement yet.">
          <input className={inputCls} placeholder="Search by name or parking ID" value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
        <div className="max-h-64 overflow-y-auto rounded-lg border border-line dark:border-line-dark divide-y divide-line dark:divide-line-dark">
          {spaces.length === 0 && <p className="p-4 text-ink-400 text-center">No eligible spaces found.</p>}
          {spaces.map((s) => (
            <label key={s._id} className={`flex items-start gap-3 p-3 cursor-pointer ${spaceId === s._id ? 'bg-brand-500/10' : 'hover:bg-ink/5 dark:hover:bg-white/5'}`}>
              <input type="radio" name="space" className="mt-1" checked={spaceId === s._id} onChange={() => setSpaceId(s._id)} />
              <span>
                <b>{s.title}</b> <span className="text-xs text-ink-400">{s.parkingId}</span>{' '}
                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${s.status === 'pending' ? 'bg-signal-limited/15 text-signal-limited' : 'bg-signal-available/15 text-signal-available'}`}>
                  {s.status === 'pending' ? 'Pending request' : 'Approved'}
                </span>
                <span className="block text-xs text-ink-600 dark:text-white/70">
                  {s.owner?.name} · {s.owner?.email} · {s.address?.city}
                </span>
              </span>
            </label>
          ))}
        </div>
        {error && <p className="text-brand-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={!spaceId || !templateId || busy} onClick={create}>{busy ? 'Creating…' : 'Create draft'}</button>
        </div>
      </div>
    </Dialog>
  );
};

export default CaptainAgreements;
