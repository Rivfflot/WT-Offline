"""JSON with comments: the format of the patch definitions and the local service's tuning files.

Line comments (//) and block comments are blanked out, outside string literals only; the rest
goes to json.loads, so error positions still match the file. Same rules as the TypeScript
reader in packages/jsonc.
"""
from __future__ import annotations

import json
from pathlib import Path


def loads(text: str):
    return json.loads(_strip_comments(text))


def load_object(path: Path) -> dict:
    """The object stored in `path`; raises ValueError naming the file when it is not one."""
    if not path.is_file():
        raise ValueError(f"{path}: file not found")
    try:
        data = loads(path.read_text("utf-8-sig"))
    except json.JSONDecodeError as error:
        raise ValueError(f"{path}: invalid JSON: {error}") from error
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return data


def _strip_comments(text: str) -> str:
    out: list[str] = []
    index = 0
    length = len(text)
    while index < length:
        ch = text[index]
        nxt = text[index + 1] if index + 1 < length else ""
        if ch == '"':
            end = _string_end(text, index)
            out.append(text[index:end])
            index = end
        elif ch == "/" and nxt == "/":
            while index < length and text[index] != "\n":
                index += 1
        elif ch == "/" and nxt == "*":
            end = text.find("*/", index + 2)
            stop = length if end < 0 else end + 2
            out.append("".join("\n" if c == "\n" else " " for c in text[index:stop]))
            index = stop
        else:
            out.append(ch)
            index += 1
    return "".join(out)


def _string_end(text: str, start: int) -> int:
    index = start + 1
    while index < len(text):
        if text[index] == "\\":
            index += 2
        elif text[index] == '"':
            return index + 1
        else:
            index += 1
    return len(text)
