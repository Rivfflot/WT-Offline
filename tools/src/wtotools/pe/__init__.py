"""Read-only view of a PE executable."""
from .image import PeImage, Section

__all__ = ["PeImage", "Section"]
