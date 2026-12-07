import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog } from '../ui/dialog';
import { agreementService, errMsg, type AgreementRow } from '../../services/agreement.service';
import { StatusBadge, btnGhost, btnPrimary, fmtDate } from '../agreements/AgreementUI';

/** Per-space agreement status for the owner. Review, signing and notice all happen on /agreements/:id. */
const AgreementDialog: React.FC<{ spaceId: string | null; spaceTitle?: string; onClose: () => void }> = ({ spaceId, spaceTitle, onClose }) => {
  const [a, setA] = useState<AgreementRow | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!spaceId) return;
    let live = true;
    setLoading(true);
    setA(null);
    setError('');
    agreementService
      .bySpace(spaceId)
      .then((x) => live && setA(x))
      .catch((e) => live && setError(errMsg(e, 'Could not load the agreement.')))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [spaceId]);

  return (
    <Dialog isOpen={Boolean(spaceId)} onClose={onClose} title={`Agreement - ${spaceTitle ?? ''}`} maxWidth="md">
      {loading ? (
        <p className="text-center text-slate-400 py-8 text-sm">Loading agreement...</p>
      ) : error ? (
        <p className="text-center text-rose-600 py-8 text-sm">{error}</p>
      ) : !a ? (
        <p className="text-center text-slate-400 py-8 text-sm">
          No agreement yet. Your captain will email you one to review and accept.
        </p>
      ) : (
        <div className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-bold">{a.title}</p>
              <p className="text-xs text-slate-500">{a.number}</p>
            </div>
            <StatusBadge status={a.status} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800"><b>Term</b><br />{a.terms?.termMonths} months</div>
            <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800"><b>Notice period</b><br />{a.terms?.noticePeriodDays} days</div>
          </div>

          {a.status === 'sent' && (
            <p className="p-3 rounded-xl bg-amber-100 text-amber-900">
              Action required: please review and accept this agreement to continue hosting.
            </p>
          )}
          {a.status === 'notice_given' && (
            <p className="p-3 rounded-xl bg-amber-100 text-amber-900">
              Notice given. Your space goes offline on {fmtDate(a.notice?.effectiveAt)}.
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button className={btnGhost} onClick={onClose}>Close</button>
            <Link to={`/agreements/${a._id}`} className={btnPrimary} onClick={onClose}>
              {a.status === 'sent' ? 'Review & accept' : 'Open agreement'}
            </Link>
          </div>
        </div>
      )}
    </Dialog>
  );
};

export default AgreementDialog;
