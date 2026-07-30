// Assignment 1 — Hello World with personal flair (JHU AI Engineering).
//
// Run locally with `node hello.js`, or live in the browser playground linked
// from the README, which pre-loads this code into its editor with the comments
// stripped out — so the program is visible without scrolling.
//
// Lines beginning with // are comments — JavaScript ignores them completely.

// `const` declares a value that cannot be reassigned afterwards. ALL_CAPS is
// the usual convention for a fixed setting — swap it to introduce yourself.
const NAME = "David";

// A function declaration: a named block of code that runs only when called.
function main() {
  // Backticks create a "template literal", where ${...} is replaced by the
  // value inside it — the same idea as Python's f-strings.
  console.log(`Hello, World! My name is ${NAME}.`);
  // Each console.log emits one line of output: the terminal under Node, or
  // the playground's output pane in the browser — see
  // webapp/public/workers/js-worker.js, which reroutes console.log there.
  console.log("I build AI agents in Python with LangGraph, and I'm taking this course");
  console.log("to push those skills toward production-grade AI engineering.");
  console.log("Fun fact: I still play text-based MUDs and script my client in TinTin++ —");
  console.log("so this is technically my second-favorite terminal.");
}

// Defining a function does not run it. This call is what produces the output.
main();
