import { lazy, memo, Suspense } from 'react';
import type { ReactNode } from 'react';
import type { CompiledComponentNode } from '../core/ast-compiler.ts';
import { ExpressionEvaluationError, type ExpressionPrimitive } from '../core/expression.ts';
import type { FormValue } from './form-value.ts';

const Input = lazy(() => import('./components/Input'));
const LegacySelect = lazy(() => import('./components/Select'));
const TextInput = lazy(() => import('./components/Controls').then(module => ({ default: module.TextInput })));
const NumberInput = lazy(() => import('./components/Controls').then(module => ({ default: module.NumberInput })));
const CurrencyInput = lazy(() => import('./components/Controls').then(module => ({ default: module.CurrencyInput })));
const DateInput = lazy(() => import('./components/Controls').then(module => ({ default: module.DateInput })));
const SelectInput = lazy(() => import('./components/Controls').then(module => ({ default: module.SelectInput })));
const RadioGroup = lazy(() => import('./components/Controls').then(module => ({ default: module.RadioGroup })));
const Checkbox = lazy(() => import('./components/Controls').then(module => ({ default: module.Checkbox })));
const ConsentCheckbox = lazy(() => import('./components/Controls').then(module => ({ default: module.ConsentCheckbox })));
const AddressGroup = lazy(() => import('./components/Controls').then(module => ({ default: module.AddressGroup })));
const RepeatableGroup = lazy(() => import('./components/Controls').then(module => ({ default: module.RepeatableGroup })));

export interface SchemaRendererProps {
  node: CompiledComponentNode;
  values: Readonly<Record<string, FormValue>>;
  onValueChange: (fieldName: string, value: FormValue) => void;
  showValidationErrors?: boolean;
}

export const SchemaRenderer = memo(function SchemaRenderer({
  node,
  values,
  onValueChange,
  showValidationErrors = false
}: SchemaRendererProps) {
  if (node.visibleWhen && !node.visibleWhen.evaluate({ values })) {
    return null;
  }

  if (node.type === 'Section') {
    return null;
  }

  const validationErrors = showValidationErrors
    ? evaluateValidationRules(node, values)
    : [];
  const renderControl = (control: ReactNode) => (
    <div className="schema-component">
      {control}
      {validationErrors.length > 0 && (
        <ul className="schema-validation-errors" aria-live="polite">
          {validationErrors.map((message, index) => <li key={`${node.id}-validation-${index}`}>{message}</li>)}
        </ul>
      )}
    </div>
  );

  if (node.type === 'InsuranceInput') {
    const fieldName = node.props.fieldName ?? node.id;
    return renderControl(
      <Suspense fallback={<div className="schema-field__loading">Loading field…</div>}>
        <Input
          {...node.props}
          value={asExpressionPrimitive(values[fieldName])}
          onValueChange={value => onValueChange(fieldName, value)}
        />
      </Suspense>
    );
  }

  if (node.type === 'TextInput') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><TextInput {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'NumberInput') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><NumberInput {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'CurrencyInput') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><CurrencyInput {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'DateInput') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><DateInput {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'SelectInput') {
    const fieldName = node.props.fieldName;
    const selectedParentValue = node.props.dependsOnFieldName
      ? values[node.props.dependsOnFieldName]
      : undefined;
    const options = node.props.dependsOnFieldName
      ? node.props.optionsByParentValue?.[String(selectedParentValue ?? '')] ?? []
      : node.props.options;
    return renderControl(<Suspense fallback={<FieldLoading />}><SelectInput {...node.props} options={options} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'RadioGroup') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><RadioGroup {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'Checkbox') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><Checkbox {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'ConsentCheckbox') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><ConsentCheckbox {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'AddressGroup') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><AddressGroup {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }
  if (node.type === 'RepeatableGroup') {
    const fieldName = node.props.fieldName;
    return renderControl(<Suspense fallback={<FieldLoading />}><RepeatableGroup {...node.props} value={values[fieldName]} onValueChange={value => onValueChange(fieldName, value)} /></Suspense>);
  }

  return renderControl(
    <Suspense fallback={<FieldLoading />}>
      <LegacySelect
        id={node.id}
        options={node.props.options}
        value={asExpressionPrimitive(values[node.id])}
        onValueChange={value => onValueChange(node.id, value)}
      />
    </Suspense>
  );
});

function evaluateValidationRules(
  node: CompiledComponentNode,
  values: Readonly<Record<string, FormValue>>
): string[] {
  const errors: string[] = [];
  for (const rule of node.validationRules ?? []) {
    try {
      if (!rule.evaluate({ values })) errors.push(rule.message);
    } catch (error) {
      if (error instanceof ExpressionEvaluationError) {
        errors.push('A validation rule could not be evaluated; review its field references.');
        continue;
      }
      throw error;
    }
  }
  return errors;
}

function FieldLoading() {
  return <div className="schema-field__loading">Loading field…</div>;
}

function asExpressionPrimitive(value: FormValue | undefined): ExpressionPrimitive {
  if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return undefined;
}
