/**
 * interpreter.js
 * -----------------------------------------------------------------------
 * Walks the AST produced by the Parser and executes it against an
 * Environment (runtime.js). This is a classic tree-walking interpreter:
 * each `evaluate*`/`execute*` method knows how to handle exactly one
 * NodeType, and control returns to `run()` between top-level statements.
 *
 * Workflow:
 *   Program.body.forEach(statement => executeStatement(statement))
 *     VariableDeclaration -> evaluate value, environment.define(name, value)
 *     Assignment           -> evaluate value, environment.assign(name, value)
 *     PrintStatement        -> evaluate argument, emit(formatValue(argument))
 *     IfStatement            -> evaluate condition, run the matching block
 *     WhileStatement          -> re-evaluate condition, run block each pass
 *     RepeatStatement          -> evaluate count once, run block that many times
 *
 * Phase 2 blocks (`{ ... }`) get their own child Environment, created via
 * `new Environment(this.environment)` — the parent-chain lookup already
 * built into runtime.js is what makes that "just work": a block can read
 * and reassign outer variables, while `let` inside a block only ever
 * defines in that block's own scope.
 *
 * `emit` is injected by the caller (app.js) so the interpreter has zero
 * knowledge of the DOM — it just produces values.
 * -----------------------------------------------------------------------
 */

import { NodeType } from "./constants.js";
import { Environment, NovaRuntimeError } from "./runtime.js";
import { formatValue, formatLocation } from "./utils.js";

// Safety net against accidental infinite `while` loops locking up the
// tab. Generous enough that no legitimate Phase 1/2 program comes close.
const MAX_WHILE_ITERATIONS = 1_000_000;

export class Interpreter {
  /**
   * @param {(value: string) => void} emit - called once per `print(...)`
   *   with the already-formatted string to display.
   */
  constructor(emit) {
    this.emit = emit;
    this.environment = new Environment();
  }

  run(program) {
    for (const statement of program.body) {
      this.executeStatement(statement);
    }
  }

  // ---- statements -----------------------------------------------------------

  executeStatement(node) {
    switch (node.type) {
      case NodeType.VARIABLE_DECLARATION:
        return this.executeVariableDeclaration(node);
      case NodeType.ASSIGNMENT:
        return this.executeAssignment(node);
      case NodeType.PRINT_STATEMENT:
        return this.executePrintStatement(node);
      case NodeType.IF_STATEMENT:
        return this.executeIfStatement(node);
      case NodeType.WHILE_STATEMENT:
        return this.executeWhileStatement(node);
      case NodeType.REPEAT_STATEMENT:
        return this.executeRepeatStatement(node);
      case NodeType.BLOCK_STATEMENT:
        return this.executeBlockInNewScope(node);
      default:
        throw new NovaRuntimeError(
          `Cannot execute unknown statement '${node.type}'${formatLocation(node.line, node.column)}`,
          node.line,
          node.column
        );
    }
  }

  executeVariableDeclaration(node) {
    const value = this.evaluateExpression(node.value);
    this.environment.define(node.name, value);
  }

  executeAssignment(node) {
    const value = this.evaluateExpression(node.value);
    this.environment.assign(node.name, value, node);
  }

  executePrintStatement(node) {
    const value = this.evaluateExpression(node.argument);
    this.emit(formatValue(value));
  }

  executeIfStatement(node) {
    const condition = this.evaluateExpression(node.condition);
    this.assertBoolean(condition, node.condition, "if condition");

    if (condition) {
      this.executeBlockInNewScope(node.thenBranch);
    } else if (node.elseBranch) {
      // An 'else if' was parsed as a nested IfStatement sitting directly
      // in the elseBranch slot, so re-dispatching through executeStatement
      // handles chains of any length without a dedicated ElseIf node.
      this.executeStatement(node.elseBranch);
    }
  }

  executeWhileStatement(node) {
    let iterations = 0;
    let condition = this.evaluateExpression(node.condition);
    this.assertBoolean(condition, node.condition, "while condition");

    while (condition) {
      this.executeBlockInNewScope(node.body);

      iterations += 1;
      if (iterations > MAX_WHILE_ITERATIONS) {
        throw new NovaRuntimeError(
          `'while' loop exceeded ${MAX_WHILE_ITERATIONS.toLocaleString()} iterations — check that the condition eventually becomes false${formatLocation(
            node.line,
            node.column
          )}`,
          node.line,
          node.column
        );
      }

      condition = this.evaluateExpression(node.condition);
      this.assertBoolean(condition, node.condition, "while condition");
    }
  }

  executeRepeatStatement(node) {
    const countValue = this.evaluateExpression(node.count);
    const count = this.assertRepeatCount(countValue, node.count);

    for (let i = 0; i < count; i += 1) {
      this.executeBlockInNewScope(node.body);
    }
  }

  /**
   * Runs a BlockStatement's body inside a fresh child Environment, so
   * `let` declarations inside `{ ... }` shadow rather than clobber outer
   * variables, while plain assignment (`x = ...`) still reaches up
   * through Environment.parent to mutate an outer variable as expected.
   */
  executeBlockInNewScope(block) {
    const previousEnvironment = this.environment;
    this.environment = new Environment(previousEnvironment);
    try {
      for (const statement of block.body) {
        this.executeStatement(statement);
      }
    } finally {
      this.environment = previousEnvironment;
    }
  }

  // ---- expressions ----------------------------------------------------------

  evaluateExpression(node) {
    switch (node.type) {
      case NodeType.NUMBER_LITERAL:
        return node.value;
      case NodeType.STRING_LITERAL:
        return node.value;
      case NodeType.BOOLEAN_LITERAL:
        return node.value;
      case NodeType.IDENTIFIER:
        return this.environment.get(node.name, node);
      case NodeType.BINARY_EXPRESSION:
        return this.evaluateBinaryExpression(node);
      case NodeType.COMPARISON_EXPRESSION:
        return this.evaluateComparisonExpression(node);
      case NodeType.LOGICAL_EXPRESSION:
        return this.evaluateLogicalExpression(node);
      default:
        throw new NovaRuntimeError(
          `Cannot evaluate unknown expression '${node.type}'${formatLocation(node.line, node.column)}`,
          node.line,
          node.column
        );
    }
  }

  evaluateBinaryExpression(node) {
    const left = this.evaluateExpression(node.left);
    const right = this.evaluateExpression(node.right);

    switch (node.operator) {
      case "+":
        return this.add(left, right, node);
      case "-":
        return this.assertNumber(left, node) - this.assertNumber(right, node);
      case "*":
        return this.assertNumber(left, node) * this.assertNumber(right, node);
      case "/":
        return this.divide(left, right, node);
      case "%":
        return this.modulo(left, right, node);
      default:
        throw new NovaRuntimeError(`Unknown operator '${node.operator}'${formatLocation(node.line, node.column)}`, node.line, node.column);
    }
  }

  add(left, right, node) {
    // Numeric addition when both sides are numbers; otherwise treat as
    // string concatenation (so `"score: " + 10` reads naturally), which
    // mirrors how most scripting languages behave.
    if (typeof left === "number" && typeof right === "number") {
      return left + right;
    }
    return formatValue(left) + formatValue(right);
  }

  divide(left, right, node) {
    const a = this.assertNumber(left, node);
    const b = this.assertNumber(right, node);
    if (b === 0) {
      throw new NovaRuntimeError(`Division by zero${formatLocation(node.line, node.column)}`, node.line, node.column);
    }
    return a / b;
  }

  modulo(left, right, node) {
    const a = this.assertNumber(left, node);
    const b = this.assertNumber(right, node);
    if (b === 0) {
      throw new NovaRuntimeError(`Modulo by zero${formatLocation(node.line, node.column)}`, node.line, node.column);
    }
    return a % b;
  }

  evaluateComparisonExpression(node) {
    const left = this.evaluateExpression(node.left);
    const right = this.evaluateExpression(node.right);

    switch (node.operator) {
      case "==":
        return this.valuesEqual(left, right);
      case "!=":
        return !this.valuesEqual(left, right);
      case "<":
        return this.assertNumber(left, node.left) < this.assertNumber(right, node.right);
      case ">":
        return this.assertNumber(left, node.left) > this.assertNumber(right, node.right);
      case "<=":
        return this.assertNumber(left, node.left) <= this.assertNumber(right, node.right);
      case ">=":
        return this.assertNumber(left, node.left) >= this.assertNumber(right, node.right);
      default:
        throw new NovaRuntimeError(
          `Unknown comparison operator '${node.operator}'${formatLocation(node.line, node.column)}`,
          node.line,
          node.column
        );
    }
  }

  /** `==`/`!=` compare same-typed values directly; different types are never equal. */
  valuesEqual(left, right) {
    if (typeof left !== typeof right) return false;
    return left === right;
  }

  /** Short-circuiting `and` / `or`, requiring boolean operands on both sides. */
  evaluateLogicalExpression(node) {
    const left = this.evaluateExpression(node.left);
    this.assertBoolean(left, node.left, `left side of '${node.operator}'`);

    if (node.operator === "and") {
      if (!left) return false;
      const right = this.evaluateExpression(node.right);
      this.assertBoolean(right, node.right, "right side of 'and'");
      return right;
    }

    if (node.operator === "or") {
      if (left) return true;
      const right = this.evaluateExpression(node.right);
      this.assertBoolean(right, node.right, "right side of 'or'");
      return right;
    }

    throw new NovaRuntimeError(
      `Unknown logical operator '${node.operator}'${formatLocation(node.line, node.column)}`,
      node.line,
      node.column
    );
  }

  assertNumber(value, node) {
    if (typeof value !== "number") {
      throw new NovaRuntimeError(
        `Expected a number but got ${typeof value === "string" ? `"${value}"` : String(value)}${formatLocation(
          node.line,
          node.column
        )}`,
        node.line,
        node.column
      );
    }
    return value;
  }

  /** Used for if/while conditions and both sides of 'and'/'or'. */
  assertBoolean(value, node, context = "condition") {
    if (typeof value !== "boolean") {
      const shown = typeof value === "string" ? `"${value}"` : formatValue(value);
      throw new NovaRuntimeError(
        `Invalid ${context}: expected true or false but got ${shown}${formatLocation(node.line, node.column)}`,
        node.line,
        node.column
      );
    }
    return value;
  }

  /** `repeat <count> { ... }` requires a non-negative whole number. */
  assertRepeatCount(value, node) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      const shown = typeof value === "string" ? `"${value}"` : formatValue(value);
      throw new NovaRuntimeError(
        `Invalid repeat count: expected a whole number of 0 or more but got ${shown}${formatLocation(
          node.line,
          node.column
        )}`,
        node.line,
        node.column
      );
    }
    return value;
  }
}
