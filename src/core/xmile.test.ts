import { readFileSync } from 'node:fs';
import { XMLValidator } from 'fast-xml-parser';
import { expect, test } from 'vitest';
import { energyBalance, reservoir } from './fixtures';
import type { SbModel } from './model';
import { fromXmile, toXmile, type ImportResult } from './xmile';

function strip(r: SbModel | ImportResult) {
  const m = 'ok' in r ? (r.ok ? r.model : (() => { throw new Error(r.detail); })()) : r;
  const name = (id: string) => [...m.stocks, ...m.flows, ...m.parameters].find((n) => n.id === id)?.name ?? `?${id}`;
  const end = (e: SbModel['flows'][number]['from']) => (e.kind === 'stock' ? { kind: 'stock', stock: name(e.stockId) } : e);
  return {
    title: m.title,
    sim: m.sim,
    stocks: m.stocks.map((s) => ({ name: s.name, units: s.units, initial: s.initial, position: s.position })),
    flows: m.flows.map((f) => ({ name: f.name, units: f.units, equation: f.equation, from: end(f.from), to: end(f.to) })),
    parameters: m.parameters.map((p) => ({ name: p.name, units: p.units, kind: p.kind, equation: p.equation, position: p.position })),
    links: m.links.map((l) => ({ from: name(l.fromId), to: name(l.toId), polarity: l.polarity })),
  };
}

test('header and sim specs are standard', () => {
  const x = toXmile(energyBalance());
  expect(x).toContain('<vendor>systems-builder</vendor>');
  expect(x).toContain('<product version="0.1.0">systems-builder</product>');
  expect(x).toMatch(/<sim_specs[^>]*time_units="Year"/);
  expect(x).toContain('<unit name="Joule"><eqn>Watt*second</eqn><alias>J</alias></unit>');
  expect(x).toMatch(/<connector uid="\d+"[^>]*>\s*<from>h<\/from>\s*<to>emitted<\/to>/);
  expect(x.indexOf('<sim_specs')).toBeLessThan(x.indexOf('<model_units'));
  expect(x).toContain(
    '<xmile version="1.0" xmlns="http://docs.oasis-open.org/xmile/ns/XMILE/v1.0" xmlns:sb="https://github.com/JoyMonteiro/systems-builder">',
  );
});

test('a flow in the view has its valve x/y, midway between its ends', () => {
  // energyBalance: absorbed runs from a cloud at (150, 250) into H at (400, 250).
  expect(toXmile(energyBalance())).toContain('<flow name="absorbed" x="275" y="250"><pts>');
});

test('round trip keeps the model', () => {
  for (const m of [energyBalance(), reservoir()]) expect(strip(fromXmile(toXmile(m)))).toEqual(strip(m));
});

test('round trip keeps an empty fixed parameter, a relationship parameter and odd names', () => {
  const m = reservoir();
  m.title = 'A & B <test> "q"';
  m.parameters.push({ id: 'p-new', name: 'New rate', units: '', kind: 'fixed', equation: '', position: { x: 1, y: 2 } });
  m.parameters.push({ id: 'p-rel', name: 'level', units: 'm^3', kind: 'relationship', equation: 'reservoir*2', position: { x: 3, y: 4 } });
  m.parameters.push({ id: 'p-rel2', name: 'const_rel', units: '', kind: 'relationship', equation: '3', position: { x: 5, y: 6 } });
  m.links.push({ id: 'l1', fromId: 'stock-reservoir', toId: 'p-rel', polarity: 'unset' });
  m.links.push({ id: 'l2', fromId: 'p-new', toId: 'p-rel2', polarity: 'unset' });
  const r = fromXmile(toXmile(m));
  expect(strip(r)).toEqual(strip(m));
});

test('imported models get new ids and a fresh updatedAt', () => {
  const m = energyBalance();
  const r = fromXmile(toXmile(m));
  if (!r.ok) throw new Error(r.detail);
  expect(r.model.id).not.toBe(m.id);
  expect(r.model.stocks[0].id).not.toBe(m.stocks[0].id);
  expect(r.model.updatedAt).not.toBe(m.updatedAt);
});

test("the game's files are refused", () => {
  const game = readFileSync('src/core/__fixtures__/energy_balance.game.xmile', 'utf8');
  expect(fromXmile(game)).toMatchObject({ ok: false, reason: 'not-ours' });
});

test('malformed XML is refused', () => {
  expect(fromXmile('<xmile><header>')).toMatchObject({ ok: false, reason: 'not-xml' });
  expect(fromXmile('')).toMatchObject({ ok: false });
});

test('structurally unusable files are invalid', () => {
  expect(fromXmile('<xmile><header><vendor>systems-builder</vendor></header></xmile>')).toMatchObject({ ok: false, reason: 'invalid' });
  const x = toXmile(reservoir()).replace(/<inflow>river<\/inflow>/, '<inflow>ghost</inflow>');
  expect(fromXmile(x)).toMatchObject({ ok: false, reason: 'invalid' });
});

test('control characters XML forbids are dropped, so the file stays valid and round-trips', () => {
  const m = energyBalance();
  m.title = 'Energy\u0007 balance';
  m.stocks[0].name = 'H\u0001'; // links and flows refer to H by name
  m.flows[0].units = 'W/m^2\u000B';
  m.parameters[0].equation = '1361\u001F';
  m.flows[1].equation = 'sigma*(H/C)^4\u0000';
  const xml = toXmile(m);
  const illegal = [...xml].filter((c) => c < ' ' && c !== '\t' && c !== '\n' && c !== '\r');
  expect(illegal).toEqual([]);
  expect(XMLValidator.validate(xml)).toBe(true);
  const back = fromXmile(xml);
  expect(strip(back)).toEqual(strip(energyBalance()));
});

test('tab and newline, which XML allows, are kept', () => {
  const m = energyBalance();
  m.flows[0].equation = 'S/4\t*\n(1-albedo)';
  const res = fromXmile(toXmile(m));
  expect(res.ok && res.model.flows[0].equation).toBe('S/4\t*\n(1-albedo)');
});

test('a file with no title, or an empty one, imports as "Untitled model"', () => {
  const m = energyBalance();
  for (const title of ['', '   ']) {
    m.title = title;
    const res = fromXmile(toXmile(m));
    expect(res.ok && res.model.title).toBe('Untitled model');
  }
  const noName = toXmile(energyBalance()).replace(/<name>[^<]*<\/name>/, '');
  const res = fromXmile(noName);
  expect(res.ok && res.model.title).toBe('Untitled model');
});

test("a parameter's kind survives the round trip, whatever its equation", () => {
  const m = energyBalance();
  m.links = [];
  m.parameters.push({ id: 'p-abc', name: 'typo', units: '', kind: 'fixed', equation: 'abc', position: { x: 1, y: 2 } });
  m.parameters.push({ id: 'p-const', name: 'six', units: '', kind: 'relationship', equation: '2*3', position: { x: 3, y: 4 } });
  m.parameters.push({ id: 'p-num', name: 'two', units: '', kind: 'relationship', equation: '2', position: { x: 5, y: 6 } });
  const xml = toXmile(m);
  expect(xml).toContain('xmlns:sb="https://github.com/JoyMonteiro/systems-builder"');
  expect(xml).toMatch(/<aux name="typo">[^]*?<sb:kind>fixed<\/sb:kind>[^]*?<\/aux>/);
  const r = fromXmile(xml);
  if (!r.ok) throw new Error(r.detail);
  const byName = (n: string) => r.model.parameters.find((p) => p.name === n)!;
  expect(byName('typo')).toMatchObject({ kind: 'fixed', equation: 'abc' });
  expect(byName('six')).toMatchObject({ kind: 'relationship', equation: '2*3' });
  expect(byName('two')).toMatchObject({ kind: 'relationship', equation: '2' });
});

test('a file without sb:kind imports by the old rule (linked or not a number: relationship)', () => {
  const m = energyBalance();
  m.parameters.push({ id: 'p-abc', name: 'typo', units: '', kind: 'fixed', equation: 'abc', position: { x: 1, y: 2 } });
  m.parameters.push({ id: 'p-linked', name: 'twice', units: '', kind: 'relationship', equation: '2', position: { x: 3, y: 4 } });
  m.links.push({ id: 'l-new', fromId: 'param-S', toId: 'p-linked', polarity: 'unset' });
  const old = toXmile(m).replace(/<sb:kind>[a-z]+<\/sb:kind>/g, '');
  expect(old).not.toContain('sb:kind');
  const r = fromXmile(old);
  if (!r.ok) throw new Error(r.detail);
  const kinds = Object.fromEntries(r.model.parameters.map((p) => [p.name, p.kind]));
  expect(kinds).toMatchObject({ S: 'fixed', albedo: 'fixed', typo: 'relationship', twice: 'relationship' });
});

test('name attributes hold normaliseName(name); the name as written comes back from <sb:name>', () => {
  const m = reservoir();
  ['ice-cover', '2nd box', 'σ', 'Heat content'].forEach((name, i) => (m.parameters[i].name = name));
  m.flows[0].name = 'R&D';
  m.stocks[1].name = 'groundwater'; // already normalised: no <sb:name>
  const xml = toXmile(m);
  expect(xml).toContain('<aux name="ice_cover"><sb:name>ice-cover</sb:name>');
  expect(xml).toContain('<aux name="_2nd_box"><sb:name>2nd box</sb:name>');
  expect(xml).toContain('<aux name="σ"><eqn>');
  expect(xml).toContain('<aux name="heat_content"><sb:name>Heat content</sb:name>');
  expect(xml).toContain('<flow name="r_d"><sb:name>R&amp;D</sb:name>');
  expect(xml).toContain('<inflow>r_d</inflow>');
  expect(xml).toContain('<stock name="groundwater"><eqn>');
  expect(xml).toMatch(/<aux name="_2nd_box" x=/);
  expect(xml).not.toMatch(/<(stock|flow|aux) name="[^"]*[- A-Z&][^"]*"/);
  expect(strip(fromXmile(xml))).toEqual(strip(m));
});

test('a file with the names as written in name="…" and no <sb:name> (older files) imports them as written', () => {
  // Move each <sb:name> into the variable's name attribute (the view keeps the normalised names).
  const old = toXmile(energyBalance()).replace(/name="[^"]*"><sb:name>([^<]*)<\/sb:name>/g, 'name="$1">');
  expect(old).not.toContain('sb:name');
  expect(strip(fromXmile(old))).toEqual(strip(energyBalance()));
});

test('an <sb:name> that does not match the name attribute is ignored', () => {
  const xml = toXmile(energyBalance()).replace('<sb:name>H</sb:name>', '<sb:name>Heat</sb:name>');
  const r = fromXmile(xml);
  expect(r.ok && r.model.stocks[0].name).toBe('h');
});
