import { describe, expect, it } from 'vitest';
import { calendarPeriod, navigatePeriod } from './calendarPeriod';

describe('live calendar periods', () => {
  it('starts weeks on Sunday with an exclusive end across year boundaries', () => {
    expect(calendarPeriod('2027-01-01', 'week')).toEqual({
      start: '2026-12-27',
      end: '2027-01-03',
      days: ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'],
    });
    expect(navigatePeriod('2027-01-01', 'week', -1)).toBe('2026-12-25');
  });

  it('includes leap day and navigates from the first day of the destination month', () => {
    const february = calendarPeriod('2028-02-12', 'month');
    expect(february.start).toBe('2028-02-01');
    expect(february.end).toBe('2028-03-01');
    expect(february.days).toHaveLength(29);
    expect(february.days.at(-1)).toBe('2028-02-29');
    expect(navigatePeriod('2028-01-31', 'month', 1)).toBe(february.start);
    expect(calendarPeriod('2028-02-29', 'day').end).toBe('2028-03-01');
  });
});
