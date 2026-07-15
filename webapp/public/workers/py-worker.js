"use strict";

/* ===========================================================================
   Python runner worker.

   Executes user Python via Pyodide — a full CPython interpreter compiled
   to WebAssembly (https://pyodide.org). Everything happens inside this
   worker on the visitor's machine; no code is ever sent to a server.

   Why this is safe to expose:
   - The worker has no DOM, cookie, or localStorage access by design.
   - Python itself runs inside the WASM sandbox, one layer further in.
   - The page holds a watchdog timer and terminate()s this worker if a run
     exceeds its time limit (see onRunTimeout in ../app.js).

   This worker is served with its own, deliberately looser Content
   Security Policy (see webapp/nginx.conf): unlike the page, it may fetch
   from the jsDelivr CDN and compile WebAssembly — that is its entire job.

   Protocol with the page (see the header comment in ../app.js):
   receives a string of Python source; sends {type: "ready"|"out"|"err"|
   "done", text?}.
   ======================================================================== */

/* Pinned Pyodide release. Pin the exact version so a CDN-side upgrade can
   never change or break the playground under us. */
const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";

/* Synchronously pulls in the loadPyodide() global. The ~10 MB runtime
   itself is fetched lazily by loadPyodide() below. */
importScripts(PYODIDE_BASE + "pyodide.js");

const post = (type, text) =>
  self.postMessage(text === undefined ? { type } : { type, text });

/* Pyodide hands stdout/stderr to us in flushed chunks. Split them into
   individual lines (dropping only the trailing split artifact, so real
   blank lines survive) because the terminal renders line by line. */
const emitLines = (type) => (text) => {
  const parts = String(text).split("\n");
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  parts.forEach((lineText) => post(type, lineText));
};

/* Load the runtime once, at worker startup. Every run awaits this same
   promise: before it resolves, runs simply queue behind it; after, the
   await is instant. The page shows "waking runtime…" until "ready". */
const pyodidePromise = loadPyodide({ indexURL: PYODIDE_BASE }).then((pyodide) => {
  pyodide.setStdout({ batched: emitLines("out") });
  pyodide.setStderr({ batched: emitLines("err") });
  post("ready");
  return pyodide;
});

self.onmessage = async (event) => {
  const pyodide = await pyodidePromise;
  try {
    // runPythonAsync (rather than runPython) lets user code use top-level
    // await, and keeps long computations from blocking this worker's own
    // message handling.
    await pyodide.runPythonAsync(String(event.data));
  } catch (error) {
    // A Python exception arrives here as a JS error whose .message holds
    // the full traceback — forward it line by line as stderr.
    emitLines("err")(String(error && error.message ? error.message : error));
  }
  // Always report completion, success or failure, so the page can re-enable
  // the Run button and disarm the watchdog.
  post("done");
};
