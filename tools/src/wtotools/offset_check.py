"""Verify native LocalMP signatures, RIP opcodes, and English anchor strings against aces.exe.

Parses `native/wto-net/src/local_mp_offsets.h` directly as the single source of truth so
C hook code and binary calibration checks can never drift apart across game updates.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from .pe import PeImage

_SIG_RE = re.compile(r'^#define\s+(LMP_SIG_\w+)\s+"([0-9a-fA-F? ]+)"', re.MULTILINE)
_RIP_RE = re.compile(r"@rip_check\s+(LMP_SIG_\w+)\s*\+\s*0x([0-9a-fA-F]+)\s*:\s*([0-9a-fA-F ]+)")
_ANCHOR_RE = re.compile(r'^\s*\*\s*@anchor\s+"([^"]+)"', re.MULTILINE)
_LEA_RE = re.compile(rb"[\x48\x4c]\x8d[\x05\x0d\x15\x1d\x25\x2d\x35\x3d](....)", re.DOTALL)


@dataclass(frozen=True)
class RipCheckSpec:
    sig_name: str
    offset: int
    expected_prefix: bytes


@dataclass(frozen=True)
class OffsetHeaderSpec:
    signatures: list[tuple[str, str]]
    rip_checks: list[RipCheckSpec]
    anchors: list[str]


def parse_offset_header(header_path: Path) -> OffsetHeaderSpec:
    source = header_path.read_text(encoding="utf-8")
    signatures = _SIG_RE.findall(source)
    rip_checks = [
        RipCheckSpec(name, int(off_hex, 16), bytes.fromhex(prefix_hex))
        for name, off_hex, prefix_hex in _RIP_RE.findall(source)
    ]
    anchors = list(dict.fromkeys(_ANCHOR_RE.findall(source)))
    return OffsetHeaderSpec(signatures=signatures, rip_checks=rip_checks, anchors=anchors)


def _compile_signature(spec: str) -> re.Pattern[bytes]:
    parts: list[bytes] = []
    for token in spec.split():
        if token == "??":
            parts.append(b".")
        else:
            parts.append(re.escape(bytes([int(token, 16)])))
    return re.compile(b"".join(parts), re.DOTALL)


def _index_rip_lea_targets(text_rva: int, text_bytes: bytes) -> dict[int, list[int]]:
    targets: dict[int, list[int]] = {}
    for match in _LEA_RE.finditer(text_bytes):
        insn_rva = text_rva + match.start()
        disp = int.from_bytes(match.group(1), "little", signed=True)
        target_rva = insn_rva + 7 + disp
        bucket = targets.get(target_rva)
        if bucket is None:
            targets[target_rva] = [insn_rva]
        elif len(bucket) < 4:
            bucket.append(insn_rva)
    return targets


def _find_cstring_rvas(pe: PeImage, text: str) -> list[int]:
    needle = text.encode("ascii") + b"\x00"
    rvas: list[int] = []
    for sec in pe.sections:
        if sec.name == ".text" or sec.raw_size == 0:
            continue
        raw = pe.data[sec.raw_offset : sec.raw_offset + min(sec.virtual_size, sec.raw_size)]
        pos = 0
        while True:
            idx = raw.find(needle, pos)
            if idx < 0:
                break
            rvas.append(sec.rva + idx)
            pos = idx + len(needle)
    return rvas


def verify_offsets(pe: PeImage, spec: OffsetHeaderSpec) -> tuple[bool, list[str]]:
    lines: list[str] = []
    failures = 0
    text_sec = pe.section(".text")
    text_bytes = pe.section_bytes(".text")
    resolved_sigs: dict[str, int] = {}

    lines.append(f"Checking {len(spec.signatures)} .text signature(s):")
    for name, pattern in spec.signatures:
        hits = [text_sec.rva + m.start() for m in _compile_signature(pattern).finditer(text_bytes)]
        if len(hits) == 1:
            resolved_sigs[name] = hits[0]
            lines.append(f"  [OK] {name:<34} -> {hits[0]:#09x}")
        else:
            failures += 1
            lines.append(f"  [FAIL] {name:<34} -> {len(hits)} match(es)")

    lines.append(f"Checking {len(spec.rip_checks)} RIP displacement anchor(s):")
    for chk in spec.rip_checks:
        base_rva = resolved_sigs.get(chk.sig_name)
        if base_rva is None:
            failures += 1
            lines.append(f"  [FAIL] {chk.sig_name} + {chk.offset:#x}: base signature unresolved")
            continue
        actual = pe.read(base_rva + chk.offset, len(chk.expected_prefix))
        if actual == chk.expected_prefix:
            lines.append(f"  [OK] {chk.sig_name} + {chk.offset:#x} == {actual.hex(' ')}")
        else:
            failures += 1
            lines.append(
                f"  [FAIL] {chk.sig_name} + {chk.offset:#x}: expected {chk.expected_prefix.hex(' ')}, got {actual.hex(' ')}"
            )

    lea_targets = _index_rip_lea_targets(text_sec.rva, text_bytes)
    lines.append(f"Checking {len(spec.anchors)} English anchor string(s):")
    for anchor in spec.anchors:
        str_rvas = _find_cstring_rvas(pe, anchor)
        xrefs = [xr for sr in str_rvas for xr in lea_targets.get(sr, ())]
        if str_rvas and xrefs:
            fn_range = pe.function_containing(xrefs[0])
            fn_str = f"{fn_range[0]:#x}" if fn_range else f"{xrefs[0]:#x}"
            lines.append(f"  [OK] {anchor!r:<58} -> str {str_rvas[0]:#x}, fn {fn_str}")
        elif str_rvas:
            lines.append(f"  [OK] {anchor!r:<58} -> str {str_rvas[0]:#x} (table/data ref)")
        else:
            failures += 1
            lines.append(f"  [FAIL] {anchor!r}: string not found in image")

    return failures == 0, lines
