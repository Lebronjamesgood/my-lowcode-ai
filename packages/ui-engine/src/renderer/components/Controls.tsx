import type {
  AddressGroupProps,
  CheckboxProps,
  ConsentCheckboxProps,
  CurrencyInputProps,
  DateInputProps,
  NumberInputProps,
  RadioGroupProps,
  RepeatableField,
  RepeatableGroupProps,
  SelectInputProps,
  TextInputProps
} from '../../../../shared-contract/src/catalog.ts';
import { isFormRecord, type FormValue } from '../form-value.ts';

interface ValueControlProps {
  value: FormValue | undefined;
  onValueChange: (value: FormValue) => void;
}

type DeepReadonly<T> = T extends readonly (infer Item)[]
  ? readonly DeepReadonly<Item>[]
  : T extends object
    ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
    : T;

type BoundValueProps<T> = DeepReadonly<T> & ValueControlProps;

export function TextInput({
  fieldName,
  label,
  required = false,
  helpText,
  inputType = 'text',
  placeholder,
  minLength,
  maxLength,
  value,
  onValueChange
}: BoundValueProps<TextInputProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={controlId}
        name={fieldName}
        type={inputType}
        value={typeof value === 'string' ? value : ''}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
        onChange={event => onValueChange(event.currentTarget.value)}
      />
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function NumberInput({
  fieldName,
  label,
  required = false,
  helpText,
  min,
  max,
  fractionDigits = 0,
  value,
  onValueChange
}: BoundValueProps<NumberInputProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={controlId}
        name={fieldName}
        type="number"
        min={min}
        max={max}
        step={stepFor(fractionDigits)}
        value={formatNumberValue(value)}
        required={required}
        onChange={event => onValueChange(parseNumberValue(event.currentTarget.value))}
      />
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function CurrencyInput({
  fieldName,
  label,
  required = false,
  helpText,
  min,
  max,
  fractionDigits = 2,
  currencyCode,
  value,
  onValueChange
}: BoundValueProps<CurrencyInputProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      <div className="schema-field__currency">
        <span aria-hidden="true">{currencyCode}</span>
        <input
          id={controlId}
          name={fieldName}
          type="number"
          min={min}
          max={max}
          step={stepFor(fractionDigits)}
          value={formatNumberValue(value)}
          required={required}
          onChange={event => onValueChange(parseNumberValue(event.currentTarget.value))}
        />
      </div>
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function DateInput({
  fieldName,
  label,
  required = false,
  helpText,
  minDate,
  maxDate,
  value,
  onValueChange
}: BoundValueProps<DateInputProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      <input
        id={controlId}
        name={fieldName}
        type="date"
        min={minDate}
        max={maxDate}
        value={typeof value === 'string' ? value : ''}
        required={required}
        onChange={event => onValueChange(event.currentTarget.value)}
      />
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function SelectInput({
  fieldName,
  label,
  required = false,
  helpText,
  placeholder = 'Select an option',
  options,
  value,
  onValueChange
}: BoundValueProps<SelectInputProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>
        {label}{required && <span aria-hidden="true"> *</span>}
      </label>
      <select
        id={controlId}
        name={fieldName}
        value={typeof value === 'string' ? value : ''}
        required={required}
        onChange={event => onValueChange(event.currentTarget.value)}
      >
        <option value="">{placeholder}</option>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function RadioGroup({
  fieldName,
  label,
  required = false,
  helpText,
  direction = 'vertical',
  options,
  value,
  onValueChange
}: BoundValueProps<RadioGroupProps>) {
  return (
    <fieldset className="schema-field schema-fieldset">
      <legend className="schema-field__legend">
        {label}{required && <span aria-hidden="true"> *</span>}
      </legend>
      <div className={`schema-radio-group schema-radio-group--${direction}`}>
        {options.map((option, index) => {
          const controlId = fieldId(`${fieldName}-${index}`);
          return (
            <label className="schema-radio-option" htmlFor={controlId} key={option.value}>
              <input
                id={controlId}
                name={fieldName}
                type="radio"
                value={option.value}
                checked={value === option.value}
                required={required && index === 0}
                onChange={() => onValueChange(option.value)}
              />
              {option.label}
            </label>
          );
        })}
      </div>
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </fieldset>
  );
}

export function Checkbox({
  fieldName,
  label,
  required = false,
  helpText,
  value,
  onValueChange
}: BoundValueProps<CheckboxProps>) {
  const controlId = fieldId(fieldName);
  return (
    <div className="schema-field">
      <label className="schema-checkbox" htmlFor={controlId}>
        <input
          id={controlId}
          name={fieldName}
          type="checkbox"
          checked={value === true}
          required={required}
          onChange={event => onValueChange(event.currentTarget.checked)}
        />
        <span>{label}{required && <span aria-hidden="true"> *</span>}</span>
      </label>
      {helpText && <p className="schema-field__help">{helpText}</p>}
    </div>
  );
}

export function ConsentCheckbox({
  fieldName,
  label,
  required,
  termsText,
  termsUrl,
  value,
  onValueChange
}: BoundValueProps<ConsentCheckboxProps>) {
  const controlId = fieldId(fieldName);
  return (
    <fieldset className="schema-field schema-consent">
      <legend className="schema-field__legend">Consent</legend>
      <label className="schema-checkbox" htmlFor={controlId}>
        <input
          id={controlId}
          name={fieldName}
          type="checkbox"
          checked={value === true}
          required={required}
          onChange={event => onValueChange(event.currentTarget.checked)}
        />
        <span>{label}{required && <span aria-hidden="true"> *</span>}</span>
      </label>
      <p className="schema-field__help">{termsText}</p>
      {termsUrl && (
        <a href={termsUrl} target="_blank" rel="noopener noreferrer">
          Read the full terms
        </a>
      )}
    </fieldset>
  );
}

export function AddressGroup({
  fieldName,
  label,
  required = false,
  includeLine2 = true,
  countryOptions,
  value,
  onValueChange
}: BoundValueProps<AddressGroupProps>) {
  const address = isFormRecord(value) ? value : {};
  const addressFields = [
    { key: 'line1', label: 'Address line 1', required },
    ...(includeLine2 ? [{ key: 'line2', label: 'Address line 2', required: false }] : []),
    { key: 'city', label: 'City / locality', required },
    { key: 'region', label: 'State / province / region', required: false },
    { key: 'postalCode', label: 'Postal code', required: false },
    { key: 'country', label: 'Country', required }
  ];

  function updateAddressField(key: string, nextValue: FormValue) {
    onValueChange({ ...address, [key]: nextValue });
  }

  return (
    <fieldset className="schema-field schema-fieldset">
      <legend className="schema-field__legend">{label}{required && <span aria-hidden="true"> *</span>}</legend>
      <div className="schema-address">
        {addressFields.map(field => {
          const controlId = fieldId(`${fieldName}-${field.key}`);
          const fieldValue = address[field.key];
          return (
            <div className="schema-field" key={field.key}>
              <label className="schema-field__label" htmlFor={controlId}>
                {field.label}{field.required && <span aria-hidden="true"> *</span>}
              </label>
              {field.key === 'country' && countryOptions ? (
                <select
                  id={controlId}
                  name={`${fieldName}.${field.key}`}
                  value={typeof fieldValue === 'string' ? fieldValue : ''}
                  required={field.required}
                  onChange={event => updateAddressField(field.key, event.currentTarget.value)}
                >
                  <option value="">Select a country</option>
                  {countryOptions.map(option => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={controlId}
                  name={`${fieldName}.${field.key}`}
                  type="text"
                  value={typeof fieldValue === 'string' ? fieldValue : ''}
                  required={field.required}
                  autoComplete={addressAutocomplete(field.key)}
                  onChange={event => updateAddressField(field.key, event.currentTarget.value)}
                />
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function RepeatableGroup({
  fieldName,
  label,
  minItems = 0,
  maxItems = 5,
  addButtonLabel = 'Add another',
  removeButtonLabel = 'Remove',
  fields,
  value,
  onValueChange
}: BoundValueProps<RepeatableGroupProps>) {
  const rows = Array.isArray(value)
    ? value.filter(isFormRecord)
    : [];

  function addRow() {
    if (rows.length < maxItems) {
      onValueChange([...rows, createEmptyRow(fields)]);
    }
  }

  function removeRow(index: number) {
    if (rows.length > minItems) {
      onValueChange(rows.filter((_, rowIndex) => rowIndex !== index));
    }
  }

  function updateCell(index: number, key: string, nextValue: FormValue) {
    onValueChange(rows.map((row, rowIndex) =>
      rowIndex === index ? { ...row, [key]: nextValue } : row
    ));
  }

  return (
    <fieldset className="schema-field schema-fieldset schema-repeatable">
      <legend className="schema-field__legend">{label}</legend>
      {rows.map((row, index) => (
        <fieldset className="schema-repeatable__item" key={`${fieldName}-${index}`}>
          <legend>{label} {index + 1}</legend>
          {fields.map(field => (
            <RepeatableFieldControl
              key={field.key}
              field={field}
              name={`${fieldName}.${index}.${field.key}`}
              value={row[field.key]}
              onValueChange={nextValue => updateCell(index, field.key, nextValue)}
            />
          ))}
          {rows.length > minItems && (
            <button type="button" className="schema-button-secondary" onClick={() => removeRow(index)}>
              {removeButtonLabel}
            </button>
          )}
        </fieldset>
      ))}
      {rows.length < maxItems && (
        <button type="button" className="schema-button-secondary" onClick={addRow}>
          {addButtonLabel}
        </button>
      )}
    </fieldset>
  );
}

function RepeatableFieldControl({
  field,
  name,
  value,
  onValueChange
}: {
  field: DeepReadonly<RepeatableField>;
  name: string;
  value: FormValue | undefined;
  onValueChange: (value: FormValue) => void;
}) {
  const controlId = fieldId(name);
  const label = `${field.label}${field.required ? ' *' : ''}`;

  if (field.type === 'select') {
    return (
      <div className="schema-field">
        <label className="schema-field__label" htmlFor={controlId}>{label}</label>
        <select
          id={controlId}
          name={name}
          value={typeof value === 'string' ? value : ''}
          required={field.required}
          onChange={event => onValueChange(event.currentTarget.value)}
        >
          <option value="">Select an option</option>
          {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    );
  }

  if (field.type === 'number') {
    return (
      <div className="schema-field">
        <label className="schema-field__label" htmlFor={controlId}>{label}</label>
        <input
          id={controlId}
          name={name}
          type="number"
          min={field.min}
          max={field.max}
          step={stepFor(field.fractionDigits ?? 0)}
          value={formatNumberValue(value)}
          required={field.required}
          onChange={event => onValueChange(parseNumberValue(event.currentTarget.value))}
        />
      </div>
    );
  }

  if (field.type === 'date') {
    return (
      <div className="schema-field">
        <label className="schema-field__label" htmlFor={controlId}>{label}</label>
        <input
          id={controlId}
          name={name}
          type="date"
          min={field.minDate}
          max={field.maxDate}
          value={typeof value === 'string' ? value : ''}
          required={field.required}
          onChange={event => onValueChange(event.currentTarget.value)}
        />
      </div>
    );
  }

  return (
    <div className="schema-field">
      <label className="schema-field__label" htmlFor={controlId}>{label}</label>
      <input
        id={controlId}
        name={name}
        type={field.inputType ?? 'text'}
        maxLength={field.maxLength}
        value={typeof value === 'string' ? value : ''}
        required={field.required}
        onChange={event => onValueChange(event.currentTarget.value)}
      />
    </div>
  );
}

function createEmptyRow(fields: readonly DeepReadonly<RepeatableField>[]): Record<string, FormValue> {
  return Object.fromEntries(fields.map(field => {
    if (field.type === 'number') return [field.key, field.min];
    if (field.type === 'select') return [field.key, ''];
    return [field.key, ''];
  }));
}

function formatNumberValue(value: FormValue | undefined): number | '' {
  return typeof value === 'number' && Number.isFinite(value) ? value : '';
}

function parseNumberValue(value: string): number | undefined {
  if (value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function stepFor(fractionDigits: number): number {
  return fractionDigits === 0 ? 1 : 1 / 10 ** fractionDigits;
}

function fieldId(fieldName: string): string {
  return `schema-field-${fieldName.replace(/[^A-Za-z0-9_-]/g, '-')}`;
}

function addressAutocomplete(key: string): string | undefined {
  const autocomplete: Record<string, string> = {
    line1: 'address-line1',
    line2: 'address-line2',
    city: 'address-level2',
    region: 'address-level1',
    postalCode: 'postal-code',
    country: 'country-name'
  };
  return autocomplete[key];
}
