"""Read and write .vromfs.bin archives.

A .vromfs.bin file has two layers:
- container (container.py): header, zstd compression with a small XOR obfuscation,
  an MD5 of the inner image, and a 256-byte signature tail;
- image (image.py): the file table (names, offsets, optional SHA-1 digests) and file data.

archive.py ties them together; most callers only need `read_archive` / `write_archive`.
"""
from .archive import Archive, read_archive, write_archive
from .errors import VromfsFormatError

__all__ = ["Archive", "VromfsFormatError", "read_archive", "write_archive"]
