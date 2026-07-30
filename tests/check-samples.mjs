// Guards the one piece of intentional duplication in this repo, and can
// regenerate it.
//
// The playground pre-loads copies of hello.py and hello.js as string constants
// (SAMPLES) in webapp/public/app.js, because a static site has no server to
// read the real files from at runtime.
//
// The copies are deliberately NOT byte-for-byte: hello.py and hello.js carry
// thorough teaching comments for anyone reading them on GitHub, but pasting
// those into the playground's editor pane buries the actual program below the
// fold — a visitor lands on a wall of prose instead of the greeting. So the
// editor gets the code with its comments stripped out.
//
// That makes the two versions differ *by design*, which is exactly the
// situation where drift hides. This file is the fix: the stripping rule below
// is the single source of truth, so the copies are generated, never
// hand-edited.
//
//   node tests/check-samples.mjs            verify (what CI runs; non-zero exit
//                                           if app.js is out of date)
//   node tests/check-samples.mjs --write    regenerate the SAMPLES block
//
// See .github/workflows/pages.yml, which runs the verify form before every
// deploy.

import { readFileSync, writeFileSync } from "node:fs";

const appJsUrl = new URL("../webapp/public/app.js", import.meta.url);

/* ---------------------------------------------------------------------------
   The stripping rule.

   Only WHOLE-LINE comments are removed, plus Python's module docstring. A
   trailing comment on the same line as code (`NAME = "David"  # like this`)
   is intentionally left alone: spotting one reliably means knowing whether the
   # or // sits inside a string literal, which needs a real parser. Neither
   script has one today, and keeping the rule dumb keeps it trustworthy.
--------------------------------------------------------------------------- */

// Squeeze the blank lines left behind by removing comment lines: no leading or
// trailing blanks, and never more than two in a row (so PEP 8's two blank
// lines before a top-level def survive). Always ends with exactly one newline.
function normalize(lines) {
  while (lines.length && lines[0].trim() === "") lines.shift();
  while (lines.length && lines[lines.length - 1].trim() === "") lines.pop();

  const out = [];
  let blankRun = 0;
  for (const line of lines) {
    if (line.trim() === "") {
      blankRun += 1;
      if (blankRun > 2) continue;
    } else {
      blankRun = 0;
    }
    out.push(line);
  }
  return out.join("\n") + "\n";
}

function stripPython(source) {
  const out = [];
  let inDocstring = false;
  let seenCode = false;

  for (const line of source.split("\n")) {
    const trimmed = line.trim();

    // The module docstring — only recognized before any code, so a triple
    // quote later in the file (a function docstring, or a multi-line string)
    // is left untouched.
    if (!seenCode && !inDocstring && trimmed.startsWith('"""')) {
      // A one-line """docstring""" opens and closes on the same line.
      if (!(trimmed.length > 3 && trimmed.endsWith('"""'))) inDocstring = true;
      continue;
    }
    if (inDocstring) {
      if (trimmed.endsWith('"""')) inDocstring = false;
      continue;
    }

    if (trimmed.startsWith("#")) continue;
    if (trimmed !== "") seenCode = true;
    out.push(line);
  }
  return normalize(out);
}

function stripJavaScript(source) {
  const out = source
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"));
  return normalize(out);
}

const SPECS = [
  { lang: "python", file: "hello.py", strip: stripPython },
  { lang: "javascript", file: "hello.js", strip: stripJavaScript },
];

/* Read each script and reduce it to what the editor pane should show. */
const expected = {};
for (const { lang, file, strip } of SPECS) {
  expected[lang] = strip(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
}

/* ---------------------------------------------------------------------------
   Rendering the SAMPLES block.

   Each script is emitted as an array of lines joined with "\n" rather than one
   template literal, because hello.js itself contains backticks and ${...},
   which would terminate or interpolate a template literal. JSON.stringify does
   the per-line quoting and escaping.
--------------------------------------------------------------------------- */
function renderSamples() {
  const body = SPECS.map(({ lang }) => {
    const lines = expected[lang]
      .split("\n")
      .map((line) => `    ${JSON.stringify(line)},`)
      .join("\n");
    return `  ${lang}: [\n${lines}\n  ].join("\\n"),`;
  }).join("\n");
  return `const SAMPLES = {\n${body}\n};`;
}

const appJs = readFileSync(appJsUrl, "utf8");
const blockPattern = /const SAMPLES = \{[\s\S]*?\n\};/;
if (!blockPattern.test(appJs)) {
  console.error("FAIL: could not locate `const SAMPLES = {...};` in app.js");
  process.exit(1);
}

/* --write regenerates the block in place; the default is a read-only check. */
if (process.argv.includes("--write")) {
  writeFileSync(appJsUrl, appJs.replace(blockPattern, renderSamples()));
  console.log("wrote: SAMPLES in webapp/public/app.js regenerated from hello.py and hello.js");
  process.exit(0);
}

/* Evaluate just the SAMPLES statement. new Function (rather than import) keeps
   this independent of the rest of app.js, which needs a browser DOM to load. */
const SAMPLES = new Function(`${appJs.match(blockPattern)[0]}; return SAMPLES;`)();

let failed = false;
for (const { lang, file } of SPECS) {
  if (SAMPLES[lang] === expected[lang]) {
    console.log(`ok: SAMPLES.${lang} matches ${file} with comments stripped`);
  } else {
    console.error(
      `FAIL: SAMPLES.${lang} in app.js is stale relative to ${file}\n` +
      `      regenerate it with:  node tests/check-samples.mjs --write`
    );
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
