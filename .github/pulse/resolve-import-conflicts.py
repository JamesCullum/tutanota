#!/usr/bin/env python3
"""Resolves cherry-pick conflicts that consist only of import lines.

Such conflicts happen when Tuta changes an import next to one a Pulse commit
adds. Needs merge.conflictStyle=diff3, so the parent's version (base) is known.
Result: Tuta's imports (HEAD) plus the lines the Pulse commit added (ours - base).
Exits 1, leaving the file unchanged, if any conflict contains something else.
"""
import re
import sys

IMPORT = re.compile(
    r"""^import\s+(?:[\w.]+(?:\.\*)?(?:\s+as\s+\w+)?|.*\bfrom\s+["'][^"']+["'];?|["'][^"']+["'];?)\s*$"""
)
HUNK = re.compile(
    r"^<<<<<<< [^\n]*\n(.*?)^\|\|\|\|\|\|\| [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n", re.S | re.M
)


def only_imports(block: str) -> bool:
    return all(IMPORT.match(line) for line in block.splitlines() if line.strip())


def resolve(match: re.Match) -> str:
    head, base, ours = (m.splitlines(keepends=True) for m in match.groups())
    if not all(only_imports("".join(b)) for b in (head, base, ours)):
        raise ValueError(match.group(0))
    added = [line for line in ours if line not in base and line not in head]
    return "".join(head + added)


ok = True
for path in sys.argv[1:]:
    text = open(path).read()
    try:
        resolved = HUNK.sub(resolve, text)
    except ValueError as e:
        print(f"::error file={path}::conflict is not only imports:\n{e}")
        ok = False
        continue
    if "<<<<<<<" in resolved or resolved == text:
        print(f"::error file={path}::no resolvable conflict found")
        ok = False
        continue
    open(path, "w").write(resolved)
    print(f"resolved import conflicts in {path}")
sys.exit(0 if ok else 1)
