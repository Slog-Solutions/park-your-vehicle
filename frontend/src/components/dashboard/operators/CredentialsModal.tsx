import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, Eye, EyeOff, MessageCircle } from 'lucide-react';
import { Modal, btnPrimary, btnSecondary } from './Modal';
import type { OperatorCredentials } from '../../../types/operator';

interface Props {
  open: boolean;
  onClose: () => void;
  credentials: OperatorCredentials | null;
  operatorName: string;
  isReset?: boolean;
}

function CopyRow({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(!secret);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked — user can still read it */ }
  };

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate px-3 py-2.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white text-base font-mono select-all">
          {show ? value : '•'.repeat(Math.min(value.length, 14))}
        </code>
        {secret && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="p-2.5 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
        <button type="button" onClick={copy} aria-label={`Copy ${label}`}
          className="p-2.5 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800">
          {copied ? <Check className="h-4 w-4 text-teal-600" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

// Shown once after creating an operator or resetting a password.
export function CredentialsModal({ open, onClose, credentials, operatorName, isReset }: Props) {
  const [copiedAll, setCopiedAll] = useState(false);
  if (!credentials) return null;

  const loginUrl = `${window.location.origin}/operator-login`;
  const message =
    `ParkYourVehicles operator login\n` +
    `Name: ${operatorName}\nLogin page: ${loginUrl}\n` +
    `Username: ${credentials.username}\nTemporary password: ${credentials.temporaryPassword}\n` +
    `You'll be asked to set a new password on first sign-in.`;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch { /* ignore */ }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={false}
      title={isReset ? 'Password reset' : 'Operator created'}
      subtitle={`Share these sign-in details with ${operatorName}.`}
      footer={<button className={btnPrimary} onClick={onClose}>I've saved these details</button>}
    >
      <div className="space-y-4">
        <div className="flex gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 text-sm">
          <AlertTriangle className="h-5 w-5 flex-shrink-0" />
          <span>This password is shown <b>only once</b> and can't be viewed again. You can always reset it later.</span>
        </div>
        <CopyRow label="Login page" value={loginUrl} />
        <CopyRow label="Username" value={credentials.username} />
        <CopyRow label="Temporary password" value={credentials.temporaryPassword} secret />
        <p className="text-xs text-gray-500 dark:text-gray-400">
          The operator will be asked to choose their own password when they first sign in.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button type="button" className={btnSecondary + ' flex-1'} onClick={copyAll}>
            {copiedAll ? <Check className="h-4 w-4 text-teal-600" /> : <Copy className="h-4 w-4" />}
            {copiedAll ? 'Copied' : 'Copy all details'}
          </button>
          <a
            className={btnSecondary + ' flex-1'}
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="h-4 w-4" /> Share on WhatsApp
          </a>
        </div>
      </div>
    </Modal>
  );
}
