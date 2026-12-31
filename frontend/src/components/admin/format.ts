const numbers = new Intl.NumberFormat('en');
const units = ['KB', 'MB', 'GB'];
const oneDay = 24 * 60 * 60 * 1000;

export function count(value: number): string {
  return numbers.format(value);
}

/** '1 KB', '4.1 MB' or '5 GB'. */
export function size(bytes: number): string {
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 999.5 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  // Something is never nothing.
  const shown = bytes > 0 ? Math.max(value, 1) : 0;
  return `${Number(shown.toFixed(digits))} ${units[unit]}`;
}

/** '31 Dec', or '31 Dec 2025' in another year. Days are UTC. */
export function dayText(day: string, today: string): string {
  return new Date(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  });
}

export function daysAgoText(day: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(day)) / oneDay);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return days < 30 ? `${days} days ago` : dayText(day, today);
}

/** The 30 days up to today, oldest first. */
export function lastDays(today: string): string[] {
  return Array.from({length: 30}, (_, index) =>
    new Date(Date.parse(today) - (29 - index) * oneDay)
      .toISOString()
      .slice(0, 10),
  );
}
