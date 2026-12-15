---
name: schema-gen
description: Design or update insurance application form schemas and component layouts. Use when adding form fields, changing component props, mapping Excel rule metadata into a schema, validating schema JSON, or previewing a generated form.
argument-hint: '[form requirement or schema change]'
---

# Insurance form schema workflow

Use this skill for work on form-schema design, not as evidence that runtime AI schema generation is already wired into the application. The current backend creates its MVP schema from uploaded Excel rules in `SchemaVersionService`; verify the implementation before claiming an AI generator or retry loop is active.

## Before changing a schema

1. Read `packages/shared-contract/src/catalog.ts` for supported components and props.
2. Read `packages/ui-engine/src/core/ast-compiler.ts` and `packages/ui-engine/src/core/expression.ts` for the accepted page shape and safe visibility-expression DSL.
3. For Excel-derived behavior, inspect `apps/backend-server/src/main/java/com/my/service/schema/SchemaVersionService.java` and the rule-band model in `apps/backend-server/src/main/java/com/my/service/rule/RuleBand.java`.
4. Confirm the requested fields, validation boundaries, visibility behavior, and whether a value is user input or a backend rule output. Do not invent insurance or underwriting policy.
5. Inspect the related tests, fixtures, and schema generator before editing. Treat generated JSON Schema files as generator outputs; update their source contract and regenerate them instead of editing generated output by hand.

## Schema constraints

- Keep the schema data-only and within `PageDefinitionSchema`. Unknown component types and props are rejected.
- Use component types and props declared in the Zod catalog. Update the contract, compiler, renderer, and tests together when adding a component or prop.
- Preserve `sourceRuleVersion` and `ruleBindings` when working with Excel-linked schemas. Do not represent computed underwriting outcomes as user-selectable inputs.
- Treat any model-generated schema as a draft. It must pass server-side contract and semantic validation and receive authorized human approval before a future AI workflow can activate it.
- Visibility rules must use the existing DSL; never generate JavaScript, callbacks, HTML, `eval`, or `Function`.
- For Excel-driven forms, use `FormSchema` rows for component definitions, `Options` rows for static or parent-value options, and `ValidationRules` rows for expressions that evaluate to `true` when valid. Parent edits clear cascading selections; hidden fields are cleared to avoid stale values.
- Return valid JSON when the user asks for JSON. Do not wrap it in custom XML-like tags unless an explicit consumer requires that format.
- Do not impose model temperature, retry counts, or provider-specific structured-output settings unless implementing and testing a real model integration.

## Evaluation expectations

- Use synthetic or minimized applicant data for generation and evaluation unless an approved data policy permits otherwise.
- Cover typical cases, empty/invalid fields, exact age-band boundaries, gaps between bands, and every underwriting outcome. Compare Dry Run results with the backend rule engine; do not infer expected insurance policy.
- Keep quality thresholds explicit and owned by the business/risk stakeholders. A model-based evaluator may assist review but must not be the only release gate.
- Keep prompt/model and schema/rule versions traceable for any candidate that enters a real AI workflow. Do not log raw prompts or outputs containing applicant data.

## Validate and preview

1. Add or update a focused compiler test for schema shape or behavior.
2. Run the UI Engine tests:
   `node --experimental-strip-types --test packages/ui-engine/src/core/expression.test.ts packages/ui-engine/src/core/ast-compiler.test.ts`
3. Run the portal type-check/build:
   `pnpm --filter @my/web-portal build`
4. When changing the source Zod contract, regenerate the shared schema files with
   `pnpm generate:schema-contract` and inspect the generated diff.
5. When schema generation or its API producer changes, run the backend tests with
   `mvn -f apps/backend-server/pom.xml test` and verify the actual `/api/schema/current` response.
6. To inspect the rendered active schema, run the backend and portal, open `/schema-preview`, and use **Reload active schema** after uploading a workbook.

If validation fails, report the exact schema path and error. If a check cannot run, state why. Do not silently drop fields, substitute a static schema, or claim that a failed schema was previewed successfully.