---
name: Production AI application engineering
description: Use when adding or changing model calls, retrieval, AI tools, generated schemas, evaluations, or production AI behavior in the insurance platform.
applyTo: 'apps/backend-server/src/main/java/com/my/service/ai/**,apps/backend-server/src/main/java/com/my/service/schema/**,apps/backend-server/src/main/java/com/my/service/rule/**,apps/backend-server/src/main/java/com/my/web/**,packages/shared-contract/src/**,packages/ui-engine/src/core/**,apps/web-portal/src/pages/schema-preview/**'
---

# Production AI application engineering

These controls apply when a change introduces or modifies runtime AI behavior. The current MVP does not have a production LLM schema-generation flow; do not describe planned controls as implemented.

## Authority and workflow

- Start with deterministic code and the smallest workflow that meets the requirement. Add an autonomous agent only when a fixed workflow cannot meet it.
- Treat model output as an untrusted proposal. The model must not set underwriting outcomes, calculate premiums, authorize access, activate rules, or publish a production schema.
- Keep underwriting and premium calculations in the backend Drools/rule services. Do not duplicate authoritative decisions in prompts or browser code.
- If an AI-generated artifact can reach production, persist it as a draft, validate it server-side, show a diff/preview, and require an explicit authorized human approval before activation. Do not silently change the MVP Excel upload activation behavior while adding an AI path.
- Verify current behavior in implementation, tests, and configuration before describing it as implemented; this guidance is not evidence that a planned control or workflow exists. If code and documentation disagree, report the discrepancy and follow verified behavior rather than silently relying on stale documentation.
- Do not infer insurance, underwriting, eligibility, or pricing policy from examples, field names, or model output. Locate an authoritative rule or business source; if one is unavailable and the choice affects behavior, ask for clarification or explicitly leave the policy decision unresolved.

## Trust and security boundaries

- Treat user text, Excel contents, retrieved documents, model output, and tool results as untrusted data. Prompt wording is not an authorization or validation mechanism.
- Constrain model output to a versioned schema, then independently validate it and its business invariants in application code before use or persistence. Reject invalid output explicitly; never fall back silently to a static or success-shaped result.
- Expose only narrowly scoped, allow-listed tools. Enforce authentication, authorization, input validation, and side-effect checks in the tool/service itself. Require explicit human confirmation for high-impact or irreversible actions.
- Do not pass applicant PII, credentials, or confidential workbook data to a model provider unless the data classification, purpose, region, retention, and provider processing terms have been approved. Use synthetic or minimized data by default.
- Redact prompts, completions, retrieved text, tool arguments, and tool results from logs and traces unless an approved data policy explicitly permits them. Record safe correlation and version metadata instead.
- Model guardrails supplement deterministic validation and access control; they do not replace either.

## Evaluation and release gates

- Maintain a versioned, representative golden dataset for every production AI task. Include normal cases, boundary cases, ambiguous requests, invalid outputs, adversarial/prompt-injection inputs, and tool failures where applicable.
- Separate deterministic unit/contract/integration tests from probabilistic model-quality evaluations. Evaluate the complete path, including retrieval, tool selection and arguments, schema compilation, rendering, and downstream rule results.
- Use task-specific metrics such as schema validity, field/rule-binding correctness, groundedness, tool-call correctness, policy violations, latency, and cost. Define release thresholds with the business and risk owners; do not invent universal pass rates.
- Do not use an LLM judge as the sole release gate. Require human review for insurance, underwriting, compliance, or other consequential policy changes.
- Version and record the model/provider, prompt or template, output-contract version, rule/schema version, and evaluation dataset used for a candidate. Re-run relevant evaluations when any of these change.
- Roll out new model or prompt behavior gradually where supported, monitor it against the baseline, and keep a tested rollback path. Never make a prompt/model change silently alter rule-engine decisions.

## Runtime and operations

- Bound request duration, model/tool iterations, token or cost budget, and concurrency. Retry only transient failures with bounded backoff; do not retry authorization, contract, or policy failures as if they were transient.
- Define explicit behavior for timeouts, rate limits, provider outages, malformed output, and unavailable retrieval/tools. Fail closed for invalid or high-impact decisions.
- Emit privacy-safe telemetry for correlation ID, model/prompt/contract versions, rule/schema versions, outcome category, validation result, latency, token/cost usage, and failure reason.
- Monitor both conventional service health and AI quality signals. Alerts need an owner and a documented response; a passing model-quality score does not replace operational health checks.

## Insurance-specific verification

- Verify that generated fields bind to the exact backend request fields and that `sourceRuleVersion` matches the rule version used by the preview or Dry Run.
- Test every rule boundary and any gaps between age bands. A single `min`/`max` input range must not imply that uncovered ages have a valid rule.
- Compare preview/Dry Run outcomes with the authoritative rule engine; never let a model-generated explanation or score override the engine result.
- Report the exact AI-related tests or evaluations run, their results, and any checks not run. Do not represent a probabilistic evaluation, mocked provider, or unit test as proof of end-to-end production behavior.

## Reference guidance

- [OpenAI Agents SDK guardrails](https://openai.github.io/openai-agents-python/guardrails/) and [tracing](https://openai.github.io/openai-agents-python/tracing/)
- [Microsoft AI workload testing](https://learn.microsoft.com/en-us/azure/well-architected/ai/test) and [operations](https://learn.microsoft.com/en-us/azure/well-architected/ai/operations)
- [AWS Well-Architected Generative AI Lens](https://docs.aws.amazon.com/wellarchitected/latest/generative-ai-lens/generative-ai-lens.html)
