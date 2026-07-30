"""Assignment 1 — Hello World with personal flair (JHU AI Engineering).

Run locally with `python3 hello.py`, or live in the browser playground
linked from the README, which pre-loads this code into its editor with the
comments stripped out — so the program is visible without scrolling.

This triple-quoted block is a "docstring": Python keeps it as the module's
documentation instead of treating it as code to execute.
"""

# A module-level constant. ALL_CAPS is the Python convention for "fixed value,
# not meant to be reassigned" — swap it to introduce yourself.
NAME = "David"


# `def` defines a function: a named block that runs only when something calls
# it. `-> None` is a type hint documenting that main() returns no value;
# Python does not enforce hints at runtime, they are for readers and tooling.
def main() -> None:
    # An f-string (note the `f` prefix): Python substitutes the value of
    # whatever sits inside {curly braces} into the text before printing.
    print(f"Hello, World! My name is {NAME}.")
    # Each print() emits one line to standard output — the terminal when run
    # locally, or the playground's output pane when run in the browser.
    print("I build AI agents in Python with LangGraph, and I'm taking this course")
    print("to push those skills toward production-grade AI engineering.")
    print("Fun fact: I still play text-based MUDs and script my client in TinTin++ —")
    print("so this is technically my second-favorite terminal.")


# Python sets the special variable __name__ to "__main__" only in the file it
# was told to run. So main() fires for `python3 hello.py`, but stays quiet if
# some other file imports this one just to read NAME.
if __name__ == "__main__":
    main()
