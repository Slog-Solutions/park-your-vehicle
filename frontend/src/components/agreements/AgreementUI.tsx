import React from 'react';
import { Badge } from '../ui/badge';
import type { AgreementStatus, Clause } from '../../services/agreement.service';

const STATUS: Record<AgreementStatus, { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'outline' }> = {
  draft: { label: 'Draft', variant: 'outline' },
  sent: { label: 'Awaiting acceptance', variant: 'warning' },
  accepted: { label: 'Accepted', variant: 'success' },
  declined: { label: 'Declined', variant: 'danger' },
  notice_given: { label: 'Notice period', variant: 'warning' },
  terminated: { label: 'Ended', variant: 'default' },
};

export const statusLabel = (s: AgreementStatus) => STATUS[s]?.label ?? s;

export const StatusBadge: React.FC<{ status: AgreementStatus }> = ({ status }) => (
  <Badge variant={STATUS[status]?.variant ?? 'default'}>{statusLabel(status)}</Badge>
);

export const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (d?: string) =>
  d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const inputCls =
  'w-full rounded-lg border border-line dark:border-line-dark bg-white dark:bg-ink-800 px-3 py-2 text-sm text-ink dark:text-white placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40';

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold px-4 py-2 text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-line dark:border-line-dark text-ink dark:text-white hover:bg-ink/5 dark:hover:bg-white/10 font-semibold px-4 py-2 text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; className?: string }> = ({ label, hint, children, className }) => (
  <label className={`block ${className ?? ''}`}>
    <span className="block text-xs font-semibold text-ink-600 dark:text-white/70 mb-1">{label}</span>
    {children}
    {hint && <span className="block text-[11px] text-ink-400 dark:text-white/50 mt-1">{hint}</span>}
  </label>
);

/** Renders already-resolved clauses as a readable legal document. */
export const DocumentView: React.FC<{ title: string; clauses: Clause[]; meta?: string }> = ({ title, clauses, meta }) => (
  <article className="rounded-2xl border border-line dark:border-line-dark bg-white dark:bg-ink-800 p-6 md:p-8 shadow-sm">
    <h2 className="text-xl font-extrabold text-ink dark:text-white">{title}</h2>
    {meta && <p className="text-xs text-ink-400 dark:text-white/50 mt-1 mb-6">{meta}</p>}
    <div className="space-y-5">
      {clauses.map((c, i) => (
        <section key={i}>
          <h3 className="font-bold text-sm text-ink dark:text-white">
            {i + 1}. {c.heading}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-ink-600 dark:text-white/75 whitespace-pre-wrap">{c.body}</p>
        </section>
      ))}
    </div>
  </article>
);
