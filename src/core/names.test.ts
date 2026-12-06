import { expect, test } from 'vitest';
import { normaliseName, nameIssues } from './names';
import { energyBalance, reservoir } from './fixtures';

test('normaliseName', () => {
  expect(normaliseName(' Heat content ')).toBe('heat_content');
  expect(normaliseName('ice-cover')).toBe('ice_cover');
  expect(normaliseName('2nd box')).toBe('_2nd_box');
  // Control characters are dropped as the export drops them, so 'ab' and 'a\u0001b' are one name.
  expect(normaliseName('a\u0001b')).toBe('ab');
  expect(normaliseName('\u0007')).toBe('');
});

test('duplicate after normalising is flagged', () => {
  const m = energyBalance();
  m.parameters[0].name = 'H'; // S renamed to collide with stock H
  expect(nameIssues(m)).toEqual([{ ids: [m.stocks[0].id, m.parameters[0].id].sort(), name: 'h', kind: 'duplicate' }]);
});

test('empty name is flagged', () => {
  const m = energyBalance();
  m.flows[0].name = '   ';
  expect(nameIssues(m)).toEqual([{ ids: [m.flows[0].id], name: '', kind: 'empty' }]);
});

test('fixtures have no name issues', () => {
  expect(nameIssues(energyBalance())).toEqual([]);
  expect(nameIssues(reservoir())).toEqual([]);
});
