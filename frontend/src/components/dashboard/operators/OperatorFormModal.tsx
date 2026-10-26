import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { Loader2 } from 'lucide-react';
import { Modal, btnPrimary, btnSecondary, inputCls } from './Modal';
import { PermissionPicker } from './PermissionPicker';
import { apiErrorMessage, operatorService } from '../../../services/operator.service';
import { sameSet, timeAgo } from '../../../utils/operatorAccess';
import type {
  ActivityItem,
  Operator,
  OperatorCredentials,
  PermissionDef,
} from '../../../types/operator';

interface Props {
  open: boolean;
  onClose: () => void;
  catalog: PermissionDef[];
  operator: Operator | null; // null = create
  onSaved: (operator: Operator, credentials?: OperatorCredentials) => void;
}

const USERNAME_RE = /^[a-z0-9._-]{4,30}$/;
const suggestUsername = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 24);

const ACTION_LABEL: Record<string, string> = {
  operator_created: 'Account created',
  operator_updated: 'Details updated',
  operator_permissions_changed: 'Access changed',
  operator_activated: 'Activated',
  operator_deactivated: 'Deactivated',
  operator_password_reset: 'Password reset',
};

export function OperatorFormModal({ open, onClose, catalog, operator, onSaved }: Props) {
  const editing = !!operator;
  const defaults = useMemo(() => catalog.filter((p) => p.default).map((p) => p.key), [catalog]);

  const [tab, setTab] = useState<'details' | 'access' | 'activity'>('details');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [perms, setPerms] = useState<string[]>([]);
  const [customPw, setCustomPw] = useState(false);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [activity, setActivity] = useState<ActivityItem[] | null>(null);

  // Reset the form whenever it opens
  useEffect(() => {
    if (!open) return;
    setTab('details');
    setError('');
    setActivity(null);
    setSaving(false);
    setCustomPw(false);
    setPassword('');
    setUsernameTouched(false);
    setName(operator?.name || '');
    setUsername(operator?.username || '');
    setPhone(operator?.contactPhone || '');
    setEmail(operator?.contactEmail || '');
    setPerms(operator ? [...operator.permissions] : [...defaults]);
  }, [open, operator, defaults]);

  useEffect(() => {
    if (!open || !operator || tab !== 'activity' || activity) return;
    operatorService.activity(operator.id).then((r) => setActivity(r.items)).catch(() => setActivity([]));
  }, [open, operator, tab, activity]);

  const onNameChange = (v: string) => {
    setName(v);
    if (!editing && !usernameTouched) setUsername(suggestUsername(v));
  };

  const usernameOk = USERNAME_RE.test(username);
  const nameOk = name.trim().length >= 2;
  const pwOk = !customPw || (password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password));
  const phoneOk = !phone || /^\+?[0-9]{8,15}$/.test(phone.trim());
  const emailOk = !email || /^\S+@\S+\.\S+$/.test(email.trim());
  const detailsChanged =
    editing &&
    (name.trim() !== operator!.name ||
      (phone.trim() || '') !== (operator!.contactPhone || '') ||
      (email.trim() || '') !== (operator!.contactEmail || ''));
  const accessChanged = editing && !sameSet(perms, operator!.permissions);

  const run = async (fn: () => Promise<void>) => {
    setSaving(true);
    setError('');
    try { await fn(); } catch (e) { setError(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  const create = () =>
    run(async () => {
      const res = await operatorService.create({
        name: name.trim(),
        username,
        permissions: perms,
        ...(phone.trim() && { contactPhone: phone.trim() }),
        ...(email.trim() && { contactEmail: email.trim() }),
        ...(customPw && { password }),
      });
      onSaved(res.operator, res.credentials);
    });

  const saveDetails = () =>
    run(async () => {
      const op = await operatorService.update(operator!.id, {
        name: name.trim(),
        contactPhone: phone.trim() || null,
        contactEmail: email.trim() || null,
      });
      toast.success('Details saved');
      onSaved(op);
    });

  const saveAccess = () =>
    run(async () => {
      const res = await operatorService.setPermissions(operator!.id, perms);
      toast.success('Access updated — applies on their next action');
      onSaved({ ...operator!, permissions: res.permissions });
    });

  const footer = !editing ? (
    <>
      <button className={btnSecondary} onClick={onClose} disabled={saving}>Cancel</button>
      <button className={btnPrimary} onClick={create} disabled={saving || !nameOk || !usernameOk || !pwOk || !phoneOk || !emailOk}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create operator
      </button>
    </>
  ) : tab === 'details' ? (
    <>
      <button className={btnSecondary} onClick={onClose} disabled={saving}>Close</button>
      <button className={btnPrimary} onClick={saveDetails} disabled={saving || !detailsChanged || !nameOk || !phoneOk || !emailOk}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save details
      </button>
    </>
  ) : tab === 'access' ? (
    <>
      <button className={btnSecondary} onClick={onClose} disabled={saving}>Close</button>
      <button className={btnPrimary} onClick={saveAccess} disabled={saving || !accessChanged}>
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save access
      </button>
    </>
  ) : (
    <button className={btnSecondary} onClick={onClose}>Close</button>
  );

  const field = (label: string, node: React.ReactNode, hint?: string, err?: string) => (
    <div>
      <label className="block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">{label}</label>
      {node}
      {err ? <p className="text-xs text-red-600 mt-1">{err}</p> : hint && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{hint}</p>}
    </div>
  );

  const detailsForm = (
    <div className="space-y-4">
      {field('Full name',
        <input className={inputCls} value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="e.g. Ravi Kumar" autoFocus={!editing} maxLength={80} />,
        undefined, name && !nameOk ? 'Enter at least 2 characters' : undefined)}
      {field('Username',
        <input
          className={inputCls + (editing ? ' opacity-70 cursor-not-allowed' : '')}
          value={username}
          disabled={editing}
          onChange={(e) => { setUsernameTouched(true); setUsername(e.target.value.toLowerCase().replace(/\s/g, '')); }}
          placeholder="ravi.kumar"
          autoCapitalize="none"
          autoComplete="off"
          maxLength={30}
        />,
        editing ? "Usernames can't be changed." : 'This is what they sign in with. Letters, numbers, . _ - (4–30 characters).',
        !editing && username && !usernameOk ? 'Use 4–30 letters, numbers, dot, underscore or hyphen' : undefined)}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {field('Phone (optional)',
          <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91XXXXXXXXXX" inputMode="tel" />,
          'For your reference only', phone && !phoneOk ? 'Enter a valid phone number' : undefined)}
        {field('Email (optional)',
          <input className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" inputMode="email" />,
          'For your reference only', email && !emailOk ? 'Enter a valid email' : undefined)}
      </div>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? operator!.name : 'Add operator'}
      subtitle={editing ? `@${operator!.username}` : "Create a sign-in for someone who helps run your parking."}
      footer={footer}
    >
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 text-sm">{error}</div>}

      {editing && (
        <div className="flex gap-1 mb-4 p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
          {(['details', 'access', 'activity'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)}
              className={`flex-1 py-1.5 rounded-md text-sm font-semibold capitalize transition-colors ${
                tab === t ? 'bg-white dark:bg-gray-700 text-teal-700 dark:text-teal-300 shadow-sm' : 'text-gray-600 dark:text-gray-400'
              }`}>
              {t}{t === 'access' && accessChanged ? ' •' : ''}
            </button>
          ))}
        </div>
      )}

      {(!editing || tab === 'details') && detailsForm}

      {!editing && (
        <>
          <div className="mt-6">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-2">What can they do?</h3>
            <PermissionPicker catalog={catalog} value={perms} onChange={setPerms} />
          </div>
          <div className="mt-6 p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span>
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">Generate a secure password for me</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">Recommended. They'll be asked to change it on first sign-in.</span>
              </span>
              <input type="checkbox" className="h-5 w-5 accent-teal-600" checked={!customPw} onChange={(e) => setCustomPw(!e.target.checked)} />
            </label>
            {customPw && (
              <div className="mt-3">
                <input className={inputCls} type="text" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters, with a letter and a number" autoComplete="new-password" />
                {password && !pwOk && <p className="text-xs text-red-600 mt-1">Needs 8+ characters with a letter and a number</p>}
              </div>
            )}
          </div>
        </>
      )}

      {editing && tab === 'access' && <PermissionPicker catalog={catalog} value={perms} onChange={setPerms} />}

      {editing && tab === 'activity' && (
        <div>
          {!activity ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-teal-600" /></div>
          ) : activity.length === 0 ? (
            <p className="text-sm text-gray-500 py-6 text-center">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {activity.map((a) => (
                <li key={a._id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-gray-800 dark:text-gray-200">{ACTION_LABEL[a.action] || a.action.replace(/_/g, ' ')}</span>
                  <span className="text-xs text-gray-500">{timeAgo(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
