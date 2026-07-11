/**
 * app.js
 * -----------------------------------------------------------------------
 * The orchestrator. On "Run":
 *
 *   source text
 *     -> Lexer.tokenize()      (lexer.js)
 *     -> Parser.parse()        (parser.js)
 *     -> Interpreter.run()     (interpreter.js, backed by runtime.js)
 *     -> ConsoleRenderer        (renderer.js)
 *
 * app.js owns no language logic itself — it just wires DOM events to the
 * pipeline above and reports outcomes through AppState.
 * -----------------------------------------------------------------------
 */

import { Lexer, NovaSyntaxError } from "./lexer.js";
import { Parser } from "./parser.js";
import { Interpreter } from "./interpreter.js";
import { NovaRuntimeError } from "./runtime.js";
import { AppState, STATUS } from "./state.js";
import { ConsoleRenderer, StatusRenderer } from "./renderer.js";
import { Editor } from "./editor.js";
import { formatLocation } from "./utils.js";

const EXAMPLE_PROGRAM = `let x = 10
let y = 20
print(x + y)`;

function main() {
  const dom = {
    app: document.querySelector(".app"),
    textarea: document.getElementById("editor-textarea"),
    gutter: document.getElementById("editor-gutter"),
    surface: document.getElementById("editor-surface"),
    runBtn: document.getElementById("run-btn"),
    clearBtn: document.getElementById("clear-btn"),
    statusEl: document.getElementById("status-indicator"),
    consoleLog: document.getElementById("console-log"),
    consoleCount: document.getElementById("console-count"),
  };

  const state = new AppState(EXAMPLE_PROGRAM);
  const consoleRenderer = new ConsoleRenderer({ logEl: dom.consoleLog, countEl: dom.consoleCount });
  const statusRenderer = new StatusRenderer(dom.statusEl);

  const editor = new Editor(
    { textarea: dom.textarea, gutter: dom.gutter, surface: dom.surface },
    (source) => state.setSource(source)
  );
  editor.setSource(EXAMPLE_PROGRAM);

  consoleRenderer.renderEmpty();
  statusRenderer.set(STATUS.IDLE);

  dom.runBtn.addEventListener("click", () => runProgram());
  dom.clearBtn.addEventListener("click", () => {
    state.clearLog();
    consoleRenderer.clear();
  });

  dom.textarea.addEventListener("keydown", (event) => {
    const isRunShortcut = (event.metaKey || event.ctrlKey) && event.key === "Enter";
    if (isRunShortcut) {
      event.preventDefault();
      runProgram();
    }
  });

  function igniteRunButton() {
    dom.runBtn.classList.remove("is-igniting");
    // Force reflow so the animation can retrigger on consecutive clicks.
    void dom.runBtn.offsetWidth;
    dom.runBtn.classList.add("is-igniting");
  }

  function runProgram() {
    igniteRunButton();
    state.clearLog();
    consoleRenderer.clear();
    state.setStatus(STATUS.RUNNING);
    statusRenderer.set(STATUS.RUNNING);

    const source = editor.getSource();

    // Yield one frame so the "running" pulse is visible even for programs
    // that execute in under a millisecond — makes the tool feel alive
    // rather than instantaneous-to-the-point-of-static.
    requestAnimationFrame(() => {
      try {
        const tokens = new Lexer(source).tokenize();
        const ast = new Parser(tokens).parse();

        const interpreter = new Interpreter((text) => {
          const entry = state.pushLog("output", text);
          consoleRenderer.appendEntry(entry);
        });

        interpreter.run(ast);

        state.setStatus(STATUS.SUCCESS);
        statusRenderer.set(STATUS.SUCCESS);
      } catch (error) {
        reportError(error);
        state.setStatus(STATUS.ERROR);
        statusRenderer.set(STATUS.ERROR);
      }
    });
  }

  function reportError(error) {
    const isNovaError = error instanceof NovaSyntaxError || error instanceof NovaRuntimeError;
    const label = error instanceof NovaSyntaxError ? "Syntax error" : "Runtime error";
    const message = isNovaError
      ? `${label}: ${error.message}`
      : `Unexpected error: ${error.message}${formatLocation(error.line, error.column)}`;

    const entry = state.pushLog("error", message);
    consoleRenderer.appendEntry(entry);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main);
} else {
  main();
}
