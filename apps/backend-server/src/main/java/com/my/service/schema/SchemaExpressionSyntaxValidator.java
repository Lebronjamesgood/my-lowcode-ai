package com.my.service.schema;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class SchemaExpressionSyntaxValidator {
    private static final Pattern TOKEN = Pattern.compile(
            "\\s*(?:&&|\\|\\||==|!=|>=|<=|[!><().]|\"(?:[^\"\\\\\\x00-\\x1F]|\\\\[\"\\\\nrt])*\"|" +
                    "(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|[A-Za-z_][A-Za-z0-9_]*)"
    );
    private static final Set<String> FORBIDDEN_FIELDS = Set.of("__proto__", "constructor", "prototype");

    List<String> referencedFields(String expression) {
        List<String> tokens = tokenize(expression);
        Parser parser = new Parser(tokens);
        parser.parse();
        return List.copyOf(parser.references);
    }

    private List<String> tokenize(String expression) {
        List<String> tokens = new ArrayList<>();
        Matcher matcher = TOKEN.matcher(expression);
        int offset = 0;
        while (offset < expression.length()) {
            if (expression.substring(offset).isBlank()) break;
            matcher.region(offset, expression.length());
            if (!matcher.lookingAt()) {
                throw new IllegalArgumentException("contains an unsupported token");
            }
            tokens.add(matcher.group().trim());
            if (tokens.size() > 256) {
                throw new IllegalArgumentException("contains too many tokens");
            }
            offset = matcher.end();
        }
        tokens.add("");
        return tokens;
    }

    private static final class Parser {
        private final List<String> tokens;
        private final List<String> references = new ArrayList<>();
        private int index;
        private int depth;

        private Parser(List<String> tokens) {
            this.tokens = tokens;
        }

        private void parse() {
            parseOr();
            if (!peek().isEmpty()) {
                throw new IllegalArgumentException("contains trailing tokens");
            }
        }

        private void parseOr() {
            parseAnd();
            while (match("||")) {
                parseAnd();
            }
        }

        private void parseAnd() {
            parseEquality();
            while (match("&&")) {
                parseEquality();
            }
        }

        private void parseEquality() {
            parseComparison();
            while (peekAny("==", "!=")) {
                consume();
                parseComparison();
            }
        }

        private void parseComparison() {
            parseUnary(0);
            while (peekAny(">", ">=", "<", "<=")) {
                consume();
                parseUnary(0);
            }
        }

        private void parseUnary(int unaryDepth) {
            if (match("!")) {
                if (unaryDepth >= 32) {
                    throw new IllegalArgumentException("has excessive unary nesting");
                }
                parseUnary(unaryDepth + 1);
                return;
            }
            parsePrimary();
        }

        private void parsePrimary() {
            if (match("(")) {
                if (++depth > 32) {
                    throw new IllegalArgumentException("is too deeply nested");
                }
                parseOr();
                depth--;
                if (!match(")")) {
                    throw new IllegalArgumentException("is missing a closing parenthesis");
                }
                return;
            }

            String token = consume();
            if (token.isEmpty()) {
                throw new IllegalArgumentException("is incomplete");
            }
            if (token.startsWith("\"") || token.matches("(?:0|[1-9]\\d*)(?:\\.\\d+)?(?:[eE][+-]?\\d+)?") ||
                    Set.of("true", "false", "null").contains(token)) {
                return;
            }
            if (!"values".equals(token) || !match(".")) {
                throw new IllegalArgumentException("only values.<field> references are allowed");
            }
            String field = consume();
            if (!field.matches("[A-Za-z_][A-Za-z0-9_]*") || FORBIDDEN_FIELDS.contains(field)) {
                throw new IllegalArgumentException("contains an invalid field reference");
            }
            references.add(field);
        }

        private boolean peekAny(String... expected) {
            for (String value : expected) {
                if (value.equals(peek())) return true;
            }
            return false;
        }

        private boolean match(String expected) {
            if (!expected.equals(peek())) return false;
            consume();
            return true;
        }

        private String peek() {
            return tokens.get(index);
        }

        private String consume() {
            String token = peek();
            if (index < tokens.size() - 1) index++;
            return token;
        }
    }
}
