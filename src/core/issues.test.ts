import { describe, expect, test } from 'vitest';
import { energyBalance } from './fixtures';
import type { SbModel } from './model';
import { isEmptyEquation, parseEngineIssue, studentMessage } from './issues';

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
      detail: 'It came to W/K/m².',
    });
  });
  test('units-equation on a stock start value', () => {
    expect(studentMessage(parseEngineIssue(RAW.initial)!, m)).toEqual({
      text: 'This must come out in W·Year/m². It doesn\'t. Which term is off?',
      detail: 'It came to W·Year/K/m².',
    });
  });
  test('units-stock', () => {
    expect(studentMessage(parseEngineIssue(RAW.stock)!, m)).toEqual({
      text: 'This flow fills or drains H, so it must come out in W·Year/m² per Year. Change the units you gave it, or the model\'s time units.',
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
      detail: 'It came to W/K/m².',
    });
  });
  describe('what it came to, in the spelling the student used', () => {
    const cameTo = (model: SbModel, units: string) =>
      studentMessage({ kind: 'units-equation', name: 'emitted', cameTo: units, raw: '' }, model).detail;
    test('a word written in any units field (or the time units), any case, whole words', () => {
      // C is in W*Year/(m^2*K): k → K; the time unit is Year: year → Year.
      expect(cameTo(m, 'watt*year/k/m^2')).toBe('It came to W·Year/K/m².');
      const kg = energyBalance();
      kg.parameters[0].units = 'kg/Day';
      expect(cameTo(kg, 'kg*k/day/d')).toBe('It came to kg·K/Day/d.');
    });
    test("else the unit table's spelling: watt, second, joule", () => {
      expect(cameTo(m, 'Watt*SECOND/joule/wattage/year')).toBe('It came to W·s/J/wattage/Year.');
    });
    test("the student's spelling comes before the table's", () => {
      const watts = energyBalance();
      watts.parameters[0].units = 'Watt/m^2';
      watts.parameters[1].units = 'Second';
      expect(cameTo(watts, 'watt*second/joule')).toBe('It came to Watt·Second/J.');
    });
    test('the first spelling wins: time units, then stocks, flows and parameters in model order', () => {
      const mixed = energyBalance();
      mixed.sim.timeUnits = 'YEAR';
      expect(cameTo(mixed, 'year')).toBe('It came to YEAR.');
      mixed.sim.timeUnits = 'Day';
      mixed.parameters[0].units = 'm*K';
      mixed.parameters[3].units = 'k'; // C, after S
      expect(cameTo(mixed, 'k')).toBe('It came to K.');
    });
    test('a word no field uses stays as the engine wrote it', () => {
      expect(cameTo(m, 'dmnl/furlong^-1')).toBe('It came to dmnl/furlong⁻¹.');
      expect(cameTo(m, 'constructor*tostring')).toBe('It came to constructor·tostring.');
    });
  });
  test('units-equation on an item with no units', () => {
    const noUnits = energyBalance();
    noUnits.flows[1].units = '';
    expect(studentMessage(parseEngineIssue(RAW.cubed)!, noUnits)).toEqual({
      text: 'This must have units. Give it some.',
      detail: 'It came to W/K/m².',
    });
  });
  test('units-stock with blank time units never says "per ."', () => {
    const noTime = energyBalance();
    noTime.sim.timeUnits = ' ';
    expect(studentMessage(parseEngineIssue(RAW.stock)!, noTime)).toEqual({
      text: 'This flow fills or drains H. Check the units you gave it.',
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
