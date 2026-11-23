"""High-level archive access: read a .vromfs.bin, change files, write it back."""
from __future__ import annotations

from dataclasses import dataclass, field

from .container import ContainerInfo, build_container, parse_container
from .errors import VromfsFormatError
from .image import ImageLayout, build_image, parse_image


@dataclass
class Archive:
    container: ContainerInfo
    layout: ImageLayout
    files: dict[str, bytes] = field(default_factory=dict)

    def put(self, path: str, content: bytes) -> None:
        """Add or replace a file. The game lower-cases lookup paths, so stored paths must be lower case."""
        if path != path.lower():
            raise VromfsFormatError(f"archive paths must be lower case: {path}")
        if path.startswith("/") or "\\" in path:
            raise VromfsFormatError(f"archive paths are relative and use '/': {path}")
        self.files[path] = content


def read_archive(data: bytes) -> Archive:
    container, image = parse_container(data)
    layout, files = parse_image(image)
    return Archive(container, layout, files)


def write_archive(archive: Archive) -> bytes:
    return build_container(archive.container, build_image(archive.layout, archive.files))
