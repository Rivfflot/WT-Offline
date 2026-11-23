class VromfsFormatError(ValueError):
    """The bytes are not a .vromfs.bin archive this tool understands, or an edit would make it invalid."""
