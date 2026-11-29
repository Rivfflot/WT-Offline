"""Filling the holes ("??") in the bytes an edit writes (packages/exepatch/src/fixups.ts).

A rel32 fixup writes the displacement from the end of the written instruction to a captured RVA.
Every hole must be filled by exactly one fixup, and a fixup may only write into holes.
"""
from __future__ import annotations

import struct
from dataclasses import dataclass

from .bytepattern import BytePattern
from .errors import DefinitionError

_KEYS = frozenset({"at", "type", "target", "end"})
_REL32 = 4


@dataclass(frozen=True)
class FixupSpec:
    at: int
    type: str
    target: str
    end: int


def read_specs(raw: object, payload: BytePattern, capture_names: set[str], where: str) -> tuple[FixupSpec, ...]:
    items = [] if raw is None else raw
    if not isinstance(items, list):
        raise DefinitionError(f"{where}: 'fixups' must be a list")
    fixups = tuple(_read_spec(item, capture_names, f"{where} fixups[{index}]") for index, item in enumerate(items))
    _require_holes_filled_once(payload, fixups, where)
    return fixups


def _read_spec(raw: object, capture_names: set[str], where: str) -> FixupSpec:
    if not isinstance(raw, dict):
        raise DefinitionError(f"{where} must be an object")
    unknown = sorted(set(raw) - _KEYS)
    if unknown:
        raise DefinitionError(f"{where}: unknown key(s) {', '.join(unknown)}")
    if raw.get("type") != "rel32":
        raise DefinitionError(f"{where}: 'type' must be rel32")
    if raw.get("target") not in capture_names:
        raise DefinitionError(f"{where}: no capture named {raw.get('target')!r} in this variant")
    at = raw.get("at")
    if not isinstance(at, int):
        raise DefinitionError(f"{where}: 'at' must be an integer")
    end = raw.get("end", at + _REL32)
    if not isinstance(end, int) or end < at + _REL32:
        raise DefinitionError(f"{where}: 'end' must be an integer after the displacement")
    return FixupSpec(at, "rel32", raw["target"], end)


def _require_holes_filled_once(payload: BytePattern, fixups: tuple[FixupSpec, ...], where: str) -> None:
    filled = [0] * len(payload)
    for fixup in fixups:
        for index in range(fixup.at, fixup.at + _REL32):
            if index >= len(payload) or payload.fixed[index]:
                raise DefinitionError(f"{where}: a fixup at {fixup.at} writes over fixed bytes or past the end")
            filled[index] += 1
    for index, count in enumerate(filled):
        if not payload.fixed[index] and count != 1:
            raise DefinitionError(f"{where}: byte {index} of 'bytes' is a hole that no fixup fills")


def resolve(payload: BytePattern, fixups: tuple[FixupSpec, ...], rva: int, captures: dict[str, int]) -> bytes:
    data = bytearray(payload.data)
    for fixup in fixups:
        displacement = captures[fixup.target] - (rva + fixup.end)
        if not -0x8000_0000 <= displacement <= 0x7FFF_FFFF:
            raise DefinitionError(f"fixup at {fixup.at}: target {captures[fixup.target]:#x} is out of rel32 range")
        data[fixup.at:fixup.at + _REL32] = struct.pack("<i", displacement)
    return bytes(data)
