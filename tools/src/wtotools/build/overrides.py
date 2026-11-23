"""Declarative edits to stock game files.

We keep our changes to stock files as records rather than as modified copies, so the
repository holds no game content and the same record can be applied to whatever game
version the player has. Each record is one JSON file:

    {
      "archive": "gui.vromfs.bin",
      "path": "scripts/main.nut",
      "why": "load the offline adapter before any interface code runs",
      "features": ["A-offline-start"],
      "edits": [
        {"kind": "insert-after", "anchor": "#default:forbid-root-table\\n", "text": "...\\n"}
      ]
    }

Every edit is anchored on text that must occur exactly once. If an anchor is missing or
ambiguous the record is refused (OverrideError) and nothing is written, so a game update
that moves the anchor produces a clear report instead of a corrupted file.

Records are written with plain "\\n" line breaks. Stock files use CRLF in places and LF in
others, sometimes within one file, so the engine matches the anchor against whichever form
the file actually uses and writes the inserted text the same way. The rest of the file is
left byte for byte as it was.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from .errors import OverrideError

INSERT_AFTER = "insert-after"
INSERT_BEFORE = "insert-before"
REPLACE = "replace"
_KINDS = (INSERT_AFTER, INSERT_BEFORE, REPLACE)


@dataclass(frozen=True)
class Edit:
    kind: str
    anchor: str
    text: str


@dataclass(frozen=True)
class OverrideRecord:
    archive: str
    path: str
    why: str
    features: tuple[str, ...]
    edits: tuple[Edit, ...]
    source: Path | None = None

    @property
    def label(self) -> str:
        return f"{self.archive}:{self.path}"


def load_overrides(directory: Path) -> list[OverrideRecord]:
    """Read every *.json override record under `directory`, sorted by file name."""
    records = [_parse_record(path, json.loads(path.read_text("utf-8"))) for path in sorted(directory.rglob("*.json"))]
    _reject_duplicate_targets(records)
    return records


def apply_edits(text: str, edits: tuple[Edit, ...], label: str) -> str:
    """Apply every edit to `text`, or raise OverrideError without changing anything."""
    for index, edit in enumerate(edits):
        text = _apply_one(text, edit, f"{label} edit {index + 1}")
    return text


def _apply_one(text: str, edit: Edit, where: str) -> str:
    newline = _resolve_newline(text, edit.anchor, where)
    anchor = edit.anchor.replace("\n", newline)
    replacement = edit.text.replace("\n", newline)

    occurrences = text.count(anchor)
    if occurrences == 0:
        raise OverrideError(f"{where}: anchor not found in the stock file: {edit.anchor!r}")
    if occurrences > 1:
        raise OverrideError(f"{where}: anchor occurs {occurrences} times, so the position is ambiguous: {edit.anchor!r}")

    if edit.kind == REPLACE:
        return text.replace(anchor, replacement)

    if replacement in text:
        raise OverrideError(f"{where}: the text to insert is already present; the file looks already modified")
    position = text.index(anchor)
    if edit.kind == INSERT_AFTER:
        position += len(anchor)
    return text[:position] + replacement + text[position:]


def _resolve_newline(text: str, anchor: str, where: str) -> str:
    """Which line break this file uses where the anchor sits."""
    if "\n" not in anchor:
        return _dominant_newline(text)
    matching = [newline for newline in ("\r\n", "\n") if anchor.replace("\n", newline) in text]
    if len(matching) > 1:
        raise OverrideError(f"{where}: anchor matches with both CRLF and LF line breaks, so the position is ambiguous")
    return matching[0] if matching else _dominant_newline(text)


def _dominant_newline(text: str) -> str:
    crlf = text.count("\r\n")
    return "\r\n" if crlf >= text.count("\n") - crlf else "\n"


def _parse_record(source: Path, raw: object) -> OverrideRecord:
    if not isinstance(raw, dict):
        raise OverrideError(f"{source}: expected a JSON object")
    missing = [key for key in ("archive", "path", "why", "edits") if key not in raw]
    if missing:
        raise OverrideError(f"{source}: missing required key(s): {', '.join(missing)}")
    edits = tuple(_parse_edit(source, item) for item in raw["edits"])
    if not edits:
        raise OverrideError(f"{source}: the record has no edits")
    return OverrideRecord(
        archive=str(raw["archive"]),
        path=str(raw["path"]),
        why=str(raw["why"]),
        features=tuple(str(item) for item in raw.get("features", ())),
        edits=edits,
        source=source,
    )


def _parse_edit(source: Path, raw: object) -> Edit:
    if not isinstance(raw, dict):
        raise OverrideError(f"{source}: every edit must be a JSON object")
    kind = str(raw.get("kind", ""))
    if kind not in _KINDS:
        raise OverrideError(f"{source}: edit kind must be one of {', '.join(_KINDS)}, got {kind!r}")
    for key in ("anchor", "text"):
        if not isinstance(raw.get(key), str) or not raw[key]:
            raise OverrideError(f"{source}: edit needs a non-empty string {key!r}")
    return Edit(kind=kind, anchor=raw["anchor"], text=raw["text"])


def _reject_duplicate_targets(records: list[OverrideRecord]) -> None:
    seen: dict[str, Path | None] = {}
    for record in records:
        if record.label in seen:
            raise OverrideError(f"two records target {record.label}: {seen[record.label]} and {record.source}")
        seen[record.label] = record.source
