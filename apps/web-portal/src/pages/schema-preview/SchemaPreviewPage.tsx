import { useEffect, useState } from 'react';
import { getCurrentSchema } from '../../api/devToolsApi';
import {
  compilePageDefinition,
  PageSchemaCompileError,
  type CompiledPage
} from '../../../../../packages/ui-engine/src/core/ast-compiler.ts';
import type { FormValue } from '../../../../../packages/ui-engine/src/renderer/form-value.ts';
import { SchemaFormRenderer } from '../../../../../packages/ui-engine/src/renderer/SchemaFormRenderer.tsx';
import './SchemaPreviewPage.css';

type FormValues = Record<string, FormValue>;

export function SchemaPreviewPage({ refreshKey }: { refreshKey?: number | null } = {}) {
  const [compiledPage, setCompiledPage] = useState<CompiledPage | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [manualRefreshCount, setManualRefreshCount] = useState(0);

  useEffect(() => {
    let isCurrentRequest = true;
    setCompiledPage(null);
    setValues({});
    setErrorMessage('');
    setIsLoading(true);

    async function loadSchema() {
      try {
        const response = await getCurrentSchema();
        const page = compilePageDefinition(response.schema);

        if (!page.ruleBindings) {
          throw new Error('The active schema has no Excel rule bindings. Upload a rule workbook, then reload this preview.');
        }
        if (page.sourceRuleVersion !== response.ruleVersion) {
          throw new Error('The schema source rule version does not match the active rule version. Reload or re-upload the workbook.');
        }

        if (isCurrentRequest) {
          setCompiledPage(page);
          setValues(createInitialValues(page));
        }
      } catch (error) {
        if (isCurrentRequest) {
          const message = error instanceof PageSchemaCompileError
            ? `${error.message}: ${error.issues.join('; ')}`
            : error instanceof Error ? error.message : 'Unable to load the active schema.';
          setErrorMessage(message);
        }
      } finally {
        if (isCurrentRequest) {
          setIsLoading(false);
        }
      }
    }

    void loadSchema();
    return () => {
      isCurrentRequest = false;
    };
  }, [manualRefreshCount, refreshKey]);

  function updateValue(fieldName: string, value: FormValue) {
    setValues(current => ({ ...current, [fieldName]: value }));
  }

  return (
    <section className="schema-preview" aria-labelledby="schema-preview-title">
      <header className="schema-preview__heading">
        <h2 id="schema-preview-title">Active Excel form preview</h2>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => setManualRefreshCount(count => count + 1)}
        >
          {isLoading ? 'Loading…' : 'Reload active schema'}
        </button>
      </header>
      {errorMessage && <div className="schema-preview__error" role="alert">{errorMessage}</div>}
      {isLoading && <p className="schema-preview__status" role="status">Loading form…</p>}
      {compiledPage && (
        <form className="schema-preview__form" onSubmit={event => event.preventDefault()}>
          <SchemaFormRenderer
            page={compiledPage}
            values={values}
            onValueChange={updateValue}
          />
        </form>
      )}
    </section>
  );
}

function createInitialValues(page: CompiledPage): FormValues {
  const values: FormValues = {};
  const bindings = page.ruleBindings;

  for (const node of page.nodes) {
    if (node.type === 'InsuranceInput') {
      const fieldName = node.props.fieldName ?? node.id;
      if (node.props.inputType === 'number') {
        if (bindings?.ageFieldName === fieldName && bindings.ageBands.length > 0) {
          values[fieldName] = bindings.ageBands[0]!.minAge;
        } else if (bindings?.coverageAmountFieldName === fieldName) {
          values[fieldName] = clamp(100_000, node.props.min, node.props.max);
        } else {
          values[fieldName] = node.props.min;
        }
      } else values[fieldName] = '';
    } else if (node.type === 'NumberInput' || node.type === 'CurrencyInput') {
      values[node.props.fieldName] = clamp(
        node.type === 'CurrencyInput' ? 100_000 : 0,
        node.props.min,
        node.props.max
      );
    } else if (node.type === 'TextInput' || node.type === 'DateInput') {
      values[node.props.fieldName] = '';
    } else if (node.type === 'SelectInput') {
      values[node.props.fieldName] = '';
    } else if (node.type === 'RadioGroup') {
      values[node.props.fieldName] = undefined;
    } else if (node.type === 'Checkbox' || node.type === 'ConsentCheckbox') {
      values[node.props.fieldName] = false;
    } else if (node.type === 'AddressGroup') {
      values[node.props.fieldName] = {};
    } else if (node.type === 'RepeatableGroup') {
      values[node.props.fieldName] = Array.from(
        { length: node.props.minItems ?? 0 },
        () => createInitialRepeatableItem(node.props.fields)
      );
    } else if (node.type === 'RiskSelect') {
      values[node.id] = node.props.options[0]?.value;
    } else {
      values[node.id] = undefined;
    }
  }

  return values;
}

function createInitialRepeatableItem(
  fields: Extract<CompiledPage['nodes'][number], { type: 'RepeatableGroup' }>['props']['fields']
): Record<string, FormValue> {
  return Object.fromEntries(fields.map(field => {
    if (field.type === 'number') return [field.key, field.min];
    return [field.key, ''];
  }));
}

function clamp(value: number, min?: number, max?: number): number {
  return Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? 0, value));
}
