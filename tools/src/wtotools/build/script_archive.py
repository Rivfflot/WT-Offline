"""Produce a deployable .vromfs.bin from the stock one plus our changes.

Two kinds of change go in:
- overrides: anchored edits to files that already exist in the stock archive
- added files: our own new files, which must not collide with a stock path

Everything is validated before any output is produced, so a failure leaves the caller
with an error and no half-built archive.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..vromfs import read_archive, write_archive
from .errors import BuildError, OverrideError
from .overrides import OverrideRecord, apply_edits


@dataclass
class ScriptArchiveReport:
    archive: str
    stock_file_count: int
    overridden: list[str] = field(default_factory=list)
    added: list[str] = field(default_factory=list)

    @property
    def summary(self) -> str:
        return (f"{self.archive}: {self.stock_file_count} stock files, "
                f"{len(self.overridden)} overridden, {len(self.added)} added")


def build_script_archive(
    archive_name: str,
    stock: bytes,
    overrides: list[OverrideRecord],
    added_files: dict[str, bytes],
) -> tuple[bytes, ScriptArchiveReport]:
    archive = read_archive(stock)
    report = ScriptArchiveReport(archive=archive_name, stock_file_count=len(archive.files))

    for record in [item for item in overrides if item.archive == archive_name]:
        archive.files[record.path] = _edited(archive.files, record)
        report.overridden.append(record.path)

    for path, content in sorted(added_files.items()):
        if path in archive.files:
            raise BuildError(f"{archive_name}: {path} already exists in the stock archive; use an override record")
        archive.put(path, content)
        report.added.append(path)

    return write_archive(archive), report


def _edited(files: dict[str, bytes], record: OverrideRecord) -> bytes:
    if record.path not in files:
        raise OverrideError(f"{record.label}: the stock archive has no such file")
    try:
        text = files[record.path].decode("utf-8")
    except UnicodeDecodeError as error:
        raise OverrideError(f"{record.label}: stock file is not UTF-8 text, cannot apply text edits") from error
    return apply_edits(text, record.edits, record.label).encode("utf-8")
