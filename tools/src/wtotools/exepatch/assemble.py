"""Development-side helper: compile a patch's assembly source to machine code.

Patch definitions carry both the assembly source, which is what a reader should look at, and the
bytes, which are what gets written. This module compiles the source so a development-side check
can prove the two agree; an installer only writes the stored bytes and needs no assembler.

Assembly that jumps to existing code names the target as a capture in braces, e.g.
"jmp {spawn_call}", and the stored bytes have a hole there that a fixup fills. Such a source can
only be compiled at a located site: the capture's value is substituted and the code is assembled
at the site's address, then compared with the bytes the planner resolved.
"""
from __future__ import annotations

import re

from keystone import KS_ARCH_X86, KS_MODE_64, Ks, KsError

from .definition import PatchVariant
from .errors import DefinitionError
from .plan import PlannedWrite

_assembler = Ks(KS_ARCH_X86, KS_MODE_64)
_PLACEHOLDER = re.compile(r"\{([a-z][a-z0-9_]*)\}")


def assemble(lines: tuple[str, ...] | list[str], address: int = 0) -> bytes:
    """Compile x86-64 assembly to bytes as if placed at `address`."""
    source = "; ".join(line.strip() for line in lines if line.strip())
    if not source:
        raise DefinitionError("no assembly source to compile")
    try:
        encoding, _count = _assembler.asm(source, address)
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


def needs_site(variant: PatchVariant) -> bool:
    """Whether the source names captures, so it can only be checked where the variant applies."""
    return any(_PLACEHOLDER.search(line) for line in variant.edit.asm)


def disagreement(variant: PatchVariant, write: PlannedWrite | None = None) -> str | None:
    """Why a variant's source (assembly or data text) and its bytes differ, or None if they agree.

    `write` is the variant planned at a site; it is required when the source names captures.
    """
    edit = variant.edit
    if edit.data is not None:
        source, compiled, stored = "data text", encode_data(edit.data, len(edit.payload)), _complete(variant)
    elif not edit.asm:
        return "no assembly source or data text recorded for the stored bytes"
    elif needs_site(variant):
        if write is None:
            raise ValueError("a source naming captures is checked at a located site")
        lines = [_PLACEHOLDER.sub(lambda match: _capture(write, match.group(1)), line) for line in edit.asm]
        source, compiled, stored = "assembly", assemble(lines, write.rva), write.payload
    else:
        source, compiled, stored = "assembly", assemble(edit.asm), _complete(variant)
    if compiled != stored:
        return f"{source} encodes to {compiled.hex()} but the bytes are {stored.hex()}"
    return None


def _complete(variant: PatchVariant) -> bytes:
    if not variant.edit.payload.complete:
        raise DefinitionError("the bytes have holes but the source names no capture")
    return variant.edit.payload.data


def _capture(write: PlannedWrite, name: str) -> str:
    if name not in write.captures:
        raise DefinitionError(f"assembly names {{{name}}}, which is not a capture of this variant")
    return hex(write.captures[name])
