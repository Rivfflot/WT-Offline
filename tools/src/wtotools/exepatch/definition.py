"""Exe patch definitions as they are stored on disk (packages/exepatch/src/definition.ts).

One directory per change to the program's behaviour, patches/exe/<domain>/<name>/patch.jsonc:

    id, title, features, requires   what the patch is; comments explain the change and why the
                                    local server cannot provide it
    variants                        ways to make the change, each written for one game build:
                                    where it goes ("locate") and what to write ("edit")

The engine tries every variant and requires that exactly one applies. Which builds were checked
is recorded per game version in patches/versions/, not here. Unknown keys are rejected so that
explanations stay in comments and in the patch notes.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from .. import jsonc
from . import bytepattern, captures, fixups
from .bytepattern import BytePattern
from .errors import DefinitionError
from .locate import signature

PATCH_FILE = "patch.jsonc"
PATCH_KEYS = frozenset({"id", "title", "features", "requires", "variants"})
VARIANT_KEYS = frozenset({"written_for", "locate", "edit"})
EDIT_KEYS = frozenset({"offset", "asm", "data", "bytes", "expect_original", "fixups"})
LOCATE_KEYS = {signature.METHOD: frozenset({"method", "captures", "section", "pattern"})}


@dataclass(frozen=True)
class LocateSpec:
    method: str
    spec: dict  # the method's own keys (pattern, section)
    captures: tuple[captures.CaptureSpec, ...]


@dataclass(frozen=True)
class PatchEdit:
    """Bytes to write, and the bytes that must already be there."""
    offset: int
    payload: BytePattern
    expect_original: BytePattern
    fixups: tuple[fixups.FixupSpec, ...]
    asm: tuple[str, ...]
    # For edits to constant data (strings) instead of code: {"encoding": ..., "text": ...}.
    # The text, encoded and padded with zero bytes to the edit's length, must equal the payload.
    data: dict | None = None


@dataclass(frozen=True)
class PatchVariant:
    written_for: str
    locate: LocateSpec
    edit: PatchEdit


@dataclass(frozen=True)
class PatchDefinition:
    identifier: str
    title: str
    features: tuple[str, ...]
    requires: tuple[str, ...]
    variants: tuple[PatchVariant, ...]
    directory: Path | None = None


def load_patches(root: Path) -> list[PatchDefinition]:
    """Read every patch definition under `root`, sorted by identifier."""
    definitions = [_read(path.parent) for path in sorted(root.rglob(PATCH_FILE))]
    _reject_duplicate_ids(definitions)
    _reject_unknown_requirements(definitions)
    return sorted(definitions, key=lambda item: item.identifier)


def read_locate(raw: object, where: str) -> LocateSpec:
    if not isinstance(raw, dict):
        raise DefinitionError(f"{where} must be an object")
    method = raw.get("method")
    if method not in LOCATE_KEYS:
        raise DefinitionError(f"{where}: unknown locate method {method!r}; known: {', '.join(LOCATE_KEYS)}")
    reject_unknown_keys(raw, LOCATE_KEYS[method], where)
    spec = {key: value for key, value in raw.items() if key not in ("method", "captures")}
    checked = signature.pattern_length(str(spec.get("pattern", "")))
    return LocateSpec(method, spec, captures.read_specs(raw.get("captures"), checked, where))


def reject_unknown_keys(data: dict, allowed: frozenset[str], where: object) -> None:
    unknown = sorted(set(data) - allowed)
    if unknown:
        raise DefinitionError(f"{where}: unknown key(s) {', '.join(unknown)}; "
                              "explanations belong in comments or the patch notes")


def variant_objects(raw: object, where: object) -> list[dict]:
    """The "variants" list of a definition, each entry an object, written_for names unique."""
    if not isinstance(raw, list) or not raw:
        raise DefinitionError(f"{where}: 'variants' must be a non-empty list")
    names = []
    for index, item in enumerate(raw):
        if not isinstance(item, dict) or not isinstance(item.get("written_for"), str) or not item["written_for"]:
            raise DefinitionError(f"{where}: variants[{index}] must be an object with a 'written_for' version")
        if item["written_for"] in names:
            raise DefinitionError(f"{where}: two variants are written for {item['written_for']}")
        names.append(item["written_for"])
    return raw


def _read(directory: Path) -> PatchDefinition:
    where = directory / PATCH_FILE
    patch = _read_json(where)
    reject_unknown_keys(patch, PATCH_KEYS, where)
    for key in ("id", "title"):
        if not isinstance(patch.get(key), str) or not patch[key]:
            raise DefinitionError(f"{where}: {key!r} must be a non-empty string")
    return PatchDefinition(
        identifier=patch["id"],
        title=patch["title"],
        features=tuple(str(item) for item in patch.get("features", ())),
        requires=tuple(str(item) for item in patch.get("requires", ())),
        variants=tuple(_read_variant(item, f"{where} variant {item['written_for']}")
                       for item in variant_objects(patch.get("variants"), where)),
        directory=directory,
    )


def _read_variant(raw: dict, where: str) -> PatchVariant:
    reject_unknown_keys(raw, VARIANT_KEYS, where)
    locate = read_locate(raw.get("locate"), f"{where} locate")
    return PatchVariant(raw["written_for"], locate, _read_edit(raw.get("edit"), locate, f"{where} edit"))


def _read_edit(raw: object, locate: LocateSpec, where: str) -> PatchEdit:
    if not isinstance(raw, dict):
        raise DefinitionError(f"{where} must be an object")
    reject_unknown_keys(raw, EDIT_KEYS, where)
    payload = bytepattern.parse(raw.get("bytes"), f"{where} bytes")
    expect_original = bytepattern.parse(raw.get("expect_original"), f"{where} expect_original")
    if len(payload) != len(expect_original):
        raise DefinitionError(f"{where}: bytes is {len(payload)} bytes but expect_original is {len(expect_original)}")
    names = {capture.name for capture in locate.captures}
    return PatchEdit(
        offset=int(raw.get("offset", 0)),
        payload=payload,
        expect_original=expect_original,
        fixups=fixups.read_specs(raw.get("fixups"), payload, names, where),
        asm=tuple(str(line) for line in raw.get("asm", ())),
        data=raw.get("data") if isinstance(raw.get("data"), dict) else None,
    )


def _read_json(path: Path) -> dict:
    try:
        return jsonc.load_object(path)
    except ValueError as error:
        raise DefinitionError(str(error)) from error


def _reject_duplicate_ids(definitions: list[PatchDefinition]) -> None:
    seen: dict[str, Path | None] = {}
    for definition in definitions:
        if definition.identifier in seen:
            raise DefinitionError(f"two definitions use id {definition.identifier!r}: "
                                  f"{seen[definition.identifier]} and {definition.directory}")
        seen[definition.identifier] = definition.directory


def _reject_unknown_requirements(definitions: list[PatchDefinition]) -> None:
    known = {definition.identifier for definition in definitions}
    for definition in definitions:
        unknown = [item for item in definition.requires if item not in known]
        if unknown:
            raise DefinitionError(f"{definition.identifier} requires unknown patch(es): {', '.join(unknown)}")
