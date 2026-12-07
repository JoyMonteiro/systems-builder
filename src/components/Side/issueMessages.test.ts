import { describe, expect, it } from 'vitest';
import { emptyModel, type SbModel } from '../../core/model';
import { hasEmptyEquation, issuesFor, weekOneNotes } from './issueMessages';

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
  it('an equation naming a flow', () => {
    const m = base();
    m.flows.push({ id: 'g', name: 'Ice Melt', units: 'W', equation: '1', from: { kind: 'cloud', position: pos }, to: { kind: 'stock', stockId: 'H' } });
    m.flows[0].equation = 'albedo + ice_melt';
    expect(issuesFor(m, 'f')).toEqual(['Ice Melt is a flow. Equations use stocks and parameters, not flows.']);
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

describe('weekOneNotes', () => {
  it('a missing link names where it would start', () => {
    const m = base();
    m.flows[0].equation = 'albedo * beta';
    expect(weekOneNotes(m).get('f')).toEqual([
      { text: 'This equation uses beta, but you drew no link from it.', addLinkFrom: 'b' },
    ]);
  });
  it('a relationship naming itself offers no link', () => {
    const m = base();
    m.parameters.push({ id: 'r', name: 'rho', units: '', kind: 'relationship', equation: 'rho + 1', position: pos });
    expect(weekOneNotes(m).get('r')).toEqual([{ text: 'This equation uses rho, but you drew no link from it.' }]);
  });
  it('other notes carry no link', () => {
    const m = base();
    m.flows[0].equation = 'albedo * gamma';
    expect(weekOneNotes(m).get('f')?.[0].addLinkFrom).toBeUndefined();
  });
});
