const minute = 60_000;

/** '5 min ago', 'Yesterday' or '18 Dec', in the reader's time zone. */
export function updatedText(time: string, now: Date): string {
  const date = new Date(time);
  const minutes = Math.floor((now.getTime() - date.getTime()) / minute);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const today = startOfDay(now, 0);
  if (date >= today) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  }
  if (date >= startOfDay(now, -1)) return 'Yesterday';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}

function startOfDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
