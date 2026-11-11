import { useEffect, useState } from 'react';
import parkingService from '../../services/parking.service';

export interface MySpace { _id: string; title: string; slotMode?: string }

/** The seller's spaces (works for operators too — the API answers for their seller). */
export function useMySpaces(storageKey: string) {
  const [spaces, setSpaces] = useState<MySpace[] | null>(null);
  const [spaceId, setSpaceIdState] = useState<string>(() => {
    try { return localStorage.getItem(storageKey) || ''; } catch { return ''; }
  });
  const [error, setError] = useState('');

  useEffect(() => {
    parkingService
      .getMySpaces()
      .then((list: any) => {
        const arr: MySpace[] = (list || []).map((s: any) => ({ _id: s._id, title: s.title, slotMode: s.slotMode }));
        setSpaces(arr);
        setSpaceIdState((cur) => (arr.some((s) => s._id === cur) ? cur : arr[0]?._id || ''));
      })
      .catch(() => { setError('Could not load your parking spaces'); setSpaces([]); });
  }, []);

  const setSpaceId = (id: string) => {
    setSpaceIdState(id);
    try { localStorage.setItem(storageKey, id); } catch { /* ignore */ }
  };

  return { spaces, spaceId, setSpaceId, space: spaces?.find((s) => s._id === spaceId), error };
}

export default function SpaceSelect({ spaces, value, onChange }: { spaces: MySpace[]; value: string; onChange: (id: string) => void }) {
  if (spaces.length <= 1) return null;
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Parking space"
      className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm font-semibold text-gray-900 dark:text-white max-w-xs"
    >
      {spaces.map((s) => <option key={s._id} value={s._id}>{s.title}</option>)}
    </select>
  );
}
