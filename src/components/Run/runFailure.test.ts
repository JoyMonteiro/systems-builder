import { expect, test, vi } from 'vitest';
import { RUN_FAILED, runFailure } from './runFailure';

test('a failed run: plain copy for the student, the engine text to the console', () => {
  const warn = vi.fn();
  const e = new Error('The model could not run: failed to compile fragments for variables: emitted');
  expect(runFailure(e, warn)).toBe("The model can't run yet. Fix the items marked in amber first.");
  expect(RUN_FAILED).toBe("The model can't run yet. Fix the items marked in amber first.");
  expect(warn).toHaveBeenCalledWith('The model could not run: failed to compile fragments for variables: emitted');
});

test('a failure that is not an Error is still logged and still gets the plain copy', () => {
  const warn = vi.fn();
  expect(runFailure('worker died', warn)).toBe(RUN_FAILED);
  expect(warn).toHaveBeenCalledWith('worker died');
});
