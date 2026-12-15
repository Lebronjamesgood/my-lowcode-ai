import type { ExpressionPrimitive } from '../../core/expression.ts';

interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps {
  id: string;
  options: readonly SelectOption[];
  value: ExpressionPrimitive;
  onValueChange: (value: ExpressionPrimitive) => void;
}

export default function Select({ id, options, value, onValueChange }: SelectProps) {
  const controlId = `schema-field-${id}`;

  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>{id}</label>
      <select
        id={controlId}
        name={id}
        value={typeof value === 'string' ? value : ''}
        onChange={event => onValueChange(event.currentTarget.value)}
      >
        <option value="">Select an option</option>
        {options.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}
