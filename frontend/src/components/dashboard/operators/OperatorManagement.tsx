import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  KeyRound, Loader2, MoreVertical, Pencil, Plus, RefreshCw, Search, ShieldCheck, Trash2, UserPlus, Users,
} from 'lucide-react';
import { apiErrorMessage, operatorService } from '../../../services/operator.service';
import { timeAgo } from '../../../utils/operatorAccess';
import type { Operator, OperatorCredentials, OperatorList, PermissionDef } from '../../../types/operator';
import { Modal, btnDanger, btnPrimary, btnSecondary, inputCls } from './Modal';
import { OperatorFormModal } from './OperatorFormModal';
import { CredentialsModal } from './CredentialsModal';

type Filter = 'all' | 'active' | 'inactive';
type Confirm = { kind: 'deactivate' | 'delete' | 'reset'; op: Operator } | null;

const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

function StatusSwitch({ on, busy, onChange, label }: { on: boolean; busy: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${on ? 'bg-teal-600' : 'bg-gray-300 dark:bg-gray-600'}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

export default function OperatorManagement() {
  const [catalog, setCatalog] = useState<PermissionDef[]>([]);
  const [data, setData] = useState<OperatorList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Operator | null>(null);
  const [creds, setCreds] = useState<{ c: OperatorCredentials; name: string; reset: boolean } | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [reason, setReason] = useState('');

  const labelOf = useMemo(() => Object.fromEntries(catalog.map((p) => [p.key, p.label])), [catalog]);

  useEffect(() => { operatorService.permissions().then(setCatalog).catch(() => setError('Could not load permissions')); }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { setPage(1); }, [filter, debounced]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await operatorService.list({ status: filter, search: debounced || undefined, page, limit: 12 }));
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not load operators'));
    } finally {
      setLoading(false);
    }
  }, [filter, debounced, page]);

  useEffect(() => { load(); }, [load]);

  // Close the row menu when clicking elsewhere
  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuId]);

  const total = (data?.summary.active ?? 0) + (data?.summary.inactive ?? 0);

  const toggleStatus = async (op: Operator) => {
    if (op.isActive) { setReason(''); setConfirm({ kind: 'deactivate', op }); return; }
    setBusyId(op.id);
    try {
      await operatorService.setStatus(op.id, true);
      toast.success(`${op.name} activated`);
      await load();
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setBusyId(null); }
  };

  const doConfirm = async () => {
    if (!confirm) return;
    const { kind, op } = confirm;
    setBusyId(op.id);
    try {
      if (kind === 'deactivate') {
        await operatorService.setStatus(op.id, false, reason.trim() || undefined);
        toast.success(`${op.name} deactivated — signed out immediately`);
      } else if (kind === 'delete') {
        await operatorService.remove(op.id);
        toast.success('Operator deleted');
      } else {
        const r = await operatorService.resetPassword(op.id);
        setCreds({ c: { username: r.username, temporaryPassword: r.temporaryPassword }, name: op.name, reset: true });
      }
      setConfirm(null);
      await load();
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setBusyId(null); }
  };

  const onSaved = async (op: Operator, c?: OperatorCredentials) => {
    setFormOpen(false);
    setEditing(null);
    if (c) setCreds({ c, name: op.name, reset: false });
    await load();
  };

  const openCreate = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (op: Operator) => { setEditing(op); setFormOpen(true); setMenuId(null); };

  const filters: { id: Filter; label: string; n?: number }[] = [
    { id: 'all', label: 'All', n: total },
    { id: 'active', label: 'Active', n: data?.summary.active },
    { id: 'inactive', label: 'Inactive', n: data?.summary.inactive },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Users className="h-6 w-6 text-teal-600" /> Operators
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
            Give your staff their own sign-in and choose exactly what they can do.
          </p>
        </div>
        <button className={btnPrimary} onClick={openCreate} disabled={!catalog.length}>
          <Plus className="h-4 w-4" /> Add operator
        </button>
      </div>

      {/* Toolbar */}
      {(total > 0 || debounced || filter !== 'all') && (
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="flex p-1 rounded-lg bg-gray-100 dark:bg-gray-800 self-start">
            {filters.map((f) => (
              <button key={f.id} onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-md text-sm font-semibold transition-colors ${
                  filter === f.id ? 'bg-white dark:bg-gray-700 text-teal-700 dark:text-teal-300 shadow-sm' : 'text-gray-600 dark:text-gray-400'
                }`}>
                {f.label}{f.n !== undefined && <span className="ml-1.5 text-xs opacity-70">{f.n}</span>}
              </button>
            ))}
          </div>
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className={inputCls + ' pl-9'} placeholder="Search by name or username" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      )}

      {/* States */}
      {error && (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span className="text-sm">{error}</span>
          <button className={btnSecondary} onClick={load}><RefreshCw className="h-4 w-4" /> Retry</button>
        </div>
      )}

      {loading && !data && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-gray-100 dark:bg-gray-800 animate-pulse" />)}
        </div>
      )}

      {!error && data && data.items.length === 0 && (
        <div className="text-center py-14 px-4 rounded-2xl border-2 border-dashed border-gray-200 dark:border-gray-700">
          <div className="mx-auto h-14 w-14 rounded-full bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center mb-4">
            <UserPlus className="h-7 w-7 text-teal-600" />
          </div>
          {total === 0 && !debounced ? (
            <>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">No operators yet</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-5 max-w-sm mx-auto">
                Add someone who helps run your parking. They start with parking-only access, and you decide if they get more.
              </p>
              <button className={btnPrimary} onClick={openCreate}><Plus className="h-4 w-4" /> Add your first operator</button>
            </>
          ) : (
            <>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">No matches</h2>
              <p className="text-sm text-gray-500 mt-1">Try a different search or filter.</p>
            </>
          )}
        </div>
      )}

      {/* List */}
      {data && data.items.length > 0 && (
        <ul className={`space-y-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {data.items.map((op) => {
            const busy = busyId === op.id;
            const shown = op.permissions.slice(0, 3);
            const extra = op.permissions.length - shown.length;
            return (
              <li key={op.id} className={`rounded-xl border bg-white dark:bg-gray-900 p-4 ${op.isActive ? 'border-gray-200 dark:border-gray-800' : 'border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/50'}`}>
                <div className="flex items-start gap-3">
                  <div className={`h-11 w-11 flex-shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${op.isActive ? 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300' : 'bg-gray-200 dark:bg-gray-700 text-gray-500'}`}>
                    {initials(op.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <button onClick={() => openEdit(op)} className="font-semibold text-gray-900 dark:text-white hover:text-teal-700 dark:hover:text-teal-300 truncate max-w-full text-left">
                        {op.name}
                      </button>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${op.isActive ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
                        {op.isActive ? 'Active' : 'Inactive'}
                      </span>
                      {op.mustChangePassword && op.isActive && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                          Hasn't set own password
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400">@{op.username} · {op.lastLoginAt ? `Last active ${timeAgo(op.lastLoginAt)}` : 'Never signed in'}</p>

                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {shown.length === 0 && <span className="text-xs text-amber-600">No access</span>}
                      {shown.map((k) => (
                        <span key={k} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
                          <ShieldCheck className="h-3 w-3 text-teal-600" /> {labelOf[k] || k}
                        </span>
                      ))}
                      {extra > 0 && <span className="text-xs px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-500">+{extra} more</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {busy ? <Loader2 className="h-5 w-5 animate-spin text-teal-600" /> : (
                      <StatusSwitch on={op.isActive} busy={busy} onChange={() => toggleStatus(op)} label={op.isActive ? `Deactivate ${op.name}` : `Activate ${op.name}`} />
                    )}
                    <div className="relative">
                      <button
                        aria-label="More actions"
                        onClick={(e) => { e.stopPropagation(); setMenuId(menuId === op.id ? null : op.id); }}
                        className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                      >
                        <MoreVertical className="h-5 w-5" />
                      </button>
                      {menuId === op.id && (
                        <div className="absolute right-0 top-full mt-1 z-10 w-52 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg py-1" onClick={(e) => e.stopPropagation()}>
                          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800" onClick={() => openEdit(op)}>
                            <Pencil className="h-4 w-4" /> Edit details & access
                          </button>
                          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800" onClick={() => { setMenuId(null); setConfirm({ kind: 'reset', op }); }}>
                            <KeyRound className="h-4 w-4" /> Reset password
                          </button>
                          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => { setMenuId(null); setConfirm({ kind: 'delete', op }); }}>
                            <Trash2 className="h-4 w-4" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pagination */}
      {data && data.pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-5 text-sm">
          <button className={btnSecondary} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-gray-500">Page {page} of {data.pagination.pages}</span>
          <button className={btnSecondary} disabled={page >= data.pagination.pages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}

      {/* Create / edit */}
      <OperatorFormModal
        open={formOpen}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        catalog={catalog}
        operator={editing}
        onSaved={onSaved}
      />

      <CredentialsModal
        open={!!creds}
        onClose={() => setCreds(null)}
        credentials={creds?.c || null}
        operatorName={creds?.name || ''}
        isReset={creds?.reset}
      />

      {/* Confirmations */}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={
          confirm?.kind === 'deactivate' ? `Deactivate ${confirm.op.name}?`
          : confirm?.kind === 'delete' ? `Delete ${confirm?.op.name}?`
          : `Reset password for ${confirm?.op.name}?`
        }
        footer={
          <>
            <button className={btnSecondary} onClick={() => setConfirm(null)} disabled={!!busyId}>Cancel</button>
            {confirm?.kind === 'delete' ? (
              <button className={btnDanger} onClick={doConfirm} disabled={!!busyId}>
                {busyId && <Loader2 className="h-4 w-4 animate-spin" />} Delete operator
              </button>
            ) : (
              <button className={confirm?.kind === 'deactivate' ? btnDanger : btnPrimary} onClick={doConfirm} disabled={!!busyId}>
                {busyId && <Loader2 className="h-4 w-4 animate-spin" />}
                {confirm?.kind === 'deactivate' ? 'Deactivate' : 'Reset password'}
              </button>
            )}
          </>
        }
      >
        {confirm?.kind === 'deactivate' && (
          <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300">
            <p>They'll be signed out right away and can't sign in again until you reactivate them. Their history is kept.</p>
            <input className={inputCls} placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          </div>
        )}
        {confirm?.kind === 'reset' && (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            We'll generate a new temporary password and sign them out everywhere. You'll see it once so you can pass it on.
            You can't view their current password.
          </p>
        )}
        {confirm?.kind === 'delete' && (
          <div className="space-y-2 text-sm text-gray-600 dark:text-gray-300">
            <p>This removes their account for good and frees up the username. Past bookings and records are kept.</p>
            <p className="p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300">
              Just want to stop access for now? Deactivating is reversible.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
