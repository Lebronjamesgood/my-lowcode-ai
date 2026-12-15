const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

export interface UploadRuleResponse {
  ruleVersion: number;
  status: string;
  ruleCount: number;
}

export interface DryRunResponse {
  ruleVersion: number;
  premium: number;
  underwritingResult: string;
  firedRules: number;
  matchedRuleId?: string;
}

export interface CurrentSchemaResponse {
  schemaVersion: number;
  ruleVersion: number;
  schema: unknown;
}

export interface AiRuleCondition {
  field: 'age' | 'coverageAmount' | 'productType' | 'smoker' | 'occupationRisk';
  operator: 'EQ' | 'GT' | 'GTE' | 'LT' | 'LTE';
  value: string | number | boolean;
}

export interface AiRuleDefinition {
  id: string;
  description: string;
  priority: number;
  ruleType: 'DECISION' | 'PREMIUM_MODIFIER';
  conditions: AiRuleCondition[];
  underwritingResult: 'APPROVE' | 'REFER' | 'DECLINE' | null;
  premiumRate: number | null;
  premiumMultiplier: number;
}

export interface AiRuleDraft {
  title: string;
  summary: string;
  assumptions: string[];
  clarificationQuestions: string[];
  rules: AiRuleDefinition[];
}

export interface GeneratedAiRuleDraft {
  draft: AiRuleDraft;
  modelName: string;
}

export interface RuleVersionSummary {
  ruleVersion: number;
  sourceName: string;
  status: string;
  createdAt: string;
}

export interface AiRuleVersionSummary {
  ruleVersion: number;
  modelName: string;
  promptVersion: string;
  contractVersion: string;
  title: string;
  ruleCount: number;
  createdAt: string;
}

export interface CreatedAiRuleVersion {
  ruleVersion: number;
  modelName: string;
  promptVersion: string;
  contractVersion: string;
  title: string;
  ruleCount: number;
  createdAt: string;
}

export interface RuleComparisonRequest {
  excelRuleVersion: number;
  aiRuleVersion: number;
  age: number;
  coverageAmount: number;
  productType: string;
  smoker: boolean;
  occupationRisk: string;
}

export interface RuleComparisonResponse {
  excel: DryRunResponse;
  ai: DryRunResponse;
}

export interface AiSchemaMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiSchemaChatResult {
  title: string;
  assistantMessage: string;
  clarificationQuestions: string[];
  schema: unknown;
  readyForApproval: boolean;
}

export interface AiSchemaVersion {
  versionNo: number;
  title: string;
  modelName: string;
  promptVersion: string;
  contractVersion: string;
  createdAt: string;
}

export interface AiSchemaVersionDetail {
  version: AiSchemaVersion;
  schema: unknown;
}

export interface AiSchemaChatHandlers {
  onStatus: (message: string) => void;
  onMessageChunk: (text: string) => void;
}

interface ApiErrorResponse {
  message?: string;
  details?: string[];
}

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const bodyText = await response.text();
  let body: unknown;

  if (bodyText.length > 0) {
    try {
      body = JSON.parse(bodyText);
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
      if (!response.ok) {
        throw new ApiRequestError(bodyText, response.status);
      }
      throw new ApiRequestError('The server returned a non-JSON response', response.status);
    }
  }

  if (!response.ok) {
    const errorBody = body as ApiErrorResponse | undefined;
    const details = errorBody?.details?.filter(Boolean).join('; ');
    const message = [errorBody?.message, details].filter(Boolean).join(': ');
    throw new ApiRequestError(message || `Request failed with status ${response.status}`, response.status);
  }

  if (body === undefined) {
    throw new ApiRequestError('The server returned an empty response', response.status);
  }
  return body as T;
}

export async function uploadRuleExcel(file: File): Promise<UploadRuleResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/api/rules/upload`, {
    method: 'POST',
    body: formData
  });
  return readResponse<UploadRuleResponse>(response);
}

export async function getCurrentSchema(): Promise<CurrentSchemaResponse> {
  const response = await fetch(`${API_BASE_URL}/api/schema/current`);
  return readResponse<CurrentSchemaResponse>(response);
}

export async function generateAiRuleDraft(
  businessDescription: string,
  businessOnlyConfirmed: boolean
): Promise<GeneratedAiRuleDraft> {
  const response = await fetch(`${API_BASE_URL}/api/rules/ai/drafts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ businessDescription, businessOnlyConfirmed })
  });
  return readResponse<GeneratedAiRuleDraft>(response);
}

export async function createAiRuleVersion(input: {
  businessDescription: string;
  draft: AiRuleDraft;
  businessOnlyConfirmed: boolean;
}): Promise<CreatedAiRuleVersion> {
  const response = await fetch(`${API_BASE_URL}/api/rules/ai/versions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return readResponse<CreatedAiRuleVersion>(response);
}

export async function getAiRuleVersions(): Promise<AiRuleVersionSummary[]> {
  const response = await fetch(`${API_BASE_URL}/api/rules/ai/versions`);
  return readResponse<AiRuleVersionSummary[]>(response);
}

export async function getRuleVersions(): Promise<RuleVersionSummary[]> {
  const response = await fetch(`${API_BASE_URL}/api/rules/versions`);
  return readResponse<RuleVersionSummary[]>(response);
}

export async function compareRules(input: RuleComparisonRequest): Promise<RuleComparisonResponse> {
  const response = await fetch(`${API_BASE_URL}/api/rules/compare`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return readResponse<RuleComparisonResponse>(response);
}

export async function dryRunExcelRuleVersion(
  version: number,
  input: Omit<RuleComparisonRequest, 'excelRuleVersion' | 'aiRuleVersion'>
): Promise<DryRunResponse> {
  const response = await fetch(`${API_BASE_URL}/api/rules/versions/${version}/dry-run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return readResponse<DryRunResponse>(response);
}

export async function dryRunAiRuleVersion(
  version: number,
  input: Omit<RuleComparisonRequest, 'excelRuleVersion' | 'aiRuleVersion'>
): Promise<DryRunResponse> {
  const response = await fetch(`${API_BASE_URL}/api/rules/ai/versions/${version}/dry-run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return readResponse<DryRunResponse>(response);
}

export async function chatAiSchema(
  messages: AiSchemaMessage[],
  currentSchema: unknown,
  businessOnlyConfirmed: boolean,
  handlers: AiSchemaChatHandlers,
  signal: AbortSignal
): Promise<AiSchemaChatResult> {
  const response = await fetch(`${API_BASE_URL}/api/schema/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, currentSchema, businessOnlyConfirmed }),
    signal
  });
  if (!response.ok) {
    return readResponse<AiSchemaChatResult>(response);
  }
  if (!response.body) {
    throw new ApiRequestError('The server did not start a Schema chat stream', response.status);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let eventName = '';
  let dataLines: string[] = [];
  let result: AiSchemaChatResult | undefined;

  function dispatchEvent() {
    if (dataLines.length === 0) {
      eventName = '';
      return;
    }
    const data = JSON.parse(dataLines.join('\n')) as unknown;
    if (eventName === 'status') {
      handlers.onStatus((data as { message?: string }).message ?? '');
    } else if (eventName === 'token') {
      handlers.onMessageChunk((data as { text?: string }).text ?? '');
    } else if (eventName === 'result') {
      result = data as AiSchemaChatResult;
    } else if (eventName === 'error') {
      const error = data as ApiErrorResponse;
      const details = error.details?.filter(Boolean).join('; ');
      throw new ApiRequestError(
        [error.message, details].filter(Boolean).join(': ') || 'AI Schema generation failed',
        response.status
      );
    }
    eventName = '';
    dataLines = [];
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        let line = buffer.slice(0, newline);
        if (line.endsWith('\r')) line = line.slice(0, -1);
        buffer = buffer.slice(newline + 1);
        if (line.length === 0) {
          dispatchEvent();
        } else if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
        newline = buffer.indexOf('\n');
      }
      if (done) break;
    }
    if (buffer.length > 0) {
      if (buffer.startsWith('data:')) dataLines.push(buffer.slice(5).trimStart());
      dispatchEvent();
    }
  } finally {
    reader.releaseLock();
  }

  if (!result) {
    throw new ApiRequestError('The AI Schema stream ended before returning a validated draft', response.status);
  }
  return result;
}

export async function saveAiSchemaVersion(input: {
  title: string;
  schema: unknown;
  approved: boolean;
  businessOnlyConfirmed: boolean;
}): Promise<AiSchemaVersion> {
  const response = await fetch(`${API_BASE_URL}/api/schema/ai/versions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return readResponse<AiSchemaVersion>(response);
}

export async function getAiSchemaVersions(): Promise<AiSchemaVersion[]> {
  const response = await fetch(`${API_BASE_URL}/api/schema/ai/versions`);
  return readResponse<AiSchemaVersion[]>(response);
}

export async function getAiSchemaVersion(versionNo: number): Promise<AiSchemaVersionDetail> {
  const response = await fetch(`${API_BASE_URL}/api/schema/ai/versions/${versionNo}`);
  return readResponse<AiSchemaVersionDetail>(response);
}
