import {api} from './client';

const key = 'lilt:visit';
let countedDay: string | null = null;

/**
 * Counts this visit, and another on each new day that the tab is looked at.
 * Only this browser knows whether it was here before today.
 */
export function countVisits() {
  void count();
  document.addEventListener('visibilitychange', () => void count());
}

async function count() {
  const day = new Date().toISOString().slice(0, 10);
  if (document.visibilityState !== 'visible' || countedDay === day) return;
  countedDay = day;
  const first = isFirst(day);
  try {
    await api.post('/api/visit', {first});
  } catch {
    if (first) localStorage.removeItem(key);
  }
}

/** Never where nothing can be stored: each visit would count as a visitor. */
function isFirst(day: string) {
  try {
    if (localStorage.getItem(key) === day) return false;
    localStorage.setItem(key, day);
    return true;
  } catch {
    return false;
  }
}
