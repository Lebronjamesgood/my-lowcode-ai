import { z } from 'zod';

const FieldNameSchema = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const FieldLabelSchema = z.string().trim().min(1).max(120);
const OptionSchema = z.object({
  label: z.string().trim().min(1).max(120),
  value: z.string().min(1).max(120)
}).strict();

const OptionListSchema = z.array(OptionSchema).min(1).max(100).superRefine((options, context) => {
  const seenValues = new Set<string>();
  for (const [index, option] of options.entries()) {
    if (seenValues.has(option.value)) {
      context.addIssue({
        code: 'custom',
        path: [index, 'value'],
        message: 'Option values must be unique'
      });
    }
    seenValues.add(option.value);
  }
});

const NumericBoundsSchema = z.object({
  min: z.number().finite().optional(),
  max: z.number().finite().optional()
}).strict().refine(
  bounds => bounds.min === undefined || bounds.max === undefined || bounds.min <= bounds.max,
  { message: 'min must not be greater than max' }
);

const FieldBaseSchema = z.object({
  fieldName: FieldNameSchema,
  label: FieldLabelSchema,
  required: z.boolean().optional(),
  helpText: z.string().max(500).optional()
});

export const InsuranceInputPropsSchema = z.object({
  fieldName: FieldNameSchema.optional(),
  label: FieldLabelSchema,
  required: z.boolean().optional(),
  inputType: z.enum(['text', 'number', 'date']).optional(),
  min: z.number().finite().optional(),
  max: z.number().finite().optional()
}).strict().refine(
  props => props.min === undefined || props.max === undefined || props.min <= props.max,
  { message: 'min must not be greater than max' }
);

export const TextInputPropsSchema = FieldBaseSchema.extend({
  inputType: z.enum(['text', 'email', 'tel']).optional(),
  placeholder: z.string().max(120).optional(),
  minLength: z.number().int().min(0).max(1_000).optional(),
  maxLength: z.number().int().min(1).max(1_000).optional()
}).strict();

export const NumberInputPropsSchema = FieldBaseSchema.extend({
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  fractionDigits: z.number().int().min(0).max(4).optional()
}).strict().refine(
  props => props.min === undefined || props.max === undefined || props.min <= props.max,
  { message: 'min must not be greater than max' }
);

export const CurrencyInputPropsSchema = FieldBaseSchema.extend({
  currencyCode: z.string().regex(/^[A-Z]{3}$/),
  fractionDigits: z.number().int().min(0).max(4).optional()
}).extend(NumericBoundsSchema.shape).strict().refine(
  props => props.min === undefined || props.max === undefined || props.min <= props.max,
  { message: 'min must not be greater than max' }
);

export const DateInputPropsSchema = FieldBaseSchema.extend({
  minDate: z.iso.date().optional(),
  maxDate: z.iso.date().optional()
}).strict().refine(
  props => props.minDate === undefined || props.maxDate === undefined || props.minDate <= props.maxDate,
  { message: 'minDate must not be after maxDate' }
);

export const SelectInputPropsSchema = FieldBaseSchema.extend({
  placeholder: z.string().max(120).optional(),
  options: OptionListSchema,
  dependsOnFieldName: FieldNameSchema.optional(),
  optionsByParentValue: z.record(z.string().min(1).max(120), OptionListSchema).optional()
}).strict().superRefine((props, context) => {
  const hasDependency = props.dependsOnFieldName !== undefined;
  const hasDependentOptions = props.optionsByParentValue !== undefined;
  if (hasDependency !== hasDependentOptions) {
    context.addIssue({
      code: 'custom',
      path: [hasDependency ? 'optionsByParentValue' : 'dependsOnFieldName'],
      message: 'Dependent options and dependsOnFieldName must be configured together'
    });
  }
});

export const RadioGroupPropsSchema = FieldBaseSchema.extend({
  direction: z.enum(['vertical', 'horizontal']).optional(),
  options: OptionListSchema
}).strict();

export const CheckboxPropsSchema = FieldBaseSchema.strict();

export const ConsentCheckboxPropsSchema = z.object({
  fieldName: FieldNameSchema,
  label: FieldLabelSchema,
  required: z.boolean(),
  termsText: z.string().trim().min(1).max(2_000),
  termsUrl: z.string().url().refine(value => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }).optional()
}).strict();

export const SectionPropsSchema = z.object({
  title: FieldLabelSchema,
  description: z.string().max(1_000).optional(),
  step: z.boolean().optional()
}).strict();

export const AddressGroupPropsSchema = z.object({
  fieldName: FieldNameSchema,
  label: FieldLabelSchema,
  required: z.boolean().optional(),
  includeLine2: z.boolean().optional(),
  countryOptions: OptionListSchema.optional()
}).strict();

const RepeatableFieldBaseSchema = z.object({
  key: FieldNameSchema,
  label: FieldLabelSchema,
  required: z.boolean().optional()
});

export const RepeatableFieldSchema = z.discriminatedUnion('type', [
  RepeatableFieldBaseSchema.extend({
    type: z.literal('text'),
    inputType: z.enum(['text', 'email', 'tel']).optional(),
    maxLength: z.number().int().min(1).max(1_000).optional()
  }).strict(),
  RepeatableFieldBaseSchema.extend({
    type: z.literal('number'),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    fractionDigits: z.number().int().min(0).max(4).optional()
  }).strict().refine(
    field => field.min === undefined || field.max === undefined || field.min <= field.max,
    { message: 'min must not be greater than max' }
  ),
  RepeatableFieldBaseSchema.extend({
    type: z.literal('date'),
    minDate: z.iso.date().optional(),
    maxDate: z.iso.date().optional()
  }).strict().refine(
    field => field.minDate === undefined || field.maxDate === undefined || field.minDate <= field.maxDate,
    { message: 'minDate must not be after maxDate' }
  ),
  RepeatableFieldBaseSchema.extend({
    type: z.literal('select'),
    options: OptionListSchema
  }).strict()
]);

export const RepeatableGroupPropsSchema = z.object({
  fieldName: FieldNameSchema,
  label: FieldLabelSchema,
  minItems: z.number().int().min(0).max(10).optional(),
  maxItems: z.number().int().min(1).max(10).optional(),
  addButtonLabel: z.string().trim().min(1).max(80).optional(),
  removeButtonLabel: z.string().trim().min(1).max(80).optional(),
  fields: z.array(RepeatableFieldSchema).min(1).max(8)
}).strict().superRefine((props, context) => {
  if (props.minItems !== undefined && props.maxItems !== undefined && props.minItems > props.maxItems) {
    context.addIssue({
      code: 'custom',
      path: ['minItems'],
      message: 'minItems must not be greater than maxItems'
    });
  }

  const seenKeys = new Set<string>();
  for (const [index, field] of props.fields.entries()) {
    if (seenKeys.has(field.key)) {
      context.addIssue({
        code: 'custom',
        path: ['fields', index, 'key'],
        message: 'Repeatable field keys must be unique'
      });
    }
    seenKeys.add(field.key);
  }
});

export const RiskSelectPropsSchema = z.object({
  options: OptionListSchema
}).strict();

export const CatalogSchema = z.object({
  components: z.object({
    InsuranceInput: z.object({ props: InsuranceInputPropsSchema }),
    TextInput: z.object({ props: TextInputPropsSchema }),
    NumberInput: z.object({ props: NumberInputPropsSchema }),
    CurrencyInput: z.object({ props: CurrencyInputPropsSchema }),
    DateInput: z.object({ props: DateInputPropsSchema }),
    SelectInput: z.object({ props: SelectInputPropsSchema }),
    RadioGroup: z.object({ props: RadioGroupPropsSchema }),
    Checkbox: z.object({ props: CheckboxPropsSchema }),
    ConsentCheckbox: z.object({ props: ConsentCheckboxPropsSchema }),
    Section: z.object({ props: SectionPropsSchema }),
    AddressGroup: z.object({ props: AddressGroupPropsSchema }),
    RepeatableGroup: z.object({ props: RepeatableGroupPropsSchema }),
    RiskSelect: z.object({ props: RiskSelectPropsSchema })
  }).strict()
}).strict();

export type CatalogType = z.infer<typeof CatalogSchema>;
export type TextInputProps = z.infer<typeof TextInputPropsSchema>;
export type NumberInputProps = z.infer<typeof NumberInputPropsSchema>;
export type CurrencyInputProps = z.infer<typeof CurrencyInputPropsSchema>;
export type DateInputProps = z.infer<typeof DateInputPropsSchema>;
export type SelectInputProps = z.infer<typeof SelectInputPropsSchema>;
export type RadioGroupProps = z.infer<typeof RadioGroupPropsSchema>;
export type CheckboxProps = z.infer<typeof CheckboxPropsSchema>;
export type ConsentCheckboxProps = z.infer<typeof ConsentCheckboxPropsSchema>;
export type SectionProps = z.infer<typeof SectionPropsSchema>;
export type AddressGroupProps = z.infer<typeof AddressGroupPropsSchema>;
export type RepeatableField = z.infer<typeof RepeatableFieldSchema>;
export type RepeatableGroupProps = z.infer<typeof RepeatableGroupPropsSchema>;
