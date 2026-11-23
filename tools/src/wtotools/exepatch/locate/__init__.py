"""Ways to find a patch site in an executable.

One method per module, each exposing `locate(image, spec) -> list[int]` returning the
RVAs it matched. A method never picks a winner among several matches; the caller
requires exactly one and refuses otherwise.
"""
from __future__ import annotations

from collections.abc import Callable, Mapping

from ..errors import DefinitionError
from . import signature

Locator = Callable[..., list[int]]

_METHODS: Mapping[str, Locator] = {
    signature.METHOD: signature.locate,
}


def method(name: str) -> Locator:
    if name not in _METHODS:
        raise DefinitionError(f"unknown locate method {name!r}; known methods: {', '.join(sorted(_METHODS))}")
    return _METHODS[name]


__all__ = ["Locator", "method", "signature"]
