"use strict";

/* Runs user JavaScript in this dedicated worker — isolated from the page,
   no DOM access, terminated by the page after each run. */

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

const emit = (type) => (...args) => {
  args.map(format).join(" ").split("\n").forEach((lineText) => post(type, lineText));
};

console.log = emit("out");
console.info = emit("out");
console.debug = emit("out");
console.warn = emit("err");
console.error = emit("err");

self.onmessage = (event) => {
  try {
    const result = (0, eval)(String(event.data));
    if (result !== undefined) emit("out")("=> " + format(result));
  } catch (error) {
    emit("err")(String(error));
  }
  self.postMessage({ type: "done" });
};
