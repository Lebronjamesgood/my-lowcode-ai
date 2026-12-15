import { useEffect, useState, type FormEvent } from 'react';
import {
  compareRules,
  createAiRuleVersion,
  dryRunAiRuleVersion,
  dryRunExcelRuleVersion,
  generateAiRuleDraft,
  getAiRuleVersions,
  getRuleVersions,
  uploadRuleExcel,
  type AiRuleDraft,
  type AiRuleVersionSummary,
  type DryRunResponse,
  type RuleComparisonResponse,
  type RuleVersionSummary,
  type UploadRuleResponse
} from '../../api/devToolsApi';
import { SchemaPreviewPage } from '../schema-preview/SchemaPreviewPage';
import './DevToolsPage.css';

type Action = 'upload' | 'aiDraft' | 'aiSave' | 'compare' | 'singleRun';

export function DevToolsPage({ mode = 'all' }: { mode?: 'all' | 'excel' | 'ai-rules' }) {
  const [file, setFile] = useState<File | null>(null);
  const [loadingAction, setLoadingAction] = useState<Action | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [uploadResult, setUploadResult] = useState<UploadRuleResponse | null>(null);
  const [businessDescription, setBusinessDescription] = useState('');
  const [businessOnlyConfirmed, setBusinessOnlyConfirmed] = useState(false);
  const [generatedDraft, setGeneratedDraft] = useState<{ draft: AiRuleDraft; modelName: string } | null>(null);
  const [aiRuleVersions, setAiRuleVersions] = useState<AiRuleVersionSummary[]>([]);
  const [excelRuleVersions, setExcelRuleVersions] = useState<RuleVersionSummary[]>([]);
  const [selectedAiRuleVersion, setSelectedAiRuleVersion] = useState('');
  const [selectedExcelRuleVersion, setSelectedExcelRuleVersion] = useState('');
  const [comparisonAge, setComparisonAge] = useState('35');
  const [comparisonCoverage, setComparisonCoverage] = useState('100000');
  const [comparisonProduct, setComparisonProduct] = useState('TERM_LIFE');
  const [comparisonSmoker, setComparisonSmoker] = useState(false);
  const [comparisonOccupation, setComparisonOccupation] = useState('LOW');
  const [comparisonResult, setComparisonResult] = useState<RuleComparisonResponse | null>(null);
  const [singleRunResult, setSingleRunResult] = useState<{ source: 'Excel' | 'AI'; result: DryRunResponse } | null>(null);

  useEffect(() => {
    if (mode === 'excel') return;
    void refreshRuleVersions().catch(error => {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load rule versions.');
    });
  }, [mode]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setErrorMessage('Choose an .xlsx workbook first.');
      return;
    }

    await runAction('upload', async () => {
      const result = await uploadRuleExcel(file);
      setUploadResult(result);
      await refreshRuleVersions(result.ruleVersion);
    });
  }

  async function handleGenerateAiDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!businessDescription.trim()) {
      setErrorMessage('Describe the business rule requirements first.');
      return;
    }

    await runAction('aiDraft', async () => {
      setGeneratedDraft(null);
      setGeneratedDraft(await generateAiRuleDraft(businessDescription.trim(), businessOnlyConfirmed));
    });
  }

  async function handleSaveAiDraft() {
    if (!generatedDraft) return;
    if (generatedDraft.draft.clarificationQuestions.length > 0) {
      setErrorMessage('Answer the clarification questions and generate a new draft before saving.');
      return;
    }

    await runAction('aiSave', async () => {
      const saved = await createAiRuleVersion({
        businessDescription: businessDescription.trim(),
        draft: generatedDraft.draft,
        businessOnlyConfirmed
      });
      await refreshRuleVersions(undefined, saved.ruleVersion);
      setGeneratedDraft(null);
      setStatusMessage(`Saved AI rule version v${saved.ruleVersion}. It remains separate from the active Excel rules.`);
    });
  }

  async function handleCompareRules(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ageValue = Number(comparisonAge);
    const coverageValue = Number(comparisonCoverage);
    if (!selectedExcelRuleVersion || !selectedAiRuleVersion) {
      setErrorMessage('Select both an Excel version and an AI version to compare.');
      return;
    }
    if (!Number.isInteger(ageValue) || ageValue < 0 || ageValue > 120 ||
        !Number.isFinite(coverageValue) || coverageValue <= 0) {
      setErrorMessage('Enter a valid age and coverage amount for the comparison.');
      return;
    }

    await runAction('compare', async () => {
      setComparisonResult(await compareRules({
        excelRuleVersion: Number(selectedExcelRuleVersion),
        aiRuleVersion: Number(selectedAiRuleVersion),
        age: ageValue,
        coverageAmount: coverageValue,
        productType: comparisonProduct,
        smoker: comparisonSmoker,
        occupationRisk: comparisonOccupation
      }));
    });
  }

  async function handleSingleRun(source: 'Excel' | 'AI') {
    const versionText = source === 'Excel' ? selectedExcelRuleVersion : selectedAiRuleVersion;
    const ageValue = Number(comparisonAge);
    const coverageValue = Number(comparisonCoverage);
    if (!versionText) {
      setErrorMessage(`Select an ${source} rule version first.`);
      return;
    }
    if (!Number.isInteger(ageValue) || ageValue < 0 || ageValue > 120 ||
        !Number.isFinite(coverageValue) || coverageValue <= 0) {
      setErrorMessage('Enter a valid age and coverage amount for the rule test.');
      return;
    }

    await runAction('singleRun', async () => {
      const input = {
        age: ageValue,
        coverageAmount: coverageValue,
        productType: comparisonProduct,
        smoker: comparisonSmoker,
        occupationRisk: comparisonOccupation
      };
      const result = source === 'Excel'
        ? await dryRunExcelRuleVersion(Number(versionText), input)
        : await dryRunAiRuleVersion(Number(versionText), input);
      setSingleRunResult({ source, result });
    });
  }

  async function refreshRuleVersions(preferredExcelVersion?: number, preferredAiVersion?: number) {
    const [excelVersions, aiVersions] = await Promise.all([
      getRuleVersions(),
      getAiRuleVersions()
    ]);
    setExcelRuleVersions(excelVersions);
    setAiRuleVersions(aiVersions);
    setSelectedExcelRuleVersion(current =>
      preferredExcelVersion?.toString() ??
      (excelVersions.some(version => version.ruleVersion.toString() === current)
        ? current
        : excelVersions.find(version => version.status === 'ACTIVE')?.ruleVersion.toString() ??
          excelVersions[0]?.ruleVersion.toString() ?? '')
    );
    setSelectedAiRuleVersion(current =>
      preferredAiVersion?.toString() ??
      (aiVersions.some(version => version.ruleVersion.toString() === current)
        ? current
        : aiVersions[0]?.ruleVersion.toString() ?? '')
    );
  }

  async function runAction(action: Action, operation: () => Promise<void>) {
    setLoadingAction(action);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await operation();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The request failed.');
    } finally {
      setLoadingAction(null);
    }
  }

  return (
    <main className="dev-tools">
      <header className="dev-tools__header">
        <p className="dev-tools__eyebrow">MVP integration workbench</p>
        <h1>{mode === 'excel' ? 'Excel rule tools' : mode === 'ai-rules' ? 'AI rule workbench' : 'Insurance platform DevTools'}</h1>
        <p>
          {mode === 'excel'
            ? 'Upload and test Excel rule versions. This workflow remains independent from AI-generated schemas.'
            : mode === 'ai-rules'
              ? 'Generate reviewable AI rule drafts and compare them with Excel rule versions.'
              : 'Upload Excel rules or generate a reviewable AI rule draft, then compare versions using the same quote inputs.'}
        </p>
        <nav className="dev-tools__page-nav">
          <a href="/dev-tools">All workflows</a>
          <a href="/dev-tools/excel">Excel rules</a>
          <a href="/dev-tools/ai-schema">AI Schema builder</a>
          <a href="/dev-tools/ai-rules">AI rule comparison</a>
        </nav>
      </header>

      {errorMessage && (
        <div className="dev-tools__error" role="alert">
          {errorMessage}
        </div>
      )}
      {statusMessage && <div className="dev-tools__success" role="status">{statusMessage}</div>}

      <section className="dev-tools__grid" aria-label="Backend API tools">
        {mode !== 'ai-rules' && <>
        <article className="dev-tools__card">
          <span className="dev-tools__step">01</span>
          <h2>Upload underwriting rules</h2>
          <p>
            Upload an <code>.xlsx</code> file with columns{' '}
            <code>min_age, max_age, premium_rate, underwriting_result</code>.
          </p>
          <form onSubmit={handleUpload}>
            <label className="dev-tools__label" htmlFor="rule-file">Excel workbook</label>
            <input
              id="rule-file"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={event => {
                setFile(event.currentTarget.files?.[0] ?? null);
                setUploadResult(null);
              }}
            />
            <button type="submit" disabled={loadingAction !== null}>
              {loadingAction === 'upload' ? 'Uploading and compiling…' : 'Upload and activate'}
            </button>
          </form>
          {uploadResult && (
            <ResultPanel title="Rule version activated" value={uploadResult} />
          )}
        </article>

        </>}

        {mode !== 'excel' && <>
        <article className="dev-tools__card">
          <span className="dev-tools__step">02</span>
          <h2>AI natural-language rules</h2>
          <p>
            Describe requirements only; do not include applicant personal or health information.
            The model proposes a constrained rule draft. The server validates and compiles it,
            but saving creates a separate non-active AI rule version.
          </p>
          <form onSubmit={handleGenerateAiDraft}>
            <label className="dev-tools__label" htmlFor="ai-rule-description">Business rule description</label>
            <textarea
              id="ai-rule-description"
              rows={6}
              maxLength={4000}
              value={businessDescription}
              placeholder="Example: For term life, applicants aged 18–60 are eligible at the stated base rate. Applicants who smoke use the stated surcharge factor..."
              onChange={event => {
                setBusinessDescription(event.currentTarget.value);
                setGeneratedDraft(null);
                setComparisonResult(null);
              }}
              required
            />
            <p className="dev-tools__hint">
              Configure the backend with AI_BASE_URL, AI_MODEL and AI_API_KEY. DeepSeek and Qwen
              OpenAI-compatible endpoints can be selected using environment configuration.
            </p>
            <label className="dev-tools__checkbox">
              <input
                type="checkbox"
                checked={businessOnlyConfirmed}
                onChange={event => {
                  setBusinessOnlyConfirmed(event.currentTarget.checked);
                  setGeneratedDraft(null);
                }}
                required
              />
              I confirm this contains business rules only, with no applicant or customer data.
            </label>
            <button type="submit" disabled={loadingAction !== null || !businessOnlyConfirmed}>
              {loadingAction === 'aiDraft' ? 'Generating draft…' : 'Generate AI rule draft'}
            </button>
          </form>
          {generatedDraft && (
            <div className="dev-tools__result">
              <h3>{generatedDraft.draft.title}</h3>
              <p>{generatedDraft.draft.summary}</p>
              <p>Model: <code>{generatedDraft.modelName}</code></p>
              {generatedDraft.draft.assumptions.length > 0 && (
                <>
                  <h4>Assumptions to review</h4>
                  <ul>{generatedDraft.draft.assumptions.map(item => <li key={item}>{item}</li>)}</ul>
                </>
              )}
              {generatedDraft.draft.clarificationQuestions.length > 0 && (
                <div className="dev-tools__warning" role="status">
                  <strong>Clarification needed; this draft cannot be saved yet.</strong>
                  <ul>{generatedDraft.draft.clarificationQuestions.map(item => <li key={item}>{item}</li>)}</ul>
                </div>
              )}
              <div className="dev-tools__rule-list">
                {generatedDraft.draft.rules.map(rule => (
                  <article key={rule.id}>
                    <strong>Priority {rule.priority} · {rule.ruleType}: {rule.description}</strong>
                    <p>
                      Conditions: {rule.conditions.map(condition =>
                        `${condition.field} ${condition.operator} ${String(condition.value)}`
                      ).join(' AND ')}
                    </p>
                    {rule.ruleType === 'DECISION' ? (
                      <p>{rule.underwritingResult} · base rate {rule.premiumRate}</p>
                    ) : (
                      <p>Premium factor × {rule.premiumMultiplier}</p>
                    )}
                  </article>
                ))}
              </div>
              <details>
                <summary>Inspect structured rule JSON</summary>
                <pre>{JSON.stringify(generatedDraft.draft, null, 2)}</pre>
              </details>
              <button
                type="button"
                disabled={loadingAction !== null || generatedDraft.draft.clarificationQuestions.length > 0}
                onClick={() => void handleSaveAiDraft()}
              >
                {loadingAction === 'aiSave' ? 'Validating and saving…' : 'Confirm and save AI rule version'}
              </button>
            </div>
          )}
        </article>

        <article className="dev-tools__card">
          <span className="dev-tools__step">03</span>
          <h2>Compare Excel and AI versions</h2>
          <p>
            Both rule sets receive the same input object. The current Excel age-band rules only use
            age and coverage; product, smoker, and occupation conditions are supported by the AI rule DSL.
            Comparison does not activate either version.
          </p>
          <form onSubmit={handleCompareRules}>
            <label className="dev-tools__label" htmlFor="excel-rule-version">Excel rule version</label>
            <select
              id="excel-rule-version"
              value={selectedExcelRuleVersion}
              onChange={event => setSelectedExcelRuleVersion(event.currentTarget.value)}
              required
            >
              <option value="">Select an Excel version</option>
              {excelRuleVersions.map(version => (
                <option key={version.ruleVersion} value={version.ruleVersion}>
                  v{version.ruleVersion} · {version.sourceName} · {version.status}
                </option>
              ))}
            </select>

            <label className="dev-tools__label" htmlFor="ai-rule-version">AI rule version</label>
            <select
              id="ai-rule-version"
              value={selectedAiRuleVersion}
              onChange={event => setSelectedAiRuleVersion(event.currentTarget.value)}
              required
            >
              <option value="">Select an AI version</option>
              {aiRuleVersions.map(version => (
                <option key={version.ruleVersion} value={version.ruleVersion}>
                  v{version.ruleVersion} · {version.title} · {version.modelName}
                </option>
              ))}
            </select>

            <label className="dev-tools__label" htmlFor="comparison-age">Age</label>
            <input id="comparison-age" type="number" min="0" max="120" value={comparisonAge} onChange={event => setComparisonAge(event.currentTarget.value)} required />
            <label className="dev-tools__label" htmlFor="comparison-coverage">Coverage amount</label>
            <input id="comparison-coverage" type="number" min="0.01" max="1000000000" step="0.01" value={comparisonCoverage} onChange={event => setComparisonCoverage(event.currentTarget.value)} required />
            <label className="dev-tools__label" htmlFor="comparison-product">Product type</label>
            <input id="comparison-product" type="text" maxLength={60} value={comparisonProduct} onChange={event => setComparisonProduct(event.currentTarget.value)} required />
            <label className="dev-tools__checkbox">
              <input type="checkbox" checked={comparisonSmoker} onChange={event => setComparisonSmoker(event.currentTarget.checked)} />
              Smoker
            </label>
            <label className="dev-tools__label" htmlFor="comparison-occupation">Occupation risk</label>
            <select id="comparison-occupation" value={comparisonOccupation} onChange={event => setComparisonOccupation(event.currentTarget.value)}>
              <option value="LOW">Low</option>
              <option value="MODERATE">Moderate</option>
              <option value="HIGH">High</option>
            </select>
            <button type="submit" disabled={loadingAction !== null || excelRuleVersions.length === 0 || aiRuleVersions.length === 0}>
              {loadingAction === 'compare' ? 'Comparing…' : 'Run side-by-side comparison'}
            </button>
            <div className="dev-tools__run-actions">
              <button type="button" disabled={loadingAction !== null || !selectedExcelRuleVersion} onClick={() => void handleSingleRun('Excel')}>
                Run selected Excel version only
              </button>
              <button type="button" disabled={loadingAction !== null || !selectedAiRuleVersion} onClick={() => void handleSingleRun('AI')}>
                Run selected AI version only
              </button>
            </div>
          </form>
          {singleRunResult && (
            <ComparisonPanel
              title={`${singleRunResult.source} rules v${singleRunResult.result.ruleVersion}`}
              result={singleRunResult.result}
            />
          )}
          {comparisonResult && (
            <div className="dev-tools__comparison" aria-live="polite">
              <ComparisonPanel title={`Excel rules v${comparisonResult.excel.ruleVersion}`} result={comparisonResult.excel} />
              <ComparisonPanel title={`AI rules v${comparisonResult.ai.ruleVersion}`} result={comparisonResult.ai} />
            </div>
          )}
          {comparisonResult && (
            <p className="dev-tools__comparison-summary" aria-live="polite">
              Premium difference (AI − Excel):{' '}
              {(comparisonResult.ai.premium - comparisonResult.excel.premium).toFixed(2)}.
              {' '}Underwriting results {comparisonResult.ai.underwritingResult === comparisonResult.excel.underwritingResult
                ? 'match'
                : 'differ'}.
            </p>
          )}
        </article>
        </>}
      </section>
      {mode === 'excel' && (
        <SchemaPreviewPage refreshKey={uploadResult?.ruleVersion ?? null} />
      )}
    </main>
  );
}

function ComparisonPanel({ title, result }: { title: string; result: DryRunResponse }) {
  return (
    <section>
      <h3>{title}</h3>
      <dl>
        <div><dt>Premium</dt><dd>{result.premium.toFixed(2)}</dd></div>
        <div><dt>Underwriting</dt><dd>{result.underwritingResult}</dd></div>
        <div><dt>Matched rule</dt><dd>{result.matchedRuleId || 'No match'}</dd></div>
        <div><dt>Fired rules</dt><dd>{result.firedRules}</dd></div>
      </dl>
    </section>
  );
}

interface ResultPanelProps {
  title: string;
  value: unknown;
}

function ResultPanel({ title, value }: ResultPanelProps) {
  return (
    <div className="dev-tools__result" aria-live="polite">
      <h3>{title}</h3>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
