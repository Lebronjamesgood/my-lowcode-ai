import type { ExpressionPrimitive } from '../../core/expression.ts';

interface InputProps {
  fieldName?: string;
  label: string;
  required?: boolean;
  inputType?: 'text' | 'number' | 'date';
  min?: number;
  max?: number;
  value: ExpressionPrimitive;
  onValueChange: (value: ExpressionPrimitive) => void;
}

export default function Input({
  fieldName,
  label,
  required = false,
  inputType = 'text',
  min,
  max,
  value,
  onValueChange
}: InputProps) {
  const name = fieldName ?? 'field';
  const controlId = `schema-field-${name}`;

  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={controlId}
        name={name}
        type={inputType}
        value={value === undefined || value === null ? '' : String(value)}
        required={required}
        min={inputType === 'number' ? min : undefined}
        max={inputType === 'number' ? max : undefined}
        step={inputType === 'number' ? 'any' : undefined}
        onChange={event => {
          const nextValue = event.currentTarget.value;
          if (inputType !== 'number') {
            onValueChange(nextValue);
          } else if (nextValue === '') {
            onValueChange(undefined);
          } else {
            const parsedValue = Number(nextValue);
            onValueChange(Number.isFinite(parsedValue) ? parsedValue : undefined);
          }
        }}
      />
    </div>
  );
}
