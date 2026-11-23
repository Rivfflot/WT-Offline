"""XOR obfuscation applied to the compressed payload of a container.

The first 16 bytes are XORed with a fixed key; if the payload is at least 32 bytes long,
the 16 bytes ending at the last 4-byte boundary are XORed with the same key words in
reverse order. The operation is its own inverse.
"""

_KEY_WORDS = tuple(bytes.fromhex(word) for word in ("55aa55aa", "0ff00ff0", "55aa55aa", "48124812"))
_HEAD_KEY = b"".join(_KEY_WORDS)
_TAIL_KEY = b"".join(reversed(_KEY_WORDS))
_SIZE_MASK = 0x03FF_FFFF


def _xor_into(buffer: bytearray, start: int, key: bytes) -> None:
    for index, key_byte in enumerate(key):
        buffer[start + index] ^= key_byte


def toggle(payload: bytes) -> bytes:
    """Obfuscate or de-obfuscate (same operation) a compressed payload."""
    buffer = bytearray(payload)
    size = len(buffer) & _SIZE_MASK
    if size >= 16:
        _xor_into(buffer, 0, _HEAD_KEY)
    if size >= 32:
        _xor_into(buffer, (size & 0x03FF_FFFC) - 16, _TAIL_KEY)
    return bytes(buffer)
