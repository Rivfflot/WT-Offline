"""Values read from the code at a located site (packages/exepatch/src/captures.ts).

rel32 is a 32-bit displacement captured as the RVA it points to: site + end + displacement, where
`end` is where the instruction holding it ends (default: right after the displacement). The other
types are read as they are, for immediates and displacements such as structure field offsets.
Positions count from the site and must lie inside the bytes the locate method checked.
"""
from __future__ import annotations

import struct
from dataclasses import dataclass

from .errors import DefinitionError

_FORMATS = {"rel32": "<i", "u8": "<B", "u16": "<H", "u32": "<I", "i8": "<b", "i16": "<h", "i32": "<i"}
_KEYS = frozenset({"offset", "type", "end"})


@dataclass(frozen=True)
class CaptureSpec:
    name: str
    offset: int
    type: str
    end: int

    @property
    def size(self) -> int:
        return struct.calcsize(_FORMATS[self.type])


def read_specs(raw: object, checked_length: int, where: str) -> tuple[CaptureSpec, ...]:
    if raw is None:
        return ()
    if not isinstance(raw, dict):
        raise DefinitionError(f"{where}: 'captures' must be an object of named captures")
    return tuple(_read_spec(name, value, checked_length, f"{where} capture {name!r}") for name, value in raw.items())


def _read_spec(name: str, raw: object, checked_length: int, where: str) -> CaptureSpec:
    if not name or not name[0].islower() or not all(c.islower() or c.isdigit() or c == "_" for c in name):
        raise DefinitionError(f"{where}: names are lower case letters, digits and '_'")
    if not isinstance(raw, dict):
        raise DefinitionError(f"{where} must be an object")
    unknown = sorted(set(raw) - _KEYS)
    if unknown:
        raise DefinitionError(f"{where}: unknown key(s) {', '.join(unknown)}")
    kind = raw.get("type")
    if kind not in _FORMATS:
        raise DefinitionError(f"{where}: 'type' must be one of {', '.join(_FORMATS)}")
    offset = _integer(raw.get("offset"), f"{where} offset")
    size = struct.calcsize(_FORMATS[kind])
    if offset < 0 or offset + size > checked_length:
        raise DefinitionError(f"{where}: bytes {offset}..{offset + size} are outside the {checked_length} checked bytes")
    if "end" in raw and kind != "rel32":
        raise DefinitionError(f"{where}: 'end' applies to rel32 only")
    end = _integer(raw.get("end", offset + size), f"{where} end")
    if end < offset + size:
        raise DefinitionError(f"{where}: the instruction cannot end before its displacement")
    return CaptureSpec(name, offset, kind, end)


def read(image, site: int, specs: tuple[CaptureSpec, ...]) -> dict[str, int]:
    values = {}
    for spec in specs:
        (value,) = struct.unpack(_FORMATS[spec.type], image.read(site + spec.offset, spec.size))
        values[spec.name] = site + spec.end + value if spec.type == "rel32" else value
    return values


def _integer(value: object, where: str) -> int:
    if not isinstance(value, int) or isinstance(value, bool):
        raise DefinitionError(f"{where} must be an integer")
    return value
