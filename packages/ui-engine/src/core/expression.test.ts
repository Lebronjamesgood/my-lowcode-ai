import assert from 'node:assert/strict';
import test from 'node:test';
import { compileExpression, ExpressionEvaluationError, ExpressionSyntaxError } from './expression.ts';

test('evaluates a typed visibility expression with short-circuit logic', () => {
  const expression = compileExpression('values.age >= 18 && values.country == "CA"');

  assert.equal(expression.evaluate({ values: { age: 30, country: 'CA' } }), true);
  assert.equal(expression.evaluate({ values: { age: 17, country: 'CA' } }), false);
});

test('rejects executable code, calls, and chained property access', () => {
  for (const source of [
    'globalThis.process.exit()',
    'values.age.toString() == "18"',
    'values.constructor == null',
    'values.age; true'
  ]) {
    assert.throws(() => compileExpression(source), ExpressionSyntaxError);
  }
});

test('rejects non-boolean visibility results and coercive comparisons', () => {
  assert.throws(
    () => compileExpression('values.age').evaluate({ values: { age: 18 } }),
    ExpressionEvaluationError
  );
  assert.throws(
    () => compileExpression('values.age > "18"').evaluate({ values: { age: 18 } }),
    ExpressionEvaluationError
  );
});

test('treats comparisons against an unset field as a non-match', () => {
  const expression = compileExpression('values.coverage >= 10000');

  assert.equal(expression.evaluate({ values: {} }), false);
  assert.equal(expression.evaluate({ values: { coverage: 10000 } }), true);
  assert.equal(compileExpression('values.name == null').evaluate({ values: {} }), true);
  assert.equal(compileExpression('values.name != null').evaluate({ values: {} }), false);
});

test('does not execute accessor-backed form values', () => {
  let accessed = false;
  const values = Object.defineProperty({}, 'eligible', {
    get() {
      accessed = true;
      return true;
    }
  });

  assert.throws(
    () => compileExpression('values.eligible == true').evaluate({ values }),
    ExpressionEvaluationError
  );
  assert.equal(accessed, false);
});
