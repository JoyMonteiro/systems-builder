import { describe, expect, test } from 'vitest';
import { energyBalance } from './fixtures';
import { type EngineIssue, isEmptyEquation, parseEngineIssue, studentMessage } from './issues';

// Raw check() output from the engine, verbatim (Task 10 report, plus empty_equation captured here).
const RAW = {
  cubed: {
    severity: 'warning',
    message:
      "    sigma*(H/C)^3\n    ~~~~~~~~~~~~~\nunits warning in model 'main' variable 'emitted': unit_mismatch -- the equation computes to units 'watt/k/m^2', but the variable's specified units are 'watt/m^2'",
    variable: 'emitted',
  },
  operands: {
    severity: 'warning',
    message:
      "    f + sigma*(H/C)^4\n    ~~~~~~~~~~~~~~~~~\nunits warning in model 'main' variable 'greenhouse_return': unit_mismatch -- expected left and right argument units to match, but 'dmnl' and 'watt/m^2' don't",
    variable: 'greenhouse_return',
  },
  initial: {
    severity: 'warning',
    message:
      "    C*200\n    ~~~~~\nunits warning in model 'main' variable 'h': unit_mismatch -- the equation computes to units 'watt*year/k/m^2', but the variable's specified units are 'watt*year/m^2'",
    variable: 'h',
  },
  stock: {
    severity: 'warning',
    message:
      "    W\n    \nunits warning in model 'main' variable 'emitted': unit_mismatch -- expected units 'watt' to match the units expected by the attached stock h (watt/m^2)",
    variable: 'emitted',
  },
  param: {
    severity: 'warning',
    message:
      "    sigma*(H/C)^3\n    ~~~~~~~~~~~~~\nunits warning in model 'main' variable 'flux': unit_mismatch -- the equation computes to units 'watt/k/m^2', but the variable's specified units are 'watt/m^2'",
    variable: 'flux',
  },
  empty: {
    severity: 'error',
    message: "    \n    \nerror in model 'main' variable 'emitted': empty_equation",
    variable: 'emitted',
  },
  eof: {
    severity: 'error',
    message: "    sigma*(\n           \nerror in model 'main' variable 'emitted': unrecognized_eof",
    variable: 'emitted',
  },
  summary: {
    severity: 'warning',
    message:
      "units inference warning in model 'main' involving emitted, sigma, h, t0: unit_mismatch -- the units of 'emitted', 'sigma', 'h', and 1 more are inconsistent with each other; check the equations and declared units of these variables",
  },
};

describe('parseEngineIssue', () => {
  test('equation computes to other units', () => {
    expect(parseEngineIssue(RAW.cubed)).toEqual({ kind: 'units-equation', name: 'emitted', cameTo: 'watt/k/m^2', raw: RAW.cubed.message });
    expect(parseEngineIssue(RAW.initial)).toMatchObject({ kind: 'units-equation', name: 'h', cameTo: 'watt*year/k/m^2' });
  });
  test('operands', () => {
    expect(parseEngineIssue(RAW.operands)).toEqual({ kind: 'units-operands', name: 'greenhouse_return', raw: RAW.operands.message });
  });
  test('stock mismatch', () => {
    expect(parseEngineIssue(RAW.stock)).toEqual({ kind: 'units-stock', name: 'emitted', raw: RAW.stock.message });
  });
  test('equation errors', () => {
    expect(parseEngineIssue(RAW.empty)).toEqual({ kind: 'equation', name: 'emitted', raw: RAW.empty.message });
    expect(parseEngineIssue(RAW.eof)).toMatchObject({ kind: 'equation', name: 'emitted' });
  });
  test('an empty equation is told apart from one that cannot be read', () => {
    expect(isEmptyEquation(parseEngineIssue(RAW.empty)!)).toBe(true);
    expect(isEmptyEquation(parseEngineIssue(RAW.eof)!)).toBe(false);
    expect(isEmptyEquation(parseEngineIssue(RAW.cubed)!)).toBe(false);
  });
  test('summary line is dropped', () => {
    expect(parseEngineIssue(RAW.summary)).toBeNull();
  });
  test('anything else is other', () => {
    expect(parseEngineIssue({ severity: 'warning', message: 'something new' })).toEqual({ kind: 'other', raw: 'something new' });
  });
});

describe('studentMessage', () => {
  const m = energyBalance();
  test('units-equation on a flow', () => {
    expect(studentMessage(parseEngineIssue(RAW.cubed)!, m)).toEqual({
      text: 'This flow must come out in W/m². It doesn\'t. Which term is off?',
      detail: 'It came to W/k/m².',
    });
  });
  test('units-equation on a stock start value', () => {
    expect(studentMessage(parseEngineIssue(RAW.initial)!, m)).toEqual({
      text: 'This must come out in W·Year/m². It doesn\'t. Which term is off?',
      detail: 'It came to W·year/k/m².',
    });
  });
  test('units-stock', () => {
    expect(studentMessage(parseEngineIssue(RAW.stock)!, m)).toEqual({
      text: 'This flow fills or drains H, so it must come out in W·Year/m² per Year. Check the units you gave it.',
    });
  });
  test('units-operands', () => {
    expect(studentMessage(parseEngineIssue(RAW.operands)!, m)).toEqual({
      text: 'Two things added or subtracted here have different units. Which ones?',
    });
  });
  test('units-equation on a parameter', () => {
    const withFlux = energyBalance();
    withFlux.parameters.push({ id: 'p-flux', name: 'flux', units: 'W/m^2', kind: 'relationship', equation: 'sigma*(H/C)^3', position: { x: 0, y: 0 } });
    expect(studentMessage(parseEngineIssue(RAW.param)!, withFlux)).toEqual({
      text: 'This must come out in W/m². It doesn\'t. Which term is off?',
      detail: 'It came to W/k/m².',
    });
  });
  test("what it came to is in the unit table's spelling: watt, second, joule (whole words, any case)", () => {
    const issue: EngineIssue = { kind: 'units-equation', name: 'emitted', cameTo: 'Watt*SECOND/joule/wattage/year', raw: '' };
    expect(studentMessage(issue, m).detail).toBe('It came to W·s/J/wattage/year.');
  });
  test('units-equation on an item with no units', () => {
    const noUnits = energyBalance();
    noUnits.flows[1].units = '';
    expect(studentMessage(parseEngineIssue(RAW.cubed)!, noUnits)).toEqual({
      text: 'This must have units. Give it some.',
      detail: 'It came to W/k/m².',
    });
  });
  test('units-stock when the stock has no units', () => {
    const noUnits = energyBalance();
    noUnits.stocks[0].units = ' ';
    expect(studentMessage(parseEngineIssue(RAW.stock)!, noUnits)).toEqual({
      text: 'This flow fills or drains H. Check the units you gave it.',
    });
  });
  test('an equation the engine cannot read: plain copy, never the engine text', () => {
    expect(studentMessage(parseEngineIssue(RAW.eof)!, m)).toEqual({
      text: "This equation can't be read. Check for a missing bracket or operator.",
    });
  });
  test('an empty equation', () => {
    expect(studentMessage(parseEngineIssue(RAW.empty)!, m)).toEqual({ text: 'No equation yet.' });
  });
  test('anything else: plain copy, never the engine text', () => {
    expect(studentMessage(parseEngineIssue({ severity: 'warning', message: 'something new' })!, m)).toEqual({
      text: "The engine couldn't check this. Check the equation and units.",
    });
    const odd = { severity: 'warning', message: "units warning in model 'main' variable 'emitted': something new", variable: 'emitted' };
    expect(studentMessage(parseEngineIssue(odd)!, m)).toEqual({
      text: "The engine couldn't check this. Check the equation and units.",
    });
  });
});
