import { z } from 'zod';
import {
  AddressGroupPropsSchema,
  CheckboxPropsSchema,
  ConsentCheckboxPropsSchema,
  CurrencyInputPropsSchema,
  DateInputPropsSchema,
  InsuranceInputPropsSchema,
  NumberInputPropsSchema,
  RadioGroupPropsSchema,
  RepeatableGroupPropsSchema,
  RiskSelectPropsSchema,
  SectionPropsSchema,
  SelectInputPropsSchema,
  TextInputPropsSchema
} from '../../../shared-contract/src/catalog.ts';
import {
  compileExpression,
  ExpressionSyntaxError,
  type CompiledExpression
} from './expression.ts';

const MAX_PAGE_NODES = 500;

const ValidationRuleSchema = z.object({
  expression: z.string().trim().min(1).max(2_048),
  message: z.string().trim().min(1).max(500)
}).strict();

const NodeBaseSchema = z.object({
  id: z.string().min(1).max(80).regex(/^[A-Za-z][A-Za-z0-9_-]*$/),
  sectionId: z.string().min(1).max(80).regex(/^[A-Za-z][A-Za-z0-9_-]*$/).optional(),
  visibleWhen: z.string().min(1).max(2_048).optional(),
  validationRules: z.array(ValidationRuleSchema).max(20).optional()
});

const RuleBandSchema = z.object({
  minAge: z.number().int().min(0).max(120),
  maxAge: z.number().int().min(0).max(120),
  premiumRate: z.number().positive().max(1),
  underwritingResult: z.enum(['APPROVE', 'REFER', 'DECLINE'])
}).strict().refine(band => band.minAge <= band.maxAge, {
  message: 'minAge must not be greater than maxAge'
});

export const RuleBindingsSchema = z.object({
  ageFieldName: z.string().min(1),
  coverageAmountFieldName: z.string().min(1),
  ageBands: z.array(RuleBandSchema).min(1).max(MAX_PAGE_NODES),
  underwritingOutcomes: z.array(z.enum(['APPROVE', 'REFER', 'DECLINE'])).min(1).max(3)
}).strict();

export const ComponentNodeSchema = z.discriminatedUnion('type', [
  NodeBaseSchema.extend({
    type: z.literal('InsuranceInput'),
    props: InsuranceInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('TextInput'),
    props: TextInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('NumberInput'),
    props: NumberInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('CurrencyInput'),
    props: CurrencyInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('DateInput'),
    props: DateInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('SelectInput'),
    props: SelectInputPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('RadioGroup'),
    props: RadioGroupPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('Checkbox'),
    props: CheckboxPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('ConsentCheckbox'),
    props: ConsentCheckboxPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('Section'),
    sectionId: z.never().optional(),
    props: SectionPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('AddressGroup'),
    props: AddressGroupPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('RepeatableGroup'),
    props: RepeatableGroupPropsSchema
  }).strict(),
  NodeBaseSchema.extend({
    type: z.literal('RiskSelect'),
    props: RiskSelectPropsSchema
  }).strict()
]);

export const PageDefinitionSchema = z.object({
  schemaVersion: z.literal(1),
  sourceRuleVersion: z.number().int().positive().optional(),
  ruleBindings: RuleBindingsSchema.optional(),
  nodes: z.array(ComponentNodeSchema).max(MAX_PAGE_NODES)
}).strict().superRefine((page, context) => {
  const sections = new Set(
    page.nodes.filter(node => node.type === 'Section').map(node => node.id)
  );
  const sectionNodes = page.nodes
    .map((node, index) => ({ node, index }))
    .filter(item => item.node.type === 'Section');
  const stepSections = sectionNodes.filter(
    item => item.node.type === 'Section' && item.node.props.step === true
  );
  if (stepSections.length > 0) {
    if (stepSections.length < 2) {
      context.addIssue({
        code: 'custom',
        path: ['nodes', stepSections[0]!.index, 'props', 'step'],
        message: 'A multi-step form requires at least two step sections'
      });
    }

    for (const { node, index } of sectionNodes) {
      if (node.type === 'Section' && node.props.step !== true) {
        context.addIssue({
          code: 'custom',
          path: ['nodes', index, 'props', 'step'],
          message: 'All sections must be steps when a multi-step form is configured'
        });
      }
    }

    for (const [index, node] of page.nodes.entries()) {
      if (node.type !== 'Section' && !node.sectionId) {
        context.addIssue({
          code: 'custom',
          path: ['nodes', index, 'sectionId'],
          message: 'Every field must belong to a step section in a multi-step form'
        });
      }
    }
  }

  const fieldNames = new Set<string>();
  const fieldsByName = new Map<string, ComponentNode>();

  for (const [index, node] of page.nodes.entries()) {
    if (node.sectionId && !sections.has(node.sectionId)) {
      context.addIssue({
        code: 'custom',
        path: ['nodes', index, 'sectionId'],
        message: `Unknown section "${node.sectionId}"`
      });
    }

    if ('fieldName' in node.props && node.props.fieldName !== undefined) {
      if (fieldNames.has(node.props.fieldName)) {
        context.addIssue({
          code: 'custom',
          path: ['nodes', index, 'props', 'fieldName'],
          message: `Duplicate field name "${node.props.fieldName}"`
        });
      }
      fieldNames.add(node.props.fieldName);
      fieldsByName.set(node.props.fieldName, node);
    }

    if (node.type === 'SelectInput' && node.props.dependsOnFieldName) {
      const parent = fieldsByName.get(node.props.dependsOnFieldName)
        ?? page.nodes.find(candidate =>
          'fieldName' in candidate.props &&
          candidate.props.fieldName === node.props.dependsOnFieldName
        );
      if (!parent || (parent.type !== 'SelectInput' && parent.type !== 'RadioGroup')) {
        context.addIssue({
          code: 'custom',
          path: ['nodes', index, 'props', 'dependsOnFieldName'],
          message: 'dependsOnFieldName must reference a SelectInput or RadioGroup'
        });
      } else {
        const parentOptions = parent.props.options;
        const parentValues = new Set(parentOptions.map(option => option.value));
        const invalidParentValue = Object.keys(node.props.optionsByParentValue ?? {})
          .find(value => !parentValues.has(value));
        if (invalidParentValue !== undefined) {
          context.addIssue({
            code: 'custom',
            path: ['nodes', index, 'props', 'optionsByParentValue', invalidParentValue],
            message: `No matching parent option "${invalidParentValue}"`
          });
        }
      }

      const chain = new Set([node.props.fieldName]);
      let dependency: string | undefined = node.props.dependsOnFieldName;
      while (dependency) {
        if (chain.has(dependency)) {
          context.addIssue({
            code: 'custom',
            path: ['nodes', index, 'props', 'dependsOnFieldName'],
            message: 'Dependent dropdown references must not contain a cycle'
          });
          break;
        }
        chain.add(dependency);
        const ancestor = page.nodes.find(candidate =>
          candidate.type === 'SelectInput' && candidate.props.fieldName === dependency
        );
        dependency = ancestor?.type === 'SelectInput'
          ? ancestor.props.dependsOnFieldName
          : undefined;
      }
    }
  }

  if (page.ruleBindings) {
    if (page.sourceRuleVersion === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['sourceRuleVersion'],
        message: 'sourceRuleVersion is required when ruleBindings are present'
      });
    }

    const ageInput = page.nodes.find(
      node => 'fieldName' in node.props && node.props.fieldName === page.ruleBindings?.ageFieldName
    );
    const coverageInput = page.nodes.find(
      node => 'fieldName' in node.props && node.props.fieldName === page.ruleBindings?.coverageAmountFieldName
    );

    if (!ageInput || !isNumericInput(ageInput)) {
      context.addIssue({
        code: 'custom',
        path: ['ruleBindings', 'ageFieldName'],
        message: 'ageFieldName must reference a numeric input'
      });
    }
    if (!coverageInput || !isNumericInput(coverageInput)) {
      context.addIssue({
        code: 'custom',
        path: ['ruleBindings', 'coverageAmountFieldName'],
        message: 'coverageAmountFieldName must reference a numeric input'
      });
    }
  }
});

export type PageDefinition = z.infer<typeof PageDefinitionSchema>;
export type RuleBindings = z.infer<typeof RuleBindingsSchema>;
type ComponentNode = z.infer<typeof ComponentNodeSchema>;

type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
    : T;

export interface CompiledValidationRule {
  readonly message: string;
  evaluate(context: { readonly values: unknown }): boolean;
}

type CompiledNode<T> = T extends unknown
  ? DeepReadonly<Omit<T, 'visibleWhen' | 'validationRules'>> & {
      readonly visibleWhen?: CompiledExpression;
      readonly validationRules?: readonly CompiledValidationRule[];
    }
  : never;

export type CompiledComponentNode = CompiledNode<ComponentNode>;

export interface CompiledPage {
  readonly schemaVersion: 1;
  readonly sourceRuleVersion?: number;
  readonly ruleBindings?: DeepReadonly<RuleBindings>;
  readonly nodes: readonly CompiledComponentNode[];
  getNodeById(id: string): CompiledComponentNode | undefined;
}

export class PageSchemaCompileError extends Error {
  readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[] = []) {
    super(message);
    this.name = 'PageSchemaCompileError';
    this.issues = Object.freeze([...issues]);
  }
}

export function compilePageDefinition(input: unknown): CompiledPage {
  const parsed = PageDefinitionSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(issue => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'schema';
      return `${path}: ${issue.message}`;
    });
    throw new PageSchemaCompileError('Page definition failed contract validation', issues);
  }

  const seenIds = new Set<string>();

  const nodes = parsed.data.nodes.map((node, index): CompiledComponentNode => {
    if (seenIds.has(node.id)) {
      throw new PageSchemaCompileError(`Duplicate node id "${node.id}"`, [`nodes.${index}.id`]);
    }
    seenIds.add(node.id);

    let visibleWhen: CompiledExpression | undefined;
    if (node.visibleWhen !== undefined) {
      try {
        visibleWhen = compileExpression(node.visibleWhen);
      } catch (error) {
        if (error instanceof ExpressionSyntaxError) {
          throw new PageSchemaCompileError(
            `Invalid visibility expression for node "${node.id}": ${error.message}`,
            [`nodes.${index}.visibleWhen`]
          );
        }
        throw error;
      }
    }

    const validationRules = node.validationRules?.map((rule, ruleIndex) => {
      try {
        return Object.freeze({
          message: rule.message,
          evaluate: compileExpression(rule.expression).evaluate
        });
      } catch (error) {
        if (error instanceof ExpressionSyntaxError) {
          throw new PageSchemaCompileError(
            `Invalid validation expression for node "${node.id}": ${error.message}`,
            [`nodes.${index}.validationRules.${ruleIndex}.expression`]
          );
        }
        throw error;
      }
    });

    const {
      visibleWhen: _sourceExpression,
      validationRules: _sourceValidationRules,
      ...definition
    } = node;
    return deepFreeze({
      ...definition,
      ...(visibleWhen ? { visibleWhen } : {}),
      ...(validationRules ? { validationRules } : {})
    }) as CompiledComponentNode;
  });

  const immutableNodes = Object.freeze(nodes);
  const nodesById = new Map(immutableNodes.map(node => [node.id, node]));
  return Object.freeze({
    schemaVersion: parsed.data.schemaVersion,
    ...(parsed.data.sourceRuleVersion !== undefined
      ? { sourceRuleVersion: parsed.data.sourceRuleVersion }
      : {}),
    ...(parsed.data.ruleBindings !== undefined
      ? { ruleBindings: deepFreeze(parsed.data.ruleBindings) }
      : {}),
    nodes: immutableNodes,
    getNodeById: (id: string) => nodesById.get(id)
  });
}

function isNumericInput(node: ComponentNode): boolean {
  if (node.type === 'NumberInput' || node.type === 'CurrencyInput') {
    return true;
  }
  return node.type === 'InsuranceInput' && node.props.inputType === 'number';
}

function deepFreeze<T>(value: T): DeepReadonly<T> {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) {
    return value as DeepReadonly<T>;
  }

  if (Array.isArray(value)) {
    value.forEach(item => deepFreeze(item));
  } else {
    Object.values(value as Record<string, unknown>).forEach(item => deepFreeze(item));
  }
  return Object.freeze(value) as DeepReadonly<T>;
}
