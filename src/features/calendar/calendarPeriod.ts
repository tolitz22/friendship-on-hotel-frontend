import { addDays, dayString, parseDay } from './calendarDate';

export type CalendarMode = 'day' | 'week' | 'month';
const monthStart = (day: string) => day.slice(0, 7) + '-01';
// The live room calendar uses Sunday-first weeks.
const weekStart = (day: string) => addDays(day, -parseDay(day).getUTCDay());

export const calendarPeriod = (anchor: string, mode: CalendarMode) => {
  const start = mode === 'day' ? anchor : mode === 'week' ? weekStart(anchor) : monthStart(anchor);
  const count =
    mode === 'day'
      ? 1
      : mode === 'week'
        ? 7
        : new Date(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 0)).getUTCDate();
  return { start, end: addDays(start, count), days: Array.from({ length: count }, (_, n) => addDays(start, n)) };
};
export const navigatePeriod = (day: string, mode: CalendarMode, delta: number) => {
  if (mode === 'day') return addDays(day, delta);
  if (mode === 'week') return addDays(day, delta * 7);
  const d = parseDay(monthStart(day));
  d.setUTCMonth(d.getUTCMonth() + delta);
  return dayString(d);
};
export const dayText = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', ...options }).format(parseDay(day));

export type CalendarPeriod = ReturnType<typeof calendarPeriod>;
