// Guards the one piece of intentional duplication in this repo.
//
// The playground pre-loads copies of hello.py and hello.js as string
// constants (SAMPLES) in webapp/public/app.js, because a static site has no
// server to read the real files from at runtime. This check fails CI if the
// copies ever drift from the actual scripts — see .github/workflows/pages.yml,
// which runs it before every deploy.
//
// Run locally with:  node tests/check-samples.mjs

import { readFileSync } from "node:fs";

const appJs = readFileSync(new URL("../webapp/public/app.js", import.meta.url), "utf8");

// Slice the SAMPLES declaration out of app.js and evaluate just that
// statement. new Function (rather than import) keeps this independent of
// the rest of app.js, which needs a browser DOM to load.
const block = appJs.match(/const SAMPLES = \{[\s\S]*?\n\};/);
if (!block) {
  console.error("FAIL: could not locate `const SAMPLES = {...};` in app.js");
  process.exit(1);
}
const SAMPLES = new Function(`${block[0]}; return SAMPLES;`)();

let failed = false;
for (const [lang, file] of [["python", "hello.py"], ["javascript", "hello.js"]]) {
  const real = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  if (SAMPLES[lang] === real) {
    console.log(`ok: ${file} matches SAMPLES.${lang}`);
  } else {
    console.error(`FAIL: ${file} differs from SAMPLES.${lang} in app.js — update one to match the other`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
