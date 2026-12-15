---
name: Schema and component contract
description: Use when changing form schemas, component props, schema validation, visibility expressions, or the schema preview renderer.
applyTo: 'packages/shared-contract/src/**,packages/ui-engine/src/core/**,packages/ui-engine/src/renderer/**,apps/web-portal/src/pages/schema-preview/**,apps/web-portal/src/pages/component-gallery/**'
---

# Schema and component contract

- `packages/shared-contract/src/catalog.ts` is the source of truth for supported component types and their props. Keep component props strict; update the catalog, AST compiler, renderer, and focused tests together when adding or changing a component.
- Validate incoming schema data with `compilePageDefinition` from `packages/ui-engine/src/core/ast-compiler.ts`. Do not trust AI-generated or API-provided JSON because it appears well-formed.
- Use only the visibility-expression DSL implemented in `packages/ui-engine/src/core/expression.ts`. Do not add `eval`, `Function`, arbitrary callbacks, HTML, or executable strings to schema data.
- Cascading `SelectInput` options must reference an existing choice field, define options for each parent value, and clear all descendant selections when a parent changes. Keep `visibleWhen` and `validationRules` inside the same safe expression DSL; expressions must not use JavaScript or function calls.
- Keep field identifiers compatible with the current contracts: node IDs use the AST compiler's ID pattern; optional `fieldName` values use the catalog's pattern. Preserve backend `ruleBindings` field names when rendering or submitting a preview.
- Underwriting outcomes and premium rates are rule outputs/metadata. Do not turn them into applicant-editable inputs or reimplement the authoritative calculation in the browser.
- Do not assume one numeric `min`/`max` range represents all eligible values when rule bands contain gaps. Preserve the eligible ranges or ensure the backend rejects uncovered values, and test both sides of each boundary.
- If an LLM is added to generate schemas, treat its result as a draft: validate it on the server, keep it linked to an immutable rule version, and require authorized review before production activation.
- Keep `/component-gallery` examples synthetic and local-only; nested address and repeatable-group values are frontend form state and are not automatically accepted by the current Dry Run API.
- When changing the schema shape, check the backend producer in `apps/backend-server/src/main/java/com/my/service/schema/SchemaVersionService.java` and verify the actual `/api/schema/current` response against the compiler.
- For a schema or renderer behavior change, run:
  - `node --experimental-strip-types --test packages/ui-engine/src/core/expression.test.ts packages/ui-engine/src/core/ast-compiler.test.ts`
  - `pnpm --filter @my/web-portal build`
- If the implementation, generated contract, tests, or this guidance disagree, inspect the generator and runtime path, report the mismatch, and do not silently change schema or business semantics to make them agree.
- Report the exact checks run and their outcomes. If a required check cannot run, state the blocker; do not imply that a build, backend response, or visual preview was verified when it was not.

Do not assume XState, OpenAI strict-mode constraints, JSON Schema export, or an AI retry pipeline exists in this repository; confirm dependencies and implementation before introducing guidance that relies on them.