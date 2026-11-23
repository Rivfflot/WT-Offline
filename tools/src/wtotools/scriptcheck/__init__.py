"""Syntax checking for game scripts (.nut), development side only.

The game's script language is Quirrel. We compile the upstream Quirrel command line tool
once and run it in `-syntax-check` mode, which parses a file to a syntax tree without
resolving imports, so our scripts can be checked without the game's native modules.

Modules:
- build: compile the checker from a Quirrel source checkout with MSVC
- check: run the checker over script files and collect the failures
"""
from .build import CheckerBuildError, build_checker
from .check import ScriptFailure, check_scripts, find_scripts

__all__ = ["CheckerBuildError", "ScriptFailure", "build_checker", "check_scripts", "find_scripts"]
