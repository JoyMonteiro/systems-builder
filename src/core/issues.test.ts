import { describe, expect, test } from 'vitest';
import { energyBalance } from './fixtures';
import { parseEngineIssue, studentMessage } from './issues';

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
      detail: 'It came to watt/k/m².',
    });
  });
  test('units-equation on a stock start value', () => {
    expect(studentMessage(parseEngineIssue(RAW.initial)!, m)).toEqual({
      text: 'This must come out in W·Year/m². It doesn\'t. Which term is off?',
      detail: 'It came to watt·year/k/m².',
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
});
