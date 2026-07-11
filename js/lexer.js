/**
 * lexer.js
 * -----------------------------------------------------------------------
 * The Lexer turns raw NovaScript source text into a flat list of Tokens.
 * It knows nothing about grammar (statements, expressions) — only about
 * characters. That separation is what lets the parser stay simple and
 * lets Phase 2 add new keywords/operators by editing constants.js plus a
 * small branch here, instead of rewriting parsing logic.
 *
 * Workflow:
 *   1. Walk the source one character at a time.
 *   2. Skip inline whitespace and comments.
 *   3. Classify each meaningful chunk into a Token (number, string,
 *      identifier/keyword, operator, punctuation, newline).
 *   4. Emit an EOF token at the end so the parser never runs off the end
 *      of the array.
 * -----------------------------------------------------------------------
 */

import { TokenType, KEYWORDS, SINGLE_CHAR_TOKENS, INLINE_WHITESPACE } from "./constants.js";
import { isDigit, isAlpha, isAlphaNumeric } from "./utils.js";

export class NovaSyntaxError extends Error {
  constructor(message, line, column) {
    super(message);
    this.name = "NovaSyntaxError";
    this.line = line;
    this.column = column;
  }
}

/** A single lexical unit, tagged with its source position for error messages. */
export class Token {
  constructor(type, value, line, column) {
    this.type = type;
    this.value = value;
    this.line = line;
    this.column = column;
  }
}

export class Lexer {
  constructor(source) {
    this.source = source;
    this.pos = 0;
    this.line = 1;
    this.column = 1;
  }

  /** Tokenizes the entire source string and returns Token[]. */
  tokenize() {
    const tokens = [];
    let token = this.nextToken();
    while (token.type !== TokenType.EOF) {
      tokens.push(token);
      token = this.nextToken();
    }
    tokens.push(token); // trailing EOF
    return tokens;
  }

  // ---- internals --------------------------------------------------------

  peek(offset = 0) {
    return this.source[this.pos + offset];
  }

  advance() {
    const char = this.source[this.pos++];
    if (char === "\n") {
      this.line += 1;
      this.column = 1;
    } else {
      this.column += 1;
    }
    return char;
  }

  atEnd() {
    return this.pos >= this.source.length;
  }

  nextToken() {
    this.skipInsignificant();

    if (this.atEnd()) {
      return new Token(TokenType.EOF, null, this.line, this.column);
    }

    const char = this.peek();
    const startLine = this.line;
    const startColumn = this.column;

    if (char === "\n") {
      this.advance();
      return new Token(TokenType.NEWLINE, "\\n", startLine, startColumn);
    }

    if (isDigit(char)) {
      return this.readNumber(startLine, startColumn);
    }

    if (char === '"' || char === "'") {
      return this.readString(char, startLine, startColumn);
    }

    if (isAlpha(char)) {
      return this.readIdentifierOrKeyword(startLine, startColumn);
    }

    // Phase 2: comparison operators. These need one character of
    // lookahead to tell `=` (assignment) from `==` (equality), so they're
    // handled explicitly before the context-free SINGLE_CHAR_TOKENS map.
    if (char === "=") {
      this.advance();
      if (this.peek() === "=") {
        this.advance();
        return new Token(TokenType.EQEQ, "==", startLine, startColumn);
      }
      return new Token(TokenType.EQUALS, "=", startLine, startColumn);
    }

    if (char === "!") {
      this.advance();
      if (this.peek() === "=") {
        this.advance();
        return new Token(TokenType.NOTEQ, "!=", startLine, startColumn);
      }
      throw new NovaSyntaxError("Unexpected character '!' (did you mean '!='?)", startLine, startColumn);
    }

    if (char === "<") {
      this.advance();
      if (this.peek() === "=") {
        this.advance();
        return new Token(TokenType.LTE, "<=", startLine, startColumn);
      }
      return new Token(TokenType.LT, "<", startLine, startColumn);
    }

    if (char === ">") {
      this.advance();
      if (this.peek() === "=") {
        this.advance();
        return new Token(TokenType.GTE, ">=", startLine, startColumn);
      }
      return new Token(TokenType.GT, ">", startLine, startColumn);
    }

    if (char in SINGLE_CHAR_TOKENS) {
      this.advance();
      return new Token(SINGLE_CHAR_TOKENS[char], char, startLine, startColumn);
    }

    throw new NovaSyntaxError(`Unexpected character '${char}'`, startLine, startColumn);
  }

  /** Skips spaces/tabs/carriage-returns and `//` line comments (not newlines). */
  skipInsignificant() {
    while (!this.atEnd()) {
      const char = this.peek();

      if (INLINE_WHITESPACE.has(char)) {
        this.advance();
        continue;
      }

      if (char === "/" && this.peek(1) === "/") {
        while (!this.atEnd() && this.peek() !== "\n") this.advance();
        continue;
      }

      break;
    }
  }

  readNumber(line, column) {
    let raw = "";
    while (!this.atEnd() && isDigit(this.peek())) raw += this.advance();

    if (this.peek() === "." && isDigit(this.peek(1) ?? "")) {
      raw += this.advance(); // consume '.'
      while (!this.atEnd() && isDigit(this.peek())) raw += this.advance();
    }

    return new Token(TokenType.NUMBER, Number(raw), line, column);
  }

  readString(quote, line, column) {
    this.advance(); // consume opening quote
    let value = "";

    while (!this.atEnd() && this.peek() !== quote) {
      const char = this.peek();
      if (char === "\n") {
        throw new NovaSyntaxError("Unterminated string literal", line, column);
      }
      if (char === "\\" && (this.peek(1) === quote || this.peek(1) === "\\" || this.peek(1) === "n")) {
        this.advance();
        const escaped = this.advance();
        value += escaped === "n" ? "\n" : escaped;
        continue;
      }
      value += this.advance();
    }

    if (this.atEnd()) {
      throw new NovaSyntaxError("Unterminated string literal", line, column);
    }

    this.advance(); // consume closing quote
    return new Token(TokenType.STRING, value, line, column);
  }

  readIdentifierOrKeyword(line, column) {
    let raw = "";
    while (!this.atEnd() && isAlphaNumeric(this.peek())) raw += this.advance();

    const type = KEYWORDS.has(raw) ? TokenType.KEYWORD : TokenType.IDENTIFIER;
    return new Token(type, raw, line, column);
  }
}
