"use strict";

/* Runs Python in this worker via Pyodide (CPython compiled to WebAssembly).
   User code executes inside the WASM sandbox — it never touches a server. */

const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.28.3/full/";

importScripts(PYODIDE_BASE + "pyodide.js");

const post = (type, text) =>
  self.postMessage(text === undefined ? { type } : { type, text });

const emitLines = (type) => (text) => {
  const parts = String(text).split("\n");
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  parts.forEach((lineText) => post(type, lineText));
};

const pyodidePromise = loadPyodide({ indexURL: PYODIDE_BASE }).then((pyodide) => {
  pyodide.setStdout({ batched: emitLines("out") });
  pyodide.setStderr({ batched: emitLines("err") });
  post("ready");
  return pyodide;
});

self.onmessage = async (event) => {
  const pyodide = await pyodidePromise;
  try {
    await pyodide.runPythonAsync(String(event.data));
  } catch (error) {
    emitLines("err")(String(error && error.message ? error.message : error));
  }
  post("done");
};
