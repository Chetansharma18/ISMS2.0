import { dateProblem, displayToIso, isoToDisplay, maskTyped, toIsoDay } from './date-input.util';

describe('date-input rules', () => {
  it('reads the values a field is given: ISO day, ISO date-time, Date, nothing', () => {
    expect(toIsoDay('2026-12-30')).toBe('2026-12-30');
    expect(toIsoDay('2026-12-30T18:45:00Z')).toBe('2026-12-30');
    expect(toIsoDay(new Date(2026, 11, 5))).toBe('2026-12-05');
    expect(toIsoDay('')).toBe('');
    expect(toIsoDay(null)).toBe('');
    expect(toIsoDay('2026-02-31')).toBe('');
    expect(toIsoDay('30/12/2026')).toBe('');
  });

  it('shows dd/mm/yyyy and gives back yyyy-mm-dd', () => {
    expect(isoToDisplay('2026-12-30')).toBe('30/12/2026');
    expect(isoToDisplay('')).toBe('');
    expect(displayToIso('30/12/2026')).toBe('2026-12-30');
    expect(displayToIso('29/02/2028')).toBe('2028-02-29');
    expect(displayToIso('29/02/2027')).toBeNull();
    expect(displayToIso('31/04/2026')).toBeNull();
    expect(displayToIso('12/13/2026')).toBeNull();
    expect(displayToIso('30/12/26')).toBeNull();
  });

  it('puts the slashes in while typing and keeps digits only', () => {
    expect(maskTyped('3')).toBe('3');
    expect(maskTyped('301')).toBe('30/1');
    expect(maskTyped('3012')).toBe('30/12');
    expect(maskTyped('30122026')).toBe('30/12/2026');
    expect(maskTyped('30/12/2026')).toBe('30/12/2026');
    expect(maskTyped('30-12-2026x9')).toBe('30/12/2026');
    expect(maskTyped('2026-12-30')).toBe('30/12/2026');
  });

  it('explains a date that cannot be used, and accepts an empty field', () => {
    expect(dateProblem('')).toBeNull();
    expect(dateProblem('30/12/2026')).toBeNull();
    expect(dateProblem('30/12')).toBe('Enter the date as dd/mm/yyyy.');
    expect(dateProblem('31/02/2026')).toBe('Enter the date as dd/mm/yyyy.');
    expect(dateProblem('01/12/2026', '2026-12-05')).toBe('Choose a date on or after 05/12/2026.');
    expect(dateProblem('31/12/2026', null, '2026-12-30')).toBe('Choose a date on or before 30/12/2026.');
    expect(dateProblem('05/12/2026', '2026-12-05', '2026-12-05')).toBeNull();
  });
});
