import React from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import type { PermissionDef } from '../../../types/operator';
import { PRESETS, sameSet } from '../../../utils/operatorAccess';

interface Props {
  catalog: PermissionDef[];
  value: string[];
  onChange: (next: string[]) => void;
}

// Quick presets on top, then plain-language toggles grouped by area.
export function PermissionPicker({ catalog, value, onChange }: Props) {
  const groups = catalog.reduce<Record<string, PermissionDef[]>>((acc, p) => {
    (acc[p.group] ||= []).push(p);
    return acc;
  }, {});

  const toggle = (key: string) =>
    onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-white mb-2">Quick setup</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PRESETS.map((p) => {
            const active = sameSet(value, p.permissions);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange([...p.permissions])}
                className={`text-left p-3 rounded-xl border transition-all ${
                  active
                    ? 'border-teal-600 bg-teal-50 dark:bg-teal-900/20 ring-1 ring-teal-600'
                    : 'border-gray-200 dark:border-gray-700 hover:border-teal-400'
                }`}
              >
                <span className="flex items-center justify-between text-sm font-semibold text-gray-900 dark:text-white">
                  {p.label}
                  {active && <Check className="h-4 w-4 text-teal-600" />}
                </span>
                <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5">{p.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        {Object.entries(groups).map(([group, items]) => (
          <div key={group} className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="px-3 py-2 bg-gray-50 dark:bg-gray-800 text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              {group}
            </div>
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {items.map((p) => {
                const on = value.includes(p.key);
                return (
                  <li key={p.key}>
                    <label className="flex items-start gap-3 px-3 py-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60">
                      <span className="relative mt-0.5 inline-flex h-5 w-9 flex-shrink-0 items-center">
                        <input
                          type="checkbox"
                          className="peer sr-only"
                          checked={on}
                          onChange={() => toggle(p.key)}
                        />
                        <span className="absolute inset-0 rounded-full bg-gray-300 dark:bg-gray-600 peer-checked:bg-teal-600 peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 transition-colors" />
                        <span className="absolute left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-medium text-gray-900 dark:text-white">
                          {p.label}
                          {p.sensitive && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-amber-700 bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400 rounded px-1.5 py-0.5">
                              <AlertTriangle className="h-3 w-3" /> Sensitive
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5">{p.description}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {value.length === 0 && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          With no access selected this operator can sign in but cannot do anything.
        </p>
      )}
    </div>
  );
}
