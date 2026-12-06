import { describe, expect, it } from 'vitest';
import { emptyModel, type SbModel } from '../../core/model';
import { hasEmptyEquation, issuesFor } from './issueMessages';

const pos = { x: 0, y: 0 };
function base(): SbModel {
  const m = emptyModel('t');
  m.stocks = [{ id: 'H', name: 'Heat Content', units: 'J', initial: '1', position: pos }];
  m.parameters = [
    { id: 'a', name: 'albedo', units: '', kind: 'fixed', equation: '0.3', position: pos },
    { id: 'b', name: 'beta', units: '', kind: 'fixed', equation: '2', position: pos },
  ];
  m.flows = [{ id: 'f', name: 'inflow', units: 'W', equation: 'albedo', from: { kind: 'cloud', position: pos }, to: { kind: 'stock', stockId: 'H' } }];
  m.links = [{ id: 'l1', fromId: 'a', toId: 'f', polarity: 'unset' }];
  return m;
}

describe('issuesFor', () => {
  it('is quiet on a clean item', () => {
    expect(issuesFor(base(), 'f')).toEqual([]);
  });
  it('duplicate name', () => {
    const m = base();
    m.parameters[1].name = 'Albedo';
    expect(issuesFor(m, 'b')).toEqual(['Another item already has this name.']);
  });
  it('empty name', () => {
    const m = base();
    m.parameters[1].name = ' ';
    expect(issuesFor(m, 'b')).toEqual(['This needs a name.']);
  });
  it('unknown name', () => {
    const m = base();
    m.flows[0].equation = 'albedo * gamma';
    expect(issuesFor(m, 'f')).toEqual(['This equation uses gamma, but nothing in the model has that name.']);
  });
  it('unlinked reference uses the name as written', () => {
    const m = base();
    m.flows[0].equation = 'albedo * beta';
    expect(issuesFor(m, 'f')).toEqual(['This equation uses beta, but you drew no link from it.']);
  });
  it('unused link uses the source name as written', () => {
    const m = base();
    m.links.push({ id: 'l2', fromId: 'H', toId: 'f', polarity: 'unset' });
    expect(issuesFor(m, 'f')).toEqual(["You drew a link from Heat Content, but the equation doesn't use it."]);
  });
  it('unused link into a fixed parameter', () => {
    const m = base();
    m.links.push({ id: 'l2', fromId: 'H', toId: 'b', polarity: 'unset' });
    expect(issuesFor(m, 'b')).toEqual(["You drew a link from Heat Content, but the equation doesn't use it."]);
  });
  it('fixed not a number', () => {
    const m = base();
    m.parameters[1].equation = 'two';
    expect(issuesFor(m, 'b')).toEqual(['A fixed parameter is a single number.']);
  });
  it('empty equation gives no message', () => {
    const m = base();
    m.flows[0].equation = '';
    m.links = [];
    expect(issuesFor(m, 'f')).toEqual([]);
    expect(hasEmptyEquation(m, 'f')).toBe(true);
  });
});
