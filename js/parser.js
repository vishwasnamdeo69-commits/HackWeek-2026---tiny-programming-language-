/**
 * parser.js
 * -----------------------------------------------------------------------
 * A hand-written recursive-descent parser. It consumes the Token[] from
 * the Lexer and builds an AST (plain nested objects tagged with a
 * NodeType) that the Interpreter can walk.
 *
 * Grammar (Phase 1 + Phase 2):
 *
 *   program      := statement* EOF
 *   statement    := letDecl | assignment | printStmt
 *                 | ifStmt | whileStmt | repeatStmt
 *   letDecl      := 'let' IDENTIFIER '=' expression terminator
 *   assignment   := IDENTIFIER '=' expression terminator
 *   printStmt    := 'print' '(' expression ')' terminator
 *   ifStmt       := 'if' expression block (else-continuation)? terminator
 *   else-continuation := 'else' (ifStmt | block)
 *   whileStmt    := 'while' expression block terminator
 *   repeatStmt   := 'repeat' expression block terminator
 *   block        := '{' NEWLINE* statement* '}'
 *
 *   expression   := logicalOr
 *   logicalOr    := logicalAnd ('or' logicalAnd)*
 *   logicalAnd   := comparison ('and' comparison)*
 *   comparison   := additive (('==' | '!=' | '<' | '>' | '<=' | '>=') additive)*
 *   additive     := term (('+' | '-') term)*
 *   term         := factor (('*' | '/' | '%') factor)*
 *   factor       := NUMBER | STRING | BOOLEAN | IDENTIFIER | '(' expression ')'
 *                 | ('-' factor)
 *   terminator   := NEWLINE | EOF
 *
 * Design note for Phase 2: `statement()` stayed the single dispatch point
 * for new statement kinds — `ifStatement()`/`whileStatement()`/
 * `repeatStatement()` are just new branches there, each delegating their
 * body to the new shared `block()` helper. Comparisons and boolean logic
 * were added as two new precedence levels (`comparison`, `logicalAnd`/
 * `logicalOr`) sitting *above* the original `expression`/`term`/`factor`
 * chain, which is why those three methods are barely touched: `expression`
 * now means "the top of the precedence ladder" (`logicalOr`), and the old
 * `+`/`-` logic was renamed to `additive` one level down.
 * -----------------------------------------------------------------------
 */

import { TokenType, NodeType } from "./constants.js";
import { NovaSyntaxError } from "./lexer.js";

export class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  /** Parses the full token stream into a Program node. */
  parse() {
    const statements = [];
    this.skipNewlines();

    while (!this.check(TokenType.EOF)) {
      statements.push(this.statement());
      this.skipStatementTerminators();
    }

    return { type: NodeType.PROGRAM, body: statements };
  }

  // ---- statements ---------------------------------------------------------

  statement() {
    if (this.check(TokenType.KEYWORD, "let")) return this.letDeclaration();
    if (this.check(TokenType.KEYWORD, "print")) return this.printStatement();
    if (this.check(TokenType.KEYWORD, "if")) return this.ifStatement();
    if (this.check(TokenType.KEYWORD, "while")) return this.whileStatement();
    if (this.check(TokenType.KEYWORD, "repeat")) return this.repeatStatement();

    if (this.check(TokenType.KEYWORD, "else")) {
      const token = this.peek();
      throw new NovaSyntaxError("Unexpected 'else' without a matching 'if'", token.line, token.column);
    }

    if (this.check(TokenType.IDENTIFIER)) return this.assignment();

    const token = this.peek();
    throw new NovaSyntaxError(
      `Unexpected token '${token.value ?? token.type}'`,
      token.line,
      token.column
    );
  }

  letDeclaration() {
    const letToken = this.advance(); // 'let'
    const name = this.expect(TokenType.IDENTIFIER, "Expected variable name after 'let'");
    this.expect(TokenType.EQUALS, `Expected '=' after 'let ${name.value}'`);
    const value = this.expression();

    return {
      type: NodeType.VARIABLE_DECLARATION,
      name: name.value,
      value,
      line: letToken.line,
      column: letToken.column,
    };
  }

  assignment() {
    const name = this.advance(); // IDENTIFIER
    this.expect(
      TokenType.EQUALS,
      `Expected '=' after '${name.value}' (did you mean 'let ${name.value} = ...'?)`
    );
    const value = this.expression();

    return {
      type: NodeType.ASSIGNMENT,
      name: name.value,
      value,
      line: name.line,
      column: name.column,
    };
  }

  printStatement() {
    const printToken = this.advance(); // 'print'
    this.expect(TokenType.LPAREN, "Expected '(' after 'print'");
    const argument = this.expression();
    this.expect(TokenType.RPAREN, "Expected ')' to close 'print(...)'");

    return {
      type: NodeType.PRINT_STATEMENT,
      argument,
      line: printToken.line,
      column: printToken.column,
    };
  }

  ifStatement() {
    const ifToken = this.advance(); // 'if'
    const condition = this.expression();
    const thenBranch = this.block();
    let elseBranch = null;

    // 'else' (and 'else if') sits on the far side of the closing '}',
    // usually after a newline, so we tentatively skip newlines to look
    // for it and roll back if it isn't there — that keeps the normal
    // statement-terminator handling in `parse()`/`block()` unaffected
    // when there's no 'else' to find.
    if (this.tryConsumeElse()) {
      if (this.check(TokenType.KEYWORD, "if")) {
        // 'else if ...' parses as a nested IfStatement in the else slot,
        // which is what lets an else-if chain of any length fall out of
        // this one method with no extra AST node type.
        elseBranch = this.ifStatement();
      } else {
        elseBranch = this.block();
      }
    }

    return {
      type: NodeType.IF_STATEMENT,
      condition,
      thenBranch,
      elseBranch,
      line: ifToken.line,
      column: ifToken.column,
    };
  }

  whileStatement() {
    const whileToken = this.advance(); // 'while'
    const condition = this.expression();
    const body = this.block();

    return {
      type: NodeType.WHILE_STATEMENT,
      condition,
      body,
      line: whileToken.line,
      column: whileToken.column,
    };
  }

  repeatStatement() {
    const repeatToken = this.advance(); // 'repeat'
    const count = this.expression();
    const body = this.block();

    return {
      type: NodeType.REPEAT_STATEMENT,
      count,
      body,
      line: repeatToken.line,
      column: repeatToken.column,
    };
  }

  /** `{` NEWLINE* statement* `}` — shared by if/else/while/repeat bodies. */
  block() {
    const lbrace = this.expect(TokenType.LBRACE, "Expected '{' to start a block");
    this.skipNewlines();

    const statements = [];
    while (!this.check(TokenType.RBRACE) && !this.check(TokenType.EOF)) {
      statements.push(this.statement());
      this.skipStatementTerminators();
    }

    this.expect(TokenType.RBRACE, "Expected '}' to close block");

    return {
      type: NodeType.BLOCK_STATEMENT,
      body: statements,
      line: lbrace.line,
      column: lbrace.column,
    };
  }

  // ---- expressions ----------------------------------------------------------

  /** Top of the precedence ladder — this is what statements call. */
  expression() {
    return this.logicalOr();
  }

  logicalOr() {
    let node = this.logicalAnd();

    while (this.check(TokenType.KEYWORD, "or")) {
      const operatorToken = this.advance();
      const right = this.logicalAnd();
      node = {
        type: NodeType.LOGICAL_EXPRESSION,
        operator: "or",
        left: node,
        right,
        line: operatorToken.line,
        column: operatorToken.column,
      };
    }

    return node;
  }

  logicalAnd() {
    let node = this.comparison();

    while (this.check(TokenType.KEYWORD, "and")) {
      const operatorToken = this.advance();
      const right = this.comparison();
      node = {
        type: NodeType.LOGICAL_EXPRESSION,
        operator: "and",
        left: node,
        right,
        line: operatorToken.line,
        column: operatorToken.column,
      };
    }

    return node;
  }

  comparison() {
    let node = this.additive();

    while (this.isComparisonOperator()) {
      const operatorToken = this.advance();
      const right = this.additive();
      node = {
        type: NodeType.COMPARISON_EXPRESSION,
        operator: operatorToken.value,
        left: node,
        right,
        line: operatorToken.line,
        column: operatorToken.column,
      };
    }

    return node;
  }

  isComparisonOperator() {
    return (
      this.check(TokenType.EQEQ) ||
      this.check(TokenType.NOTEQ) ||
      this.check(TokenType.LT) ||
      this.check(TokenType.GT) ||
      this.check(TokenType.LTE) ||
      this.check(TokenType.GTE)
    );
  }

  /** The original Phase 1 `expression()` — '+' / '-', one level below comparison. */
  additive() {
    let node = this.term();

    while (this.check(TokenType.PLUS) || this.check(TokenType.MINUS)) {
      const operatorToken = this.advance();
      const right = this.term();
      node = {
        type: NodeType.BINARY_EXPRESSION,
        operator: operatorToken.value,
        left: node,
        right,
        line: operatorToken.line,
        column: operatorToken.column,
      };
    }

    return node;
  }

  term() {
    let node = this.factor();

    while (this.check(TokenType.STAR) || this.check(TokenType.SLASH) || this.check(TokenType.PERCENT)) {
      const operatorToken = this.advance();
      const right = this.factor();
      node = {
        type: NodeType.BINARY_EXPRESSION,
        operator: operatorToken.value,
        left: node,
        right,
        line: operatorToken.line,
        column: operatorToken.column,
      };
    }

    return node;
  }

  factor() {
    const token = this.peek();

    if (this.check(TokenType.MINUS)) {
      this.advance();
      // Unary minus, expressed as `0 - x` so the interpreter only ever
      // needs to know about binary subtraction.
      const operand = this.factor();
      return {
        type: NodeType.BINARY_EXPRESSION,
        operator: "-",
        left: { type: NodeType.NUMBER_LITERAL, value: 0, line: token.line, column: token.column },
        right: operand,
        line: token.line,
        column: token.column,
      };
    }

    if (this.check(TokenType.KEYWORD, "true") || this.check(TokenType.KEYWORD, "false")) {
      this.advance();
      return {
        type: NodeType.BOOLEAN_LITERAL,
        value: token.value === "true",
        line: token.line,
        column: token.column,
      };
    }

    if (this.check(TokenType.NUMBER)) {
      this.advance();
      return { type: NodeType.NUMBER_LITERAL, value: token.value, line: token.line, column: token.column };
    }

    if (this.check(TokenType.STRING)) {
      this.advance();
      return { type: NodeType.STRING_LITERAL, value: token.value, line: token.line, column: token.column };
    }

    if (this.check(TokenType.IDENTIFIER)) {
      this.advance();
      return { type: NodeType.IDENTIFIER, name: token.value, line: token.line, column: token.column };
    }

    if (this.check(TokenType.LPAREN)) {
      this.advance();
      const inner = this.expression();
      this.expect(TokenType.RPAREN, "Expected ')' to close '('");
      return inner;
    }

    throw new NovaSyntaxError(
      `Expected a value but found '${token.value ?? token.type}'`,
      token.line,
      token.column
    );
  }

  // ---- token stream helpers -------------------------------------------------

  peek() {
    return this.tokens[this.pos];
  }

  advance() {
    const token = this.tokens[this.pos];
    if (token.type !== TokenType.EOF) this.pos += 1;
    return token;
  }

  check(type, value) {
    const token = this.peek();
    if (token.type !== type) return false;
    if (value !== undefined && token.value !== value) return false;
    return true;
  }

  expect(type, message) {
    if (this.check(type)) return this.advance();
    const token = this.peek();
    throw new NovaSyntaxError(`${message} — got '${token.value ?? token.type}'`, token.line, token.column);
  }

  skipNewlines() {
    while (this.check(TokenType.NEWLINE)) this.advance();
  }

  /**
   * Looks past any newlines for an 'else' keyword, consuming both the
   * newlines and the 'else' token if found. If not found, rolls the
   * position back so the caller's normal statement-terminator handling
   * still sees those newlines.
   */
  tryConsumeElse() {
    const savedPos = this.pos;
    this.skipNewlines();

    if (this.check(TokenType.KEYWORD, "else")) {
      this.advance();
      return true;
    }

    this.pos = savedPos;
    return false;
  }

  /** After a statement, require at least one NEWLINE or EOF, then swallow extras. */
  skipStatementTerminators() {
    if (this.check(TokenType.EOF) || this.check(TokenType.RBRACE)) return;
    if (!this.check(TokenType.NEWLINE)) {
      const token = this.peek();
      throw new NovaSyntaxError(
        `Expected end of line but found '${token.value ?? token.type}'`,
        token.line,
        token.column
      );
    }
    this.skipNewlines();
  }
}
