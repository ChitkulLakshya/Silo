const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

function daysAgo(timestamp: number, now: Date): number {
  // Rounding absorbs the 23- and 25-hour days around clock changes.
  return Math.round((startOfDay(now).getTime() - startOfDay(new Date(timestamp)).getTime()) / 86_400_000);
}

export function sectionTitle(timestamp: number, now = new Date()): string {
  const days = daysAgo(timestamp, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Last 7 days';
  return 'Older';
}

export function formatListTime(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp);
  if (daysAgo(timestamp, now) <= 0) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  const isThisYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: isThisYear ? undefined : 'numeric',
  });
}

/** Groups consecutive items that share a section, preserving order. */
export function groupByDay<T extends { date: number }>(items: T[], now = new Date()) {
  const sections: { title: string; data: T[] }[] = [];
  for (const item of items) {
    const title = sectionTitle(item.date, now);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(item);
    else sections.push({ title, data: [item] });
  }
  return sections;
}
