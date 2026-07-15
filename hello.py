"""Assignment 1 — Hello World with personal flair (JHU AI Engineering).

Run locally with `python3 hello.py`, or live in the browser playground
linked from the README (where this exact file is pre-loaded).
"""

# Used in the f-string greeting below — swap it to introduce yourself.
NAME = "David"


def main() -> None:
    print(f"Hello, World! My name is {NAME}.")
    print("I build AI agents in Python with LangGraph, and I'm taking this course")
    print("to push those skills toward production-grade AI engineering.")
    print("Fun fact: I still play text-based MUDs and script my client in TinTin++ —")
    print("so this is technically my second-favorite terminal.")


if __name__ == "__main__":
    main()
