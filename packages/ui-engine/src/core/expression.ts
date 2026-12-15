export type ExpressionPrimitive = string | number | boolean | null | undefined;

export interface ExpressionContext {
  readonly values: unknown;
}

export interface CompiledExpression {
  readonly source: string;
  evaluate(context: ExpressionContext): boolean;
}

export class ExpressionSyntaxError extends Error {
  readonly offset: number;

  constructor(message: string, offset: number) {
    super(`${message} at position ${offset}`);
    this.name = 'ExpressionSyntaxError';
    this.offset = offset;
  }
}

export class ExpressionEvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExpressionEvaluationError';
  }
}

type TokenKind =
  | 'number'
  | 'string'
  | 'identifier'
  | 'operator'
  | 'leftParen'
  | 'rightParen'
  | 'dot'
  | 'eof';

interface Token {
  readonly kind: TokenKind;
  readonly value: string;
  readonly offset: number;
}

type ExpressionNode =
  | { readonly kind: 'literal'; readonly value: ExpressionPrimitive }
  | { readonly kind: 'field'; readonly name: string }
  | { readonly kind: 'unary'; readonly operator: '!'; readonly operand: ExpressionNode }
  | {
      readonly kind: 'binary';
      readonly operator: '&&' | '||' | '==' | '!=' | '>' | '>=' | '<' | '<=';
      readonly left: ExpressionNode;
      readonly right: ExpressionNode;
    };

const MAX_SOURCE_LENGTH = 2_048;
const MAX_TOKEN_COUNT = 256;
const MAX_PARENTHESIS_DEPTH = 32;
const MAX_UNARY_DEPTH = 32;
const FORBIDDEN_FIELD_NAMES = new Set(['__proto__', 'constructor', 'prototype']);
const STRING_ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  '\\': '\\',
  n: '\n',
  r: '\r',
  t: '\t'
};

function tokenize(source: string): Token[] {
  if (source.length > MAX_SOURCE_LENGTH) {
    throw new ExpressionSyntaxError('Expression exceeds the maximum length', MAX_SOURCE_LENGTH);
  }

  const tokens: Token[] = [];
  let offset = 0;

  while (offset < source.length) {
    const character = source[offset]!;
    if (/\s/.test(character)) {
      offset += 1;
      continue;
    }

    const start = offset;
    if (character === '"') {
      offset += 1;
      let value = '';
      let closed = false;

      while (offset < source.length) {
        const current = source[offset]!;
        if (current === '"') {
          offset += 1;
          closed = true;
          break;
        }
        if (current === '\\') {
          offset += 1;
          const escaped = source[offset];
          if (escaped === undefined || !Object.hasOwn(STRING_ESCAPES, escaped)) {
            throw new ExpressionSyntaxError('Unsupported string escape', offset);
          }
          value += STRING_ESCAPES[escaped]!;
          offset += 1;
          continue;
        }
        if (current < ' ') {
          throw new ExpressionSyntaxError('Control characters are not allowed in strings', offset);
        }
        value += current;
        offset += 1;
      }

      if (!closed) {
        throw new ExpressionSyntaxError('Unterminated string literal', start);
      }
      tokens.push({ kind: 'string', value, offset: start });
    } else if (/[0-9]/.test(character)) {
      const match = source.slice(offset).match(/^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (!match) {
        throw new ExpressionSyntaxError('Invalid number literal', start);
      }
      offset += match[0].length;
      tokens.push({ kind: 'number', value: match[0], offset: start });
    } else if (/[A-Za-z_]/.test(character)) {
      const match = source.slice(offset).match(/^[A-Za-z_][A-Za-z0-9_]*/);
      if (!match) {
        throw new ExpressionSyntaxError('Invalid identifier', start);
      }
      offset += match[0].length;
      tokens.push({ kind: 'identifier', value: match[0], offset: start });
    } else if (character === '(') {
      offset += 1;
      tokens.push({ kind: 'leftParen', value: character, offset: start });
    } else if (character === ')') {
      offset += 1;
      tokens.push({ kind: 'rightParen', value: character, offset: start });
    } else if (character === '.') {
      offset += 1;
      tokens.push({ kind: 'dot', value: character, offset: start });
    } else {
      const operator = ['&&', '||', '==', '!=', '>=', '<='].find(candidate =>
        source.startsWith(candidate, offset)
      );
      if (operator) {
        offset += operator.length;
        tokens.push({ kind: 'operator', value: operator, offset: start });
      } else if ('!><'.includes(character)) {
        offset += 1;
        tokens.push({ kind: 'operator', value: character, offset: start });
      } else {
        throw new ExpressionSyntaxError(`Unexpected character "${character}"`, offset);
      }
    }

    if (tokens.length > MAX_TOKEN_COUNT) {
      throw new ExpressionSyntaxError('Expression contains too many tokens', start);
    }
  }

  tokens.push({ kind: 'eof', value: '', offset: source.length });
  return tokens;
}

class ExpressionParser {
  private index = 0;
  private parenthesisDepth = 0;
  private readonly tokens: readonly Token[];

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens;
  }

  parse(): ExpressionNode {
    const expression = this.parseOr();
    const trailing = this.peek();
    if (trailing.kind !== 'eof') {
      throw new ExpressionSyntaxError('Unexpected token', trailing.offset);
    }
    return expression;
  }

  private parseOr(): ExpressionNode {
    let left = this.parseAnd();
    while (this.matchOperator('||')) {
      left = { kind: 'binary', operator: '||', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): ExpressionNode {
    let left = this.parseEquality();
    while (this.matchOperator('&&')) {
      left = { kind: 'binary', operator: '&&', left, right: this.parseEquality() };
    }
    return left;
  }

  private parseEquality(): ExpressionNode {
    let left = this.parseComparison();
    while (this.peekOperator('==') || this.peekOperator('!=')) {
      const operator = this.consume().value as '==' | '!=';
      left = { kind: 'binary', operator, left, right: this.parseComparison() };
    }
    return left;
  }

  private parseComparison(): ExpressionNode {
    let left = this.parseUnary();
    while (
      this.peekOperator('>') ||
      this.peekOperator('>=') ||
      this.peekOperator('<') ||
      this.peekOperator('<=')
    ) {
      const operator = this.consume().value as '>' | '>=' | '<' | '<=';
      left = { kind: 'binary', operator, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(depth = 0): ExpressionNode {
    if (this.peekOperator('!')) {
      const token = this.consume();
      if (depth >= MAX_UNARY_DEPTH) {
        throw new ExpressionSyntaxError('Unary expression is too deeply nested', token.offset);
      }
      return { kind: 'unary', operator: '!', operand: this.parseUnary(depth + 1) };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): ExpressionNode {
    const token = this.peek();
    if (token.kind === 'leftParen') {
      if (this.parenthesisDepth >= MAX_PARENTHESIS_DEPTH) {
        throw new ExpressionSyntaxError('Expression is too deeply nested', token.offset);
      }
      this.consume();
      this.parenthesisDepth += 1;
      let expression: ExpressionNode;
      try {
        expression = this.parseOr();
      } finally {
        this.parenthesisDepth -= 1;
      }
      const closing = this.consume();
      if (closing.kind !== 'rightParen') {
        throw new ExpressionSyntaxError('Expected closing parenthesis', closing.offset);
      }
      return expression;
    }

    if (token.kind === 'number') {
      this.consume();
      const value = Number(token.value);
      if (!Number.isFinite(value)) {
        throw new ExpressionSyntaxError('Number must be finite', token.offset);
      }
      return { kind: 'literal', value };
    }

    if (token.kind === 'string') {
      this.consume();
      return { kind: 'literal', value: token.value };
    }

    if (token.kind === 'identifier') {
      this.consume();
      if (token.value === 'true') return { kind: 'literal', value: true };
      if (token.value === 'false') return { kind: 'literal', value: false };
      if (token.value === 'null') return { kind: 'literal', value: null };
      if (token.value !== 'values') {
        throw new ExpressionSyntaxError('Only values.<field> references are allowed', token.offset);
      }

      const dot = this.consume();
      if (dot.kind !== 'dot') {
        throw new ExpressionSyntaxError('Expected a field reference in the form values.<field>', dot.offset);
      }
      const field = this.consume();
      if (field.kind !== 'identifier' || FORBIDDEN_FIELD_NAMES.has(field.value)) {
        throw new ExpressionSyntaxError('Invalid or forbidden field name', field.offset);
      }
      return { kind: 'field', name: field.value };
    }

    throw new ExpressionSyntaxError('Expected a literal, field reference, or parenthesized expression', token.offset);
  }

  private peek(): Token {
    return this.tokens[this.index]!;
  }

  private consume(): Token {
    const token = this.peek();
    this.index += 1;
    return token;
  }

  private peekOperator(value: string): boolean {
    const token = this.peek();
    return token.kind === 'operator' && token.value === value;
  }

  private matchOperator(value: string): boolean {
    if (!this.peekOperator(value)) return false;
    this.consume();
    return true;
  }
}

function isPrimitive(value: unknown): value is ExpressionPrimitive {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function readField(context: ExpressionContext, name: string): ExpressionPrimitive {
  if (typeof context !== 'object' || context === null || !('values' in context)) {
    throw new ExpressionEvaluationError('Evaluation context must provide values');
  }
  const values = context.values;
  if (typeof values !== 'object' || values === null || Array.isArray(values)) {
    throw new ExpressionEvaluationError('values must be an object');
  }

  const descriptor = Object.getOwnPropertyDescriptor(values, name);
  if (!descriptor) return undefined;
  if (!('value' in descriptor)) {
    throw new ExpressionEvaluationError(`Field "${name}" must not be an accessor`);
  }
  if (!isPrimitive(descriptor.value)) {
    throw new ExpressionEvaluationError(`Field "${name}" must contain a primitive value`);
  }
  return descriptor.value;
}

function requireBoolean(value: ExpressionPrimitive, operator: string): boolean {
  if (typeof value !== 'boolean') {
    throw new ExpressionEvaluationError(`Operator "${operator}" requires boolean operands`);
  }
  return value;
}

function compare(
  operator: '>' | '>=' | '<' | '<=',
  left: ExpressionPrimitive,
  right: ExpressionPrimitive
): boolean {
  if (left === undefined || right === undefined) {
    return false;
  }
  if (typeof left === 'number' && typeof right === 'number') {
    if (operator === '>') return left > right;
    if (operator === '>=') return left >= right;
    if (operator === '<') return left < right;
    return left <= right;
  }
  if (typeof left === 'string' && typeof right === 'string') {
    if (operator === '>') return left > right;
    if (operator === '>=') return left >= right;
    if (operator === '<') return left < right;
    return left <= right;
  }
  throw new ExpressionEvaluationError(`Operator "${operator}" requires two numbers or two strings`);
}

function evaluateNode(node: ExpressionNode, context: ExpressionContext): ExpressionPrimitive {
  if (node.kind === 'literal') return node.value;
  if (node.kind === 'field') return readField(context, node.name);
  if (node.kind === 'unary') return !requireBoolean(evaluateNode(node.operand, context), '!');

  if (node.operator === '&&') {
    const left = requireBoolean(evaluateNode(node.left, context), '&&');
    return left && requireBoolean(evaluateNode(node.right, context), '&&');
  }
  if (node.operator === '||') {
    const left = requireBoolean(evaluateNode(node.left, context), '||');
    return left || requireBoolean(evaluateNode(node.right, context), '||');
  }

  const left = evaluateNode(node.left, context);
  const right = evaluateNode(node.right, context);
  const bothNullish = left === null || left === undefined
    ? right === null || right === undefined
    : false;
  if (node.operator === '==') return left === right || bothNullish;
  if (node.operator === '!=') return left !== right && !bothNullish;
  return compare(node.operator, left, right);
}

export function compileExpression(source: string): CompiledExpression {
  if (typeof source !== 'string' || source.trim().length === 0) {
    throw new ExpressionSyntaxError('Expression must not be empty', 0);
  }
  const ast = new ExpressionParser(tokenize(source)).parse();
  return Object.freeze({
    source,
    evaluate(context: ExpressionContext): boolean {
      const result = evaluateNode(ast, context);
      if (typeof result !== 'boolean') {
        throw new ExpressionEvaluationError('Visibility expression must evaluate to a boolean');
      }
      return result;
    }
  });
}
