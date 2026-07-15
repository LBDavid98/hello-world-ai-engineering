"use strict";

/* ===========================================================================
   JavaScript runner worker.

   Executes user JavaScript with eval() — but crucially, *in here*, not on
   the page. A dedicated worker is its own isolated JavaScript realm: it
   has no DOM, no cookies, no access to the page's variables, and the page
   can destroy it from outside at any moment with terminate().

   The page creates a brand-new instance of this worker for every run and
   terminates it afterwards, so each run starts with a clean global scope
   (unlike the Python worker, which persists like a REPL — see ../app.js).

   Like the Python worker, this file is served with its own CSP that
   permits eval (see webapp/nginx.conf) — the page itself stays locked to
   a no-eval policy.

   Protocol with the page: receives a string of JS source; sends
   {type: "out"|"err"|"done", text?}.
   ======================================================================== */

/* Render a console.log argument the way a developer would expect:
   strings as-is, errors as "TypeError: ...", everything else as JSON
   (with String() as the fallback for values JSON can't express, like
   functions, undefined, or circular structures). */
const format = (value) => {
  if (typeof value === "string") return value;
  if (value instanceof Error) return String(value);
  try {
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
};

const post = (type, text) => self.postMessage({ type, text });

/* Build a console method: format all arguments, join with spaces (matching
   real console.log behavior), and ship each line to the terminal. */
const emit = (type) => (...args) => {
  args.map(format).join(" ").split("\n").forEach((lineText) => post(type, lineText));
};

/* Rewire this worker's console so user code's logging lands in the page's
   terminal instead of the browser devtools. log/info/debug count as
   stdout; warn/error as stderr (shown in red). */
console.log = emit("out");
console.info = emit("out");
console.debug = emit("out");
console.warn = emit("err");
console.error = emit("err");

self.onmessage = (event) => {
  try {
    // (0, eval) is "indirect eval": it runs the code in the worker's
    // global scope rather than inside this function, so user-declared
    // `var`s and functions behave as if the code were a top-level script.
    const result = (0, eval)(String(event.data));
    // REPL nicety: if the last expression produced a value, show it.
    if (result !== undefined) emit("out")("=> " + format(result));
  } catch (error) {
    // String(error) gives "ReferenceError: x is not defined" — clearer for
    // a playground than a full stack trace into this wrapper.
    emit("err")(String(error));
  }
  // Always report completion so the page re-enables Run and disarms the
  // watchdog; the page terminates this worker on receipt.
  self.postMessage({ type: "done" });
};
