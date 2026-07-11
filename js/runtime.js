/**
 * runtime.js
 * -----------------------------------------------------------------------
 * The runtime owns program state while a NovaScript program executes:
 * the variable environment and the vocabulary of runtime errors. The
 * Interpreter delegates all "where do variables live" questions here so
 * that Phase 2 (which will need nested scopes for blocks/functions) can
 * extend Environment without touching interpreter.js's tree-walking
 * logic.
 * -----------------------------------------------------------------------
 */

import { formatLocation } from "./utils.js";

/** Raised for any error that occurs while a program is executing. */
export class NovaRuntimeError extends Error {
  constructor(message, line, column) {
    super(message);
    this.name = "NovaRuntimeError";
    this.line = line;
    this.column = column;
  }
}

/**
 * A single, flat variable scope. Phase 1 programs never nest scopes, but
 * `parent` is already wired up so Phase 2 can chain environments for
 * blocks/functions without changing this class's public shape.
 */
export class Environment {
  constructor(parent = null) {
    this.parent = parent;
    this.values = new Map();
  }

  /** Declares a new variable in *this* scope (used by `let`). */
  define(name, value) {
    this.values.set(name, value);
  }

  /** Looks a variable up, walking outward through parent scopes. */
  get(name, node) {
    if (this.values.has(name)) return this.values.get(name);
    if (this.parent) return this.parent.get(name, node);

    throw new NovaRuntimeError(
      `Unknown variable '${name}'. Declare it first with 'let ${name} = ...'${formatLocation(
        node?.line,
        node?.column
      )}`,
      node?.line,
      node?.column
    );
  }

  /** Reassigns an existing variable (used by bare `x = ...`). Errors if undeclared. */
  assign(name, value, node) {
    if (this.values.has(name)) {
      this.values.set(name, value);
      return;
    }
    if (this.parent) {
      this.parent.assign(name, value, node);
      return;
    }

    throw new NovaRuntimeError(
      `Cannot assign to '${name}' because it was never declared. Use 'let ${name} = ...' first${formatLocation(
        node?.line,
        node?.column
      )}`,
      node?.line,
      node?.column
    );
  }

  has(name) {
    return this.values.has(name) || Boolean(this.parent?.has(name));
  }
}
