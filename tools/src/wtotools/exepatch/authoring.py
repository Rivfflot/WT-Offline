"""Development-side helper: turn a known code range into a stored signature pattern.

This is where a disassembler is needed, so it is deliberately separate from the matching
code in locate/signature.py. Patterns produced here are committed into patch definitions;
an installer never runs this module.

Masking rule: keep the bytes that describe what the code does, wildcard the bytes that
hold an address. Those are the displacement of a rip-relative operand and the target of a
relative call or jump, both of which shift when unrelated code moves.
"""
from __future__ import annotations

from dataclasses import dataclass

from capstone import CS_ARCH_X86, CS_MODE_64, Cs
from capstone.x86 import X86_OP_IMM, X86_OP_MEM, X86_REG_RIP

from .errors import DefinitionError
from .locate import signature

_disassembler = Cs(CS_ARCH_X86, CS_MODE_64)
_disassembler.detail = True


@dataclass(frozen=True)
class PatternDraft:
    pattern: str
    byte_length: int
    instruction_count: int
    hits: list[int]

    @property
    def unique(self) -> bool:
        return len(self.hits) == 1


def build_pattern(image, rva: int, length: int) -> str:
    """Masked pattern for `length` bytes of code starting at `rva`."""
    tokens: list[str] = []
    consumed = 0
    for instruction in _disassembler.disasm(image.read(rva, length), rva):
        tokens.extend(_instruction_tokens(instruction))
        consumed += instruction.size
    if consumed == 0:
        raise DefinitionError(f"could not disassemble any instruction at {rva:#x}")
    return " ".join(tokens)


def draft_for_function(reference, target, rva: int, length: int | None = None) -> PatternDraft:
    """Build a pattern from `reference` at `rva` and report where it matches in `target`.

    `length` defaults to the whole function containing `rva`, which is what makes a generic
    function prologue identifiable; pass a smaller value when the function is very large.
    """
    bounds = reference.function_containing(rva)
    if length is None:
        if bounds is None:
            raise DefinitionError(f"{rva:#x} is not inside a known function; pass an explicit length")
        length = bounds[1] - rva
    pattern = build_pattern(reference, rva, length)
    return PatternDraft(
        pattern=pattern,
        byte_length=signature.pattern_length(pattern),
        instruction_count=sum(1 for _ in _disassembler.disasm(reference.read(rva, length), rva)),
        hits=signature.locate(target, pattern=pattern),
    )


def _instruction_tokens(instruction) -> list[str]:
    raw = instruction.bytes
    masked = bytearray(len(raw))  # 1 marks a wildcard
    for start, size in _address_fields(instruction):
        masked[start:start + size] = b"\1" * size
    return [signature.WILDCARD if flag else f"{byte:02x}" for byte, flag in zip(raw, masked)]


def _address_fields(instruction) -> list[tuple[int, int]]:
    fields = []
    for operand in instruction.operands:
        if operand.type == X86_OP_MEM and operand.mem.base == X86_REG_RIP:
            fields.append((instruction.disp_offset, instruction.disp_size))
        elif operand.type == X86_OP_IMM and _is_relative_branch(instruction):
            fields.append((instruction.imm_offset, instruction.imm_size))
    return [(start, size) for start, size in fields if size]


def _is_relative_branch(instruction) -> bool:
    return instruction.mnemonic == "call" or instruction.mnemonic.startswith("j")
