import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Eye, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Dialog } from '../ui/dialog';
import { agreementService, errMsg, type Clause, type Template, type Variable } from '../../services/agreement.service';
import ClauseEditor from './ClauseEditor';
import { DocumentView, Field, btnGhost, btnPrimary, inputCls } from './AgreementUI';

const blank = (): Omit<Template, '_id' | 'isSystem' | 'version'> => ({
  name: '',
  description: '',
  defaults: { termMonths: 12, noticePeriodDays: 30 },
  clauses: [{ heading: '', body: '' }],
});

const TemplatesTab: React.FC<{ variables: Variable[] }> = ({ variables }) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Template | null>(null);
  const [editing, setEditing] = useState<{ id?: string; data: ReturnType<typeof blank> } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTemplates(await agreementService.templates());
      setError('');
    } catch (e) {
      setError(errMsg(e, 'Could not load templates'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      if (editing.id) await agreementService.updateTemplate(editing.id, editing.data);
      else await agreementService.createTemplate(editing.data);
      setEditing(null);
      await load();
    } catch (e) {
      setError(errMsg(e, 'Could not save the template'));
    } finally {
      setBusy(false);
    }
  };

  if (editing) {
    const d = editing.data;
    const set = (patch: Partial<typeof d>) => setEditing({ ...editing, data: { ...d, ...patch } });
    return (
      <div className="space-y-5 max-w-4xl">
        <h3 className="text-lg font-extrabold text-ink dark:text-white">{editing.id ? 'Edit template' : 'New template'}</h3>
        {error && <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-700 dark:text-brand-300 text-sm px-4 py-2">{error}</div>}
        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Template name *" className="sm:col-span-3">
            <input className={inputCls} value={d.name} maxLength={150} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Description" className="sm:col-span-3">
            <input className={inputCls} value={d.description} maxLength={500} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <Field label="Default term (months)">
            <input type="number" min={1} max={120} className={inputCls} value={d.defaults.termMonths}
              onChange={(e) => set({ defaults: { ...d.defaults, termMonths: Number(e.target.value) } })} />
          </Field>
          <Field label="Default notice period (days)">
            <input type="number" min={0} max={365} className={inputCls} value={d.defaults.noticePeriodDays}
              onChange={(e) => set({ defaults: { ...d.defaults, noticePeriodDays: Number(e.target.value) } })} />
          </Field>
        </div>
        <ClauseEditor idPrefix="tpl" clauses={d.clauses} variables={variables} onChange={(clauses: Clause[]) => set({ clauses })} />
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={busy || !d.name.trim()} onClick={save}>{busy ? 'Saving…' : 'Save template'}</button>
          <button className={btnGhost} onClick={() => { setEditing(null); setError(''); }}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600 dark:text-white/70 max-w-2xl">
          Built-in templates are read-only — duplicate one to customise the wording. Use placeholders like{' '}
          <code className="text-xs">{'{{seller.aadhaarName}}'}</code> and they are filled in for every agreement.
        </p>
        <button className={btnPrimary} onClick={() => setEditing({ data: blank() })}><Plus className="h-4 w-4" /> New template</button>
      </div>
      {error && <div className="rounded-lg border border-brand-500/30 bg-brand-500/10 text-brand-700 dark:text-brand-300 text-sm px-4 py-2">{error}</div>}
      {loading ? (
        <p className="text-sm text-ink-400 py-8 text-center">Loading templates…</p>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {templates.map((t) => (
            <div key={t._id} className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-5 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-extrabold text-sm text-ink dark:text-white">{t.name}</h4>
                {t.isSystem && <Badge variant="outline"><Lock className="h-3 w-3 mr-1" />Built-in</Badge>}
              </div>
              <p className="text-xs text-ink-600 dark:text-white/70 mt-2 flex-1">{t.description || 'No description'}</p>
              <p className="text-xs text-ink-400 mt-3">
                {t.defaults.termMonths} months · {t.defaults.noticePeriodDays}-day notice · {t.clauses.length} clauses
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <button className={btnGhost} onClick={() => setPreview(t)}><Eye className="h-4 w-4" /> View</button>
                <button className={btnGhost} disabled={busy} onClick={() => run(() => agreementService.duplicateTemplate(t._id))}><Copy className="h-4 w-4" /> Duplicate</button>
                {!t.isSystem && (
                  <>
                    <button className={btnGhost} onClick={() => setEditing({ id: t._id, data: { name: t.name, description: t.description, defaults: t.defaults, clauses: t.clauses.map((c) => ({ ...c })) } })}>
                      <Pencil className="h-4 w-4" /> Edit
                    </button>
                    <button className={btnGhost} disabled={busy} onClick={() => window.confirm(`Delete "${t.name}"?`) && run(() => agreementService.deleteTemplate(t._id))}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog isOpen={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name} maxWidth="4xl">
        {preview && (
          <div className="max-h-[70vh] overflow-y-auto">
            <DocumentView title={preview.name} clauses={preview.clauses} meta="Placeholders are shown as written; they are filled in when an agreement is created." />
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default TemplatesTab;
