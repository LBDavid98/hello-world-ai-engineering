# How this project is built — a plain-English tour

This document explains every file in the repository and how they fit together.
It assumes **no programming background**. Where a technical word is
unavoidable, it is defined the first time it appears.

---

## 1. What this project actually is

Two things live in this repository:

1. **The assignment itself** — a "Hello World" program written twice, once in
   Python and once in JavaScript. A Hello World program is the traditional
   first program in any language: it does nothing but print a greeting. Mine
   prints a five-line introduction instead of one line.

2. **The Hello Room** — a small website that lets anyone run those two
   programs, and edit them, without installing anything. It is styled to look
   like a room in a text adventure game, because that is my personal flair for
   the assignment.

The unusual part is where the code runs. Normally, a website that runs your
code sends it to a computer somewhere else (a *server*), which runs it and
mails the answer back. **This site never does that.** Both programming
languages run entirely inside the visitor's own web browser, on their own
machine. Nothing anyone types is ever transmitted anywhere.

That single design decision explains most of the files below.

---

## 2. The two words you need

**Browser tab = one worker on one task.** A web page normally gets a single
lane of attention. If a program running in that lane gets stuck in an endless
loop, the whole page freezes — buttons stop responding, and there is no way to
interrupt it.

**A "Web Worker" is a second lane.** It is a helper the page can start up,
hand a job to, and — critically — *destroy from the outside* if it misbehaves.
The helper cannot see or touch the page: not the buttons, not the text, not
saved logins. It only exchanges short messages with it.

Everything about running visitor-supplied code in this project rests on that
arrangement: **the page never runs the code itself; it hires a disposable
helper to do it, and can fire the helper at any moment.**

---

## 3. The shape of the whole thing

```
   Repository (what's stored on GitHub)
   │
   ├── hello.py ─────────┐   the assignment deliverables:
   ├── hello.js ─────────┤   two small greeting programs
   │                     │
   │   (verbatim copies pre-loaded into the website's editor)
   │                     │
   └── webapp/ ──────────┘   The Hello Room website
       │
       ├── public/           everything a visitor's browser downloads
       │   ├── index.html    the page's structure  (what exists)
       │   ├── styles.css    the page's appearance (what it looks like)
       │   ├── app.js        the page's behavior   (what happens when clicked)
       │   └── workers/      the two isolated helpers that run the code
       │       ├── py-worker.js    runs Python
       │       └── js-worker.js    runs JavaScript
       │
       ├── Dockerfile        recipe for packaging the site for any server
       └── nginx.conf        settings for the tiny web server in that package

   Automation (runs on GitHub, not on anyone's laptop)
   ├── .github/workflows/pages.yml    publishes the live site on every change
   ├── .github/workflows/docker.yml   publishes the package on every change
   └── tests/check-samples.mjs        a safety check the publisher runs first
```

---

## 4. File by file

### The assignment deliverables

#### `hello.py` — the Python version

Twenty lines that print a five-line introduction: my name, that I build AI
agents with a tool called LangGraph, and that I still play text-based
multiplayer games (MUDs) and script my game client in a language called
TinTin++.

Structurally it does three things: it stores my name in a labeled slot
(`NAME`), it defines a block of instructions and gives it a name (`main`), and
it runs that block. The comments in the file explain each Python-specific
piece of punctuation as it appears.

Run it yourself with `python3 hello.py`, or press Run on the website.

#### `hello.js` — the JavaScript version

The same program, same output, in a different language. Reading the two files
side by side is the most useful thing in this repository for a newcomer: the
*ideas* are identical (store a name, define a block, run it) and only the
spelling differs. Python writes `print(...)`; JavaScript writes
`console.log(...)`. Python marks a block with indentation; JavaScript uses
curly braces.

Run it with `node hello.js`, or press Run on the website.

---

### The website: what a visitor downloads

#### `webapp/public/index.html` — the structure

HTML describes *what is on the page*, like a blueprint labels rooms. This file
declares, in order: a header with the title, a bar with the two language tabs
and the Run and Reset buttons, the two main panels (a typing area on the left,
an output area on the right), and a status strip along the bottom.

It contains no appearance and almost no behavior — those live in the next two
files. It does hold one important security setting, described in §6.

#### `webapp/public/styles.css` — the appearance

CSS is the paint and furniture: colors, fonts, spacing, and how the layout
rearranges itself when the window is narrow. The look is deliberate — a dark
midnight blue, a single torch-amber accent, and a monospaced (typewriter)
typeface, so the whole page reads as a lamplit room with two consoles in it.

Two details worth knowing:

- Every color in the file is declared once at the top as a named value and
  referenced by name afterwards. Changing the amber in one place changes it
  everywhere.
- The fonts are stored in this repository (`webapp/public/fonts/`) rather than
  fetched from Google. That is a privacy and security choice: the page makes
  no request to any other company while a visitor uses it.

#### `webapp/public/app.js` — the behavior

The largest file, and the coordinator for everything a visitor does. It owns
five jobs:

1. **Holds the pre-loaded programs.** Because the site is just files with no
   server behind it, there is nothing that can read `hello.py` off a disk while
   a visitor is looking at the page. So the two programs are stored inside this
   file as plain text. This is a deliberate duplication, and §5 explains how it
   is kept from going stale.
2. **Manages the two tabs.** There is only one typing area on screen. Switching
   tabs saves what you had typed and swaps in the other language, so edits in
   one tab are never lost by visiting the other.
3. **Prints the output.** Output arrives one line at a time and is added to the
   right-hand panel, color-coded: grey for the app's own narration, amber for
   the echoed command, plain white for normal output, red for errors. Output is
   always inserted as *inert text* — the browser is explicitly told to display
   it, never to interpret it — so nothing a program prints can take over the
   page.
4. **Hires and fires the helpers.** When you press Run, this file hands your
   code to the appropriate helper from §2 and listens for messages back.
5. **Runs the watchdog.** The moment a run starts, a timer starts too: five
   seconds for JavaScript, twenty for Python. If the timer goes off before the
   helper reports that it finished, the helper is destroyed and the terminal
   says so. This is the answer to "what if someone writes an endless loop" —
   it stops, the page stays responsive, and everything still works afterwards.

#### `webapp/public/workers/py-worker.js` — the Python helper

This helper runs Python in the browser, which sounds impossible, since
browsers only speak JavaScript. It works via a project called **Pyodide**:
real CPython — the standard Python program itself — converted into
*WebAssembly*, a compact format browsers can execute at close to full speed.
The browser downloads that Python-in-a-box (roughly 10 MB) once, and from then
on it is a genuine Python interpreter running on the visitor's machine.

Because the download is slow and large, this helper is started when the page
loads and is kept alive for the whole visit. A side effect: like a real Python
session, anything you define in one run is still defined in the next. For a
playground that is a feature.

The status strip at the bottom of the page reads `python: waking runtime…`
while this download happens, then `python: ready`.

#### `webapp/public/workers/js-worker.js` — the JavaScript helper

Simpler, because the browser already speaks JavaScript. This helper is created
fresh for each run and destroyed immediately afterwards, so every run starts
from a clean slate — the opposite of the Python helper's deliberate memory.

Its main trick: it redefines `console.log` — the JavaScript command for
printing — so that instead of writing to the browser's hidden developer
console, output is forwarded to the page's terminal panel. That is why
`hello.js` produces visible output on the website without being modified.

#### `webapp/public/favicon.svg` — the tab icon

The small `>_` prompt shown in the browser tab, drawn as shapes rather than as
a photo so it stays sharp at any size.

#### `webapp/public/fonts/` — the three typefaces

Downloaded copies of the display font (for the title) and the monospaced font
in two weights. Stored here for the privacy reason given above.

---

### Packaging and hosting

#### `webapp/Dockerfile` — the packaging recipe

A *container image* is a sealed box holding an application plus the minimum
operating system it needs, so it behaves identically on a laptop, a
colleague's machine, or a cloud provider. This file is the recipe for building
that box, and it is short because the application is just files: start from a
stock miniature web server, copy the `public/` folder in, done — about 15 MB
total.

Two hardening choices are baked in: the server runs as a restricted user with
no administrator rights, and the box reports its own health so a hosting
platform can restart it if it stops answering.

#### `webapp/nginx.conf` — the web server's settings

Configuration for **nginx**, the web server inside the box. Its entire job is
to hand out files. There is no code execution on the server side at all —
which is the strongest security property this project has, because a category
of attack that only exists on servers that run code simply has nowhere to
happen here.

This file also sets the security rules described next, and defines the
one-word health page the box checks itself with.

#### `webapp/.dockerignore` and `.gitignore` — the exclusion lists

Short lists of files to leave out — specifically `.DS_Store`, a hidden
bookkeeping file macOS scatters into every folder you open in Finder. One list
keeps them out of the repository, the other keeps them out of the container.

---

### Automation

#### `.github/workflows/pages.yml` — publishing the live site

A *workflow* is a set of instructions GitHub carries out on its own machines
whenever the repository changes. This one, on every change to the main branch:
runs the safety check from §5, and if it passes, publishes `webapp/public/` as
the live website at
<https://lbdavid98.github.io/hello-world-ai-engineering/>. If the check
fails, nothing is published.

#### `.github/workflows/docker.yml` — publishing the package

The same idea for the container: on every change, build the box from the
`Dockerfile` and publish it so anyone can download and run it with a single
command. It is built twice, for Intel/AMD machines and for ARM machines such
as Apple Silicon Macs, and tagged both as "latest" and with the exact change
it was built from, so any published box can be traced back to its source.

#### `tests/check-samples.mjs` — the safety check

Explained in §5.

---

### Documentation

- **`README.md`** — the repository's front page: what this is, how to run it,
  the live link, a screenshot, and the security summary.
- **`assignment-instructions.md`** — the original assignment brief from the
  course, kept for reference.
- **`docs/screenshot.png`** — the image shown in the README.
- **`docs/ARCHITECTURE.md`** — this document.

---

## 5. The one duplication, and the check that guards it

`hello.py` exists twice: once as a real file, and once as text inside
`app.js`, because a website with no server cannot read files off a disk while
someone is browsing. Same for `hello.js`.

The two versions are also deliberately *not* identical. The real files carry
thorough explanatory comments for anyone reading them on GitHub. But those
comments outnumber the actual instructions several times over, and dropping
them into the website's editor panel pushes the real program off the bottom of
the screen — a visitor arrives, sees a wall of prose, and never sees the
greeting that is the whole point. So the editor gets the same code with the
comments removed.

Duplication like this normally rots, and *intentionally different* duplication
rots invisibly, because you can no longer tell a deliberate difference from a
forgotten update. Someone improves the real file, forgets the copy, and the
website quietly shows an outdated version — no error, no warning, just wrong.

`tests/check-samples.mjs` closes that gap by owning the difference rather than
tolerating it. The rule for what counts as a comment lives in that one file,
and it does two jobs with it:

```sh
node tests/check-samples.mjs          # check: is the copy in app.js current?
node tests/check-samples.mjs --write  # regenerate the copy from the real files
```

Because the copies are *generated* by the same rule that verifies them, they
cannot drift by hand. The publishing workflow runs the check form *before*
deploying, so a stale copy stops the deploy instead of shipping.

This is a small example of a broader engineering habit: when you accept a
compromise, add something automatic that notices if the compromise breaks.

---

## 6. Why running strangers' code here is safe

A website that runs code typed by anyone is normally an alarming idea. Four
independent layers make it safe here, and the important word is
*independent* — each one would have to fail for anything to go wrong.

1. **No server involvement.** Code runs on the visitor's own machine. There is
   no shared computer to break into, and nothing typed on the page travels
   anywhere. A visitor can only affect their own browser tab.

2. **The helpers are isolated.** Code runs inside the Web Workers from §2,
   which have no access to the page, its content, or any saved logins. Python
   sits one layer deeper still, inside WebAssembly's own sandbox.

3. **The helpers are disposable.** The watchdog timer destroys a helper that
   overruns its limit. An endless loop is an inconvenience — a red line in the
   terminal — not a frozen browser.

4. **A written permissions list.** Modern browsers accept a declaration of
   what a page is allowed to do, and then enforce it. This page declares an
   unusually strict one: load nothing from any other website, and never
   convert text into running code. The two helpers get their own separate,
   looser declaration — they *must* be allowed to run code, since that is
   their whole purpose, and they are permitted to download Python from the
   one specific address that hosts it. Splitting the rules this way means the
   permission to run code is confined to the two files that need it, and the
   page itself never has it.

Layer 4 is stated twice on purpose — once inside `index.html` and once in
`nginx.conf` — because the two ways this site can be hosted enforce it
differently. GitHub Pages can only read the version written into the page;
the container can send it as a proper instruction, which is stronger. Writing
both means the protection holds either way.

---

## 7. What happens when someone presses Run

Tying it together:

1. A visitor opens the site. `index.html` arrives, `styles.css` paints it,
   `app.js` takes over. The room description appears in the terminal panel,
   the Python program appears in the editor, and — invisibly — the Python
   helper starts downloading its 10 MB interpreter. The bottom strip reads
   `python: waking runtime…`, then `python: ready`.
2. The visitor edits the code, or doesn't, and presses **Run** (or
   Cmd/Ctrl+Enter).
3. `app.js` echoes `> python hello.py` in amber, disables the Run button so
   two runs cannot overlap, and starts the watchdog timer.
4. The code goes to the Python helper. (Pressed before the runtime finished
   loading? The code is parked and runs automatically the moment it is
   ready — the terminal says so.)
5. The helper executes it. Each printed line is sent back individually and
   appears in the terminal as it happens, rather than all at once at the end.
6. The helper reports that it finished. `app.js` cancels the watchdog and
   re-enables the button. If the program printed nothing, the terminal says
   `(no output)` so the visitor is never left wondering whether the click
   registered.
7. Had the program instead looped forever, step 6 would never arrive. Twenty
   seconds in, the watchdog fires, the helper is destroyed mid-execution, the
   terminal explains what happened, and a replacement helper starts
   loading — the page never froze, and the next run works normally.

The JavaScript path is the same story with two differences: no runtime to
wait for, and the helper is thrown away after every single run.
