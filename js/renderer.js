/**
 * renderer.js
 * -----------------------------------------------------------------------
 * Turns AppState into DOM. This is the only module that writes into the
 * console panel's markup — app.js decides *when* to render, this module
 * decides *how*.
 * -----------------------------------------------------------------------
 */

import { escapeHtml } from "./utils.js";
import { STATUS } from "./state.js";

const ICONS = {
  output: `<svg viewBox="0 0 16 16" fill="none"><path d="M4 3l7 5-7 5V3z" fill="currentColor"/></svg>`,
  error: `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.4"/><path d="M8 5v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="10.8" r="0.9" fill="currentColor"/></svg>`,
  status: `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="1.3" fill="currentColor"/></svg>`,
  info: `<svg viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v3.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="5.1" r="0.9" fill="currentColor"/></svg>`,
};

const EMPTY_STATE_HTML = `
  <div class="console__empty">
    <svg class="console__empty-icon" viewBox="0 0 24 24" fill="none">
      <path d="M4 6.5h16M4 12h11M4 17.5h7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
    </svg>
    <p class="console__empty-title">Ready to run NovaScript.</p>
    <p class="console__empty-sub">Press <strong>Run</strong> or ⌘/Ctrl + Enter to execute your program.</p>
  </div>
`;

export class ConsoleRenderer {
  constructor({ logEl, countEl }) {
    this.logEl = logEl;
    this.countEl = countEl;
  }

  renderEmpty() {
    this.logEl.innerHTML = EMPTY_STATE_HTML;
    this.updateCount(0);
  }

  clear() {
    this.renderEmpty();
  }

  appendEntry(entry) {
    // First real entry replaces the empty state.
    const emptyNode = this.logEl.querySelector(".console__empty");
    if (emptyNode) this.logEl.innerHTML = "";

    const line = document.createElement("div");
    line.className = `console-line console-line--${entry.kind}`;
    line.setAttribute("role", entry.kind === "error" ? "alert" : "status");

    const gutter = document.createElement("div");
    gutter.className = "console-line__gutter";
    gutter.innerHTML = ICONS[entry.kind] ?? ICONS.info;

    const body = document.createElement("div");
    body.className = "console-line__body";
    body.innerHTML = escapeHtml(entry.text);

    line.append(gutter, body);
    this.logEl.appendChild(line);
    this.logEl.scrollTop = this.logEl.scrollHeight;

    this.updateCount(this.logEl.querySelectorAll(".console-line").length);
  }

  updateCount(n) {
    if (!this.countEl) return;
    this.countEl.textContent = n === 1 ? "1 line" : `${n} lines`;
  }
}

export class StatusRenderer {
  constructor(statusEl) {
    this.statusEl = statusEl;
    this.textEl = statusEl.querySelector("[data-status-text]");
  }

  set(status) {
    this.statusEl.dataset.state = status;
    this.textEl.textContent = STATUS_LABEL[status] ?? "Idle";
  }
}

const STATUS_LABEL = {
  [STATUS.IDLE]: "Idle",
  [STATUS.RUNNING]: "Running…",
  [STATUS.SUCCESS]: "Success",
  [STATUS.ERROR]: "Error",
};
