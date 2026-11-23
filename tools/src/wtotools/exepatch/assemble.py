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


def disagreement(definition: PatchDefinition) -> str | None:
    """Why a definition's assembly source and stored bytes differ, or None if they agree."""
    if not definition.edit.asm:
        return "no assembly source recorded for the stored bytes"
    compiled = assemble(definition.edit.asm)
    if compiled != definition.edit.payload:
        return (f"assembly compiles to {compiled.hex()} but the stored bytes are "
                f"{definition.edit.payload.hex()}")
    return None
