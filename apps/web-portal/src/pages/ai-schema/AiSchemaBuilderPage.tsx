import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  chatAiSchema,
  getAiSchemaVersion,
  getAiSchemaVersions,
  saveAiSchemaVersion,
  type AiSchemaChatResult,
  type AiSchemaMessage,
  type AiSchemaVersion
} from '../../api/devToolsApi';
import {
  compilePageDefinition,
  PageSchemaCompileError,
  type CompiledPage,
  type PageDefinition
} from '../../../../../packages/ui-engine/src/core/ast-compiler.ts';
import type { FormValue } from '../../../../../packages/ui-engine/src/renderer/form-value.ts';
import { SchemaFormRenderer } from '../../../../../packages/ui-engine/src/renderer/SchemaFormRenderer.tsx';
import './AiSchemaBuilderPage.css';

type ChatMessage = AiSchemaMessage & { clarificationQuestions?: string[] };
type FormValues = Record<string, FormValue>;

const EMPTY_SCHEMA: PageDefinition = { schemaVersion: 1, nodes: [] };
const SESSION_STORAGE_KEY = 'my.ai-schema-session.v1';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1_000;

interface StoredConversation {
  version: 1;
  expiresAt: number;
  messages: ChatMessage[];
  schema: PageDefinition;
  schemaTitle: string;
  readyForApproval: boolean;
}

export function AiSchemaBuilderPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [schema, setSchema] = useState<PageDefinition>(EMPTY_SCHEMA);
  const [compiledPage, setCompiledPage] = useState<CompiledPage>(() => compilePageDefinition(EMPTY_SCHEMA));
  const [values, setValues] = useState<FormValues>({});
  const [input, setInput] = useState('');
  const [businessOnlyConfirmed, setBusinessOnlyConfirmed] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [progress, setProgress] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [readyForApproval, setReadyForApproval] = useState(false);
  const [schemaTitle, setSchemaTitle] = useState('AI form draft');
  const [versions, setVersions] = useState<AiSchemaVersion[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingVersion, setIsLoadingVersion] = useState<number | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('本会话自动保存在当前标签页，7 天后过期；关闭标签页会清除。');
  const controllerRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const hasFields = useMemo(
    () => compiledPage.nodes.some(node => node.type !== 'Section'),
    [compiledPage]
  );

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!saved) return;

      const stored: unknown = JSON.parse(saved);
      if (!isStoredConversation(stored)) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        setErrorMessage('已保存的临时会话格式无效，已清除。请重新开始。');
        return;
      }
      if (stored.expiresAt <= Date.now()) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
        setSessionNotice('上次会话已过期并清除；可以开始新的会话。');
        return;
      }

      if ('sourceRuleVersion' in stored.schema || 'ruleBindings' in stored.schema) {
        throw new Error('AI session contains Excel-only schema metadata');
      }
      const page = compilePageDefinition(stored.schema);
      setMessages(stored.messages);
      setSchema(stored.schema);
      setCompiledPage(page);
      setValues(createInitialValues(page));
      setSchemaTitle(stored.schemaTitle);
      setReadyForApproval(stored.readyForApproval);
      setSessionNotice('已恢复当前标签页中的临时会话；最后一次有效 Schema 已重新校验。');
    } catch (error) {
      setErrorMessage(error instanceof Error
        ? `无法恢复临时会话：${error.message}`
        : '无法恢复临时会话。');
      try {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        setErrorMessage('无法恢复或清除临时会话，请关闭此标签页后重新打开。');
      }
    } finally {
      setIsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    const hasConversation = messages.length > 0 || schema.nodes.length > 0;
    if (!hasConversation) {
      try {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        setErrorMessage('无法清除当前标签页中的临时会话。');
      }
      return;
    }

    const timeoutId = window.setTimeout(() => {
      const stored: StoredConversation = {
        version: 1,
        expiresAt: Date.now() + SESSION_TTL_MS,
        messages,
        schema,
        schemaTitle,
        readyForApproval
      };
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored));
        setSessionNotice('自动保存已开启：仅限当前标签页，7 天无更新后过期；表单预览值不会保存。');
      } catch (error) {
        setErrorMessage(error instanceof Error
          ? `无法保存临时会话：${error.message}`
          : '无法保存临时会话。');
      }
    }, 300);
    return () => window.clearTimeout(timeoutId);
  }, [isHydrated, messages, readyForApproval, schema, schemaTitle]);

  useEffect(() => {
    void refreshVersions();
  }, []);

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = input.trim();
    if (!content || isStreaming || !businessOnlyConfirmed) return;

    const chatMessages: ChatMessage[] = [
      ...messages,
      { role: 'user', content },
      { role: 'assistant', content: '' }
    ];
    const nextMessages = chatMessages.slice(-100);
    const conversation = nextMessages
      .slice(0, -1)
      .slice(-16)
      .map(message => ({
        role: message.role,
        content: [
          message.content,
          ...(message.clarificationQuestions?.length
            ? [`Questions to clarify:\n- ${message.clarificationQuestions.join('\n- ')}`]
            : [])
        ].filter(Boolean).join('\n\n').slice(0, 4_000)
      }));
    setMessages(nextMessages);
    setInput('');
    setErrorMessage('');
    setStatusMessage('');
    setProgress('正在连接 AI…');
    setIsStreaming(true);

    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const result = await chatAiSchema(
        conversation,
        schema,
        businessOnlyConfirmed,
        {
          onStatus: setProgress,
          onMessageChunk: chunk => {
            setMessages(current => current.map((message, index) =>
              index === current.length - 1 && message.role === 'assistant'
                ? { ...message, content: message.content + chunk }
                : message
            ));
          }
        },
        controller.signal
      );
      applyChatResult(result);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        const message = error instanceof Error ? error.message : 'Schema conversation failed.';
        setErrorMessage(message);
        setMessages(current => current.map((item, index) =>
          index === current.length - 1 && item.role === 'assistant'
            ? { ...item, content: `本轮没有应用修改。请根据错误信息修正后重试：\n${message}` }
            : item
        ));
      } else {
        setMessages(current => current.map((item, index) =>
          index === current.length - 1 && item.role === 'assistant'
            ? { ...item, content: '本轮生成已停止，未应用任何 Schema 修改。' }
            : item
        ));
      }
    } finally {
      controllerRef.current = null;
      setIsStreaming(false);
      setProgress('');
      requestAnimationFrame(() => chatEndRef.current?.scrollIntoView({ block: 'nearest' }));
    }
  }

  function applyChatResult(result: AiSchemaChatResult) {
    try {
      const page = compilePageDefinition(result.schema);
      const nextSchema = result.schema as PageDefinition;
      setSchema(nextSchema);
      setCompiledPage(page);
      setValues(createInitialValues(page));
      setSchemaTitle(result.title);
      setReadyForApproval(result.readyForApproval);
      setMessages(current => current.map((message, index) =>
        index === current.length - 1 && message.role === 'assistant'
          ? {
              ...message,
              content: result.assistantMessage,
              clarificationQuestions: result.clarificationQuestions
            }
          : message
      ));
    } catch (error) {
      const message = error instanceof PageSchemaCompileError
        ? `${error.message}: ${error.issues.join('; ')}`
        : error instanceof Error ? error.message : 'The generated Schema failed browser validation.';
      setErrorMessage(message);
      setReadyForApproval(false);
    }
  }

  async function saveDraft() {
    if (!readyForApproval || !businessOnlyConfirmed || isSaving) return;
    setIsSaving(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const saved = await saveAiSchemaVersion({
        title: schemaTitle.trim(),
        schema,
        approved: true,
        businessOnlyConfirmed
      });
      setVersions(await getAiSchemaVersions());
      setStatusMessage(`已保存 AI Schema 版本 v${saved.versionNo}。该版本独立保存，不会替换 Excel 活动 Schema。`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save the Schema version.');
    } finally {
      setIsSaving(false);
    }
  }

  async function refreshVersions() {
    setErrorMessage('');
    try {
      setVersions(await getAiSchemaVersions());
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load saved Schema versions.');
    }
  }

  async function loadVersion(versionNo: number) {
    setIsLoadingVersion(versionNo);
    setErrorMessage('');
    try {
      const saved = await getAiSchemaVersion(versionNo);
      const page = compilePageDefinition(saved.schema);
      setSchema(saved.schema as PageDefinition);
      setCompiledPage(page);
      setValues(createInitialValues(page));
      setSchemaTitle(saved.version.title);
      setReadyForApproval(true);
      setStatusMessage(`正在预览已保存的 AI Schema 版本 v${versionNo}。`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load the saved Schema version.');
    } finally {
      setIsLoadingVersion(null);
    }
  }

  function startNewSession() {
    setMessages([]);
    setSchema(EMPTY_SCHEMA);
    setCompiledPage(compilePageDefinition(EMPTY_SCHEMA));
    setValues({});
    setInput('');
    setBusinessOnlyConfirmed(false);
    setReadyForApproval(false);
    setSchemaTitle('AI form draft');
    setErrorMessage('');
    setStatusMessage('');
    setSessionNotice('已创建新会话；本会话会保存在当前标签页，7 天后过期。');
  }

  return (
    <main className="ai-schema">
      <header className="ai-schema__header">
        <p className="dev-tools__eyebrow">Single-session AI workspace</p>
        <h1>AI Schema builder</h1>
        <p>
          通过对话逐步确认表单需求。AI 只能使用当前组件库并提出受限修改；
          服务端校验通过后才更新预览，保存的版本不会影响 Excel Schema。
        </p>
        <nav className="dev-tools__page-nav" aria-label="DevTools navigation">
          <a href="/dev-tools">All workflows</a>
          <a href="/dev-tools/excel">Excel rules</a>
          <a href="/dev-tools/ai-rules">AI rule comparison</a>
          <a href="/component-gallery">Component catalog</a>
        </nav>
      </header>

      {errorMessage && <div className="ai-schema__error" role="alert">{errorMessage}</div>}
      {statusMessage && <div className="ai-schema__success" role="status">{statusMessage}</div>}

      <div className="ai-schema__workspace">
        <section className="ai-schema__chat" aria-label="Schema requirements chat">
          <div className="ai-schema__chat-heading">
            <div>
              <h2>需求对话</h2>
              <p>{sessionNotice}</p>
            </div>
            <div className="ai-schema__chat-heading-actions">
              <span>{messages.filter(message => message.role === 'user').length} messages</span>
              <button
                type="button"
                disabled={isStreaming || isSaving}
                onClick={startNewSession}
              >
                新建会话
              </button>
            </div>
          </div>

          <div className="ai-schema__messages" aria-live="polite">
            {messages.length === 0 && (
              <div className="ai-schema__welcome">
                <strong>从表单目标开始描述</strong>
                <p>例如：为寿险报价创建一个申请表，先收集基本资料，再收集保障需求。需要哪些字段由你确认，AI 不会自行补充保险政策。</p>
              </div>
            )}
            {messages.map((message, index) => (
              <article
                className={`ai-schema__message ai-schema__message--${message.role}`}
                key={`${message.role}-${index}`}
              >
                <span>{message.role === 'user' ? '你' : 'AI 助手'}</span>
                <p>{message.content || (isStreaming && index === messages.length - 1 ? '…' : '')}</p>
                {!!message.clarificationQuestions?.length && (
                  <div className="ai-schema__questions">
                    <strong>需要你确认</strong>
                    <ul>
                      {message.clarificationQuestions.map((question, questionIndex) => (
                        <li key={`${questionIndex}-${question}`}>{question}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
            {progress && <p className="ai-schema__progress" role="status">{progress}</p>}
            <div ref={chatEndRef} />
          </div>

          <form className="ai-schema__composer" onSubmit={event => void submitMessage(event)}>
            <label htmlFor="schema-chat-input">描述需求或回答澄清问题</label>
            <textarea
              id="schema-chat-input"
              rows={4}
              maxLength={4_000}
              value={input}
              onChange={event => setInput(event.currentTarget.value)}
              placeholder="说明表单用途、字段、必填要求、选项、校验或分步流程…"
              disabled={isStreaming}
            />
            <label className="ai-schema__consent">
              <input
                type="checkbox"
                checked={businessOnlyConfirmed}
                onChange={event => setBusinessOnlyConfirmed(event.currentTarget.checked)}
              />
              我确认对话只包含业务需求，不包含客户、申请人或健康信息。
            </label>
            <div className="ai-schema__composer-actions">
              {isStreaming ? (
                <button type="button" onClick={() => controllerRef.current?.abort()}>停止生成</button>
              ) : (
                <button type="submit" disabled={!input.trim() || !businessOnlyConfirmed}>发送</button>
              )}
              <span>会话暂存在当前标签页，不保存表单预览值；发送前请勿包含客户或健康信息。</span>
            </div>
          </form>
        </section>

        <section className="ai-schema__preview" aria-label="Validated Schema preview">
          <div className="ai-schema__preview-heading">
            <div>
              <h2>有效草稿预览</h2>
              <p>{hasFields ? '以下预览来自最近一次通过服务端和浏览器校验的草稿。' : '完成字段需求后，这里会显示可交互的表单预览。'}</p>
            </div>
            <span>{hasFields ? `${compiledPage.nodes.length} nodes` : 'Empty draft'}</span>
          </div>

          <div className="ai-schema__form-preview">
            {hasFields ? (
              <SchemaFormRenderer
                page={compiledPage}
                values={values}
                onValueChange={(fieldName, value) => setValues(current => ({ ...current, [fieldName]: value }))}
                showValidationErrors
              />
            ) : (
              <div className="ai-schema__empty-preview">
                <span aria-hidden="true">＋</span>
                <p>对话确认字段后，表单会在这里即时预览。</p>
              </div>
            )}
          </div>

          <div className="ai-schema__approval">
            <label htmlFor="schema-version-title">版本名称</label>
            <input
              id="schema-version-title"
              value={schemaTitle}
              maxLength={120}
              onChange={event => setSchemaTitle(event.currentTarget.value)}
            />
            <button
              type="button"
              disabled={!readyForApproval || !businessOnlyConfirmed || isSaving}
              onClick={() => void saveDraft()}
            >
              {isSaving ? '校验并保存…' : '确认并保存独立版本'}
            </button>
            {!readyForApproval
              ? <p>还有问题需要确认，或当前草稿尚无表单字段。</p>
              : !businessOnlyConfirmed && <p>请重新确认当前会话仅包含业务需求后再保存。</p>}
          </div>

          <details className="ai-schema__json">
            <summary>查看经过校验的 Schema JSON</summary>
            <pre>{JSON.stringify(schema, null, 2)}</pre>
          </details>
        </section>
      </div>

      <section className="ai-schema__versions">
        <div>
          <h2>已保存的 AI Schema 版本</h2>
          <p>版本独立于 Excel 规则和 Excel Schema；保存本身不会激活或发布。</p>
        </div>
        <button type="button" onClick={() => void refreshVersions()}>刷新版本</button>
        {versions.length === 0 ? (
          <p className="ai-schema__versions-empty">点击“刷新版本”查看已保存版本。</p>
        ) : (
          <ul>
            {versions.map(version => (
              <li key={version.versionNo}>
                <div>
                  <strong>v{version.versionNo} · {version.title}</strong>
                  <span>{version.modelName} · {new Date(version.createdAt).toLocaleString()}</span>
                </div>
                <button
                  type="button"
                  disabled={isLoadingVersion !== null}
                  onClick={() => void loadVersion(version.versionNo)}
                >
                  {isLoadingVersion === version.versionNo ? '加载中…' : '预览版本'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function createInitialValues(page: CompiledPage): FormValues {
  const values: FormValues = {};
  for (const node of page.nodes) {
    if (node.type === 'Section') continue;
    const fieldName = 'fieldName' in node.props && node.props.fieldName
      ? node.props.fieldName
      : node.id;
    switch (node.type) {
      case 'InsuranceInput':
        values[fieldName] = node.props.inputType === 'number' ? node.props.min ?? 0 : '';
        break;
      case 'NumberInput':
        values[fieldName] = node.props.min ?? 0;
        break;
      case 'CurrencyInput':
        values[fieldName] = node.props.min ?? 0;
        break;
      case 'DateInput':
      case 'TextInput':
      case 'SelectInput':
        values[fieldName] = '';
        break;
      case 'RadioGroup':
        values[fieldName] = undefined;
        break;
      case 'Checkbox':
      case 'ConsentCheckbox':
        values[fieldName] = false;
        break;
      case 'AddressGroup':
        values[fieldName] = {};
        break;
      case 'RepeatableGroup':
        values[fieldName] = [];
        break;
      case 'RiskSelect':
        values[fieldName] = node.props.options[0]?.value;
        break;
      default:
        break;
    }
  }
  return values;
}

function isStoredConversation(value: unknown): value is StoredConversation {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const stored = value as Partial<StoredConversation>;
  if (
    stored.version !== 1 ||
    typeof stored.expiresAt !== 'number' ||
    !Number.isFinite(stored.expiresAt) ||
    typeof stored.schemaTitle !== 'string' ||
    stored.schemaTitle.length > 120 ||
    typeof stored.readyForApproval !== 'boolean' ||
    !Array.isArray(stored.messages) ||
    stored.messages.length > 100 ||
    typeof stored.schema !== 'object' ||
    stored.schema === null ||
    Array.isArray(stored.schema)
  ) {
    return false;
  }

  return stored.messages.every(message =>
    typeof message === 'object' &&
    message !== null &&
    (message.role === 'user' || message.role === 'assistant') &&
    typeof message.content === 'string' &&
    message.content.length <= 20_000 &&
    (message.clarificationQuestions === undefined ||
      (Array.isArray(message.clarificationQuestions) &&
        message.clarificationQuestions.length <= 20 &&
        message.clarificationQuestions.every(question =>
          typeof question === 'string' && question.length <= 500
        )))
  );
}
