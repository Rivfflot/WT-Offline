class BuildError(Exception):
    """A build input is unusable, so nothing was produced."""


class OverrideError(BuildError):
    """An override record does not fit the stock file it targets.

    Raised instead of writing a guessed result: the caller reports which override
    failed and which features depend on it, and the player decides how to proceed.
    """
