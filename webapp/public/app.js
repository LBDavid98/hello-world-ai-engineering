"use strict";

/* ===========================================================================
   The Hello Room — main application script
   ===========================================================================

   This file owns the page: the language tabs, the code editor, the terminal
   panel, and the Run/Reset buttons. It never executes user code itself.
   Execution is delegated to two dedicated Web Workers:

     workers/py-worker.js — Python, via Pyodide (CPython compiled to
                            WebAssembly, fetched from the jsDelivr CDN)
     workers/js-worker.js — JavaScript, via eval() inside the worker

   Why workers instead of just eval()-ing on the page?

   1. Isolation. A worker runs on its own thread with its own global scope:
      no DOM, no cookies, no access to this page's variables. User code can
      do whatever it likes in there without touching the app.
   2. Killability. JavaScript on the main thread cannot be interrupted — an
      infinite loop would freeze the whole tab. A worker can be destroyed
      from outside at any moment with worker.terminate(), which is exactly
      what the watchdog timer below does to runaway scripts.
   3. Responsiveness. Loading Pyodide (~10 MB of WebAssembly) and running
      user code off the main thread keeps the UI smooth.

   Both workers speak the same tiny message protocol back to this page:

     { type: "ready" }        Python only — the Pyodide runtime finished
                              loading and code can now be executed.
     { type: "out",  text }   One line of stdout.
     { type: "err",  text }   One line of stderr / an error message.
     { type: "done" }         The run finished (successfully or not).

   Every line the terminal shows goes through printLine(), which uses
   textContent (never innerHTML), so user output is always rendered as
   inert text — there is no way to inject markup or script via print().
   ======================================================================== */

/* ---------------------------------------------------------------------------
   Pre-loaded scripts.

   These are verbatim copies of hello.py and hello.js from the repo root.
   They are duplicated here as string constants because this is a static
   site — there is no server to read files from at runtime. The CI check in
   tests/check-samples.mjs fails the deploy if the copies ever drift from
   the real files.

   Each script is stored as an array of lines joined with "\n" (rather than
   one big template literal) because the JavaScript sample itself contains
   backticks and ${...}, which would terminate or interpolate a template
   literal here.
--------------------------------------------------------------------------- */
const SAMPLES = {
  python: [
    "\"\"\"Assignment 1 — Hello World with personal flair (JHU AI Engineering).",
    "",
    "Run locally with `python3 hello.py`, or live in the browser playground",
    "linked from the README (where this exact file is pre-loaded).",
    "",
    "This triple-quoted block is a \"docstring\": Python keeps it as the module's",
    "documentation instead of treating it as code to execute.",
    "\"\"\"",
    "",
    "# A module-level constant. ALL_CAPS is the Python convention for \"fixed value,",
    "# not meant to be reassigned\" — swap it to introduce yourself.",
    "NAME = \"David\"",
    "",
    "",
    "# `def` defines a function: a named block that runs only when something calls",
    "# it. `-> None` is a type hint documenting that main() returns no value;",
    "# Python does not enforce hints at runtime, they are for readers and tooling.",
    "def main() -> None:",
    "    # An f-string (note the `f` prefix): Python substitutes the value of",
    "    # whatever sits inside {curly braces} into the text before printing.",
    "    print(f\"Hello, World! My name is {NAME}.\")",
    "    # Each print() emits one line to standard output — the terminal when run",
    "    # locally, or the playground's output pane when run in the browser.",
    "    print(\"I build AI agents in Python with LangGraph, and I'm taking this course\")",
    "    print(\"to push those skills toward production-grade AI engineering.\")",
    "    print(\"Fun fact: I still play text-based MUDs and script my client in TinTin++ —\")",
    "    print(\"so this is technically my second-favorite terminal.\")",
    "",
    "",
    "# Python sets the special variable __name__ to \"__main__\" only in the file it",
    "# was told to run. So main() fires for `python3 hello.py`, but stays quiet if",
    "# some other file imports this one just to read NAME.",
    "if __name__ == \"__main__\":",
    "    main()",
    "",
  ].join("\n"),
  javascript: [
    "// Assignment 1 — Hello World with personal flair (JHU AI Engineering).",
    "//",
    "// Run locally with `node hello.js`, or live in the browser playground",
    "// linked from the README (where this exact file is pre-loaded).",
    "//",
    "// Lines beginning with // are comments — JavaScript ignores them completely.",
    "",
    "// `const` declares a value that cannot be reassigned afterwards. ALL_CAPS is",
    "// the usual convention for a fixed setting — swap it to introduce yourself.",
    "const NAME = \"David\";",
    "",
    "// A function declaration: a named block of code that runs only when called.",
    "function main() {",
    "  // Backticks create a \"template literal\", where ${...} is replaced by the",
    "  // value inside it — the same idea as Python's f-strings.",
    "  console.log(`Hello, World! My name is ${NAME}.`);",
    "  // Each console.log emits one line of output: the terminal under Node, or",
    "  // the playground's output pane in the browser — see",
    "  // webapp/public/workers/js-worker.js, which reroutes console.log there.",
    "  console.log(\"I build AI agents in Python with LangGraph, and I'm taking this course\");",
    "  console.log(\"to push those skills toward production-grade AI engineering.\");",
    "  console.log(\"Fun fact: I still play text-based MUDs and script my client in TinTin++ —\");",
    "  console.log(\"so this is technically my second-favorite terminal.\");",
    "}",
    "",
    "// Defining a function does not run it. This call is what produces the output.",
    "main();",
    "",
  ].join("\n"),
};

/* Per-language lookup tables, all keyed by "python" | "javascript".
   RUN_COMMANDS is purely cosmetic — the echoed "> python hello.py" line in
   the terminal — since nothing here shells out to real interpreters. */
const FILENAMES = { python: "hello.py", javascript: "hello.js" };
const RUN_COMMANDS = { python: "python hello.py", javascript: "node hello.js" };

/* Watchdog limits. JavaScript gets 5s — plenty for anything reasonable.
   Python gets 20s because the first statements after a cold start can pay
   one-time WASM warm-up costs on slower machines. */
const RUN_TIMEOUT_MS = { python: 20000, javascript: 5000 };

/* ---------------------------------------------------------------------------
   DOM handles and page state.
--------------------------------------------------------------------------- */
const editor = document.getElementById("editor");
const editorLabel = document.getElementById("editor-label");
const terminal = document.getElementById("terminal");
const runButton = document.getElementById("run");
const resetButton = document.getElementById("reset");
const statusPy = document.getElementById("status-py");
const tabs = Array.from(document.querySelectorAll(".tab"));

/* Each language keeps its own editor buffer, so switching tabs never loses
   edits. There is a single <textarea>; selectTab() swaps its contents. */
const buffers = { python: SAMPLES.python, javascript: SAMPLES.javascript };
let activeLang = "python";

/* One run at a time. `running` gates the Run button and the shortcut;
   `runTimer` is the watchdog; `printedThisRun` lets finishRun() print
   "(no output)" for scripts that complete silently. */
let running = false;
let runTimer = null;
let printedThisRun = 0;

/* ---------------------------------------------------------------------------
   Terminal rendering.

   The terminal is a list of <div class="t-line t-{kind}"> elements. The
   kind selects the color in styles.css:
     room — amber, bold: the room title
     sys  — grey: narration from the app itself
     cmd  — amber: the echoed "> ..." command line
     out  — normal text: the program's stdout
     err  — red: stderr, tracebacks, watchdog kills
--------------------------------------------------------------------------- */
function printLine(kind, text) {
  if (kind === "out" || kind === "err") printedThisRun += 1;
  const el = document.createElement("div");
  el.className = "t-line t-" + kind;
  // textContent keeps output inert (no HTML injection); a lone space keeps
  // empty lines from collapsing to zero height.
  el.textContent = text === "" ? " " : text;
  terminal.appendChild(el);
  terminal.scrollTop = terminal.scrollHeight; // keep the newest line visible
}

/* The MUD-style room description shown on load and after Reset. */
function greet() {
  terminal.replaceChildren();
  printLine("room", "The Hello Room");
  printLine("sys", "Torchlight flickers over two consoles set into the stone wall.");
  printLine("sys", "Obvious exits: [ python ]  [ javascript ]");
  printLine("sys", "");
  printLine("sys", "Press Run — the code executes entirely in this browser tab.");
}

/* ---------------------------------------------------------------------------
   Run lifecycle.

   beginRun() and finishRun() bracket every execution, whichever language:
   they disable/enable the Run button and arm/disarm the watchdog. The
   watchdog is the only defense against `while True: pass` — when it fires,
   the offending worker is terminated from the outside.
--------------------------------------------------------------------------- */
function beginRun(lang) {
  running = true;
  printedThisRun = 0;
  runButton.disabled = true;
  runTimer = setTimeout(() => onRunTimeout(lang), RUN_TIMEOUT_MS[lang]);
}

function finishRun() {
  if (runTimer) { clearTimeout(runTimer); runTimer = null; }
  if (running && printedThisRun === 0) printLine("sys", "(no output)");
  running = false;
  runButton.disabled = false;
}

function onRunTimeout(lang) {
  if (!running) return; // the run already finished; nothing to kill

  if (lang === "javascript" && jsWorker) {
    // JS workers are disposable — one per run — so we just destroy it.
    jsWorker.terminate();
    jsWorker = null;
    printLine("err", "Stopped: script ran longer than 5 seconds.");
  }
  if (lang === "python" && pyWorker) {
    // Killing the Python worker also kills the Pyodide runtime inside it,
    // so a fresh worker (and a fresh ~10 MB runtime load) is needed.
    pyWorker.terminate();
    printLine("err", "Stopped: script ran longer than 20 seconds. Restarting the Python runtime…");
    startPyWorker();
  }
  finishRun();
}

/* ---------------------------------------------------------------------------
   Python worker.

   Unlike the JS worker, this one is persistent: loading Pyodide costs
   seconds and megabytes, so it happens once at page load (see the call to
   startPyWorker() at the bottom) and the same worker serves every run.
   The trade-off: variables defined in one run are still defined in the
   next, like a REPL session — a feature, not a bug, for a playground.
--------------------------------------------------------------------------- */
let pyWorker = null;
let pyReady = false;   // flips true when the worker posts { type: "ready" }
let pyQueued = null;   // code submitted before the runtime finished loading

function setPyStatus(text) { statusPy.textContent = "python: " + text; }

function startPyWorker() {
  pyReady = false;
  setPyStatus("waking runtime…");
  pyWorker = new Worker("workers/py-worker.js");

  pyWorker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === "ready") {
      pyReady = true;
      setPyStatus("ready");
      // If the user pressed Run while the runtime was still loading, that
      // code was parked in pyQueued — run it now.
      if (pyQueued !== null) {
        const code = pyQueued;
        pyQueued = null;
        execPython(code);
      }
      return;
    }
    if (msg.type === "out") printLine("out", msg.text);
    if (msg.type === "err") printLine("err", msg.text);
    if (msg.type === "done") finishRun();
  };

  // Fires if the worker script itself fails (e.g. the CDN is unreachable),
  // as opposed to user code raising, which arrives as "err" messages.
  pyWorker.onerror = (event) => {
    printLine("err", "Python runtime error: " + (event.message || "failed to load"));
    setPyStatus("unavailable");
    finishRun();
  };
}

function execPython(code) {
  beginRun("python");
  pyWorker.postMessage(code);
}

/* ---------------------------------------------------------------------------
   JavaScript worker.

   Created fresh for every run and terminated right after "done". Workers
   are cheap to spin up, and a throwaway worker guarantees each run starts
   with a clean global scope — no leftover variables, timers, or monkey-
   patched builtins from the previous run.
--------------------------------------------------------------------------- */
let jsWorker = null;

function execJavaScript(code) {
  beginRun("javascript");
  jsWorker = new Worker("workers/js-worker.js");

  jsWorker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === "out") printLine("out", msg.text);
    if (msg.type === "err") printLine("err", msg.text);
    if (msg.type === "done") {
      jsWorker.terminate(); // single-use: see comment above
      jsWorker = null;
      finishRun();
    }
  };

  jsWorker.onerror = (event) => {
    printLine("err", String(event.message || "Worker error"));
    if (jsWorker) { jsWorker.terminate(); jsWorker = null; }
    finishRun();
  };

  jsWorker.postMessage(code);
}

/* ---------------------------------------------------------------------------
   User actions: Run, tab switching, Reset, keyboard shortcuts.
--------------------------------------------------------------------------- */
function run() {
  if (running) return; // one run at a time; the button is disabled anyway

  buffers[activeLang] = editor.value; // keep the buffer current
  const code = editor.value;
  printLine("cmd", "> " + RUN_COMMANDS[activeLang]);

  if (activeLang === "javascript") {
    execJavaScript(code);
  } else if (pyReady) {
    execPython(code);
  } else {
    // Pyodide is still downloading — park the code and run it on "ready".
    printLine("sys", "(the python runtime is still waking — this will run as soon as it's ready)");
    pyQueued = code;
    runButton.disabled = true;
  }
}

function selectTab(lang) {
  buffers[activeLang] = editor.value; // save edits before switching away
  activeLang = lang;
  editor.value = buffers[lang];
  editorLabel.textContent = FILENAMES[lang];
  // body[data-lang] drives the per-language underline color in styles.css.
  document.body.dataset.lang = lang;
  tabs.forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.lang === lang));
  });
}

tabs.forEach((tab) => tab.addEventListener("click", () => selectTab(tab.dataset.lang)));
runButton.addEventListener("click", run);

/* Reset restores the pristine sample for the current tab only, and clears
   the terminal back to the room description. */
resetButton.addEventListener("click", () => {
  buffers[activeLang] = SAMPLES[activeLang];
  editor.value = SAMPLES[activeLang];
  greet();
});

/* Inside the editor, Tab should indent (4 spaces) rather than move focus —
   the price is that keyboard users tab past the editor with Esc-then-Tab
   or by clicking elsewhere, which is the standard trade-off code editors
   make. */
editor.addEventListener("keydown", (event) => {
  if (event.key === "Tab") {
    event.preventDefault();
    editor.setRangeText("    ", editor.selectionStart, editor.selectionEnd, "end");
  }
});

/* Cmd+Enter (macOS) / Ctrl+Enter (elsewhere) runs from anywhere on the
   page, including while typing in the editor. */
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    run();
  }
});

/* ---------------------------------------------------------------------------
   Boot: show the python sample, greet the visitor, and start loading the
   Python runtime immediately so it is (usually) ready before the first Run.
--------------------------------------------------------------------------- */
editor.value = buffers[activeLang];
editorLabel.textContent = FILENAMES[activeLang];
greet();
startPyWorker();
