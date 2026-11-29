"""Work out every write first, then let the caller decide whether to apply it.

Per patch: choose the variant that fits (variants.py); for it, find the site, require exactly one
match, check the bytes there against the expected original, and fill the holes of the bytes to
write from the site's captures. A patch that fails produces a PatchFailure with a reason instead
of a write, and so does any patch that depends on it. Nothing is written during planning. Same
rules as packages/exepatch/src/plan.ts.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from . import captures, fixups
from .bytepattern import spaced
from .definition import LocateSpec, PatchDefinition, PatchVariant
from .errors import DefinitionError, LocateError, PatchError, VerifyError
from .locate import method as locate_method
from .variants import choose_variant


@dataclass(frozen=True)
class PlannedWrite:
    patch_id: str
    variant: PatchVariant
    rva: int
    file_offset: int
    payload: bytes
    original: bytes  # the bytes found when planning; writing requires they are still there
    captures: dict[str, int]

    @property
    def end_offset(self) -> int:
        return self.file_offset + len(self.payload)


@dataclass(frozen=True)
class PatchFailure:
    patch_id: str
    features: tuple[str, ...]
    reason: str


@dataclass
class PatchPlan:
    writes: list[PlannedWrite] = field(default_factory=list)
    failures: list[PatchFailure] = field(default_factory=list)

    @property
    def complete(self) -> bool:
        return not self.failures

    @property
    def affected_features(self) -> list[str]:
        return sorted({feature for failure in self.failures for feature in failure.features})

    def describe(self) -> str:
        lines = [f"{len(self.writes)} patch(es) ready, {len(self.failures)} unavailable"]
        lines += [f"  ready   {write.patch_id} at {write.rva:#x} (variant {write.variant.written_for})" for write in self.writes]
        lines += [f"  FAILED  {failure.patch_id}: {failure.reason}" for failure in self.failures]
        if self.failures:
            lines.append(f"  features affected: {', '.join(self.affected_features) or 'none recorded'}")
        return "\n".join(lines)


def plan_patches(image, definitions: list[PatchDefinition]) -> PatchPlan:
    planned: dict[str, PlannedWrite] = {}
    failed: dict[str, str] = {}
    for definition in definitions:
        try:
            _variant, write = choose_variant(definition.variants, lambda item: _plan_variant(image, definition.identifier, item))
            planned[definition.identifier] = write
        except PatchError as error:
            failed[definition.identifier] = str(error)

    _propagate_failures(definitions, failed)
    plan = PatchPlan()
    for definition in definitions:
        if definition.identifier in failed:
            plan.failures.append(PatchFailure(definition.identifier, definition.features, failed[definition.identifier]))
        else:
            plan.writes.append(planned[definition.identifier])
    _reject_overlaps(plan.writes)
    return plan


def find_site(image, locate: LocateSpec) -> tuple[int, dict[str, int]]:
    """The single place `locate` matches, with its captures; anything else is a LocateError."""
    hits = locate_method(locate.method)(image, **locate.spec)
    if not hits:
        raise LocateError("site not found; this game build differs from the verified ones, "
                          "or the executable is already patched")
    if len(hits) > 1:
        raise LocateError(f"site found in {len(hits)} places, so it is ambiguous: "
                          f"{', '.join(hex(hit) for hit in hits)}")
    return hits[0], captures.read(image, hits[0], locate.captures)


def _plan_variant(image, patch_id: str, variant: PatchVariant) -> PlannedWrite:
    site, values = find_site(image, variant.locate)
    edit = variant.edit
    rva = site + edit.offset
    original = image.read(rva, len(edit.expect_original))
    if not edit.expect_original.matches(original):
        raise VerifyError(f"bytes at {rva:#x} are {spaced(original)}, expected {edit.expect_original}"
                          " (different game build, or already patched)")
    payload = fixups.resolve(edit.payload, edit.fixups, rva, values)
    return PlannedWrite(patch_id, variant, rva, image.file_offset(rva), payload, original, values)


def _propagate_failures(definitions: list[PatchDefinition], failed: dict[str, str]) -> None:
    """A patch whose prerequisite is unavailable cannot be applied either."""
    requirements = {definition.identifier: definition.requires for definition in definitions}
    changed = True
    while changed:
        changed = False
        for identifier, requires in requirements.items():
            if identifier in failed:
                continue
            blocking = [item for item in requires if item in failed]
            if blocking:
                failed[identifier] = f"depends on unavailable patch(es): {', '.join(blocking)}"
                changed = True


def _reject_overlaps(writes: list[PlannedWrite]) -> None:
    ordered = sorted(writes, key=lambda w: w.file_offset)
    for earlier, later in zip(ordered, ordered[1:]):
        if later.file_offset < earlier.end_offset:
            raise DefinitionError(
                f"{earlier.patch_id} and {later.patch_id} write overlapping bytes at "
                f"{earlier.rva:#x} and {later.rva:#x}")
