"""Command line entry point for the development-side tools.

Each group of commands lives in its own module and registers itself here:
- exe_commands:    check-patches, patch-exe
- build_commands:  build-gui
- script_commands: build-script-checker, check-scripts

Run `wtotools <command> --help` for the arguments of one command.
"""
from __future__ import annotations

import argparse

from . import build_commands, exe_commands, script_commands


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="wtotools", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    for group in (exe_commands, build_commands, script_commands):
        group.register(commands)
    args = parser.parse_args(argv)
    return args.handler(args)
