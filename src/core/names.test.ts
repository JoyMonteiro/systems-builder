import { expect, test } from 'vitest';
import { normaliseName, nameIssues } from './names';
import { energyBalance, reservoir } from './fixtures';

test('normaliseName', () => {
  expect(normaliseName(' Heat content ')).toBe('heat_content');
  expect(normaliseName('ice-cover')).toBe('ice_cover');
  expect(normaliseName('2nd box')).toBe('_2nd_box');
  // Unicode letters and digits are kept, as the engine keeps them.
  expect(normaliseName('σ')).toBe('σ');
  expect(normaliseName('Σ')).toBe('σ');
  expect(normaliseName('Wärme 2')).toBe('wärme_2');
  expect(normaliseName('a+b')).toBe('a_b');
  // Sub- and superscript digits are not decimal digits; the engine's parser refuses them in equations.
  expect(normaliseName('CO₂')).toBe('co_');
  expect(normaliseName('x²')).toBe('x_');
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

test('two Greek names are two names', () => {
  const m = energyBalance();
  m.parameters[0].name = 'σ';
  m.parameters[1].name = 'τ';
  expect(nameIssues(m)).toEqual([]);
  m.parameters[1].name = 'Σ';
  expect(nameIssues(m)).toEqual([{ ids: [m.parameters[0].id, m.parameters[1].id].sort(), name: 'σ', kind: 'duplicate' }]);
});
