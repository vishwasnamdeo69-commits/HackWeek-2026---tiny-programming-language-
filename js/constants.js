/**
 * constants.js
 * -----------------------------------------------------------------------
 * Central, dependency-free definitions shared across the lexer, parser,
 * and interpreter. Keeping these in one place means Phase 2 can add new
 * keywords/operators/node types without hunting through every module.
 * -----------------------------------------------------------------------
 */

/** Token kinds produced by the lexer. */
export const TokenType = Object.freeze({
  NUMBER: "NUMBER",
  STRING: "STRING",
  IDENTIFIER: "IDENTIFIER",
  KEYWORD: "KEYWORD",

  PLUS: "PLUS",
  MINUS: "MINUS",
  STAR: "STAR",
  SLASH: "SLASH",
  PERCENT: "PERCENT",
  EQUALS: "EQUALS",

  EQEQ: "EQEQ",
  NOTEQ: "NOTEQ",
  LT: "LT",
  GT: "GT",
  LTE: "LTE",
  GTE: "GTE",

  LPAREN: "LPAREN",
  RPAREN: "RPAREN",
  LBRACE: "LBRACE",
  RBRACE: "RBRACE",

  NEWLINE: "NEWLINE",
  EOF: "EOF",
});

/**
 * Reserved words recognized by the lexer.
 * Phase 1: let, print.
 * Phase 2 adds: booleans, conditionals, and the two loop forms.
 */
export const KEYWORDS = Object.freeze(
  new Set(["let", "print", "true", "false", "if", "else", "while", "repeat", "and", "or"])
);

/** AST node kinds produced by the parser and consumed by the interpreter. */
export const NodeType = Object.freeze({
  PROGRAM: "Program",
  VARIABLE_DECLARATION: "VariableDeclaration",
  ASSIGNMENT: "Assignment",
  PRINT_STATEMENT: "PrintStatement",
  BINARY_EXPRESSION: "BinaryExpression",
  NUMBER_LITERAL: "NumberLiteral",
  STRING_LITERAL: "StringLiteral",
  IDENTIFIER: "Identifier",

  // Phase 2
  IF_STATEMENT: "IfStatement",
  WHILE_STATEMENT: "WhileStatement",
  REPEAT_STATEMENT: "RepeatStatement",
  BLOCK_STATEMENT: "BlockStatement",
  BOOLEAN_LITERAL: "BooleanLiteral",
  COMPARISON_EXPRESSION: "ComparisonExpression",
  LOGICAL_EXPRESSION: "LogicalExpression",
});

/** Characters that count as "whitespace" but not a statement separator. */
export const INLINE_WHITESPACE = new Set([" ", "\t", "\r"]);

/** Single-character operators/punctuation mapped straight to a token type. */
export const SINGLE_CHAR_TOKENS = Object.freeze({
  "+": TokenType.PLUS,
  "-": TokenType.MINUS,
  "*": TokenType.STAR,
  "/": TokenType.SLASH,
  "%": TokenType.PERCENT,
  "=": TokenType.EQUALS,
  "(": TokenType.LPAREN,
  ")": TokenType.RPAREN,
  "{": TokenType.LBRACE,
  "}": TokenType.RBRACE,
});
