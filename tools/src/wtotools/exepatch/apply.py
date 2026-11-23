"""Write a verified plan into a copy of the executable's bytes.

The expected original bytes are checked once more immediately before each write, so a plan
made against different bytes than it is applied to is refused instead of landing half
applied. The input is never modified; the patched bytes are returned.
"""
from __future__ import annotations

from .errors import VerifyError
from .plan import PlannedWrite


def apply_writes(data: bytes, writes: list[PlannedWrite]) -> bytes:
    patched = bytearray(data)
    for write in sorted(writes, key=lambda item: item.file_offset):
        actual = bytes(patched[write.file_offset:write.end_offset])
        if actual != write.expect_original:
            raise VerifyError(
                f"{write.patch_id}: bytes at file offset {write.file_offset:#x} are {actual.hex()}, "
                f"expected {write.expect_original.hex()}; nothing was written")
        patched[write.file_offset:write.end_offset] = write.payload
    return bytes(patched)


def changed_ranges(original: bytes, patched: bytes) -> list[tuple[int, int]]:
    """Byte ranges that differ, for confirming a patched file changed only what was planned."""
    if len(original) != len(patched):
        raise VerifyError(f"size changed from {len(original)} to {len(patched)} bytes")
    ranges: list[tuple[int, int]] = []
    start = None
    for index, (left, right) in enumerate(zip(original, patched)):
        if left != right and start is None:
            start = index
        elif left == right and start is not None:
            ranges.append((start, index))
            start = None
    if start is not None:
        ranges.append((start, len(original)))
    return ranges
