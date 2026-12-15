import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompiledComponentNode, CompiledPage } from '../core/ast-compiler.ts';
import { ExpressionEvaluationError } from '../core/expression.ts';
import { SchemaRenderer } from './ReactRenderer.tsx';
import type { FormValue } from './form-value.ts';
import './schema-form.css';

export interface SchemaFormRendererProps {
  page: CompiledPage;
  values: Readonly<Record<string, FormValue>>;
  onValueChange: (fieldName: string, value: FormValue) => void;
  showValidationErrors?: boolean;
}

type SectionNode = Extract<CompiledPage['nodes'][number], { type: 'Section' }>;
type FieldNode = Exclude<CompiledComponentNode, { type: 'Section' }>;

export function SchemaFormRenderer({
  page,
  values,
  onValueChange,
  showValidationErrors = false
}: SchemaFormRendererProps) {
  const [activeStepId, setActiveStepId] = useState('');
  const [attemptedStepId, setAttemptedStepId] = useState<string>();
  const stepContentRef = useRef<HTMLDivElement>(null);
  const stepSections = useMemo(
    () => page.nodes.filter((node): node is SectionNode => node.type === 'Section' && node.props.step === true),
    [page]
  );
  const visibleSteps = useMemo(
    () => stepSections.filter(section => !section.visibleWhen || section.visibleWhen.evaluate({ values })),
    [stepSections, values]
  );
  const activeStep = visibleSteps.find(section => section.id === activeStepId) ?? visibleSteps[0];
  const activeStepIndex = activeStep ? visibleSteps.indexOf(activeStep) : -1;

  useEffect(() => {
    if (visibleSteps.some(section => section.id === activeStepId)) return;
    setActiveStepId(visibleSteps[0]?.id ?? '');
    setAttemptedStepId(undefined);
  }, [activeStepId, visibleSteps]);

  useEffect(() => {
    for (const node of page.nodes) {
      if (node.type === 'Section') continue;
      const fieldName = getNodeFieldName(node);
      if (!fieldName || values[fieldName] === undefined) continue;

      const hiddenByNode = node.visibleWhen && !node.visibleWhen.evaluate({ values });
      const section = node.sectionId ? page.getNodeById(node.sectionId) : undefined;
      const hiddenBySection = section?.type === 'Section' &&
        section.visibleWhen &&
        !section.visibleWhen.evaluate({ values });
      if (hiddenByNode || hiddenBySection) {
        updateFieldValue(fieldName, undefined);
      }
    }
  }, [page, values, onValueChange]);

  function updateFieldValue(fieldName: string, value: FormValue) {
    if (values[fieldName] === value) return;

    onValueChange(fieldName, value);
    const pending = [fieldName];
    const cleared = new Set<string>();
    while (pending.length > 0) {
      const parentFieldName = pending.pop()!;
      for (const node of page.nodes) {
        if (node.type !== 'SelectInput' || node.props.dependsOnFieldName !== parentFieldName) continue;
        const childFieldName = node.props.fieldName;
        if (cleared.has(childFieldName)) continue;
        cleared.add(childFieldName);
        onValueChange(childFieldName, undefined);
        pending.push(childFieldName);
      }
    }
  }

  function renderField(node: FieldNode, shouldShowValidationErrors: boolean) {
    return (
      <SchemaRenderer
        key={node.id}
        node={node}
        values={values}
        onValueChange={updateFieldValue}
        showValidationErrors={shouldShowValidationErrors}
      />
    );
  }

  function renderSection(section: SectionNode, shouldShowValidationErrors: boolean) {
    const sectionNodes = page.nodes.filter(
      (candidate): candidate is FieldNode => candidate.type !== 'Section' && candidate.sectionId === section.id
    );
    return (
      <fieldset className="schema-section" key={section.id}>
        <legend>{section.props.title}</legend>
        {section.props.description && <p>{section.props.description}</p>}
        {sectionNodes.map(node => renderField(node, shouldShowValidationErrors))}
      </fieldset>
    );
  }

  function validateActiveStep(): boolean {
    if (!activeStep) return false;
    setAttemptedStepId(activeStep.id);

    const controls = stepContentRef.current?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input, select, textarea');
    const invalidControl = controls && Array.from(controls).find(control => !control.checkValidity());
    if (invalidControl) {
      invalidControl.reportValidity();
      return false;
    }

    for (const node of page.nodes) {
      if (node.type === 'Section' || node.sectionId !== activeStep.id) continue;
      if (node.visibleWhen && !node.visibleWhen.evaluate({ values })) continue;
      for (const rule of node.validationRules ?? []) {
        try {
          if (!rule.evaluate({ values })) return false;
        } catch (error) {
          if (error instanceof ExpressionEvaluationError) return false;
          throw error;
        }
      }
    }
    return true;
  }

  if (stepSections.length > 0) {
    if (!activeStep) {
      return <p role="status">No application steps are currently available.</p>;
    }

    const shouldShowStepErrors = showValidationErrors || attemptedStepId === activeStep.id;
    const isLastStep = activeStepIndex === visibleSteps.length - 1;
    return (
      <div className="schema-form schema-form--wizard">
        <nav className="schema-stepper" aria-label="Form progress">
          <p>Step {activeStepIndex + 1} of {visibleSteps.length}</p>
          <ol>
            {visibleSteps.map((section, index) => (
              <li
                key={section.id}
                aria-current={section.id === activeStep.id ? 'step' : undefined}
                className={index < activeStepIndex ? 'schema-stepper__step schema-stepper__step--complete' : 'schema-stepper__step'}
              >
                <span>{index + 1}</span>
                <span>{section.props.title}</span>
              </li>
            ))}
          </ol>
          <progress value={activeStepIndex + 1} max={visibleSteps.length}>
            {activeStepIndex + 1} of {visibleSteps.length}
          </progress>
        </nav>

        <div ref={stepContentRef}>
          {renderSection(activeStep, shouldShowStepErrors)}
        </div>

        <div className="schema-stepper__actions">
          {activeStepIndex > 0 && (
            <button
              type="button"
              className="schema-button-secondary"
              onClick={() => {
                setActiveStepId(visibleSteps[activeStepIndex - 1]!.id);
                setAttemptedStepId(undefined);
              }}
            >
              Back
            </button>
          )}
          {isLastStep ? (
            <button
              type="submit"
              onClick={event => {
                if (!validateActiveStep()) event.preventDefault();
              }}
            >
              Finish
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!validateActiveStep()) return;
                setActiveStepId(visibleSteps[activeStepIndex + 1]!.id);
                setAttemptedStepId(undefined);
              }}
            >
              Continue
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="schema-form">
      {page.nodes.map(node => {
        if (node.type === 'Section') {
          if (node.visibleWhen && !node.visibleWhen.evaluate({ values })) {
            return null;
          }
          return renderSection(node, showValidationErrors);
        }

        if (node.sectionId) {
          return null;
        }

        return renderField(node, showValidationErrors);
      })}
    </div>
  );
}

function getNodeFieldName(node: FieldNode): string | undefined {
  if ('fieldName' in node.props && node.props.fieldName !== undefined) {
    return node.props.fieldName;
  }
  return node.type === 'RiskSelect' ? node.id : undefined;
}
