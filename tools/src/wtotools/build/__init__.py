"""Assemble the files that get deployed into a game copy.

Modules:
- overrides:      declarative edit records for stock files (anchor + insert/replace)
- script_archive: produce a new .vromfs.bin from the stock one plus our overrides and added files

Nothing here reads or writes a game folder; callers pass bytes and get bytes back.
"""
from .errors import BuildError, OverrideError
from .overrides import OverrideRecord, apply_edits, load_overrides
from .script_archive import ScriptArchiveReport, build_script_archive

__all__ = [
    "BuildError",
    "OverrideError",
    "OverrideRecord",
    "ScriptArchiveReport",
    "apply_edits",
    "build_script_archive",
    "load_overrides",
]
