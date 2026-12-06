import { expect, test } from 'vitest';
import { identifiers, isNumberText, referenceIssues } from './references';
import { energyBalance, reservoir } from './fixtures';

test('identifiers', () => {
  expect(identifiers('sigma*(H/C)^4 + MAX(0, x_1) - 3e-2')).toEqual(['sigma', 'h', 'c', 'x_1']);
  expect(identifiers('a + .5*a')).toEqual(['a']);
  // Unicode letters are identifier characters, also before a digit.
  expect(identifiers('σ*(H/C)^4 + Σ - τ2*3 + wärme')).toEqual(['σ', 'h', 'c', 'τ2', 'wärme']);
});

test('fixture has no reference issues', () => {
  expect(referenceIssues(energyBalance())).toEqual([]);
  expect(referenceIssues(reservoir())).toEqual([]);
});

test('use without a link', () => {
  const m = energyBalance();
  m.links = m.links.filter((l) => l.id !== 'link-C-emitted');
  expect(referenceIssues(m)).toContainEqual({ kind: 'unlinked-reference', targetId: 'flow-emitted', fromId: 'param-C' });
});

test('link without a use', () => {
  const m = energyBalance({ emitted: 'sigma*H^4' });
  expect(referenceIssues(m)).toContainEqual({ kind: 'unused-link', targetId: 'flow-emitted', linkId: 'link-C-emitted' });
});

test('renamed parameter leaves the equation flagged, not rewritten', () => {
  const m = energyBalance();
  m.parameters.find((p) => p.name === 'sigma')!.name = 'stefan';
  expect(m.flows.find((f) => f.name === 'emitted')!.equation).toBe('sigma*(H/C)^4');
  expect(referenceIssues(m)).toContainEqual({ kind: 'unknown-name', targetId: 'flow-emitted', name: 'sigma' });
});

test('fixed parameter must be a number', () => {
  const m = energyBalance();
  m.parameters.find((p) => p.name === 'S')!.equation = 'abc';
  m.parameters.find((p) => p.name === 'C')!.equation = '';
  const issues = referenceIssues(m);
  expect(issues).toContainEqual({ kind: 'fixed-not-number', targetId: 'param-S' });
  expect(issues).toContainEqual({ kind: 'empty-equation', targetId: 'param-C' });
  expect(issues).not.toContainEqual({ kind: 'fixed-not-number', targetId: 'param-C' });
});

test('stock initial: unknown names only, no link needed', () => {
  expect(referenceIssues(energyBalance({ initial: 'C*T0' }))).toEqual([]);
  expect(referenceIssues(energyBalance({ initial: 'C*Tx' }))).toEqual([{ kind: 'unknown-name', targetId: 'stock-H', name: 'tx' }]);
});

test('empty equation gives only empty-equation', () => {
  const m = energyBalance({ emitted: '  ' });
  const issues = referenceIssues(m).filter((i) => i.targetId === 'flow-emitted');
  expect(issues).toEqual([{ kind: 'empty-equation', targetId: 'flow-emitted' }]);
});

test('hex is not a fixed number', () => {
  const m = energyBalance();
  m.parameters.find((p) => p.name === 'S')!.equation = '0x10';
  expect(referenceIssues(m)).toContainEqual({ kind: 'fixed-not-number', targetId: 'param-S' });
});

test('links into fixed parameters or stocks, or out of flows, are unused', () => {
  const m = energyBalance();
  m.links.push(
    { id: 'l1', fromId: 'param-sigma', toId: 'param-C', polarity: 'unset' },
    { id: 'l2', fromId: 'param-C', toId: 'stock-H', polarity: 'unset' },
    { id: 'l3', fromId: 'flow-absorbed', toId: 'flow-emitted', polarity: 'unset' },
  );
  const issues = referenceIssues(m);
  expect(issues).toContainEqual({ kind: 'unused-link', targetId: 'param-C', linkId: 'l1' });
  expect(issues).toContainEqual({ kind: 'unused-link', targetId: 'stock-H', linkId: 'l2' });
  expect(issues).toContainEqual({ kind: 'unused-link', targetId: 'flow-emitted', linkId: 'l3' });
});

test('a flow equation naming another flow: flow-reference, not unlinked-reference', () => {
  const m = energyBalance({ emitted: 'sigma*(H/C)^4 + absorbed' });
  const issues = referenceIssues(m).filter((i) => i.targetId === 'flow-emitted');
  expect(issues).toEqual([{ kind: 'flow-reference', targetId: 'flow-emitted', flowId: 'flow-absorbed' }]);
});

test('a link from a flow is still unused, beside the flow-reference', () => {
  const m = energyBalance({ emitted: 'sigma*(H/C)^4 + absorbed' });
  m.links.push({ id: 'l-flow', fromId: 'flow-absorbed', toId: 'flow-emitted', polarity: 'unset' });
  const issues = referenceIssues(m).filter((i) => i.targetId === 'flow-emitted');
  expect(issues).toEqual([
    { kind: 'flow-reference', targetId: 'flow-emitted', flowId: 'flow-absorbed' },
    { kind: 'unused-link', targetId: 'flow-emitted', linkId: 'l-flow' },
  ]);
});

test('a relationship parameter naming a flow: flow-reference', () => {
  const m = energyBalance();
  m.parameters.push({ id: 'p-rel', name: 'twice', units: '', kind: 'relationship', equation: '2*absorbed', position: { x: 0, y: 0 } });
  expect(referenceIssues(m)).toEqual([{ kind: 'flow-reference', targetId: 'p-rel', flowId: 'flow-absorbed' }]);
});

test('a stock start value naming a flow: flow-reference', () => {
  expect(referenceIssues(energyBalance({ initial: 'C*emitted' }))).toEqual([
    { kind: 'flow-reference', targetId: 'stock-H', flowId: 'flow-emitted' },
  ]);
});

test('a Greek name resolves', () => {
  const m = energyBalance({ emitted: 'σ*(H/C)^4', greenhouseEqn: 'f*Σ*(H/C)^4' });
  m.parameters.find((p) => p.name === 'sigma')!.name = 'σ';
  expect(referenceIssues(m)).toEqual([]);
});

test('isNumberText', () => {
  for (const t of ['0', '-1.5', '+.5', '5.', '1e3', '5.67e-8', ' 2 ']) expect(isNumberText(t)).toBe(true);
  for (const t of ['', 'abc', '0x10', '1e999', '2*3', '1,5', 'Infinity', 'NaN']) expect(isNumberText(t)).toBe(false);
});
