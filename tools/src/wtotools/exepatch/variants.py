"""Choosing the variant of a patch that fits the game files at hand (packages/exepatch/src/variants.ts).

Every variant is tried; the patch applies only when exactly one of them does. None applying means
the build differs from every build a variant was written for; two applying means the variants do
not tell builds apart, which is a definition bug, so the patch is refused rather than guessed.
"""
from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import TypeVar

from .errors import LocateError, PatchError

V = TypeVar("V")
T = TypeVar("T")


def choose_variant(variants: Sequence[V], attempt: Callable[[V], T]) -> tuple[V, T]:
    """`attempt` returns the variant's result, or raises PatchError saying why it does not apply."""
    applied: list[tuple[V, T]] = []
    reasons: list[str] = []
    for variant in variants:
        try:
            applied.append((variant, attempt(variant)))
        except PatchError as error:
            reasons.append(str(error) if len(variants) == 1 else f"variant {variant.written_for}: {error}")
    if len(applied) > 1:
        names = " and ".join(variant.written_for for variant, _ in applied)
        raise LocateError(f"variants {names} all apply, so the choice is ambiguous")
    if not applied:
        raise LocateError("; ".join(reasons))
    return applied[0]
