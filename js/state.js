/**
 * state.js
 * -----------------------------------------------------------------------
 * A tiny observable store for UI state. Nothing here knows about the
 * DOM (that's renderer.js/editor.js) or about NovaScript's grammar
 * (that's lexer/parser/interpreter). It just holds:
 *   - the current source code
 *   - the console's log entries
 *   - the run status ("idle" | "running" | "success" | "error")
 * and notifies subscribers when any of those change.
 * -----------------------------------------------------------------------
 */

const STATUS = Object.freeze({
  IDLE: "idle",
  RUNNING: "running",
  SUCCESS: "success",
  ERROR: "error",
});

export { STATUS };

export class AppState {
  constructor(initialSource = "") {
    this.source = initialSource;
    this.log = []; // { kind: 'output' | 'error' | 'status' | 'info', text: string }[]
    this.status = STATUS.IDLE;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify(change) {
    for (const listener of this.listeners) listener(change, this);
  }

  setSource(source) {
    this.source = source;
    this.notify({ type: "source" });
  }

  setStatus(status) {
    this.status = status;
    this.notify({ type: "status" });
  }

  clearLog() {
    this.log = [];
    this.notify({ type: "log-clear" });
  }

  pushLog(kind, text) {
    const entry = { kind, text };
    this.log.push(entry);
    this.notify({ type: "log-append", entry });
    return entry;
  }
}
