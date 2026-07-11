/**
 * utils.js
 * -----------------------------------------------------------------------
 * Small, generic helpers with no knowledge of NovaScript's grammar. Kept
 * separate so lexer/parser/interpreter stay focused on language logic.
 * -----------------------------------------------------------------------
 */

/** True for ASCII digits 0-9. */
export function isDigit(char) {
  return char >= "0" && char <= "9";
}

/** True for characters allowed to start an identifier. */
export function isAlpha(char) {
  return (char >= "a" && char <= "z") || (char >= "A" && char <= "Z") || char === "_";
}

/** True for characters allowed anywhere in an identifier after the first. */
export function isAlphaNumeric(char) {
  return isAlpha(char) || isDigit(char);
}

/**
 * Escapes HTML-sensitive characters so interpreter output and error
 * messages can be inserted into the console via innerHTML safely.
 */
export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Formats a runtime value the way `print()` should display it.
 * Numbers print as plain numbers, strings print unquoted.
 */
export function formatValue(value) {
  if (typeof value === "number") {
    // Avoid floating point artifacts like 0.1 + 0.2 => 0.30000000000000004
    // beyond a reasonable precision, without mangling large integers.
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e10) / 1e10);
  }
  return String(value);
}

/** Debounce helper — used to keep the gutter in sync without thrashing. */
export function debounce(fn, delay = 60) {
  let handle = null;
  return (...args) => {
    clearTimeout(handle);
    handle = setTimeout(() => fn(...args), delay);
  };
}

/** Builds a one-line "line X, column Y" locator string for error messages. */
export function formatLocation(line, column) {
  if (line == null) return "";
  if (column == null) return ` (line ${line})`;
  return ` (line ${line}, column ${column})`;
}
