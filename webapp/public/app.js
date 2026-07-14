"use strict";

/* Pre-loaded scripts — kept in sync with hello.py and hello.js at the repo root. */
const SAMPLES = {
  python: [
    "\"\"\"Assignment 1 — Hello World with personal flair (JHU AI Engineering).\"\"\"",
    "",
    "NAME = \"David\"",
    "",
    "def main() -> None:",
    "    print(f\"Hello, World! My name is {NAME}.\")",
    "    print(\"I build AI agents in Python with LangGraph, and I'm taking this course\")",
    "    print(\"to push those skills toward production-grade AI engineering.\")",
    "    print(\"Fun fact: I still play text-based MUDs and script my client in TinTin++ —\")",
    "    print(\"so this is technically my second-favorite terminal.\")",
    "",
    "if __name__ == \"__main__\":",
    "    main()",
    "",
  ].join("\n"),
  javascript: [
    "// Assignment 1 — Hello World with personal flair (JHU AI Engineering).",
    "",
    "const NAME = \"David\";",
    "",
    "function main() {",
    "  console.log(`Hello, World! My name is ${NAME}.`);",
    "  console.log(\"I build AI agents in Python with LangGraph, and I'm taking this course\");",
    "  console.log(\"to push those skills toward production-grade AI engineering.\");",
    "  console.log(\"Fun fact: I still play text-based MUDs and script my client in TinTin++ —\");",
    "  console.log(\"so this is technically my second-favorite terminal.\");",
    "}",
    "",
    "main();",
    "",
  ].join("\n"),
};

const FILENAMES = { python: "hello.py", javascript: "hello.js" };
const RUN_COMMANDS = { python: "python hello.py", javascript: "node hello.js" };
const RUN_TIMEOUT_MS = { python: 20000, javascript: 5000 };

const editor = document.getElementById("editor");
const editorLabel = document.getElementById("editor-label");
const terminal = document.getElementById("terminal");
const runButton = document.getElementById("run");
const resetButton = document.getElementById("reset");
const statusPy = document.getElementById("status-py");
const tabs = Array.from(document.querySelectorAll(".tab"));

const buffers = { python: SAMPLES.python, javascript: SAMPLES.javascript };
let activeLang = "python";
let running = false;
let runTimer = null;
let printedThisRun = 0;

/* ---- terminal ---- */
function printLine(kind, text) {
  if (kind === "out" || kind === "err") printedThisRun += 1;
  const el = document.createElement("div");
  el.className = "t-line t-" + kind;
  el.textContent = text === "" ? " " : text;
  terminal.appendChild(el);
  terminal.scrollTop = terminal.scrollHeight;
}

function greet() {
  terminal.replaceChildren();
  printLine("room", "The Hello Room");
  printLine("sys", "Torchlight flickers over two consoles set into the stone wall.");
  printLine("sys", "Obvious exits: [ python ]  [ javascript ]");
  printLine("sys", "");
  printLine("sys", "Press Run — the code executes entirely in this browser tab.");
}

/* ---- run lifecycle ---- */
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
  if (!running) return;
  if (lang === "javascript" && jsWorker) {
    jsWorker.terminate();
    jsWorker = null;
    printLine("err", "Stopped: script ran longer than 5 seconds.");
  }
  if (lang === "python" && pyWorker) {
    pyWorker.terminate();
    printLine("err", "Stopped: script ran longer than 20 seconds. Restarting the Python runtime…");
    startPyWorker();
  }
  finishRun();
}

/* ---- python worker (persistent — the WebAssembly runtime is expensive to load) ---- */
let pyWorker = null;
let pyReady = false;
let pyQueued = null;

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

/* ---- javascript worker (fresh per run — cheap, and guarantees clean state) ---- */
let jsWorker = null;

function execJavaScript(code) {
  beginRun("javascript");
  jsWorker = new Worker("workers/js-worker.js");
  jsWorker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === "out") printLine("out", msg.text);
    if (msg.type === "err") printLine("err", msg.text);
    if (msg.type === "done") {
      jsWorker.terminate();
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

/* ---- actions ---- */
function run() {
  if (running) return;
  buffers[activeLang] = editor.value;
  const code = editor.value;
  printLine("cmd", "> " + RUN_COMMANDS[activeLang]);
  if (activeLang === "javascript") {
    execJavaScript(code);
  } else if (pyReady) {
    execPython(code);
  } else {
    printLine("sys", "(the python runtime is still waking — this will run as soon as it's ready)");
    pyQueued = code;
    runButton.disabled = true;
  }
}

function selectTab(lang) {
  buffers[activeLang] = editor.value;
  activeLang = lang;
  editor.value = buffers[lang];
  editorLabel.textContent = FILENAMES[lang];
  document.body.dataset.lang = lang;
  tabs.forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.lang === lang));
  });
}

tabs.forEach((tab) => tab.addEventListener("click", () => selectTab(tab.dataset.lang)));
runButton.addEventListener("click", run);
resetButton.addEventListener("click", () => {
  buffers[activeLang] = SAMPLES[activeLang];
  editor.value = SAMPLES[activeLang];
  greet();
});

editor.addEventListener("keydown", (event) => {
  if (event.key === "Tab") {
    event.preventDefault();
    editor.setRangeText("    ", editor.selectionStart, editor.selectionEnd, "end");
  }
});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    event.preventDefault();
    run();
  }
});

/* ---- init ---- */
editor.value = buffers[activeLang];
editorLabel.textContent = FILENAMES[activeLang];
greet();
startPyWorker();
