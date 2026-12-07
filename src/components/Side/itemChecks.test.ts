import { describe, expect, test } from 'vitest';
import { energyBalance } from '../../core/fixtures';
import { type EngineIssue, parseEngineIssue } from '../../core/issues';
import type { SbModel } from '../../core/model';
import { type CheckResult, flaggedIds, itemChecks } from './itemChecks';

// Engine check() lines, as the engine writes them (see src/core/issues.test.ts and engine.test.ts).
function issue(variable: string, line: string, severity = 'error'): EngineIssue {
  const parsed = parseEngineIssue({ severity, message: `    x\n    ~\n${line}`, variable });
  if (parsed === null) throw new Error('summary line');
  return parsed;
}
const cubed = issue(
  'emitted',
  "units warning in model 'main' variable 'emitted': unit_mismatch -- the equation computes to units 'watt/k/m^2', but the variable's specified units are 'watt/m^2'",
  'warning',
);
const emptyEq = (name: string) => issue(name, `error in model 'main' variable '${name}': empty_equation`);
const unknownDep = (name: string, dep: string) =>
  issue(name, `error in model 'main' variable '${name}': unknown_dependency -- '${dep}' is not a variable of model 'main'`);
const badUnits = issue(
  'emitted',
  "units error in model 'main' variable 'emitted': unrecognized_token -- the equation contains unexpected input (in units 'W/m^^2')",
);
const duplicate =
  "error in model 'main': duplicate_variable -- variables 'c', 'c' in model 'main' all canonicalize to the same identifier 'c'";

const UNITS_TEXT = "This flow must come out in W/m². It doesn't. Which term is off?";
const checkedOf = (model: SbModel, issues: EngineIssue[]): CheckResult => ({ model, issues });
const notesOf = (m: SbModel, checked: CheckResult | null, id: string) => itemChecks(m, checked).get(id)?.notes ?? [];

describe('itemChecks', () => {
  test('a clean model has nothing to show, with or without a check', () => {
    const m = energyBalance();
    expect(itemChecks(m, null).size).toBe(0);
    expect(itemChecks(m, checkedOf(m, [])).size).toBe(0);
  });

  test('a unit issue: the required units as the note, what it came to as the detail', () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^3' });
    expect(notesOf(m, checkedOf(m, [cubed]), 'flow-emitted')).toEqual([{ text: UNITS_TEXT, detail: 'It came to W/K/m².' }]);
    expect(flaggedIds(itemChecks(m, checkedOf(m, [cubed])))).toEqual(new Set(['flow-emitted']));
  });

  test('an empty equation is "no equation yet", never a note or a mark', () => {
    const m = energyBalance({ emitted: '' });
    const checks = itemChecks(m, checkedOf(m, [emptyEq('emitted')]));
    expect(checks.get('flow-emitted')).toEqual({ notes: [], noEquation: true });
    expect(flaggedIds(checks).size).toBe(0);
  });

  test('a stock with no start value and a fixed parameter with no value are empty too', () => {
    const m = energyBalance({ initial: '' });
    m.parameters[0].equation = '';
    const checks = itemChecks(m, checkedOf(m, [emptyEq('h'), emptyEq('s')]));
    expect(checks.get('stock-H')).toEqual({ notes: [], noEquation: true });
    expect(checks.get('param-S')).toEqual({ notes: [], noEquation: true });
  });

  test('one note per item and issue kind', () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^3' });
    const notes = notesOf(m, checkedOf(m, [cubed, cubed, badUnits, badUnits]), 'flow-emitted');
    expect(notes.map((n) => n.text)).toEqual([UNITS_TEXT, "The engine couldn't check this. Check the equation and units."]);
  });

  test('name notes, then reference notes, then engine notes', () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^3' });
    m.links.push({ id: 'link-f-emitted', fromId: 'param-f', toId: 'flow-emitted', polarity: 'same' });
    expect(notesOf(m, checkedOf(m, [cubed]), 'flow-emitted').map((n) => n.text)).toEqual([
      "You drew a link from f, but the equation doesn't use it.",
      UNITS_TEXT,
    ]);
    // A name note comes first (the name was cleared after the check came back).
    const unnamed = energyBalance({ emitted: 'sigma*(H/C)^3' });
    unnamed.links.push({ id: 'link-f-emitted', fromId: 'param-f', toId: 'flow-emitted', polarity: 'same' });
    const checked = checkedOf(structuredClone(unnamed), [cubed]);
    unnamed.flows[1].name = '';
    expect(notesOf(unnamed, checked, 'flow-emitted').map((n) => n.text)).toEqual([
      'This needs a name.',
      "You drew a link from f, but the equation doesn't use it.",
      UNITS_TEXT,
    ]);
  });

  test("unknown_dependency is dropped where the reference check already says nothing has that name", () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^4*Q' });
    expect(notesOf(m, checkedOf(m, [unknownDep('emitted', 'q')]), 'flow-emitted').map((n) => n.text)).toEqual([
      'This equation uses q, but nothing in the model has that name.',
    ]);
    // Where the reference check is quiet, the engine's issue still shows.
    const quiet = energyBalance();
    expect(notesOf(quiet, checkedOf(quiet, [unknownDep('absorbed', 'q')]), 'flow-absorbed')).toHaveLength(1);
  });

  test('a fixed parameter that is not a number: only "a single number", whatever the engine says', () => {
    for (const [value, line] of [
      ['abc', "unknown_dependency -- 'abc' is not a variable of model 'main'"],
      ['2*', 'unrecognized_eof'],
    ]) {
      const m = energyBalance();
      m.parameters[1].equation = value;
      const engine = issue('albedo', `error in model 'main' variable 'albedo': ${line}`);
      expect(notesOf(m, checkedOf(m, [engine]), 'param-albedo')).toEqual([{ text: 'A fixed parameter is a single number.' }]);
    }
    const units = energyBalance();
    units.parameters[1].equation = '2*S';
    const engine = issue(
      'albedo',
      "units warning in model 'main' variable 'albedo': unit_mismatch -- the equation computes to units 'watt/m^2', but the variable's specified units are 'dmnl'",
      'warning',
    );
    expect(notesOf(units, checkedOf(units, [engine]), 'param-albedo')).toHaveLength(1);
  });

  test('blank time units: the attached-stock unit notes are held back (the run panel asks for a time unit)', () => {
    const m = energyBalance();
    m.sim.timeUnits = ' ';
    // What the engine says for every flow of the energy-balance model when the time unit is blank.
    const issues = ['absorbed', 'greenhouse_return', 'emitted'].map((name) =>
      issue(
        name,
        `units warning in model 'main' variable '${name}': unit_mismatch -- expected units 'watt/m^2' to match the units expected by the attached stock h (watt*year//m^2)`,
        'warning',
      ),
    );
    expect(issues.every((i) => i.kind === 'units-stock')).toBe(true);
    const checks = itemChecks(m, checkedOf(m, issues));
    expect(flaggedIds(checks).size).toBe(0);
    m.sim.timeUnits = 'Year'; // read against the model checked, as every engine note is
    expect(flaggedIds(itemChecks(m, checkedOf({ ...m, sim: { ...m.sim, timeUnits: '' } }, issues))).size).toBe(0);
    expect(flaggedIds(itemChecks(m, checkedOf(m, issues)))).toEqual(new Set(['flow-absorbed', 'flow-greenhouse_return', 'flow-emitted']));
  });

  test('an attached-stock unit note offers to show the time units; other notes do not', () => {
    const m = energyBalance();
    const stockNote = issue(
      'absorbed',
      "units warning in model 'main' variable 'absorbed': unit_mismatch -- expected units 'watt/m^2' to match the units expected by the attached stock h (watt*year//m^2)",
      'warning',
    );
    const [note] = notesOf(m, checkedOf(m, [stockNote]), 'flow-absorbed');
    expect(note.showTimeUnits).toBe(true);
    expect(note.text).toContain("Change the units you gave it, or the model's time units.");
    expect(notesOf(m, checkedOf(m, [cubed]), 'flow-emitted')[0].showTimeUnits).toBeUndefined();
  });

  test('two items sharing a name: no engine notes at all until the names differ', () => {
    const m = energyBalance({ emitted: 'sigma*(H/C)^3' });
    m.parameters[5].name = 'C';
    const checks = itemChecks(m, checkedOf(m, [cubed, unknownDep('h', 't0'), { kind: 'other', raw: duplicate }]));
    expect(checks.get('flow-emitted')?.notes.map((n) => n.text)).not.toContain(UNITS_TEXT);
    expect(checks.get('param-C')?.notes).toEqual([{ text: 'Another item already has this name.' }]);
    expect(checks.get('stock-H')?.notes).toEqual([{ text: 'This equation uses t0, but nothing in the model has that name.' }]);
  });

  test('issues with no item are dropped', () => {
    const m = energyBalance();
    const checks = itemChecks(m, checkedOf(m, [{ kind: 'other', raw: duplicate }, unknownDep('nothing', 'q')]));
    expect(checks.size).toBe(0);
  });

  test('issues are read against the checked model: a renamed item keeps them, a deleted one loses them', () => {
    const checked = energyBalance({ emitted: 'sigma*(H/C)^3' });
    const renamed = structuredClone(checked);
    renamed.flows[1].name = 'emitted heat';
    expect(notesOf(renamed, checkedOf(checked, [cubed]), 'flow-emitted')).toEqual([
      { text: UNITS_TEXT, detail: 'It came to W/K/m².' },
    ]);
    const deleted = structuredClone(checked);
    deleted.flows.splice(1, 1);
    expect(itemChecks(deleted, checkedOf(checked, [cubed])).get('flow-emitted')).toBeUndefined();
  });
});
