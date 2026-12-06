#!/usr/bin/env python3
"""Turns the notes of a Tuta release (stdin) into ours.

Usage: changelog.py <version> <notes.md> <whatsnew file>
Appends the changelog to notes.md and writes a plain text version for Google Play.
Leaves out the milestone and the checksums, which belong to Tuta's own files.
"""
import re
import sys

PLAY_LIMIT = 500  # characters, set by Google Play
SKIPPED = re.compile(r"^#+\s*(milestone|asset checksums)\b", re.I)


def changelog(body: str) -> list[str]:
    lines, skip = [], False
    for line in body.replace("\r\n", "\n").split("\n"):
        if line.startswith("#"):
            skip = bool(SKIPPED.match(line))
        if not skip and (line.strip() or (lines and lines[-1])):
            lines.append(line.rstrip())
    while lines and not lines[-1]:
        lines.pop()
    return lines


def for_github(lines: list[str]) -> str:
    text = re.sub(r"^#+\s*", "### ", "\n".join(lines), flags=re.M)
    # issue numbers are Tuta's, and nobody should be notified by our release
    text = re.sub(r"(?<![\w/&])#(\d+)\b", r"tutao/tutanota#\1", text)
    return re.sub(r"(?<!\w)@(?=\w)", "@<!-- -->", text)


def for_play(lines: list[str], version: str) -> str:
    out = [f"Based on Tuta {version}", ""]
    for line in lines:
        line = re.sub(r"^#+\s*|\s+#\d+$|`", "", line)
        line = re.sub(r"^\s*[-*]\s+(\[android\]\s*)?", "- ", line, flags=re.I)
        if len("\n".join([*out, line, "…"])) > PLAY_LIMIT:
            while not out[-1].startswith("- ") and len(out) > 1:  # heading without entries
                out.pop()
            out.append("…")
            break
        out.append(line)
    return "\n".join(out).strip()


version, notes, whatsnew = sys.argv[1:]
lines = changelog(sys.stdin.read())
if lines:
    with open(notes, "a", encoding="utf-8") as f:
        f.write(f"\n## Changes in Tuta {version}\n\n{for_github(lines)}\n")
with open(whatsnew, "w", encoding="utf-8") as f:
    f.write(for_play(lines, version))
