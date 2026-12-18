export const MONTH_NAMES = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
] as const;

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getDayShort(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString('en-IN', { weekday: 'short' });
}

export function getMonthWorkingDays(year: number, monthIndex: number): string[] {
  const days: string[] = [];
  const d = new Date(year, monthIndex, 1);
  while (d.getMonth() === monthIndex) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) days.push(toIsoDate(d));
    d.setDate(d.getDate() + 1);
  }
  return days;
}

export function getMonthWeeks(year: number, monthIndex: number): Array<{ label: string; dates: string[] }> {
  const days = getMonthWorkingDays(year, monthIndex);
  const weeks: Array<{ label: string; dates: string[] }> = [];
  let current: string[] = [];
  let weekNum = 1;
  for (const iso of days) {
    const dow = new Date(`${iso}T00:00:00`).getDay();
    if (dow === 1 && current.length > 0) {
      weeks.push({ label: `Week ${weekNum++} (${current[0].slice(8)}–${current[current.length - 1].slice(8)})`, dates: current });
      current = [];
    }
    current.push(iso);
  }
  if (current.length > 0) {
    weeks.push({ label: `Week ${weekNum} (${current[0].slice(8)}–${current[current.length - 1].slice(8)})`, dates: current });
  }
  return weeks;
}

export function getDatesInRange(startIso: string, endIso: string): string[] {
  if (!startIso || !endIso) return [];
  const start = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
  const days: string[] = [];
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) days.push(toIsoDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}
