// Autosave for long forms so progress survives closing the tab/app.
// Drafts live in localStorage per user and expire after 14 days.
const TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface Draft<T> {
  data: T;
  savedAt: number;
}

export const draftKey = (name: string, user: any): string =>
  `draft:${name}:${user?.id || user?._id || 'anon'}`;

export function loadDraft<T = any>(key: string): Draft<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft<T>;
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ data, savedAt: Date.now() }));
  } catch { /* storage full or blocked — autosave is best-effort */ }
}

export function clearDraft(key: string): void {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
