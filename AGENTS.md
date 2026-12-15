# my Low-Code AI Platform

## Current repository shape

- `apps/web-portal`: React, TypeScript, and Vite application. `/dev-tools` is the workflow index, `/dev-tools/excel` contains Excel tools and the active Excel-derived schema preview, `/dev-tools/ai-rules` compares AI and Excel rules, and `/dev-tools/ai-schema` is the single-session conversational Schema builder. `/component-gallery` previews supported controls with synthetic data.
- `apps/backend-server`: Spring Boot 3, PostgreSQL, Apache POI, and Drools services.
- `packages/shared-contract`: Zod component and prop contracts.
- `packages/ui-engine`: schema AST validation, safe visibility-expression interpreter, and React renderer.
- `samples`: example workbooks.

The rule importer reads the first worksheet for age bands. When present, `FormSchema`, `Options`, and `ValidationRules` worksheets provide the UI form definition, static/cascading options, and safe boolean-DSL field validations; the backend checks component/option structure and the UI AST compiler validates the complete schema before rendering. The active Excel quote Dry Run still consumes only `age` and `coverageAmount`.

DevTools also supports AI-generated rule drafts through an OpenAI-compatible chat-completions endpoint. Configure `AI_BASE_URL`, `AI_MODEL`, and `AI_API_KEY` on the backend (for example, DeepSeek or Qwen compatible endpoints). The model may only propose the allow-listed age, coverage, product, smoker, and occupation rule DSL; the backend validates it and compiles Drools. AI rule versions are stored separately, never auto-activated, and can be dry-run independently or compared with a selected Excel version using the same sample inputs. Do not send applicant/customer data in natural-language rule descriptions.

Treat the code and package manifests as the source of truth. This is an MVP: do not assume planned XState, Spring AI schema generation, gray release, JSON Schema export, Turborepo, or a Maven wrapper exists unless it has been added and verified. The current AI connection is a small OpenAI-compatible rule-draft client, not Spring AI or an AI form-schema generator.

## Accuracy and maintenance

- Treat implementation and tests as the evidence for runtime behavior, package manifests as the evidence for dependencies and scripts, and generated files as outputs of their documented generators. Do not resolve a documentation/code conflict by guessing; verify it and report the discrepancy.
- Do not infer insurance, underwriting, eligibility, or pricing policy from field names, examples, or model output. Use an authoritative project/business source; if a material rule or expected result is unspecified, ask for clarification or state the limitation instead of inventing it.
- Treat the repository-shape and feature descriptions above as a guide, not proof that a feature is currently wired end to end. Verify the relevant implementation before relying on them, and update this file when a change makes a stated fact stale.
- Keep behavior, environment, and validation instructions updated when changing the corresponding feature or workflow. Do not record credentials, applicant data, or other secrets in documentation or fixtures.

The AI Schema builder uses the existing Zod page contract as the source for generated Draft 2020-12 JSON Schema files. Regenerate them with `pnpm generate:schema-contract`; Maven packages these shared files for authoritative server-side validation. Java additionally checks cross-field invariants and the safe visibility/validation expression grammar. Chat messages and the last valid draft are saved only in the current tab's `sessionStorage` with a seven-day inactivity expiry; closing the tab clears them, and preview form values are never stored. Approved drafts are saved separately as `ai_schema_version` records, never linked to or activated with an Excel rule version. The model streams a plain-language response, then proposes allow-listed node add/replace/remove operations; every resulting draft is validated before preview. Do not send applicant/customer data in Schema chat.

## Commands

Run commands from the repository root:

- Start the portal: `pnpm --filter @my/web-portal dev`
- Build and type-check the portal: `pnpm --filter @my/web-portal build`
- Test the UI engine: `node --experimental-strip-types --test packages/ui-engine/src/core/expression.test.ts packages/ui-engine/src/core/ast-compiler.test.ts`
- Test AI Schema frontend rendering: `pnpm --filter @my/web-portal test:ai-schema-renderer` (compiles and renders the shared all-components fixture)
- Test the backend: `mvn -f apps/backend-server/pom.xml test` (requires JDK 17+ and Maven; there is no checked-in Maven wrapper).

The root `pnpm test` script is a placeholder, not a test suite. Run the narrowest relevant checks and report commands that could not be run.

## Engineering constraints

- Keep changes focused and follow existing module boundaries; update tests when behavior changes.
- Keep schemas data-only. Validate with the Zod catalog and AST compiler; never add `eval`, `Function`, or executable AI-generated content.
- Treat underwriting and premium calculation as backend rule-engine decisions. The browser may preview schema metadata but must not become the source of truth.
- Excel rule inputs must remain validated before DRL compilation and activation. Do not bypass rule validation or silently activate invalid rules.
- Never log credentials, uploaded workbook contents, or unnecessary applicant data.
- When changing schema/component contracts, read `.github/instructions/schema-contract.instructions.md`. For schema-generation workflows, use `.github/skills/schema-gen/SKILL.md`.
- When introducing or changing model calls, retrieval, AI tools, or AI-generated production artifacts, follow `.github/instructions/ai-application.instructions.md`. Keep model output advisory; deterministic services retain business authority.
- Before finishing, report the files or behavior changed, the exact validation commands run and their outcomes, and any relevant checks not run with the reason. Do not claim a build, test, API response, or preview succeeded unless it was actually verified.