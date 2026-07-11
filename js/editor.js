/**
 * editor.js
 * -----------------------------------------------------------------------
 * Controls the (currently textarea-based) code editor: keeps the line
 * number gutter in sync with content and scroll position, tracks focus
 * state for the accent-border affordance, and exposes the current
 * source text plus a change callback for app.js to hook into.
 * -----------------------------------------------------------------------
 */

import { debounce } from "./utils.js";

export class Editor {
  /**
   * @param {{ textarea: HTMLTextAreaElement, gutter: HTMLElement, surface: HTMLElement }} refs
   * @param {(source: string) => void} onChange
   */
  constructor({ textarea, gutter, surface }, onChange) {
    this.textarea = textarea;
    this.gutter = gutter;
    this.surface = surface;
    this.onChange = onChange;

    this.renderGutter();
    this.bindEvents();
  }

  bindEvents() {
    const debouncedGutter = debounce(() => this.renderGutter(), 30);

    this.textarea.addEventListener("input", () => {
      debouncedGutter();
      this.onChange?.(this.textarea.value);
    });

    this.textarea.addEventListener("scroll", () => {
      this.gutter.scrollTop = this.textarea.scrollTop;
    });

    this.textarea.addEventListener("focus", () => {
      this.surface.classList.add("is-focused");
    });

    this.textarea.addEventListener("blur", () => {
      this.surface.classList.remove("is-focused");
    });

    // Soft-tab support so indentation feels like a real editor.
    this.textarea.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        this.insertAtCursor("  ");
      }
    });
  }

  insertAtCursor(text) {
    const { selectionStart, selectionEnd, value } = this.textarea;
    this.textarea.value = value.slice(0, selectionStart) + text + value.slice(selectionEnd);
    const cursor = selectionStart + text.length;
    this.textarea.setSelectionRange(cursor, cursor);
    this.renderGutter();
    this.onChange?.(this.textarea.value);
  }

  getSource() {
    return this.textarea.value;
  }

  setSource(source) {
    this.textarea.value = source;
    this.renderGutter();
    this.onChange?.(source);
  }

  renderGutter() {
    const lineCount = this.textarea.value.split("\n").length;
    const fragment = document.createDocumentFragment();

    for (let i = 1; i <= lineCount; i += 1) {
      const lineEl = document.createElement("div");
      lineEl.className = "editor__gutter-line";
      lineEl.textContent = String(i);
      fragment.appendChild(lineEl);
    }

    this.gutter.innerHTML = "";
    this.gutter.appendChild(fragment);
    this.gutter.scrollTop = this.textarea.scrollTop;
  }
}
