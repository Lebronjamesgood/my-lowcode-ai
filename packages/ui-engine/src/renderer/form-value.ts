import type { ExpressionPrimitive } from '../core/expression.ts';

export type FormValue =
  | ExpressionPrimitive
  | { readonly [fieldName: string]: FormValue }
  | readonly FormValue[];

export function isFormRecord(value: FormValue | undefined): value is Readonly<Record<string, FormValue>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
