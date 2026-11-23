"""Development-side helper: compile a patch's assembly source to machine code.

Patch definitions carry both the assembly source, which is what a reader should look at,
and the compiled bytes, which are what gets written. This module compiles the source so a
development-side check can prove the two agree; an installer only writes the stored bytes
and needs no assembler.
"""
from __future__ import annotations

from keystone import KS_ARCH_X86, KS_MODE_64, Ks, KsError

from .definition import PatchDefinition
from .errors import DefinitionError

_assembler = Ks(KS_ARCH_X86, KS_MODE_64)


def assemble(lines: tuple[str, ...] | list[str]) -> bytes:
    """Compile position-independent x86-64 assembly to bytes."""
    source = "; ".join(line.strip() for line in lines if line.strip())
    if not source:
        raise DefinitionError("no assembly source to compile")
    try:
        encoding, _count = _assembler.asm(source)
    except KsError as error:
        raise DefinitionError(f"could not assemble {source!r}: {error}") from error
    return bytes(encoding)


def encode_data(data: dict, length: int) -> bytes:
    """Encode a data edit's text and pad it with zero bytes to `length`."""
    try:
        encoded = str(data["text"]).encode(str(data["encoding"]))
    except (KeyError, LookupError) as error:
        raise DefinitionError(f"data edit needs a valid 'encoding' and 'text': {error}") from error
    if len(encoded) > length:
        raise DefinitionError(f"data text is {len(encoded)} bytes, longer than the {length}-byte edit")
    return encoded + bytes(length - len(encoded))


def disagreement(definition: PatchDefinition) -> str | None:
    """Why a definition's source (assembly or data text) and stored bytes differ, or None if they agree."""
    if definition.edit.data is not None:
        source, compiled = "data text", encode_data(definition.edit.data, len(definition.edit.payload))
    elif definition.edit.asm:
        source, compiled = "assembly", assemble(definition.edit.asm)
    else:
        return "no assembly source or data text recorded for the stored bytes"
    if compiled != definition.edit.payload:
        return (f"{source} encodes to {compiled.hex()} but the stored bytes are "
                f"{definition.edit.payload.hex()}")
    return None
