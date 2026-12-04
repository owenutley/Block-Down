import { expect, test } from 'vitest';
import { formatCountdown, msUntilNextDaily, parLine } from './format';

test('parLine explains the stars', () => {
  expect(parLine(7, 7)).toBe('Matched par. A perfect run.');
  expect(parLine(8, 7)).toBe('1 over par. Match par (7) for 3 stars.');
  expect(parLine(9, 7)).toBe('2 over par. Match par (7) for 3 stars.');
  expect(parLine(10, 7)).toBe('3 over par. Within 2 of par earns 2 stars.');
});

test('the next daily is at the next UTC midnight', () => {
  expect(msUntilNextDaily(Date.parse('2030-01-07T23:00:00Z'))).toBe(3_600_000);
  expect(msUntilNextDaily(Date.parse('2030-01-07T00:00:00Z'))).toBe(86_400_000);
  expect(msUntilNextDaily(Date.parse('2030-12-31T18:30:00Z'))).toBe(5.5 * 3_600_000);
});

test('formatCountdown shows hours, or minutes and seconds in the last hour', () => {
  expect(formatCountdown(5 * 3_600_000 + 7 * 60_000)).toBe('5h 07m');
  expect(formatCountdown(4 * 60_000 + 9_000)).toBe('4m 09s');
  expect(formatCountdown(-5)).toBe('0m 00s');
});
