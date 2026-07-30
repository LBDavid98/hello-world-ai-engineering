# The Hello Room — hello world, twice

Assignment 1 for JHU AI Engineering: a personalized "Hello World" in **Python** and **JavaScript**, plus a live playground where you can run — and edit — both scripts right in your browser.

**▶ Try it live: <https://lbdavid98.github.io/hello-world-ai-engineering/>**

![The Hello Room — a two-tab Python/JavaScript playground styled as a MUD room](docs/screenshot.png)

## Purpose

This repository is my introduction to the class. It holds the two required Hello World scripts and a small web app, **The Hello Room**, that lets you execute them (or your own variations) without installing anything.

## The scripts

| File | Language | Run it locally |
|------|----------|----------------|
| `hello.py` | Python 3 | `python3 hello.py` |
| `hello.js` | JavaScript | `node hello.js` |

## The personal flair

The message: I build AI agents in Python with LangGraph, and I'm a longtime text-based MUD player who scripts his client in TinTin++ — which is why the playground is styled as a MUD room ("Obvious exits: [ python ] [ javascript ]") with a torch-amber terminal.

The bigger flair is the playground itself (`webapp/`): a two-tab, in-browser code runner with both Hello World scripts pre-loaded.

## How the playground works

```
┌─ Your browser ────────────────────────────┐
│  [ python ]  [ javascript ]      Run ▸    │
│  ┌──────────────┐   ┌───────────────────┐ │
│  │ code editor  │ → │ terminal output   │ │
│  └──────────────┘   └───────────────────┘ │
│  Python → Pyodide (CPython on WebAssembly)│
│  JavaScript → dedicated Web Worker        │
└───────────────────────────────────────────┘
              ▲  static files only
     GitHub Pages  ·or·  the Docker image
```

All code executes **in your browser** — nothing you type is ever sent to a server. Python runs on [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly); JavaScript runs in an isolated Web Worker with no DOM access. Runaway scripts are stopped by a watchdog timer.

> **New to code?** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) is a plain-English tour of every file in this repository and how they fit together — no programming background assumed.

## Security notes

- **No server-side code execution.** The server (GitHub Pages or nginx) only ever serves static files, so there is no remote-code-execution surface to attack.
- **Content Security Policy.** The app locks itself to same-origin resources with no eval; only the two runner workers get a scoped policy allowing WebAssembly/eval and the jsDelivr CDN that hosts Pyodide — running code is their entire job, and they have no DOM or cookie access.
- **Hardened container.** The Docker image runs nginx as a non-root user, listens on an unprivileged port (8080), sends the security headers above, and ships a health check.

## Run it with Docker

The image is built by GitHub Actions on every push and published to GitHub Container Registry:

```sh
docker run --rm -p 8080:8080 ghcr.io/lbdavid98/hello-world-ai-engineering:latest
```

Or build it yourself:

```sh
cd webapp
docker build -t hello-room .
docker run --rm -p 8080:8080 hello-room
```

Then open <http://localhost:8080>.

## CI/CD

- `.github/workflows/pages.yml` — verifies the playground's pre-loaded samples are still in sync with `hello.py`/`hello.js` (`tests/check-samples.mjs`), then deploys `webapp/public/` to GitHub Pages on every push to `main`.

  The editor pane loads the two scripts with their comments stripped, so the program is visible without scrolling past the commentary. `tests/check-samples.mjs` owns that stripping rule, and both generates the copies and checks them:

  ```sh
  node tests/check-samples.mjs          # verify (what CI runs)
  node tests/check-samples.mjs --write  # regenerate after editing either script
  ```
- `.github/workflows/docker.yml` — builds the Docker image (amd64 + arm64) and publishes it to GHCR.
