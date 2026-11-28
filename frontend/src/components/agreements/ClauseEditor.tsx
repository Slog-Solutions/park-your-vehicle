import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Clause, Variable } from '../../services/agreement.service';
import { btnGhost, inputCls } from './AgreementUI';

interface Props {
  clauses: Clause[];
  onChange: (next: Clause[]) => void;
  variables: Variable[];
  disabled?: boolean;
  idPrefix: string;
}

/** Editable list of clauses with a placeholder palette that inserts at the cursor. */
const ClauseEditor: React.FC<Props> = ({ clauses, onChange, variables, disabled, idPrefix }) => {
  const [focused, setFocused] = useState<number | null>(null);
  const [hint, setHint] = useState('');

  const unknown = useMemo(() => {
    const known = new Set(variables.map((v) => v.key));
    const bad = new Set<string>();
    clauses.forEach((c) => `${c.heading} ${c.body}`.replace(/\{\{\s*([a-zA-Z.]*)\s*\}\}/g, (_m, k) => (known.has(k) || bad.add(k), '')));
    return [...bad];
  }, [clauses, variables]);

  const groups = useMemo(() => {
    const m = new Map<string, Variable[]>();
    variables.forEach((v) => m.set(v.group, [...(m.get(v.group) ?? []), v]));
    return [...m.entries()];
  }, [variables]);

  const set = (i: number, patch: Partial<Clause>) => onChange(clauses.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const insert = (key: string) => {
    if (focused == null) {
      setHint('Click inside a clause first, then pick a placeholder.');
      return;
    }
    setHint('');
    const el = document.getElementById(`${idPrefix}-body-${focused}`) as HTMLTextAreaElement | null;
    const token = `{{${key}}}`;
    const body = clauses[focused].body;
    const s = el?.selectionStart ?? body.length;
    const e = el?.selectionEnd ?? s;
    set(focused, { body: body.slice(0, s) + token + body.slice(e) });
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= clauses.length) return;
    const next = [...clauses];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div>
      {!disabled && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-ink-600 dark:text-white/70 mb-2">
            Placeholders {focused == null ? '— click inside a clause, then pick one' : `— inserting into clause ${focused + 1}`}
          </p>
          <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
            {groups.map(([group, vars]) => (
              <div key={group} className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-ink-400 w-16 shrink-0">{group}</span>
                {vars.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    title={v.label}
                    onClick={() => insert(v.key)}
                    className="text-[11px] px-2 py-1 rounded-md border border-line dark:border-line-dark hover:bg-ink/5 dark:hover:bg-white/10 text-ink-600 dark:text-white/80"
                  >
                    {v.key.split('.')[1]}
                  </button>
                ))}
              </div>
            ))}
          </div>
          {hint && <p className="text-xs text-signal-limited mt-2">{hint}</p>}
          {unknown.length > 0 && <p className="text-xs text-brand-600 mt-2">Unknown placeholder: {unknown.map((k) => `{{${k}}}`).join(', ')}</p>}
        </div>
      )}

      <div className="space-y-3">
        {clauses.map((c, i) => (
          <div key={i} className="rounded-xl border border-line dark:border-line-dark p-3 space-y-2">
            <div className="flex gap-2 items-center">
              <span className="text-xs font-bold text-ink-400 w-5">{i + 1}.</span>
              <input className={inputCls} disabled={disabled} placeholder="Heading" value={c.heading} onChange={(e) => set(i, { heading: e.target.value })} />
              {!disabled && (
                <div className="flex gap-1">
                  <button type="button" className="p-1.5 rounded hover:bg-ink/5 dark:hover:bg-white/10" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" className="p-1.5 rounded hover:bg-ink/5 dark:hover:bg-white/10" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                  <button type="button" className="p-1.5 rounded hover:bg-brand-500/10 text-brand-600" onClick={() => onChange(clauses.filter((_, j) => j !== i))} aria-label="Remove clause"><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
            </div>
            <textarea
              id={`${idPrefix}-body-${i}`}
              rows={5}
              className={inputCls}
              disabled={disabled}
              placeholder="Clause text"
              value={c.body}
              onFocus={() => setFocused(i)}
              onChange={(e) => set(i, { body: e.target.value })}
            />
          </div>
        ))}
      </div>

      {!disabled && (
        <button type="button" className={`${btnGhost} mt-3`} onClick={() => onChange([...clauses, { heading: '', body: '' }])}>
          <Plus className="h-4 w-4" /> Add clause
        </button>
      )}
    </div>
  );
};

export default ClauseEditor;
